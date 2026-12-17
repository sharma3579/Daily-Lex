import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';
import { initWasm, Resvg } from 'https://esm.sh/@resvg/resvg-wasm@2.6.2';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const PLAY_LINK_URL = 'https://t.me/DailyLex_bot/dailylex';

const RESVG_WASM_URLS = [
  'https://esm.sh/@resvg/resvg-wasm@2.6.2/index_bg.wasm',
  'https://cdn.jsdelivr.net/npm/@resvg/resvg-wasm@2.6.2/index_bg.wasm',
];

const FONT_URLS = [
  'https://cdn.jsdelivr.net/gh/JetBrains/JetBrainsMono@v2.304/fonts/ttf/JetBrainsMono-Bold.ttf',
  'https://raw.githubusercontent.com/JetBrains/JetBrainsMono/v2.304/fonts/ttf/JetBrainsMono-Bold.ttf',
];

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

let wasmInitPromise: Promise<void> | null = null;
let fontLoadPromise: Promise<Uint8Array> | null = null;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function timingSafeEqualText(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function extractCronSecretHeader(req: Request): string {
  return req.headers.get('x-cron-secret')?.trim() ?? '';
}

async function fetchWithFallback(urls: readonly string[], label: string): Promise<ArrayBuffer> {
  let lastError = 'fetch_failed';
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        return await res.arrayBuffer();
      }
      lastError = `${label}_http_${res.status}`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : `${label}_network_error`;
    }
  }
  throw new Error(`Failed to load ${label}: ${lastError}`);
}

async function ensureResvgInitialized(): Promise<void> {
  if (!wasmInitPromise) {
    wasmInitPromise = (async () => {
      const wasmBuffer = await fetchWithFallback(RESVG_WASM_URLS, 'resvg_wasm');
      await initWasm(wasmBuffer);
    })().catch((err) => {
      wasmInitPromise = null;
      throw err;
    });
  }
  await wasmInitPromise;
}

async function getBundledFontBytes(): Promise<Uint8Array> {
  if (!fontLoadPromise) {
    fontLoadPromise = (async () => {
      const fontBuffer = await fetchWithFallback(FONT_URLS, 'jetbrains_mono_bold');
      return new Uint8Array(fontBuffer);
    })().catch((err) => {
      fontLoadPromise = null;
      throw err;
    });
  }
  return await fontLoadPromise;
}

function getIstTodayAndYesterday(now: Date = new Date()): {
  todayDateKey: string;
  yesterdayDateKey: string;
} {
  const istShifted = new Date(now.getTime() + IST_OFFSET_MS);
  const year = istShifted.getUTCFullYear();
  const month = istShifted.getUTCMonth();
  const day = istShifted.getUTCDate();

  const formatYmd = (d: Date): string => {
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dayStr = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${dayStr}`;
  };

  const todayUtc = new Date(Date.UTC(year, month, day));
  const yesterdayUtc = new Date(Date.UTC(year, month, day - 1));

  return {
    todayDateKey: formatYmd(todayUtc),
    yesterdayDateKey: formatYmd(yesterdayUtc),
  };
}

function formatIstDisplayDate(dateKey: string): string {
  const [yStr, mStr, dStr] = dateKey.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const day = Number(dStr);
  const monthName = MONTH_NAMES[monthIdx] ?? 'Jan';
  return `${monthName} ${day}, ${year}`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildAnswerCardSvg(
  answerWord: string,
  puzzleNumber: number,
  formattedDate: string
): string {
  const letters = answerWord.split('');

  // Subtle 5x6 Midnight ghost board tiles behind the main showcase card
  const ghostCells: string[] = [];
  const gSize = 110;
  const gGap = 16;
  const gOriginX = (1080 - (5 * gSize + 4 * gGap)) / 2;
  const gOriginY = 175;
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 5; c++) {
      const x = gOriginX + c * (gSize + gGap);
      const y = gOriginY + r * (gSize + gGap);
      ghostCells.push(
        `<rect x="${x}" y="${y}" width="${gSize}" height="${gSize}" rx="18" fill="none" stroke="#FFFFFF" stroke-opacity="0.045" stroke-width="2" />`
      );
    }
  }

  // Five main green answer tiles centered horizontally
  const tileSize = 152;
  const tileGap = 18;
  const rowWidth = 5 * tileSize + 4 * tileGap; // 832px
  const startX = (1080 - rowWidth) / 2; // 124px
  const tileY = 478;

  const tilesSvg = letters
    .map((letter, idx) => {
      const x = startX + idx * (tileSize + tileGap);
      const centerX = x + tileSize / 2;
      const centerY = tileY + tileSize / 2 + 29;
      return `
        <g>
          <rect x="${x}" y="${tileY + 6}" width="${tileSize}" height="${tileSize}" rx="24" fill="#064E3B" fill-opacity="0.65" />
          <rect x="${x}" y="${tileY}" width="${tileSize}" height="${tileSize}" rx="24" fill="url(#tileGrad)" stroke="#4EDEA3" stroke-width="3" />
          <text
            x="${centerX}"
            y="${centerY}"
            text-anchor="middle"
            fill="#FFFFFF"
            font-family="JetBrains Mono"
            font-size="86"
          >${escapeXml(letter)}</text>
        </g>
      `;
    })
    .join('');

  const safeHeader = escapeXml(`PUZZLE #${puzzleNumber}  |  ${formattedDate}`);

  return `
<svg width="1080" height="1080" viewBox="0 0 1080 1080" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1080" y2="1080" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#091128" />
      <stop offset="55%" stop-color="#0E1733" />
      <stop offset="100%" stop-color="#070D1F" />
    </linearGradient>
    <radialGradient id="emeraldGlow" cx="50%" cy="50%" r="48%">
      <stop offset="0%" stop-color="#10B981" stop-opacity="0.22" />
      <stop offset="100%" stop-color="#10B981" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="tileGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#16C78B" />
      <stop offset="100%" stop-color="#0D9668" />
    </linearGradient>
  </defs>

  <rect width="1080" height="1080" fill="url(#bgGrad)" />
  <circle cx="540" cy="540" r="460" fill="url(#emeraldGlow)" />
  ${ghostCells.join('\n  ')}

  <!-- Main Midnight Card Container -->
  <rect x="72" y="92" width="936" height="896" rx="38" fill="#131C35" fill-opacity="0.92" stroke="#283558" stroke-width="3" />

  <!-- Top Brand -->
  <text
    x="540"
    y="204"
    text-anchor="middle"
    fill="#EEF0FF"
    font-family="JetBrains Mono"
    font-size="58"
    letter-spacing="10"
  >DAILYLEX</text>
  <rect x="468" y="226" width="144" height="5" rx="2.5" fill="#4EDEA3" />

  <text
    x="540"
    y="292"
    text-anchor="middle"
    fill="#94A3B8"
    font-family="JetBrains Mono"
    font-size="24"
    letter-spacing="5"
  >YESTERDAY&apos;S ANSWER</text>

  <!-- Puzzle Number + IST Date Badge -->
  <rect x="210" y="344" width="660" height="68" rx="34" fill="#1D2847" stroke="#33436E" stroke-width="2" />
  <text
    x="540"
    y="387"
    text-anchor="middle"
    fill="#FDE68A"
    font-family="JetBrains Mono"
    font-size="27"
  >${safeHeader}</text>

  <!-- Five Green Answer Tiles -->
  ${tilesSvg}

  <!-- Divider -->
  <line x1="164" y1="736" x2="916" y2="736" stroke="#263354" stroke-width="2" />

  <!-- Footer CTA -->
  <text
    x="540"
    y="872"
    text-anchor="middle"
    fill="#CBD5E1"
    font-family="JetBrains Mono"
    font-size="30"
  >Can you guess today&apos;s word?</text>
</svg>`.trim();
}

async function renderAnswerCardPng(
  answerWord: string,
  puzzleNumber: number,
  formattedDate: string
): Promise<Uint8Array> {
  await ensureResvgInitialized();
  const fontBytes = await getBundledFontBytes();
  const svg = buildAnswerCardSvg(answerWord, puzzleNumber, formattedDate);

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 1080 },
    font: {
      fontBuffers: [fontBytes],
      defaultFontFamily: 'JetBrains Mono',
      sansSerifFamily: 'JetBrains Mono',
      monospaceFamily: 'JetBrains Mono',
    },
  });

  let rendered: ReturnType<Resvg['render']> | null = null;
  try {
    rendered = resvg.render();
    return rendered.asPng();
  } finally {
    rendered?.free();
    resvg.free();
  }
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim() ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? '';
  const telegramBotToken = Deno.env.get('TELEGRAM_BOT_TOKEN')?.trim() ?? '';
  const telegramChannelId = Deno.env.get('TELEGRAM_CHANNEL_ID')?.trim() ?? '';
  const cronSecret = Deno.env.get('CRON_SECRET')?.trim() ?? '';

  if (!supabaseUrl || !serviceRoleKey || !telegramBotToken || !telegramChannelId || !cronSecret) {
    console.error('[post-daily-answer] Missing required server environment secrets');
    return jsonResponse({ error: 'Server environment incomplete' }, 500);
  }

  const callerCronSecret = extractCronSecretHeader(req);
  if (!timingSafeEqualText(callerCronSecret, cronSecret)) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const { todayDateKey, yesterdayDateKey } = getIstTodayAndYesterday();
  const body = (await req.json().catch(() => ({}))) as { puzzleDate?: unknown };
  const requestedDate =
    typeof body?.puzzleDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.puzzleDate.trim())
      ? body.puzzleDate.trim()
      : yesterdayDateKey;

  // Guardrail: never allow posting today's live puzzle or future dates
  if (requestedDate >= todayDateKey) {
    console.info('[post-daily-answer] Refused non-past target date:', requestedDate);
    return jsonResponse(
      { ok: false, error: 'Only completed past IST dates may be posted', targetDate: requestedDate },
      400
    );
  }

  // 1. Read previous day's puzzle & answer on the server via service_role
  const { data: puzzleRow, error: puzzleErr } = await adminClient
    .from('daily_puzzles')
    .select('puzzle_date, puzzle_number, answer_word')
    .eq('puzzle_date', requestedDate)
    .maybeSingle();

  if (puzzleErr) {
    console.error('[post-daily-answer] Failed reading daily_puzzles:', puzzleErr.message);
    return jsonResponse({ error: 'Could not query daily_puzzles' }, 500);
  }

  const answerWord =
    typeof puzzleRow?.answer_word === 'string'
      ? puzzleRow.answer_word.trim().toUpperCase()
      : '';
  const puzzleNumber = Number(puzzleRow?.puzzle_number ?? 0);

  if (!puzzleRow || !/^[A-Z]{5}$/.test(answerWord) || !Number.isInteger(puzzleNumber) || puzzleNumber < 1) {
    console.info('[post-daily-answer] No puzzle/answer found for date:', requestedDate);
    return jsonResponse({
      ok: true,
      skipped: true,
      reason: 'no_puzzle_for_date',
      puzzleDate: requestedDate,
    });
  }

  // 2. Atomically claim this date to prevent double posting
  const { data: claimData, error: claimErr } = await adminClient.rpc('claim_daily_answer_post', {
    p_puzzle_date: requestedDate,
    p_puzzle_number: puzzleNumber,
  });

  if (claimErr) {
    console.error('[post-daily-answer] Claim RPC failed:', claimErr.message);
    return jsonResponse({ error: 'Could not claim puzzle post lock' }, 500);
  }

  const claimResult = (claimData ?? {}) as { claimed?: boolean; reason?: string };
  if (!claimResult.claimed) {
    console.info(
      '[post-daily-answer] Skipping post for',
      requestedDate,
      'reason:',
      claimResult.reason ?? 'already_posted'
    );
    return jsonResponse({
      ok: true,
      skipped: true,
      reason: claimResult.reason ?? 'already_posted',
      puzzleDate: requestedDate,
    });
  }

  // 3. Generate PNG in memory and send directly to Telegram channel
  const formattedDate = formatIstDisplayDate(requestedDate);
  try {
    const pngBytes = await renderAnswerCardPng(answerWord, puzzleNumber, formattedDate);
    const caption = `Play today's puzzle\n${PLAY_LINK_URL}`;

    const formData = new FormData();
    formData.append('chat_id', telegramChannelId);
    formData.append(
      'photo',
      new Blob([pngBytes], { type: 'image/png' }),
      `dailylex-${puzzleNumber}-${requestedDate}.png`
    );
    formData.append('caption', caption);

    const tgRes = await fetch(`https://api.telegram.org/bot${telegramBotToken}/sendPhoto`, {
      method: 'POST',
      body: formData,
    });
    const tgJson = (await tgRes.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
      result?: { message_id?: number };
    };

    if (!tgRes.ok || !tgJson.ok) {
      const errDetail = tgJson.description || `Telegram HTTP ${tgRes.status}`;
      throw new Error(errDetail);
    }

    const messageId =
      typeof tgJson.result?.message_id === 'number' ? tgJson.result.message_id : null;

    const { error: markPostedErr } = await adminClient.rpc('mark_daily_answer_posted', {
      p_puzzle_date: requestedDate,
      p_telegram_message_id: messageId,
    });
    if (markPostedErr) {
      console.error(
        '[post-daily-answer] Telegram posted but failed to mark_daily_answer_posted:',
        markPostedErr.message
      );
    }

    console.info(
      '[post-daily-answer] Posted answer card for',
      requestedDate,
      'puzzle #' + puzzleNumber,
      'bytes:',
      pngBytes.byteLength
    );

    return jsonResponse({
      ok: true,
      posted: true,
      puzzleDate: requestedDate,
      puzzleNumber,
      telegramMessageId: messageId,
      imageBytes: pngBytes.byteLength,
    });
  } catch (err) {
    const rawError = err instanceof Error ? err.message : 'Unknown error';
    const safeError = rawError.replace(/bot\d+:[A-Za-z0-9_-]+/gi, 'bot[REDACTED]');
    console.error('[post-daily-answer] Delivery failed for', requestedDate, '-', safeError);

    await adminClient.rpc('mark_daily_answer_failed', {
      p_puzzle_date: requestedDate,
      p_error: safeError,
    });

    return jsonResponse(
      {
        ok: false,
        error: safeError,
        puzzleDate: requestedDate,
        retryable: true,
      },
      502
    );
  }
});
