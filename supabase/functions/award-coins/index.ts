import {
  CORS_HEADERS,
  jsonResponse,
  mapAuthErrorStatus,
  verifyEdgeTelegramAndUser,
} from '../_shared/edgeContext.ts';

type AwardActionBody =
  | {
      type: 'claim_daily_reward';
      initData?: string | null;
      dateKey?: string;
      doubled?: boolean;
      idempotencyKey?: string | null;
    }
  | {
      type: 'record_practice_action';
      initData?: string | null;
      action?: 'hint_coins' | 'practice_finish';
      won?: boolean;
      idempotencyKey?: string | null;
      guessesUsed?: number;
    }
  | {
      type: 'claim_progression_rewards';
      initData?: string | null;
      achievementIds?: string[];
      levels?: number[];
      milestones?: number[];
    };

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const body = (await req.json().catch(() => ({}))) as AwardActionBody;
    const { userClient } = await verifyEdgeTelegramAndUser(req, body?.initData);

    if (body.type === 'claim_daily_reward') {
      const dateKey = typeof body.dateKey === 'string' ? body.dateKey.trim() : '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
        return jsonResponse({ error: 'Invalid puzzle date format' }, 400);
      }

      const { data, error } = await userClient.rpc('claim_daily_reward', {
        p_puzzle_date: dateKey,
        p_doubled: Boolean(body.doubled),
        p_idempotency_key: body.idempotencyKey ?? null,
      });

      if (error) {
        return jsonResponse({ error: error.message || 'Could not claim daily reward' }, 400);
      }
      return jsonResponse(data);
    }

    if (body.type === 'record_practice_action') {
      const action = body.action === 'hint_coins' ? 'hint_coins' : 'practice_finish';
      const guessesUsed = Math.max(1, Math.min(6, Math.floor(Number(body.guessesUsed ?? 4))));
      const { data, error } = await userClient.rpc('record_practice_action', {
        p_action: action,
        p_won: Boolean(body.won),
        p_idempotency_key: body.idempotencyKey ?? null,
        p_guesses_used: guessesUsed,
      });

      if (error) {
        return jsonResponse({ error: error.message || 'Could not save practice progress' }, 400);
      }
      return jsonResponse(data);
    }

    if (body.type === 'claim_progression_rewards') {
      const achievementIds = Array.isArray(body.achievementIds)
        ? body.achievementIds.filter((x): x is string => typeof x === 'string')
        : [];
      const levels = Array.isArray(body.levels)
        ? body.levels.filter((x): x is number => Number.isInteger(x))
        : [];
      const milestones = Array.isArray(body.milestones)
        ? body.milestones.filter((x): x is number => Number.isInteger(x))
        : [];

      const { data, error } = await userClient.rpc('claim_progression_rewards', {
        p_achievement_ids: achievementIds,
        p_levels: levels,
        p_milestones: milestones,
      });

      if (error) {
        return jsonResponse({ error: error.message || 'Could not sync progression rewards' }, 400);
      }
      return jsonResponse(data);
    }

    return jsonResponse({ error: 'Unsupported coin award action' }, 400);
  } catch (err) {
    const status = mapAuthErrorStatus(err);
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Coin award verification failed' },
      status
    );
  }
});
