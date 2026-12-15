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

interface VerifiedRequestContext {
  env: ReturnType<typeof getEdgeEnv>;
  adminClient: SupabaseClient;
  userClient: SupabaseClient;
  verifiedTelegram: VerifiedTelegramUser;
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

function createUserScopedClient(
  env: ReturnType<typeof getEdgeEnv>,
  authHeader: string
): SupabaseClient {
  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    global: {
      headers: {
        Authorization: authHeader,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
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

/**
 * Verifies BOTH:
 * 1. The signed Supabase Auth JWT (`app_metadata.telegram_id` only).
 * 2. The Telegram Mini App `initData` HMAC-SHA256 signature and `auth_date` freshness.
 * 3. That the authenticated JWT `telegram_id` matches the verified `initData` user ID.
 */
async function verifyEdgeTelegramAndUser(
  req: Request,
  bodyInitData?: string | null
): Promise<VerifiedRequestContext> {
  const env = getEdgeEnv();
  const authHeader = req.headers.get('authorization') ?? req.headers.get('Authorization') ?? '';
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!bearerMatch || !bearerMatch[1]?.trim()) {
    throw new Error('missing_bearer_token');
  }

  const jwt = bearerMatch[1].trim();
  const adminClient = createServiceRoleClient(env);
  const { data: userData, error: userErr } = await adminClient.auth.getUser(jwt);
  if (userErr || !userData?.user) {
    throw new Error('invalid_session_token');
  }

  // Strictly read server-signed app_metadata (never user-writable user_metadata)
  const jwtTelegramId = String(userData.user.app_metadata?.telegram_id ?? '').trim();
  if (!/^\d+$/.test(jwtTelegramId)) {
    throw new Error('missing_verified_telegram_claim');
  }

  const rawInitData =
    req.headers.get('x-telegram-init-data')?.trim() ||
    (typeof bodyInitData === 'string' ? bodyInitData.trim() : '');

  const verifiedTelegram = await verifyTelegramInitData(rawInitData, env.telegramBotToken);
  if (verifiedTelegram.telegramId !== jwtTelegramId) {
    throw new Error('telegram_identity_mismatch');
  }

  const userClient = createUserScopedClient(env, `Bearer ${jwt}`);
  return {
    env,
    adminClient,
    userClient,
    verifiedTelegram,
  };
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

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      initData?: string | null;
      dateKey?: string;
      guess?: string;
      elapsedSeconds?: number;
    };

    const { userClient } = await verifyEdgeTelegramAndUser(req, body?.initData);

    const dateKey = typeof body.dateKey === 'string' ? body.dateKey.trim() : '';
    const guess = typeof body.guess === 'string' ? body.guess.trim().toUpperCase() : '';
    const elapsedSeconds = Math.max(1, Math.min(86_400, Math.floor(Number(body.elapsedSeconds ?? 1))));

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      return jsonResponse({ error: 'Invalid puzzle date format' }, 400);
    }
    if (!/^[A-Z]{5}$/.test(guess)) {
      return jsonResponse({ error: 'Guess must be 5 letters' }, 400);
    }

    const { data, error } = await userClient.rpc('submit_daily_guess', {
      p_puzzle_date: dateKey,
      p_guess: guess,
      p_elapsed_seconds: elapsedSeconds,
    });

    if (error) {
      return jsonResponse({ error: error.message || 'Could not submit daily guess' }, 400);
    }

    const raw = (data ?? {}) as Record<string, unknown>;
    const solved = Boolean(raw.solved);

    // Defense-in-depth: strip answerWord unless puzzle was solved
    return jsonResponse({
      ...raw,
      answerWord:
        solved && typeof raw.answerWord === 'string' ? raw.answerWord.trim().toUpperCase() : null,
      inviteWelcomeBonusCoins:
        typeof raw.inviteWelcomeBonusCoins === 'number' ? raw.inviteWelcomeBonusCoins : 0,
    });
  } catch (err) {
    const status = mapAuthErrorStatus(err);
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Daily guess verification failed' },
      status
    );
  }
});
