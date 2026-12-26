import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { transformSync } from 'esbuild';

interface FetchCall {
  url: string;
  body: Record<string, unknown>;
}

interface RpcCall {
  name: string;
  args: Record<string, unknown>;
}

interface WebhookHarnessOptions {
  paymentsEnabled?: boolean;
  order?: Record<string, unknown> | null;
  inventoryOwned?: boolean;
  deliverError?: { message: string } | null;
  deliverResult?: unknown;
  env?: Record<string, string>;
  fetchResponder?: (url: string, body: Record<string, unknown>) => Promise<Response> | Response;
}

function loadWebhookHandler(options: WebhookHarnessOptions = {}) {
  const sourcePath = resolve(process.cwd(), 'supabase/functions/telegram-payments-webhook/index.ts');
  const rawSource = readFileSync(sourcePath, 'utf-8');
  const withoutImport = rawSource.replace(
    /^import\s+\{\s*createClient\s*\}\s+from\s+'[^']+';\s*$/m,
    ''
  );
  const { code } = transformSync(withoutImport, { loader: 'ts', target: 'es2022' });

  const envMap: Record<string, string> = options.env ?? {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
    TELEGRAM_BOT_TOKEN: '12345:TEST_TOKEN',
    TELEGRAM_WEBHOOK_SECRET: 'test-webhook-secret',
  };

  const fetchCalls: FetchCall[] = [];
  const rpcCalls: RpcCall[] = [];
  const fromCalls: string[] = [];
  const consoleErrors: unknown[][] = [];

  let capturedHandler: ((req: Request) => Promise<Response>) | null = null;

  const mockAdminClient = {
    from: (table: string) => {
      fromCalls.push(table);
      return {
        select: () => ({
          eq: (_col: string, _val: unknown) => ({
            maybeSingle: async () => {
              if (table === 'app_settings') {
                return { data: { enabled: options.paymentsEnabled ?? false }, error: null };
              }
              if (table === 'star_orders') {
                return { data: options.order ?? null, error: null };
              }
              return { data: null, error: null };
            },
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: options.inventoryOwned ? { owned: true } : null,
                  error: null,
                }),
              }),
            }),
          }),
        }),
        update: () => ({
          eq: () => ({
            in: async () => ({ data: null, error: null }),
          }),
        }),
      };
    },
    rpc: async (name: string, args: Record<string, unknown>) => {
      rpcCalls.push({ name, args: JSON.parse(JSON.stringify(args)) as Record<string, unknown> });
      if (options.deliverError) {
        return { data: null, error: options.deliverError };
      }
      return { data: options.deliverResult ?? { ok: true, status: 'delivered' }, error: null };
    },
  };

  const context = vm.createContext({
    Request,
    Response,
    Headers,
    URL,
    Date,
    Number,
    JSON,
    console: {
      ...console,
      error: (...args: unknown[]) => {
        consoleErrors.push(args);
      },
    },
    createClient: () => mockAdminClient,
    fetch: async (url: string, init?: { body?: string }) => {
      const body = init?.body ? (JSON.parse(init.body) as Record<string, unknown>) : {};
      fetchCalls.push({ url, body });
      if (options.fetchResponder) {
        return await options.fetchResponder(url, body);
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
    Deno: {
      env: {
        get: (key: string) => envMap[key],
      },
      serve: (handler: (req: Request) => Promise<Response>) => {
        capturedHandler = handler;
      },
    },
  });

  vm.runInContext(code, context, { filename: sourcePath });
  assert.ok(capturedHandler, 'Expected Deno.serve handler to be registered');

  const sendUpdate = async (
    payload: unknown,
    secret = 'test-webhook-secret',
    method = 'POST'
  ) => {
    const req = new Request('https://example.supabase.co/functions/v1/telegram-payments-webhook', {
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-telegram-bot-api-secret-token': secret,
      },
      body: method === 'POST' ? JSON.stringify(payload) : undefined,
    });
    return await capturedHandler!(req);
  };

  return { sendUpdate, fetchCalls, rpcCalls, fromCalls, consoleErrors };
}

test('webhook /terms replies in private chat with exact text and two side-by-side URL buttons even when payments are OFF', async () => {
  const { sendUpdate, fetchCalls, fromCalls } = loadWebhookHandler({ paymentsEnabled: false });
  const res = await sendUpdate({
    message: {
      chat: { id: 1001, type: 'private' },
      from: { id: 1001 },
      text: '/terms',
    },
  });

  assert.equal(res.status, 200);
  assert.equal(fromCalls.length, 0);
  assert.equal(fetchCalls.length, 1);
  assert.equal(fetchCalls[0].url, 'https://api.telegram.org/bot12345:TEST_TOKEN/sendMessage');
  assert.deepEqual(fetchCalls[0].body, {
    chat_id: 1001,
    text: 'DailyLex Terms of Use and Privacy Policy. Please read them before buying anything with Telegram Stars.',
    reply_markup: {
      inline_keyboard: [
        [
          {
            text: 'Terms of Use',
            url: 'https://sharma3579.github.io/Daily-Lex/terms.html',
          },
          {
            text: 'Privacy Policy',
            url: 'https://sharma3579.github.io/Daily-Lex/privacy.html',
          },
        ],
      ],
    },
  });
});

test('webhook /paysupport replies in private chat with exact text, disclaimer, and Contact support button even when payments are OFF', async () => {
  const { sendUpdate, fetchCalls, fromCalls } = loadWebhookHandler({ paymentsEnabled: false });
  const res = await sendUpdate({
    message: {
      chat: { id: 2002, type: 'private' },
      from: { id: 2002 },
      text: '/paysupport',
    },
  });

  assert.equal(res.status, 200);
  assert.equal(fromCalls.length, 0);
  assert.equal(fetchCalls.length, 1);
  assert.equal(fetchCalls[0].url, 'https://api.telegram.org/bot12345:TEST_TOKEN/sendMessage');
  assert.deepEqual(fetchCalls[0].body, {
    chat_id: 2002,
    text:
      'Having a problem with a payment? Open our support bot and send your Telegram name, what you bought, and the time of payment. We will check it and help you.\n\n' +
      'Telegram support cannot help with purchases made inside bots.',
    reply_markup: {
      inline_keyboard: [
        [
          {
            text: 'Contact support',
            url: 'https://t.me/DailyLexFeedbackbot',
          },
        ],
      ],
    },
  });
});

test('webhook accepts @DailyLex_bot suffix (case-insensitive) and ignores other bot suffixes', async () => {
  const { sendUpdate, fetchCalls } = loadWebhookHandler({ paymentsEnabled: false });

  await sendUpdate({
    message: { chat: { id: 1, type: 'private' }, text: '/terms@DailyLex_bot' },
  });
  await sendUpdate({
    message: { chat: { id: 2, type: 'private' }, text: '/PAYSUPPORT@dailylex_bot extra' },
  });
  await sendUpdate({
    message: { chat: { id: 3, type: 'private' }, text: '/terms@OtherBot' },
  });
  await sendUpdate({
    message: { chat: { id: 4, type: 'private' }, text: '/paysupport@OtherBot' },
  });
  await sendUpdate({
    message: { chat: { id: 5, type: 'private' }, text: '/terms@' },
  });
  await sendUpdate({
    message: { chat: { id: 6, type: 'private' }, text: '/terms@DailyLex_bot@extra' },
  });

  assert.equal(fetchCalls.length, 2);
  assert.equal(fetchCalls[0].body.chat_id, 1);
  assert.equal(fetchCalls[1].body.chat_id, 2);
});

test('webhook /start and /start@DailyLex_bot send welcome photo with plain-text caption and buttons in private chat', async () => {
  const { sendUpdate, fetchCalls, fromCalls } = loadWebhookHandler({ paymentsEnabled: false });

  const expectedCaption =
    'Welcome to DailyLex! 🟩🟨⬛ One 5-letter word. Six tries. Everyone gets the same puzzle every day. Guess it, build your streak and climb the leaderboard. Tap Play to start!';
  const expectedMarkup = {
    inline_keyboard: [
      [{ text: 'Play DailyLex', url: 'https://t.me/DailyLex_bot/dailylex' }],
      [
        { text: 'Daily Lex Official', url: 'https://t.me/dailylexofficial' },
        { text: 'Daily Lex Answer', url: 'https://t.me/dailylexanswer' },
      ],
    ],
  };

  const res1 = await sendUpdate({
    message: { chat: { id: 3001, type: 'private' }, from: { id: 3001 }, text: '/start' },
  });
  const res2 = await sendUpdate({
    message: {
      chat: { id: 3002, type: 'private' },
      from: { id: 3002 },
      text: '/START@DailyLex_bot ref_123',
    },
  });

  assert.equal(res1.status, 200);
  assert.equal(res2.status, 200);
  assert.equal(fromCalls.length, 0);
  assert.equal(fetchCalls.length, 2);

  for (const [idx, expectedChatId] of [
    [0, 3001],
    [1, 3002],
  ] as const) {
    assert.equal(
      fetchCalls[idx].url,
      'https://api.telegram.org/bot12345:TEST_TOKEN/sendPhoto'
    );
    assert.deepEqual(fetchCalls[idx].body, {
      chat_id: expectedChatId,
      photo: 'https://sharma3579.github.io/Daily-Lex/welcome.jpg',
      caption: expectedCaption,
      reply_markup: expectedMarkup,
    });
    assert.equal('parse_mode' in fetchCalls[idx].body, false);
  }
});

test('webhook /start falls back to sendMessage and logs error when sendPhoto fails', async () => {
  const expectedCaption =
    'Welcome to DailyLex! 🟩🟨⬛ One 5-letter word. Six tries. Everyone gets the same puzzle every day. Guess it, build your streak and climb the leaderboard. Tap Play to start!';
  const expectedMarkup = {
    inline_keyboard: [
      [{ text: 'Play DailyLex', url: 'https://t.me/DailyLex_bot/dailylex' }],
      [
        { text: 'Daily Lex Official', url: 'https://t.me/dailylexofficial' },
        { text: 'Daily Lex Answer', url: 'https://t.me/dailylexanswer' },
      ],
    ],
  };

  // Case 1: Telegram API returns { ok: false, description: ... } with HTTP 400
  const apiFail = loadWebhookHandler({
    paymentsEnabled: false,
    fetchResponder: (url) => {
      if (url.endsWith('/sendPhoto')) {
        return new Response(
          JSON.stringify({ ok: false, description: 'Bad Request: failed to get HTTP URL content' }),
          { status: 400 }
        );
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
  });
  const res1 = await apiFail.sendUpdate({
    message: { chat: { id: 4001, type: 'private' }, text: '/start' },
  });
  assert.equal(res1.status, 200);
  assert.equal(apiFail.fetchCalls.length, 2);
  assert.ok(apiFail.fetchCalls[0].url.endsWith('/sendPhoto'));
  assert.ok(apiFail.fetchCalls[1].url.endsWith('/sendMessage'));
  assert.deepEqual(apiFail.fetchCalls[1].body, {
    chat_id: 4001,
    text: expectedCaption,
    reply_markup: expectedMarkup,
  });
  assert.equal(apiFail.consoleErrors.length, 1);

  // Case 2: fetch throws a network error on sendPhoto
  const netFail = loadWebhookHandler({
    paymentsEnabled: false,
    fetchResponder: (url) => {
      if (url.endsWith('/sendPhoto')) {
        throw new Error('network timeout');
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
  });
  const res2 = await netFail.sendUpdate({
    message: { chat: { id: 4002, type: 'private' }, text: '/start@DailyLex_bot' },
  });
  assert.equal(res2.status, 200);
  assert.equal(netFail.fetchCalls.length, 2);
  assert.ok(netFail.fetchCalls[0].url.endsWith('/sendPhoto'));
  assert.ok(netFail.fetchCalls[1].url.endsWith('/sendMessage'));
  assert.deepEqual(netFail.fetchCalls[1].body, {
    chat_id: 4002,
    text: expectedCaption,
    reply_markup: expectedMarkup,
  });
  assert.equal(netFail.consoleErrors.length, 1);
});

test('webhook ignores group, supergroup, channel, other-bot /start, and unknown messages quietly', async () => {
  const { sendUpdate, fetchCalls } = loadWebhookHandler({ paymentsEnabled: true });

  const ignoredMessages = [
    { chat: { id: -1001, type: 'group' }, text: '/terms' },
    { chat: { id: -1002, type: 'supergroup' }, text: '/paysupport@DailyLex_bot' },
    { chat: { id: -1003, type: 'channel' }, text: '/terms' },
    { chat: { id: -1004, type: 'group' }, text: '/start' },
    { chat: { id: 1004 }, text: '/terms' },
    { chat: { id: 1005, type: 'private' }, text: '/start@OtherBot' },
    { chat: { id: 1006, type: 'private' }, text: '/unknown' },
    { chat: { id: 1007, type: 'private' }, text: 'hello there' },
  ];

  for (const message of ignoredMessages) {
    const res = await sendUpdate({ message });
    assert.equal(res.status, 200);
  }

  assert.equal(fetchCalls.length, 0);
});

test('webhook keeps secret verification, pre_checkout_query, and successful_payment handling unchanged', async () => {
  // Secret check & method check
  const basic = loadWebhookHandler();
  assert.equal((await basic.sendUpdate({}, 'wrong-secret')).status, 403);
  assert.equal((await basic.sendUpdate({}, 'test-webhook-secret', 'GET')).status, 405);

  const misconfigured = loadWebhookHandler({ env: {} });
  assert.equal((await misconfigured.sendUpdate({})).status, 500);

  // pre_checkout_query rejected when PAYMENTS_ENABLED is OFF
  const orderId = '00000000-0000-4000-8000-000000000001';
  const disabled = loadWebhookHandler({ paymentsEnabled: false });
  const rejRes = await disabled.sendUpdate({
    pre_checkout_query: {
      id: 'pcq_1',
      from: { id: 1001 },
      currency: 'XTR',
      total_amount: 25,
      invoice_payload: orderId,
    },
  });
  assert.equal(rejRes.status, 200);
  assert.equal(disabled.fetchCalls[0].url, 'https://api.telegram.org/bot12345:TEST_TOKEN/answerPreCheckoutQuery');
  assert.equal(disabled.fetchCalls[0].body.ok, false);

  // pre_checkout_query approved when PAYMENTS_ENABLED is ON and order is valid
  const enabled = loadWebhookHandler({
    paymentsEnabled: true,
    order: {
      id: orderId,
      player: 1001,
      item_id: 'coins_500',
      item_type: 'coin_pack',
      stars_amount: 25,
      status: 'created',
      expires_at: new Date(Date.now() + 60_000).toISOString(),
    },
  });
  const okRes = await enabled.sendUpdate({
    pre_checkout_query: {
      id: 'pcq_2',
      from: { id: 1001 },
      currency: 'XTR',
      total_amount: 25,
      invoice_payload: orderId,
    },
  });
  assert.equal(okRes.status, 200);
  assert.equal(enabled.fetchCalls[0].url, 'https://api.telegram.org/bot12345:TEST_TOKEN/answerPreCheckoutQuery');
  assert.equal(enabled.fetchCalls[0].body.ok, true);

  // successful_payment calls deliver_star_order RPC with exact fields
  const payRes = await enabled.sendUpdate({
    message: {
      chat: { id: 1001, type: 'private' },
      from: { id: 1001 },
      successful_payment: {
        currency: 'XTR',
        total_amount: 25,
        invoice_payload: orderId,
        telegram_payment_charge_id: 'tg_charge_123',
        provider_payment_charge_id: 'prov_456',
      },
    },
  });
  assert.equal(payRes.status, 200);
  assert.deepEqual(enabled.rpcCalls, [
    {
      name: 'deliver_star_order',
      args: {
        p_order_id: orderId,
        p_telegram_id: 1001,
        p_currency: 'XTR',
        p_total_amount: 25,
        p_telegram_payment_charge_id: 'tg_charge_123',
        p_provider_payment_charge_id: 'prov_456',
      },
    },
  ]);

  // Transient RPC error still returns 500 for Telegram retry
  const failing = loadWebhookHandler({ deliverError: { message: 'db timeout' } });
  const failRes = await failing.sendUpdate({
    message: {
      chat: { id: 1001, type: 'private' },
      from: { id: 1001 },
      successful_payment: {
        currency: 'XTR',
        total_amount: 25,
        invoice_payload: orderId,
        telegram_payment_charge_id: 'tg_charge_999',
      },
    },
  });
  assert.equal(failRes.status, 500);
});
