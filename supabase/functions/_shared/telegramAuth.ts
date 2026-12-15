// Shared Telegram Mini App initData HMAC-SHA256 verification and Supabase Edge helpers.
// Uses standard Web Crypto API so it executes identically in Deno Edge Functions and Node tests.

export interface VerifiedTelegramUser {
  telegramId: string;
  numericId: number;
  firstName: string;
  lastName?: string;
  username?: string;
  displayName: string;
  authDate: number;
  startParam?: string;
}

export interface VerifyTelegramInitDataOptions {
  maxAgeSeconds?: number;
  nowUnixSeconds?: number;
}

const DEFAULT_MAX_AGE_SECONDS = 86_400; // 24 hours
const MAX_FUTURE_SKEW_SECONDS = 300; // 5 minutes clock skew tolerance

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

export function buildTelegramDisplayName(user: {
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
export async function verifyTelegramInitData(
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
