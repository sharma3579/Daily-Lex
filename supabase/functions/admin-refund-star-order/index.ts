import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length === 0 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim() ?? '';
  const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? '';
  const telegramBotToken = Deno.env.get('TELEGRAM_BOT_TOKEN')?.trim() ?? '';
  const adminRefundSecret = Deno.env.get('ADMIN_REFUND_SECRET')?.trim() ?? '';

  if (!supabaseUrl || !supabaseServiceRoleKey || !telegramBotToken || !adminRefundSecret) {
    return jsonResponse({ error: 'Server configuration incomplete' }, 500);
  }

  // Strictly protected by ADMIN_REFUND_SECRET header (never callable from client app)
  const receivedSecret = req.headers.get('x-admin-secret')?.trim() ?? '';
  if (!timingSafeEqual(receivedSecret, adminRefundSecret)) {
    return jsonResponse({ error: 'Forbidden' }, 403);
  }

  const body = (await req.json().catch(() => ({}))) as {
    orderId?: unknown;
    note?: unknown;
  };
  const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 240) : undefined;

  if (!UUID_RE.test(orderId)) {
    return jsonResponse({ error: 'Invalid orderId UUID' }, 400);
  }

  const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  // 1. Validate refundability & coin balance BEFORE calling Telegram refundStarPayment
  const { data: prep, error: prepErr } = await adminClient.rpc('prepare_star_refund', {
    p_order_id: orderId,
  });

  if (prepErr) {
    return jsonResponse({ error: prepErr.message }, 500);
  }
  if (!prep?.ok) {
    const status = prep?.reason === 'order_not_found' ? 404 : 409;
    return jsonResponse(prep ?? { ok: false, reason: 'refund_refused' }, status);
  }

  // 2. Call Telegram Bot API refundStarPayment
  const tgResp = await fetch(`https://api.telegram.org/bot${telegramBotToken}/refundStarPayment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      user_id: Number(prep.player),
      telegram_payment_charge_id: String(prep.telegramPaymentChargeId),
    }),
  });

  const tgJson = (await tgResp.json().catch(() => ({}))) as {
    ok?: boolean;
    description?: string;
  };

  if (!tgResp.ok || !tgJson.ok) {
    return jsonResponse(
      {
        ok: false,
        reason: 'telegram_refund_failed',
        description: tgJson.description ?? `HTTP ${tgResp.status}`,
      },
      502
    );
  }

  // 3. Finalize refund atomically in DB (deduct coins or revoke + unequip avatar)
  const { data: finalized, error: finalizeErr } = await adminClient.rpc('finalize_star_refund', {
    p_order_id: orderId,
    p_admin_note: note ?? 'refunded_by_admin',
  });

  if (finalizeErr) {
    return jsonResponse(
      {
        ok: false,
        reason: 'telegram_refunded_but_db_finalize_failed',
        orderId,
        error: finalizeErr.message,
      },
      500
    );
  }

  return jsonResponse(finalized);
});
