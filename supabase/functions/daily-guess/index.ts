import {
  CORS_HEADERS,
  jsonResponse,
  mapAuthErrorStatus,
  verifyEdgeTelegramAndUser,
} from '../_shared/edgeContext.ts';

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
    });
  } catch (err) {
    const status = mapAuthErrorStatus(err);
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Daily guess verification failed' },
      status
    );
  }
});
