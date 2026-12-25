import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-telegram-init-data',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const ORDER_TTL_MINUTES = 15;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function toHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length === 0 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hmacSha256(keyBytes: Uint8Array, message: string): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const keyBuffer = new Uint8Array(keyBytes).buffer;
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBuffer,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(message));
  return new Uint8Array(sig);
}

async function verifyTelegramInitData(initDataRaw: string, botToken: string): Promise<string> {
  if (!initDataRaw.trim()) throw new Error('missing_init_data');
  const params = new URLSearchParams(initDataRaw.trim());
  const receivedHash = params.get('hash') ?? '';
  if (!/^[a-fA-F0-9]{64}$/.test(receivedHash)) throw new Error('invalid_init_data_hash');

  const authDate = Number(params.get('auth_date'));
  const nowSec = Math.floor(Date.now() / 1000);
  if (!Number.isInteger(authDate) || authDate <= 0) throw new Error('invalid_auth_date');
  if (authDate > nowSec + 300) throw new Error('init_data_future_timestamp');
  if (nowSec - authDate > 86_400) throw new Error('init_data_expired');

  const pairs: string[] = [];
  for (const [k, v] of params.entries()) {
    if (k === 'hash') continue;
    pairs.push(`${k}=${v}`);
  }
  pairs.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  const encoder = new TextEncoder();
  const secretKey = await hmacSha256(encoder.encode('WebAppData'), botToken);
  const expectedHex = toHex(await hmacSha256(secretKey, pairs.join('\n')));
  if (!timingSafeEqual(receivedHash.toLowerCase(), expectedHex.toLowerCase())) {
    throw new Error('invalid_init_data_signature');
  }

  const parsedUser = JSON.parse(params.get('user') ?? '{}') as Record<string, unknown>;
  const numericId = Number(parsedUser.id);
  if (!Number.isSafeInteger(numericId) || numericId <= 0) {
    throw new Error('invalid_telegram_user_id');
  }
  return String(numericId);
}

function mapAuthStatus(err: unknown): number {
  const msg = err instanceof Error ? err.message : '';
  if (
    msg.includes('missing_') ||
    msg.includes('invalid_') ||
    msg.includes('init_data_')
  ) {
    return 401;
  }
  if (msg === 'telegram_identity_mismatch') return 403;
  return 400;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim() ?? '';
    const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? '';
    const telegramBotToken = Deno.env.get('TELEGRAM_BOT_TOKEN')?.trim() ?? '';
    if (!supabaseUrl || !supabaseServiceRoleKey || !telegramBotToken) {
      return jsonResponse({ error: 'Server configuration incomplete' }, 500);
    }

    const authHeader = req.headers.get('authorization') ?? req.headers.get('Authorization') ?? '';
    const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!bearerMatch?.[1]?.trim()) {
      return jsonResponse({ error: 'Missing authorization token' }, 401);
    }
    const jwt = bearerMatch[1].trim();

    const body = (await req.json().catch(() => ({}))) as {
      initData?: string | null;
      itemId?: unknown;
    };

    const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });

    const { data: userData, error: userErr } = await adminClient.auth.getUser(jwt);
    if (userErr || !userData?.user) {
      return jsonResponse({ error: 'Invalid session token' }, 401);
    }

    const jwtTelegramId = String(userData.user.app_metadata?.telegram_id ?? '').trim();
    if (!/^\d+$/.test(jwtTelegramId)) {
      return jsonResponse({ error: 'Missing verified Telegram claim' }, 401);
    }

    const rawInitData =
      req.headers.get('x-telegram-init-data')?.trim() ||
      (typeof body.initData === 'string' ? body.initData.trim() : '');
    const verifiedTelegramId = await verifyTelegramInitData(rawInitData, telegramBotToken);
    if (verifiedTelegramId !== jwtTelegramId) {
      return jsonResponse({ error: 'Telegram identity mismatch' }, 403);
    }
    const playerId = Number(verifiedTelegramId);

    // 1. Server-side master switch check (PAYMENTS_ENABLED in public.app_settings)
    const { data: switchRow, error: switchErr } = await adminClient
      .from('app_settings')
      .select('enabled')
      .eq('key', 'PAYMENTS_ENABLED')
      .maybeSingle();

    if (switchErr || !switchRow?.enabled) {
      return jsonResponse(
        { error: 'Telegram Stars payments are not enabled yet.', code: 'payments_disabled' },
        403
      );
    }

    // 2. Validate item_id strictly against server-side catalog (ignore any client price/coins)
    const itemId = typeof body.itemId === 'string' ? body.itemId.trim() : '';
    if (!itemId) {
      return jsonResponse({ error: 'Missing itemId' }, 400);
    }

    const { data: catalogItem, error: catalogErr } = await adminClient
      .from('star_catalog')
      .select('item_id, item_type, title, description, stars_amount, coins_amount, active')
      .eq('item_id', itemId)
      .eq('active', true)
      .maybeSingle();

    if (catalogErr || !catalogItem) {
      return jsonResponse({ error: 'Item not available for Telegram Stars', code: 'invalid_item' }, 400);
    }

    // 3. Reject if player already owns this avatar
    if (catalogItem.item_type === 'avatar') {
      const { data: invRow } = await adminClient
        .from('inventory')
        .select('owned')
        .eq('telegram_id', playerId)
        .eq('item_type', 'avatar')
        .eq('item_id', catalogItem.item_id)
        .maybeSingle();

      if (invRow?.owned === true) {
        return jsonResponse(
          { error: 'You already own this avatar.', code: 'already_owned' },
          409
        );
      }
    }

    // 4. Expire any stale open order for this (player, item_id)
    const nowIso = new Date().toISOString();
    await adminClient
      .from('star_orders')
      .update({ status: 'expired', error_note: 'expired_before_new_order' })
      .eq('player', playerId)
      .eq('item_id', catalogItem.item_id)
      .in('status', ['created', 'pre_checkout_ok'])
      .lte('expires_at', nowIso);

    // 5. Reuse active non-expired open order if one already exists (double-tap protection)
    const { data: existingOrder } = await adminClient
      .from('star_orders')
      .select('id, invoice_link, status, expires_at, stars_amount, coins_amount, item_id, item_type')
      .eq('player', playerId)
      .eq('item_id', catalogItem.item_id)
      .in('status', ['created', 'pre_checkout_ok'])
      .gt('expires_at', nowIso)
      .maybeSingle();

    if (existingOrder?.invoice_link) {
      return jsonResponse({
        orderId: existingOrder.id,
        invoiceLink: existingOrder.invoice_link,
        itemId: existingOrder.item_id,
        itemType: existingOrder.item_type,
        starsAmount: existingOrder.stars_amount,
        coinsAmount: existingOrder.coins_amount,
        expiresAt: existingOrder.expires_at,
        reused: true,
      });
    }

    // 6. Insert new open order (unique partial index prevents concurrent duplicate open orders)
    const expiresAt = new Date(Date.now() + ORDER_TTL_MINUTES * 60_000).toISOString();
    let orderId = existingOrder?.id ?? '';

    if (!orderId) {
      const { data: insertedOrder, error: insertErr } = await adminClient
        .from('star_orders')
        .insert({
          player: playerId,
          item_id: catalogItem.item_id,
          item_type: catalogItem.item_type,
          stars_amount: catalogItem.stars_amount,
          coins_amount: catalogItem.coins_amount,
          status: 'created',
          expires_at: expiresAt,
        })
        .select('id, expires_at')
        .single();

      if (insertErr) {
        // Race condition: another tap created the open order at the exact same moment
        const { data: raceOrder } = await adminClient
          .from('star_orders')
          .select('id, invoice_link, expires_at, stars_amount, coins_amount, item_id, item_type')
          .eq('player', playerId)
          .eq('item_id', catalogItem.item_id)
          .in('status', ['created', 'pre_checkout_ok'])
          .maybeSingle();

        if (raceOrder?.invoice_link) {
          return jsonResponse({
            orderId: raceOrder.id,
            invoiceLink: raceOrder.invoice_link,
            itemId: raceOrder.item_id,
            itemType: raceOrder.item_type,
            starsAmount: raceOrder.stars_amount,
            coinsAmount: raceOrder.coins_amount,
            expiresAt: raceOrder.expires_at,
            reused: true,
          });
        }
        return jsonResponse({ error: 'Order already in progress. Please wait a moment.' }, 409);
      }

      orderId = insertedOrder.id;
    }

    // 7. Create Telegram Stars (XTR) invoice link via Bot API (empty provider_token)
    const tgResp = await fetch(`https://api.telegram.org/bot${telegramBotToken}/createInvoiceLink`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: catalogItem.title,
        description: catalogItem.description,
        payload: orderId,
        provider_token: '',
        currency: 'XTR',
        prices: [{ label: catalogItem.title, amount: catalogItem.stars_amount }],
      }),
    });

    const tgJson = (await tgResp.json().catch(() => ({}))) as {
      ok?: boolean;
      result?: string;
      description?: string;
    };

    if (!tgResp.ok || !tgJson.ok || typeof tgJson.result !== 'string' || !tgJson.result) {
      await adminClient
        .from('star_orders')
        .update({
          status: 'failed',
          error_note: `createInvoiceLink_failed:${tgJson.description ?? tgResp.status}`,
        })
        .eq('id', orderId);

      return jsonResponse(
        { error: 'Could not create Telegram invoice. Please try again.' },
        502
      );
    }

    const invoiceLink = tgJson.result;
    await adminClient
      .from('star_orders')
      .update({ invoice_link: invoiceLink })
      .eq('id', orderId);

    return jsonResponse({
      orderId,
      invoiceLink,
      itemId: catalogItem.item_id,
      itemType: catalogItem.item_type,
      starsAmount: catalogItem.stars_amount,
      coinsAmount: catalogItem.coins_amount,
      expiresAt,
      reused: false,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Invoice creation failed' },
      mapAuthStatus(err)
    );
  }
});
