import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';
import {
  CORS_HEADERS,
  createServiceRoleClient,
  getEdgeEnv,
  jsonResponse,
  mapAuthErrorStatus,
} from '../_shared/edgeContext.ts';
import { verifyTelegramInitData } from '../_shared/telegramAuth.ts';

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
          { telegram_id: telegramIdNum, item_type: 'avatar', item_id: 'headset', quantity: 1, owned: true },
          { telegram_id: telegramIdNum, item_type: 'avatar', item_id: 'cyber', quantity: 1, owned: true },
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
