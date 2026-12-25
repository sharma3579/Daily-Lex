import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

// Placeholder Terms of Use URL — replace with your final published Terms page link when ready.
const TERMS_OF_USE_URL = 'https://t.me/dailylexofficial';
const SUPPORT_BOT_HANDLE = '@DailyLexFeedbackbot';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length === 0 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function okResponse(body: unknown = { ok: true }): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

async function callTelegramBotApi(
  botToken: string,
  method: string,
  payload: Record<string, unknown>
): Promise<void> {
  await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).catch(() => {});
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim() ?? '';
  const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? '';
  const telegramBotToken = Deno.env.get('TELEGRAM_BOT_TOKEN')?.trim() ?? '';
  const webhookSecret = Deno.env.get('TELEGRAM_WEBHOOK_SECRET')?.trim() ?? '';

  if (!supabaseUrl || !supabaseServiceRoleKey || !telegramBotToken || !webhookSecret) {
    return new Response('Server misconfigured', { status: 500 });
  }

  // Verify Telegram webhook secret token header (Verify JWT must be OFF on this function)
  const receivedSecret = req.headers.get('x-telegram-bot-api-secret-token')?.trim() ?? '';
  if (!timingSafeEqual(receivedSecret, webhookSecret)) {
    return new Response('Forbidden', { status: 403 });
  }

  const update = (await req.json().catch(() => null)) as {
    pre_checkout_query?: {
      id?: string;
      from?: { id?: number };
      currency?: string;
      total_amount?: number;
      invoice_payload?: string;
    };
    message?: {
      chat?: { id?: number };
      from?: { id?: number };
      text?: string;
      successful_payment?: {
        currency?: string;
        total_amount?: number;
        invoice_payload?: string;
        telegram_payment_charge_id?: string;
        provider_payment_charge_id?: string;
      };
    };
  } | null;

  if (!update) {
    return okResponse();
  }

  const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  // ---------------------------------------------------------------------------
  // 1. Pre-checkout query (must answer within 10 seconds!)
  // ---------------------------------------------------------------------------
  if (update.pre_checkout_query?.id) {
    const query = update.pre_checkout_query;
    const queryId = query.id!;
    const reject = async (errorMessage: string) => {
      await callTelegramBotApi(telegramBotToken, 'answerPreCheckoutQuery', {
        pre_checkout_query_id: queryId,
        ok: false,
        error_message: errorMessage,
      });
      return okResponse({ ok: true, approved: false, reason: errorMessage });
    };

    // Check master switch ON
    const { data: switchRow } = await adminClient
      .from('app_settings')
      .select('enabled')
      .eq('key', 'PAYMENTS_ENABLED')
      .maybeSingle();

    if (!switchRow?.enabled) {
      return await reject('Purchases are currently paused. Please try again later.');
    }

    const orderId = typeof query.invoice_payload === 'string' ? query.invoice_payload.trim() : '';
    const payerId = Number(query.from?.id);
    if (!UUID_RE.test(orderId) || !Number.isSafeInteger(payerId) || payerId <= 0) {
      return await reject('Invalid order details. Please start your purchase again.');
    }

    const { data: order } = await adminClient
      .from('star_orders')
      .select('id, player, item_id, item_type, stars_amount, status, expires_at')
      .eq('id', orderId)
      .maybeSingle();

    if (!order) {
      return await reject('Order not found. Please start a new purchase in the Store.');
    }
    if (Number(order.player) !== payerId) {
      return await reject('This order belongs to a different Telegram account.');
    }
    if (order.status !== 'created' && order.status !== 'pre_checkout_ok') {
      return await reject('This order is no longer open.');
    }
    if (new Date(order.expires_at).getTime() <= Date.now()) {
      await adminClient
        .from('star_orders')
        .update({ status: 'expired', error_note: 'expired_at_pre_checkout' })
        .eq('id', order.id)
        .in('status', ['created', 'pre_checkout_ok']);
      return await reject('This invoice has expired. Please tap Buy again in the Store.');
    }
    if (query.currency !== 'XTR') {
      return await reject('Invalid payment currency.');
    }
    if (Number(query.total_amount) !== Number(order.stars_amount)) {
      return await reject('Payment amount does not match the item price.');
    }

    // Ensure avatar is not already owned
    if (order.item_type === 'avatar') {
      const { data: invRow } = await adminClient
        .from('inventory')
        .select('owned')
        .eq('telegram_id', payerId)
        .eq('item_type', 'avatar')
        .eq('item_id', order.item_id)
        .maybeSingle();

      if (invRow?.owned === true) {
        return await reject('You already own this avatar.');
      }
    }

    await adminClient
      .from('star_orders')
      .update({ status: 'pre_checkout_ok' })
      .eq('id', order.id)
      .in('status', ['created', 'pre_checkout_ok']);

    await callTelegramBotApi(telegramBotToken, 'answerPreCheckoutQuery', {
      pre_checkout_query_id: queryId,
      ok: true,
    });
    return okResponse({ ok: true, approved: true });
  }

  // ---------------------------------------------------------------------------
  // 2. Successful payment (ONLY source of goods delivery — atomic & idempotent)
  // ---------------------------------------------------------------------------
  const payment = update.message?.successful_payment;
  if (payment) {
    const orderId = typeof payment.invoice_payload === 'string' ? payment.invoice_payload.trim() : '';
    const payerId = Number(update.message?.from?.id);
    const chargeId =
      typeof payment.telegram_payment_charge_id === 'string'
        ? payment.telegram_payment_charge_id.trim()
        : '';
    const providerChargeId =
      typeof payment.provider_payment_charge_id === 'string'
        ? payment.provider_payment_charge_id.trim()
        : null;

    if (!UUID_RE.test(orderId) || !Number.isSafeInteger(payerId) || payerId <= 0 || !chargeId) {
      return okResponse({ ok: false, reason: 'invalid_payment_payload' });
    }

    const { data: deliverRes, error: deliverErr } = await adminClient.rpc('deliver_star_order', {
      p_order_id: orderId,
      p_telegram_id: payerId,
      p_currency: payment.currency ?? '',
      p_total_amount: Number(payment.total_amount),
      p_telegram_payment_charge_id: chargeId,
      p_provider_payment_charge_id: providerChargeId,
    });

    if (deliverErr) {
      // Return 500 only on transient DB failure so Telegram retries delivery
      return new Response(JSON.stringify({ ok: false, error: deliverErr.message }), {
        status: 500,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }

    return okResponse({ ok: true, delivery: deliverRes });
  }

  // ---------------------------------------------------------------------------
  // 3. Support commands required by Telegram Stars policy: /paysupport & /terms
  // ---------------------------------------------------------------------------
  const chatId = update.message?.chat?.id;
  const text = typeof update.message?.text === 'string' ? update.message.text.trim() : '';
  if (chatId && text) {
    const command = text.split(/\s+/)[0]?.split('@')[0]?.toLowerCase();
    if (command === '/paysupport') {
      await callTelegramBotApi(telegramBotToken, 'sendMessage', {
        chat_id: chatId,
        text:
          `Need help with a DailyLex Stars purchase? Please message us at ${SUPPORT_BOT_HANDLE} with the details of your order.\n\n` +
          'Telegram Support cannot assist with purchases made inside DailyLex.',
      });
    } else if (command === '/terms') {
      await callTelegramBotApi(telegramBotToken, 'sendMessage', {
        chat_id: chatId,
        text: `Read the DailyLex Terms of Use here:\n${TERMS_OF_USE_URL}`,
      });
    }
  }

  return okResponse();
});
