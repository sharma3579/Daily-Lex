import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

interface VerifiedTelegramUser {
  telegramId: string;
  numericId: number;
  firstName: string;
  lastName?: string;
  username?: string;
  displayName: string;
  authDate: number;
  startParam?: string;
}

interface VerifyTelegramInitDataOptions {
  maxAgeSeconds?: number;
  nowUnixSeconds?: number;
}

const DEFAULT_MAX_AGE_SECONDS = 86_400; // 24 hours
const MAX_FUTURE_SKEW_SECONDS = 300; // 5 minutes clock skew tolerance

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-telegram-init-data',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

function getEdgeEnv(): {
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  telegramBotToken: string;
} {
  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim() ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')?.trim() ?? '';
  const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? '';
  const telegramBotToken = Deno.env.get('TELEGRAM_BOT_TOKEN')?.trim() ?? '';

  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey || !telegramBotToken) {
    throw new Error('server_env_incomplete');
  }

  return {
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceRoleKey,
    telegramBotToken,
  };
}

function createServiceRoleClient(env: ReturnType<typeof getEdgeEnv>): SupabaseClient {
  return createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

function mapAuthErrorStatus(err: unknown): number {
  const msg = err instanceof Error ? err.message : '';
  if (
    msg === 'missing_bearer_token' ||
    msg === 'invalid_session_token' ||
    msg === 'missing_verified_telegram_claim' ||
    msg === 'missing_init_data' ||
    msg === 'invalid_init_data_hash' ||
    msg === 'invalid_auth_date' ||
    msg === 'init_data_future_timestamp' ||
    msg === 'init_data_expired' ||
    msg === 'invalid_init_data_signature' ||
    msg === 'missing_telegram_user' ||
    msg === 'invalid_telegram_user_json' ||
    msg === 'invalid_telegram_user_id'
  ) {
    return 401;
  }
  if (msg === 'telegram_identity_mismatch') {
    return 403;
  }
  if (msg === 'server_env_incomplete' || msg === 'server_misconfigured_bot_token') {
    return 500;
  }
  return 400;
}

function toHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  const normA = a.trim().toLowerCase();
  const normB = b.trim().toLowerCase();
  if (normA.length === 0 || normA.length !== normB.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < normA.length; i++) {
    diff |= normA.charCodeAt(i) ^ normB.charCodeAt(i);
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

function buildTelegramDisplayName(user: {
  username?: unknown;
  first_name?: unknown;
  last_name?: unknown;
}): string {
  const username = typeof user.username === 'string' ? user.username.trim().replace(/^@+/, '') : '';
  if (username) {
    return `@${username}`;
  }
  const first = typeof user.first_name === 'string' ? user.first_name.trim() : '';
  const last = typeof user.last_name === 'string' ? user.last_name.trim() : '';
  const full = `${first} ${last}`.trim();
  return full || 'Player';
}

/**
 * Cryptographically verifies Telegram Mini App `initData` using HMAC-SHA256
 * with secret = HMAC-SHA256("WebAppData", TELEGRAM_BOT_TOKEN) and validates auth_date freshness.
 */
async function verifyTelegramInitData(
  initDataRaw: string | null | undefined,
  botToken: string | null | undefined,
  options?: VerifyTelegramInitDataOptions
): Promise<VerifiedTelegramUser> {
  if (!botToken || !botToken.trim()) {
    throw new Error('server_misconfigured_bot_token');
  }
  if (typeof initDataRaw !== 'string' || !initDataRaw.trim()) {
    throw new Error('missing_init_data');
  }

  const params = new URLSearchParams(initDataRaw.trim());
  const receivedHash = params.get('hash');
  if (!receivedHash || !/^[a-fA-F0-9]{64}$/.test(receivedHash)) {
    throw new Error('invalid_init_data_hash');
  }

  const authDateStr = params.get('auth_date');
  const authDate = Number(authDateStr);
  if (!authDateStr || !Number.isInteger(authDate) || authDate <= 0) {
    throw new Error('invalid_auth_date');
  }

  const nowSec = options?.nowUnixSeconds ?? Math.floor(Date.now() / 1000);
  const maxAgeSeconds = options?.maxAgeSeconds ?? DEFAULT_MAX_AGE_SECONDS;
  if (authDate > nowSec + MAX_FUTURE_SKEW_SECONDS) {
    throw new Error('init_data_future_timestamp');
  }
  if (nowSec - authDate > maxAgeSeconds) {
    throw new Error('init_data_expired');
  }

  const pairs: string[] = [];
  for (const [key, value] of params.entries()) {
    if (key === 'hash') continue;
    pairs.push(`${key}=${value}`);
  }
  pairs.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const dataCheckString = pairs.join('\n');

  const encoder = new TextEncoder();
  const secretKey = await hmacSha256(encoder.encode('WebAppData'), botToken.trim());
  const expectedHashBytes = await hmacSha256(secretKey, dataCheckString);
  const expectedHashHex = toHex(expectedHashBytes);

  if (!timingSafeEqualHex(receivedHash, expectedHashHex)) {
    throw new Error('invalid_init_data_signature');
  }

  const rawUserStr = params.get('user');
  if (!rawUserStr) {
    throw new Error('missing_telegram_user');
  }

  let parsedUser: Record<string, unknown>;
  try {
    parsedUser = JSON.parse(rawUserStr) as Record<string, unknown>;
  } catch {
    throw new Error('invalid_telegram_user_json');
  }

  const numericId = Number(parsedUser.id);
  if (!Number.isSafeInteger(numericId) || numericId <= 0) {
    throw new Error('invalid_telegram_user_id');
  }

  const firstName =
    typeof parsedUser.first_name === 'string' && parsedUser.first_name.trim()
      ? parsedUser.first_name.trim()
      : 'Player';
  const lastName =
    typeof parsedUser.last_name === 'string' && parsedUser.last_name.trim()
      ? parsedUser.last_name.trim()
      : undefined;
  const username =
    typeof parsedUser.username === 'string' && parsedUser.username.trim()
      ? parsedUser.username.trim()
      : undefined;
  const startParamRaw = params.get('start_param');
  const startParam =
    typeof startParamRaw === 'string' && startParamRaw.trim() ? startParamRaw.trim() : undefined;

  return {
    telegramId: String(numericId),
    numericId,
    firstName,
    lastName,
    username,
    displayName: buildTelegramDisplayName(parsedUser),
    authDate,
    ...(startParam ? { startParam } : {}),
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const env = getEdgeEnv();
    const body = (await req.json().catch(() => ({}))) as { initData?: string | null };
    const verified = await verifyTelegramInitData(body?.initData, env.telegramBotToken);

    const adminClient = createServiceRoleClient(env);
    const telegramIdNum = Number(verified.telegramId);
    const syntheticEmail = `tg_${verified.telegramId}@dailylex.telegram`;

    // Ensure player profile and starter inventory exist via service_role
    const { data: existingPlayer } = await adminClient
      .from('players')
      .select('telegram_id, auth_user_id')
      .eq('telegram_id', telegramIdNum)
      .maybeSingle();

    if (!existingPlayer) {
      const { error: insertErr } = await adminClient.from('players').insert({
        telegram_id: telegramIdNum,
        display_name: verified.displayName,
      });
      if (insertErr) {
        return jsonResponse({ error: insertErr.message }, 500);
      }

      await adminClient.from('inventory').upsert(
        [
          { telegram_id: telegramIdNum, item_type: 'theme', item_id: 'midnight', quantity: 1, owned: true },
          { telegram_id: telegramIdNum, item_type: 'avatar', item_id: 'headset_boy', quantity: 1, owned: true },
          { telegram_id: telegramIdNum, item_type: 'avatar', item_id: 'headset_girl', quantity: 1, owned: true },
        ],
        { onConflict: 'telegram_id,item_type,item_id' }
      );
    } else {
      await adminClient
        .from('players')
        .update({ display_name: verified.displayName, updated_at: new Date().toISOString() })
        .eq('telegram_id', telegramIdNum);
    }

    let authUserId = (existingPlayer as { auth_user_id?: string | null } | null)?.auth_user_id ?? null;

    if (!authUserId) {
      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email: syntheticEmail,
        email_confirm: true,
        app_metadata: { telegram_id: verified.telegramId },
        user_metadata: { display_name: verified.displayName },
      });

      if (!createErr && created.user) {
        authUserId = created.user.id;
      } else {
        // Fallback: generate magiclink resolves existing auth user by email
        const { data: linkProbe, error: linkProbeErr } =
          await adminClient.auth.admin.generateLink({
            type: 'magiclink',
            email: syntheticEmail,
          });
        if (linkProbeErr || !linkProbe?.user?.id) {
          return jsonResponse(
            { error: createErr?.message || linkProbeErr?.message || 'Could not resolve auth user' },
            500
          );
        }
        authUserId = linkProbe.user.id;
      }

      await adminClient
        .from('players')
        .update({ auth_user_id: authUserId })
        .eq('telegram_id', telegramIdNum);
    }

    // Always stamp server-signed app_metadata.telegram_id before minting session
    await adminClient.auth.admin.updateUserById(authUserId, {
      app_metadata: { telegram_id: verified.telegramId },
    });

    // Link invite strictly from server-verified Telegram initData start_param (never browser URL)
    const rawStartParam = verified.startParam?.trim() ?? '';
    const lowerStartParam = rawStartParam.toLowerCase();
    if (
      rawStartParam.length >= 4 &&
      rawStartParam.length <= 32 &&
      /^[A-Za-z0-9_-]+$/.test(rawStartParam) &&
      lowerStartParam !== 'practice' &&
      !lowerStartParam.startsWith('room_')
    ) {
      await adminClient.rpc('register_invite', {
        p_invited_id: telegramIdNum,
        p_invite_code: rawStartParam,
      });
    }

    const { data: linkData, error: linkErr } = await adminClient.auth.admin.generateLink({
      type: 'magiclink',
      email: syntheticEmail,
    });
    if (linkErr || !linkData?.properties?.hashed_token) {
      return jsonResponse({ error: linkErr?.message || 'Could not mint session link' }, 500);
    }

    const anonClient = createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    const { data: otpData, error: otpErr } = await anonClient.auth.verifyOtp({
      token_hash: linkData.properties.hashed_token,
      type: 'magiclink',
    });

    if (otpErr || !otpData?.session?.access_token || !otpData?.session?.refresh_token) {
      return jsonResponse(
        { error: otpErr?.message || 'Could not verify minted auth session' },
        500
      );
    }

    return jsonResponse({
      session: {
        access_token: otpData.session.access_token,
        refresh_token: otpData.session.refresh_token,
      },
      telegramId: verified.telegramId,
      displayName: verified.displayName,
    });
  } catch (err) {
    const status = mapAuthErrorStatus(err);
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Telegram verification failed' },
      status
    );
  }
});
