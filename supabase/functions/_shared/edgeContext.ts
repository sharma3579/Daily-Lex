import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';
import { verifyTelegramInitData, type VerifiedTelegramUser } from './telegramAuth.ts';

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-telegram-init-data',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function jsonResponse(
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

export function getEdgeEnv(): {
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

export function createServiceRoleClient(env: ReturnType<typeof getEdgeEnv>): SupabaseClient {
  return createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export function createUserScopedClient(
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

export interface VerifiedRequestContext {
  env: ReturnType<typeof getEdgeEnv>;
  adminClient: SupabaseClient;
  userClient: SupabaseClient;
  verifiedTelegram: VerifiedTelegramUser;
}

/**
 * Verifies BOTH:
 * 1. The signed Supabase Auth JWT (`app_metadata.telegram_id` only).
 * 2. The Telegram Mini App `initData` HMAC-SHA256 signature and `auth_date` freshness.
 * 3. That the authenticated JWT `telegram_id` matches the verified `initData` user ID.
 */
export async function verifyEdgeTelegramAndUser(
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

export function mapAuthErrorStatus(err: unknown): number {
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
