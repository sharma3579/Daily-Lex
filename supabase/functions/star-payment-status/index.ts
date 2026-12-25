import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-telegram-init-data',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
      action?: 'check_order' | 'list_unnotified' | 'mark_notified';
      orderId?: unknown;
      orderIds?: unknown;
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

    const action = body.action ?? 'list_unnotified';

    if (action === 'check_order') {
      const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
      if (!UUID_RE.test(orderId)) {
        return jsonResponse({ error: 'Invalid orderId' }, 400);
      }

      const { data: order, error: orderErr } = await adminClient
        .from('star_orders')
        .select('id, item_id, item_type, stars_amount, coins_amount, status, paid_at, delivered_at, expires_at, notified_at')
        .eq('id', orderId)
        .eq('player', playerId)
        .maybeSingle();

      if (orderErr || !order) {
        return jsonResponse({ error: 'Order not found' }, 404);
      }

      const { data: player } = await adminClient
        .from('players')
        .select('coins, avatar')
        .eq('telegram_id', playerId)
        .maybeSingle();

      return jsonResponse({
        order: {
          orderId: order.id,
          itemId: order.item_id,
          itemType: order.item_type,
          starsAmount: order.stars_amount,
          coinsAmount: order.coins_amount,
          status: order.status,
          paidAt: order.paid_at,
          deliveredAt: order.delivered_at,
          expiresAt: order.expires_at,
          notifiedAt: order.notified_at,
        },
        currentCoins: player?.coins ?? null,
      });
    }

    if (action === 'mark_notified') {
      const ids = Array.isArray(body.orderIds)
        ? body.orderIds.filter((v): v is string => typeof v === 'string' && UUID_RE.test(v))
        : [];
      if (ids.length === 0) {
        return jsonResponse({ updated: 0 });
      }
      const { error: updErr } = await adminClient
        .from('star_orders')
        .update({ notified_at: new Date().toISOString() })
        .eq('player', playerId)
        .eq('status', 'delivered')
        .is('notified_at', null)
        .in('id', ids);

      if (updErr) {
        return jsonResponse({ error: 'Could not mark orders notified' }, 500);
      }
      return jsonResponse({ updated: ids.length });
    }

    // Default: list_unnotified delivered orders for crash/reconnect recovery
    const { data: orders, error: listErr } = await adminClient
      .from('star_orders')
      .select('id, item_id, item_type, stars_amount, coins_amount, delivered_at')
      .eq('player', playerId)
      .eq('status', 'delivered')
      .is('notified_at', null)
      .order('delivered_at', { ascending: true });

    if (listErr) {
      return jsonResponse({ error: 'Could not load delivered orders' }, 500);
    }

    const { data: player } = await adminClient
      .from('players')
      .select('coins')
      .eq('telegram_id', playerId)
      .maybeSingle();

    return jsonResponse({
      orders: (orders ?? []).map((o) => ({
        orderId: o.id,
        itemId: o.item_id,
        itemType: o.item_type,
        starsAmount: o.stars_amount,
        coinsAmount: o.coins_amount,
        deliveredAt: o.delivered_at,
      })),
      currentCoins: player?.coins ?? null,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Payment status check failed' },
      401
    );
  }
});
