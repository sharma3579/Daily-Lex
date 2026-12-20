-- =============================================================================
-- DailyLex Migration: Unlimited Practice Mode with Server-Enforced IST Reward Cap
-- =============================================================================
-- Safety guarantees:
--   * Uses ONLY CREATE OR REPLACE FUNCTION, REVOKE/GRANT, and NOTIFY pgrst.
--   * Zero DROP TABLE, zero DROP COLUMN, zero DROP FUNCTION, zero TRUNCATE.
--   * Existing player rows and coin_transactions history stay untouched.
--   * Edge Function `award-coins` already forwards the RPC JSON directly,
--     so NO Edge Function redeploy is required.
--
-- Cap configuration:
--   * Edit ONLY `c_daily_reward_cap constant integer := 30;` below to change
--     the daily rewarded Practice game limit.
--   * Resets every day at India midnight (IST / Asia/Kolkata), matching Daily Challenge.
--   * From game 31 onward, Practice stays 100% playable and returns 0 coins / 0 XP
--     with `rewarded: false` and `capReached: true` (never throws an error).
--   * The 5-second rapid-finish gap only skips rewards (non-blocking, no error).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- PART 1: Replace public.record_practice_action with IST cap & non-blocking 5s gap
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_practice_action(
  p_action text,
  p_won boolean DEFAULT false,
  p_idempotency_key text DEFAULT NULL,
  p_guesses_used integer DEFAULT 4
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  -- Single source of truth for daily rewarded Practice games per player (IST day).
  c_daily_reward_cap constant integer := 30;

  v_tid bigint := public.auth_telegram_id();
  v_player public.players%ROWTYPE;
  v_guesses integer := LEAST(6, GREATEST(1, COALESCE(p_guesses_used, 4)));
  v_coins_delta integer := 0;
  v_xp_delta integer := 0;
  v_prev_level integer;
  v_next_level integer;
  v_prog record;
  v_key text;
  v_tx record;
  v_ist_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_ist_day_start timestamptz := ((now() AT TIME ZONE 'Asia/Kolkata')::date::timestamp AT TIME ZONE 'Asia/Kolkata');
  v_last_practice_at timestamptz;
  v_daily_practice_count integer := 0;
  v_new_practice_count integer := 0;
BEGIN
  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'player_not_found';
  END IF;

  IF p_action = 'hint_coins' THEN
    v_coins_delta := -75;
    v_key := COALESCE(NULLIF(BTRIM(p_idempotency_key), ''), 'hint_practice:' || gen_random_uuid()::text);
    SELECT * INTO v_tx FROM public.apply_coin_transaction(
      v_tid,
      'hint_practice',
      -75,
      v_key,
      'Practice Mode hint'
    );
    SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid;
    RETURN jsonb_build_object(
      'coinsDelta', v_coins_delta,
      'xpDelta', 0,
      'levelUpCoinsAwarded', 0,
      'newlyReachedLevel', NULL,
      'newlyCompletedRanks', '[]'::jsonb,
      'rankCoinsAwarded', 0,
      'rankXpAwarded', 0,
      'player', to_jsonb(v_player)
    );
  ELSIF p_action = 'practice_finish' THEN
    v_key := COALESCE(NULLIF(BTRIM(p_idempotency_key), ''), 'practice_finish:' || gen_random_uuid()::text);

    -- Count today's rewarded Practice games per player strictly by India midnight (IST).
    SELECT MAX(created_at), COUNT(*)::integer
      INTO v_last_practice_at, v_daily_practice_count
      FROM public.coin_transactions
     WHERE telegram_id = v_tid
       AND reason IN ('practice_win', 'practice_loss')
       AND created_at >= v_ist_day_start;

    v_daily_practice_count := COALESCE(v_daily_practice_count, 0);

    -- Daily reward cap reached: never block or error, return 0 coins & 0 XP.
    IF v_daily_practice_count >= c_daily_reward_cap THEN
      RETURN jsonb_build_object(
        'rewarded', false,
        'capReached', true,
        'rateLimited', false,
        'rewardsRemainingToday', 0,
        'dailyCap', c_daily_reward_cap,
        'coinsDelta', 0,
        'xpDelta', 0,
        'levelUpCoinsAwarded', 0,
        'newlyReachedLevel', NULL,
        'newlyCompletedRanks', '[]'::jsonb,
        'rankCoinsAwarded', 0,
        'rankXpAwarded', 0,
        'player', to_jsonb(v_player)
      );
    END IF;

    -- Non-blocking 5-second reward cooldown: skips reward only, never blocks play.
    IF v_last_practice_at IS NOT NULL AND (now() - v_last_practice_at) < interval '5 seconds' THEN
      RETURN jsonb_build_object(
        'rewarded', false,
        'capReached', false,
        'rateLimited', true,
        'rewardsRemainingToday', GREATEST(0, c_daily_reward_cap - v_daily_practice_count),
        'dailyCap', c_daily_reward_cap,
        'coinsDelta', 0,
        'xpDelta', 0,
        'levelUpCoinsAwarded', 0,
        'newlyReachedLevel', NULL,
        'newlyCompletedRanks', '[]'::jsonb,
        'rankCoinsAwarded', 0,
        'rankXpAwarded', 0,
        'player', to_jsonb(v_player)
      );
    END IF;

    IF COALESCE(p_won, false) THEN
      v_coins_delta := CASE v_guesses
        WHEN 1 THEN 40
        WHEN 2 THEN 34
        WHEN 3 THEN 28
        WHEN 4 THEN 22
        WHEN 5 THEN 16
        ELSE 10
      END;
      v_xp_delta := CASE v_guesses
        WHEN 1 THEN 30
        WHEN 2 THEN 26
        WHEN 3 THEN 22
        WHEN 4 THEN 18
        WHEN 5 THEN 14
        ELSE 10
      END;
    ELSE
      v_coins_delta := 5;
      v_xp_delta := 5;
    END IF;

    SELECT * INTO v_tx FROM public.apply_coin_transaction(
      v_tid,
      CASE WHEN COALESCE(p_won, false) THEN 'practice_win' ELSE 'practice_loss' END,
      v_coins_delta,
      v_key,
      CASE WHEN COALESCE(p_won, false) THEN 'Practice puzzle solved' ELSE 'Practice puzzle finished' END
    );

    -- Idempotent duplicate protection: never award twice for the same idempotency key.
    IF NOT v_tx.applied THEN
      SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid;
      RETURN jsonb_build_object(
        'rewarded', false,
        'capReached', (v_daily_practice_count >= c_daily_reward_cap),
        'rateLimited', false,
        'rewardsRemainingToday', GREATEST(0, c_daily_reward_cap - v_daily_practice_count),
        'dailyCap', c_daily_reward_cap,
        'coinsDelta', 0,
        'xpDelta', 0,
        'levelUpCoinsAwarded', 0,
        'newlyReachedLevel', NULL,
        'newlyCompletedRanks', '[]'::jsonb,
        'rankCoinsAwarded', 0,
        'rankXpAwarded', 0,
        'player', to_jsonb(v_player)
      );
    END IF;

    v_new_practice_count := v_daily_practice_count + 1;

    v_prev_level := LEAST(100, GREATEST(v_player.level, public.lex_level_from_xp(v_player.xp)));
    IF v_prev_level >= 100 THEN
      v_xp_delta := 0;
    END IF;
    v_next_level := LEAST(100, GREATEST(v_prev_level, public.lex_level_from_xp(v_player.xp + v_xp_delta)));

    UPDATE public.players
       SET xp = xp + v_xp_delta,
           level = v_next_level,
           updated_at = now()
     WHERE telegram_id = v_tid
    RETURNING * INTO v_player;

    SELECT * INTO v_prog FROM public.lex_resolve_progression(v_tid, v_prev_level, v_next_level);
    SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid;

    RETURN jsonb_build_object(
      'rewarded', true,
      'capReached', (v_new_practice_count >= c_daily_reward_cap),
      'rateLimited', false,
      'rewardsRemainingToday', GREATEST(0, c_daily_reward_cap - v_new_practice_count),
      'dailyCap', c_daily_reward_cap,
      'coinsDelta', v_coins_delta,
      'xpDelta', v_xp_delta + COALESCE(v_prog.rank_xp, 0),
      'levelUpCoinsAwarded', COALESCE(v_prog.level_coins, 0),
      'newlyReachedLevel', v_prog.newly_reached_level,
      'newlyCompletedRanks', COALESCE(v_prog.completed_ranks, '[]'::jsonb),
      'rankCoinsAwarded', COALESCE(v_prog.rank_coins, 0),
      'rankXpAwarded', COALESCE(v_prog.rank_xp, 0),
      'player', to_jsonb(v_player)
    );
  ELSE
    RAISE EXCEPTION 'not_found';
  END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- PART 2: Preserve permissions and refresh PostgREST schema cache
-- -----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.record_practice_action(text, boolean, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_practice_action(text, boolean, text, integer) TO authenticated;

NOTIFY pgrst, 'reload schema';
