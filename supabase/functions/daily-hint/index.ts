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
      elapsedSeconds?: number;
    };

    const { userClient } = await verifyEdgeTelegramAndUser(req, body?.initData);

    const dateKey = typeof body.dateKey === 'string' ? body.dateKey.trim() : '';
    const elapsedSeconds = Math.max(0, Math.min(86_400, Math.floor(Number(body.elapsedSeconds ?? 0))));

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      return jsonResponse({ error: 'Invalid puzzle date format' }, 400);
    }

    const { data, error } = await userClient.rpc('use_daily_hint', {
      p_puzzle_date: dateKey,
      p_elapsed_seconds: elapsedSeconds,
    });

    if (error) {
      return jsonResponse({ error: error.message || 'Could not reveal daily hint' }, 400);
    }

    return jsonResponse(data);
  } catch (err) {
    const status = mapAuthErrorStatus(err);
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Daily hint verification failed' },
      status
    );
  }
});
