-- =============================================================================
-- DailyLex Activity-Based Streak Schema & Server Reconciliation (Supabase)
-- =============================================================================
-- Safe to run on an existing live DailyLex database with real player data.
-- Run Parts 1..4 in order in the Supabase SQL Editor.
-- Part 5 contains optional rollback-wrapped verification queries (no data kept).
--
-- Rules enforced on the server (Asia/Kolkata, midnight to midnight):
--   1. A day counts once toward the streak when the player EITHER claims the
--      Daily Reward OR finishes the Daily Challenge (win OR loss).
--   2. Losing the Daily Challenge no longer resets the streak to 0.
--   3. Exactly 1 missed IST day with >= 1 Streak Freeze automatically consumes 1
--      freeze and preserves the streak. 1 missed day with 0 freezes, or 2+
--      consecutive missed days (regardless of freezes owned), resets streak = 0.
--   4. Missed-day reconciliation runs atomically inside get_player_bootstrap,
--      claim_daily_reward, and submit_daily_guess with FOR UPDATE row locks.
--   5. Zero DROP TABLE, zero TRUNCATE, zero DELETE of player rows.
-- =============================================================================


-- =============================================================================
-- PART 1: Add last_streak_activity_date column to public.players
-- =============================================================================
ALTER TABLE public.players
  ADD COLUMN IF NOT EXISTS last_streak_activity_date date;


-- =============================================================================
-- PART 2: Internal server-only streak helpers (locked + IST calendar)
-- Revoked from PUBLIC, anon, and authenticated so clients cannot call directly.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.lex_reconcile_player_streak(
  p_telegram_id bigint,
  p_today date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ist_today date := COALESCE(p_today, (now() AT TIME ZONE 'Asia/Kolkata')::date);
  v_player public.players%ROWTYPE;
  v_last_counted date;
  v_latest_covered date;
  v_day_diff integer;
  v_missed_days integer;
  v_next_freezes integer;
  v_prev_streak integer;
  v_show_popup boolean;
BEGIN
  IF p_telegram_id IS NULL THEN
    RETURN jsonb_build_object('type', 'none');
  END IF;

  SELECT * INTO v_player
    FROM public.players
   WHERE telegram_id = p_telegram_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('type', 'none');
  END IF;

  v_last_counted := COALESCE(v_player.last_streak_activity_date, v_player.last_daily_win_date);

  IF v_player.streak <= 0 OR v_last_counted IS NULL THEN
    IF v_player.streak <> 0 OR v_player.last_streak_freeze_date IS NOT NULL THEN
      UPDATE public.players
         SET streak = 0,
             last_streak_freeze_date = NULL,
             updated_at = now()
       WHERE telegram_id = p_telegram_id;
    END IF;
    RETURN jsonb_build_object('type', 'none');
  END IF;

  v_latest_covered := CASE
    WHEN v_player.last_streak_freeze_date IS NOT NULL
     AND v_player.last_streak_freeze_date > v_last_counted
    THEN v_player.last_streak_freeze_date
    ELSE v_last_counted
  END;

  v_day_diff := (v_ist_today - v_latest_covered);
  IF v_day_diff <= 1 THEN
    RETURN jsonb_build_object('type', 'none');
  END IF;

  v_missed_days := v_day_diff - 1;
  v_show_popup := (v_player.last_streak_notification_date IS DISTINCT FROM v_ist_today);

  -- Exactly 1 missed day + at least 1 Streak Freeze: consume 1 freeze automatically
  IF v_missed_days = 1 AND v_player.streak_freezes >= 1 THEN
    v_next_freezes := v_player.streak_freezes - 1;

    UPDATE public.players
       SET streak_freezes = v_next_freezes,
           last_streak_freeze_date = (v_ist_today - 1),
           last_streak_notification_date = v_ist_today,
           updated_at = now()
     WHERE telegram_id = p_telegram_id;

    IF v_show_popup THEN
      RETURN jsonb_build_object(
        'type', 'freeze_used',
        'streakKept', v_player.streak,
        'freezesLeft', v_next_freezes
      );
    END IF;

    RETURN jsonb_build_object('type', 'none');
  END IF;

  -- Missed 1 day with 0 freezes OR missed 2+ consecutive days (no freezes consumed)
  v_prev_streak := v_player.streak;

  UPDATE public.players
     SET streak = 0,
         last_streak_freeze_date = NULL,
         last_streak_notification_date = v_ist_today,
         updated_at = now()
   WHERE telegram_id = p_telegram_id;

  IF v_show_popup THEN
    RETURN jsonb_build_object(
      'type', 'streak_lost',
      'previousStreak', v_prev_streak
    );
  END IF;

  RETURN jsonb_build_object('type', 'none');
END;
$$;

CREATE OR REPLACE FUNCTION public.lex_record_streak_activity(
  p_telegram_id bigint,
  p_activity_date date DEFAULT NULL
)
RETURNS public.players
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_date date := COALESCE(p_activity_date, (now() AT TIME ZONE 'Asia/Kolkata')::date);
  v_player public.players%ROWTYPE;
  v_last_counted date;
  v_latest_covered date;
  v_next_streak integer;
BEGIN
  IF p_telegram_id IS NULL THEN
    RAISE EXCEPTION 'player_not_found';
  END IF;

  -- First apply any missed-day freeze or reset atomically under FOR UPDATE lock
  PERFORM public.lex_reconcile_player_streak(p_telegram_id, v_target_date);

  SELECT * INTO v_player
    FROM public.players
   WHERE telegram_id = p_telegram_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'player_not_found';
  END IF;

  v_last_counted := COALESCE(v_player.last_streak_activity_date, v_player.last_daily_win_date);

  -- Idempotency: a calendar day can be counted at most once
  IF v_last_counted IS NOT NULL AND v_last_counted >= v_target_date THEN
    IF v_player.last_streak_activity_date IS DISTINCT FROM v_last_counted THEN
      UPDATE public.players
         SET last_streak_activity_date = v_last_counted,
             updated_at = now()
       WHERE telegram_id = p_telegram_id
      RETURNING * INTO v_player;
    END IF;
    RETURN v_player;
  END IF;

  v_latest_covered := CASE
    WHEN v_player.last_streak_freeze_date IS NOT NULL
     AND (v_last_counted IS NULL OR v_player.last_streak_freeze_date > v_last_counted)
    THEN v_player.last_streak_freeze_date
    ELSE v_last_counted
  END;

  IF v_player.streak > 0 AND v_latest_covered = (v_target_date - 1) THEN
    v_next_streak := v_player.streak + 1;
  ELSE
    v_next_streak := 1;
  END IF;

  UPDATE public.players
     SET streak = v_next_streak,
         best_streak = GREATEST(best_streak, v_next_streak),
         last_streak_activity_date = v_target_date,
         last_streak_freeze_date = CASE
           WHEN last_streak_freeze_date IS NOT NULL AND last_streak_freeze_date > v_target_date
           THEN last_streak_freeze_date
           ELSE NULL
         END,
         updated_at = now()
   WHERE telegram_id = p_telegram_id
  RETURNING * INTO v_player;

  RETURN v_player;
END;
$$;

REVOKE ALL ON FUNCTION public.lex_reconcile_player_streak(bigint, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lex_record_streak_activity(bigint, date) FROM PUBLIC, anon, authenticated;


-- =============================================================================
-- PART 3: Safe one-time backfill for existing players (no data deleted)
-- Preserves active streaks, credits today's Daily Reward / Daily Challenge
-- activity if already done today (IST), and restores any streak wiped by a
-- Daily Challenge loss earlier today using public.daily_results.
-- =============================================================================
DO $$
DECLARE
  v_ist_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_rec record;
  v_prior_streak integer;
  v_check_date date;
  v_has_win boolean;
BEGIN
  FOR v_rec IN
    SELECT *
      FROM public.players
     WHERE last_streak_activity_date IS NULL
     FOR UPDATE
  LOOP
    -- Case 1: Already won today's Daily Challenge -> today already incremented streak
    IF v_rec.last_daily_win_date = v_ist_today THEN
      UPDATE public.players
         SET last_streak_activity_date = v_ist_today,
             updated_at = now()
       WHERE telegram_id = v_rec.telegram_id;

    -- Case 2: Lost today's Daily Challenge before this migration (old rule wiped streak to 0)
    ELSIF v_rec.last_daily_completed_date = v_ist_today
      AND v_rec.last_daily_win_date IS NULL
      AND v_rec.streak = 0 THEN
      v_prior_streak := 0;
      v_check_date := v_ist_today - 1;
      LOOP
        SELECT EXISTS(
          SELECT 1
            FROM public.daily_results dr
           WHERE dr.player = v_rec.telegram_id
             AND dr.puzzle_date = v_check_date
             AND dr.solved = true
        ) INTO v_has_win;
        EXIT WHEN NOT v_has_win;
        v_prior_streak := v_prior_streak + 1;
        v_check_date := v_check_date - 1;
      END LOOP;

      IF v_prior_streak > 0 THEN
        UPDATE public.players
           SET streak = v_prior_streak,
               last_streak_activity_date = (v_ist_today - 1)
         WHERE telegram_id = v_rec.telegram_id;
      END IF;

      PERFORM public.lex_record_streak_activity(v_rec.telegram_id, v_ist_today);

    -- Case 3: Preserve prior active win date, and count today if Daily Reward or Daily Challenge was done today
    ELSE
      IF v_rec.last_daily_win_date IS NOT NULL THEN
        UPDATE public.players
           SET last_streak_activity_date = v_rec.last_daily_win_date
         WHERE telegram_id = v_rec.telegram_id;
      END IF;

      IF v_rec.last_daily_reward_date = v_ist_today
         OR v_rec.last_daily_completed_date = v_ist_today THEN
        PERFORM public.lex_record_streak_activity(v_rec.telegram_id, v_ist_today);
      END IF;
    END IF;
  END LOOP;
END $$;


-- =============================================================================
-- PART 4: Update get_player_bootstrap, claim_daily_reward, submit_daily_guess
-- =============================================================================
CREATE OR REPLACE FUNCTION public.get_player_bootstrap(p_puzzle_date date)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tid bigint := public.auth_telegram_id();
  v_ist_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_target_date date := COALESCE(p_puzzle_date, v_ist_today);
  v_player public.players%ROWTYPE;
  v_puzzle record;
  v_result public.daily_results%ROWTYPE;
  v_attempt public.daily_attempts%ROWTYPE;
  v_inventory jsonb;
  v_history jsonb;
  v_txs jsonb;
  v_solved_word text := NULL;
  v_pending_inviter_count integer := 0;
  v_pending_inviter_coins integer := 0;
  v_streak_event jsonb := jsonb_build_object('type', 'none');
BEGIN
  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  IF v_target_date > v_ist_today OR v_target_date < (v_ist_today - 1) THEN
    v_target_date := v_ist_today;
  END IF;

  -- Server-authoritative missed-day check for today's IST date
  v_streak_event := public.lex_reconcile_player_streak(v_tid, v_ist_today);

  SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'player_not_found';
  END IF;

  SELECT * INTO v_puzzle FROM public.lex_get_or_create_daily_puzzle(v_target_date);

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'item_type', i.item_type,
    'item_id', i.item_id,
    'quantity', i.quantity,
    'owned', i.owned
  )), '[]'::jsonb)
  INTO v_inventory
  FROM public.inventory i
  WHERE i.telegram_id = v_tid;

  -- Strictly exclude answer_word from history
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'puzzleNumber', r.puzzle_number,
    'dateKey', r.puzzle_date,
    'guessesUsed', r.guesses_used,
    'won', r.solved,
    'elapsedSeconds', r.time_taken_seconds,
    'score', r.score,
    'hintsUsed', r.hints_used,
    'coinsEarned', r.coins_earned
  ) ORDER BY r.puzzle_date DESC), '[]'::jsonb)
  INTO v_history
  FROM (
    SELECT * FROM public.daily_results
    WHERE player = v_tid
    ORDER BY puzzle_date DESC
    LIMIT 30
  ) r;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', t.id::text,
    'reason', t.reason,
    'amount', t.amount,
    'balanceBefore', t.balance_before,
    'balanceAfter', t.balance_after,
    'idempotencyKey', t.idempotency_key,
    'note', t.note,
    'createdAt', t.created_at
  ) ORDER BY t.created_at DESC), '[]'::jsonb)
  INTO v_txs
  FROM (
    SELECT * FROM public.coin_transactions
    WHERE telegram_id = v_tid
    ORDER BY created_at DESC
    LIMIT 50
  ) t;

  -- Unnotified invite rewards earned by this player as inviter
  SELECT
    COUNT(*)::integer,
    COALESCE(SUM(COALESCE(ct.amount, 30)), 0)::integer
  INTO v_pending_inviter_count, v_pending_inviter_coins
  FROM public.invites inv
  LEFT JOIN public.coin_transactions ct
    ON ct.telegram_id = v_tid
   AND ct.idempotency_key = 'invite_inviter:' || inv.invited_id::text
  WHERE inv.inviter_id = v_tid
    AND inv.inviter_rewarded = true
    AND inv.inviter_notified = false;

  SELECT * INTO v_result
  FROM public.daily_results
  WHERE player = v_tid AND puzzle_date = v_target_date;

  IF FOUND THEN
    IF v_result.solved THEN
      v_solved_word := v_puzzle.answer_word;
    END IF;
    RETURN jsonb_build_object(
      'player', to_jsonb(v_player),
      'inventory', v_inventory,
      'history', v_history,
      'puzzleNumber', v_puzzle.puzzle_number,
      'dailyResult', to_jsonb(v_result),
      'dailyAttempt', NULL,
      'solvedAnswerWord', v_solved_word,
      'coinTransactions', v_txs,
      'streakEvent', v_streak_event,
      'inviteSummary', jsonb_build_object(
        'inviteCode', COALESCE(v_player.invite_code, ''),
        'pendingInviterCoins', v_pending_inviter_coins,
        'pendingInviterCount', v_pending_inviter_count
      )
    );
  END IF;

  SELECT * INTO v_attempt
  FROM public.daily_attempts
  WHERE player = v_tid AND puzzle_date = v_target_date;

  RETURN jsonb_build_object(
    'player', to_jsonb(v_player),
    'inventory', v_inventory,
    'history', v_history,
    'puzzleNumber', v_puzzle.puzzle_number,
    'dailyResult', NULL,
    'dailyAttempt', CASE WHEN FOUND THEN to_jsonb(v_attempt) ELSE NULL END,
    'solvedAnswerWord', NULL,
    'coinTransactions', v_txs,
    'streakEvent', v_streak_event,
    'inviteSummary', jsonb_build_object(
      'inviteCode', COALESCE(v_player.invite_code, ''),
      'pendingInviterCoins', v_pending_inviter_coins,
      'pendingInviterCount', v_pending_inviter_count
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_daily_reward(
  p_puzzle_date date,
  p_doubled boolean DEFAULT false,
  p_idempotency_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tid bigint := public.auth_telegram_id();
  v_ist_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_player public.players%ROWTYPE;
  v_base_coins integer := 30;
  v_awarded integer;
  v_reason text;
  v_key text;
  v_tx record;
BEGIN
  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  IF p_puzzle_date IS NULL OR p_puzzle_date > v_ist_today OR p_puzzle_date < (v_ist_today - 1) THEN
    RAISE EXCEPTION 'invalid_puzzle_date';
  END IF;

  SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'player_not_found';
  END IF;

  IF v_player.last_daily_reward_date IS NOT NULL AND v_player.last_daily_reward_date >= p_puzzle_date THEN
    PERFORM public.lex_reconcile_player_streak(v_tid, v_ist_today);
    SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid;
    RETURN jsonb_build_object(
      'claimed', false,
      'coinsAwarded', 0,
      'coins', v_player.coins,
      'lastDailyRewardDate', v_player.last_daily_reward_date,
      'player', to_jsonb(v_player)
    );
  END IF;

  v_awarded := CASE WHEN COALESCE(p_doubled, false) THEN v_base_coins * 2 ELSE v_base_coins END;
  v_reason := CASE WHEN COALESCE(p_doubled, false) THEN 'daily_reward_2x' ELSE 'daily_reward' END;
  v_key := 'daily_reward:' || p_puzzle_date::text;

  SELECT * INTO v_tx FROM public.apply_coin_transaction(
    v_tid,
    v_reason,
    v_awarded,
    v_key,
    'Today daily reward' || CASE WHEN COALESCE(p_doubled, false) THEN ' (2x ad)' ELSE '' END
  );

  UPDATE public.players
     SET last_daily_reward_date = p_puzzle_date,
         daily_reward_day = 1,
         updated_at = now()
   WHERE telegram_id = v_tid;

  -- Reconcile missed days if needed and count p_puzzle_date once toward streak
  SELECT * INTO v_player FROM public.lex_record_streak_activity(v_tid, p_puzzle_date);

  RETURN jsonb_build_object(
    'claimed', true,
    'coinsAwarded', CASE WHEN v_tx.applied THEN v_awarded ELSE 0 END,
    'coins', v_player.coins,
    'lastDailyRewardDate', v_player.last_daily_reward_date,
    'player', to_jsonb(v_player)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_daily_guess(
  p_puzzle_date date,
  p_guess text,
  p_elapsed_seconds integer DEFAULT 1
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tid bigint := public.auth_telegram_id();
  v_ist_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_guess text := upper(btrim(COALESCE(p_guess, '')));
  v_elapsed integer := GREATEST(1, LEAST(86400, COALESCE(p_elapsed_seconds, 1)));
  v_player public.players%ROWTYPE;
  v_puzzle record;
  v_attempt public.daily_attempts%ROWTYPE;
  v_existing_result public.daily_results%ROWTYPE;
  v_row_eval jsonb;
  v_next_guesses text[];
  v_next_evals jsonb;
  v_guess_count integer;
  v_solved boolean;
  v_finished boolean;
  v_score integer := 0;
  v_coins_earned integer := 0;
  v_xp_earned integer := 0;
  v_prev_level integer;
  v_next_level integer;
  v_next_dist jsonb;
  v_bucket_count integer;
  v_tx record;
  v_prog record;
  v_invite_res jsonb := '{}'::jsonb;
  v_invite_friend_coins integer := 0;
BEGIN
  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  IF p_puzzle_date IS NULL OR p_puzzle_date > v_ist_today OR p_puzzle_date < (v_ist_today - 1) THEN
    RAISE EXCEPTION 'invalid_puzzle_date';
  END IF;

  IF v_guess !~ '^[A-Z]{5}$' THEN
    RAISE EXCEPTION 'invalid_guess_format';
  END IF;

  SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'player_not_found';
  END IF;

  SELECT * INTO v_puzzle FROM public.lex_get_or_create_daily_puzzle(p_puzzle_date);

  -- Idempotent guard if already finished today
  SELECT * INTO v_existing_result
  FROM public.daily_results
  WHERE player = v_tid AND puzzle_date = p_puzzle_date;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'puzzleNumber', v_existing_result.puzzle_number,
      'rowEvaluation', COALESCE(v_existing_result.evaluations -> (jsonb_array_length(v_existing_result.evaluations) - 1), '[]'::jsonb),
      'guesses', v_existing_result.guesses,
      'evaluations', v_existing_result.evaluations,
      'solved', v_existing_result.solved,
      'finished', true,
      'answerWord', CASE WHEN v_existing_result.solved THEN v_puzzle.answer_word ELSE NULL END,
      'score', v_existing_result.score,
      'coinsEarned', v_existing_result.coins_earned,
      'xpEarned', v_existing_result.xp_earned,
      'inviteWelcomeBonusCoins', 0,
      'player', to_jsonb(v_player)
    );
  END IF;

  INSERT INTO public.daily_attempts (player, puzzle_date, elapsed_seconds)
  VALUES (v_tid, p_puzzle_date, v_elapsed)
  ON CONFLICT (player, puzzle_date) DO NOTHING;

  SELECT * INTO v_attempt
  FROM public.daily_attempts
  WHERE player = v_tid AND puzzle_date = p_puzzle_date
  FOR UPDATE;

  IF COALESCE(array_length(v_attempt.guesses, 1), 0) >= 6 THEN
    RAISE EXCEPTION 'already_completed';
  END IF;

  v_row_eval := public.lex_evaluate_guess(v_guess, v_puzzle.answer_word);
  v_next_guesses := array_append(COALESCE(v_attempt.guesses, '{}'), v_guess);
  v_next_evals := COALESCE(v_attempt.evaluations, '[]'::jsonb) || jsonb_build_array(v_row_eval);
  v_guess_count := array_length(v_next_guesses, 1);
  v_solved := (v_guess = v_puzzle.answer_word);
  v_finished := v_solved OR (v_guess_count >= 6);

  IF NOT v_finished THEN
    UPDATE public.daily_attempts
       SET guesses = v_next_guesses,
           evaluations = v_next_evals,
           elapsed_seconds = GREATEST(elapsed_seconds, v_elapsed),
           updated_at = now()
     WHERE player = v_tid AND puzzle_date = p_puzzle_date;

    RETURN jsonb_build_object(
      'puzzleNumber', v_puzzle.puzzle_number,
      'rowEvaluation', v_row_eval,
      'guesses', v_next_guesses,
      'evaluations', v_next_evals,
      'solved', false,
      'finished', false,
      'answerWord', NULL,
      'inviteWelcomeBonusCoins', 0,
      'player', to_jsonb(v_player)
    );
  END IF;

  -- Compute authoritative Daily score, coins & XP (unchanged formulas)
  v_score := public.lex_calculate_daily_points(v_solved, v_guess_count, v_attempt.hints_used, v_elapsed);

  IF v_solved THEN
    v_coins_earned := CASE v_guess_count
      WHEN 1 THEN 75
      WHEN 2 THEN 65
      WHEN 3 THEN 55
      WHEN 4 THEN 45
      WHEN 5 THEN 35
      ELSE 25
    END;
    v_xp_earned := CASE v_guess_count
      WHEN 1 THEN 60
      WHEN 2 THEN 55
      WHEN 3 THEN 50
      WHEN 4 THEN 45
      WHEN 5 THEN 40
      ELSE 35
    END;
  ELSE
    v_coins_earned := 10;
    v_xp_earned := 20;
  END IF;

  v_prev_level := LEAST(100, GREATEST(v_player.level, public.lex_level_from_xp(v_player.xp)));
  IF v_prev_level >= 100 THEN
    v_xp_earned := 0;
  END IF;
  v_next_level := LEAST(100, GREATEST(v_prev_level, public.lex_level_from_xp(v_player.xp + v_xp_earned)));

  v_next_dist := COALESCE(v_player.guess_distribution, '{"1":0,"2":0,"3":0,"4":0,"5":0,"6":0}'::jsonb);
  IF v_solved THEN
    v_bucket_count := COALESCE((v_next_dist ->> v_guess_count::text)::integer, 0) + 1;
    v_next_dist := jsonb_set(v_next_dist, ARRAY[v_guess_count::text], to_jsonb(v_bucket_count), true);
  END IF;

  UPDATE public.players
     SET xp = xp + v_xp_earned,
         level = v_next_level,
         best_score = GREATEST(best_score, v_score),
         total_points = total_points + v_score,
         games_played = games_played + 1,
         games_won = games_won + CASE WHEN v_solved THEN 1 ELSE 0 END,
         guess_distribution = v_next_dist,
         last_daily_completed_date = p_puzzle_date,
         last_daily_win_date = CASE WHEN v_solved THEN p_puzzle_date ELSE last_daily_win_date END,
         updated_at = now()
   WHERE telegram_id = v_tid;

  -- Reconcile missed days if needed and count p_puzzle_date once (win OR loss!)
  SELECT * INTO v_player FROM public.lex_record_streak_activity(v_tid, p_puzzle_date);

  SELECT * INTO v_tx FROM public.apply_coin_transaction(
    v_tid,
    CASE WHEN v_solved THEN 'daily_challenge_win' ELSE 'daily_challenge_loss' END,
    v_coins_earned,
    'daily_round:' || p_puzzle_date::text,
    CASE WHEN v_solved
      THEN 'Daily #' || v_puzzle.puzzle_number::text || ' solved in ' || v_guess_count::text
      ELSE 'Daily #' || v_puzzle.puzzle_number::text || ' consolation'
    END
  );

  SELECT * INTO v_prog FROM public.lex_resolve_progression(v_tid, v_prev_level, v_next_level);

  INSERT INTO public.daily_results (
    player,
    puzzle_date,
    puzzle_number,
    solved,
    guesses_used,
    hints_used,
    time_taken_seconds,
    score,
    xp_earned,
    coins_earned,
    guesses,
    evaluations
  )
  VALUES (
    v_tid,
    p_puzzle_date,
    v_puzzle.puzzle_number,
    v_solved,
    v_guess_count,
    v_attempt.hints_used,
    v_elapsed,
    v_score,
    v_xp_earned + COALESCE(v_prog.rank_xp, 0),
    v_coins_earned,
    v_next_guesses,
    v_next_evals
  )
  ON CONFLICT (player, puzzle_date) DO NOTHING;

  DELETE FROM public.daily_attempts
  WHERE player = v_tid AND puzzle_date = p_puzzle_date;

  -- Atomically grant two-way invite rewards if this was the friend's first Daily Challenge
  SELECT public.grant_invite_rewards(v_tid) INTO v_invite_res;
  v_invite_friend_coins := COALESCE((v_invite_res ->> 'friendRewardCoins')::integer, 0);

  SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid;

  RETURN jsonb_build_object(
    'puzzleNumber', v_puzzle.puzzle_number,
    'rowEvaluation', v_row_eval,
    'guesses', v_next_guesses,
    'evaluations', v_next_evals,
    'solved', v_solved,
    'finished', true,
    'answerWord', CASE WHEN v_solved THEN v_puzzle.answer_word ELSE NULL END,
    'score', v_score,
    'coinsEarned', v_coins_earned,
    'xpEarned', v_xp_earned + COALESCE(v_prog.rank_xp, 0),
    'levelUpCoinsAwarded', COALESCE(v_prog.level_coins, 0),
    'newlyReachedLevel', v_prog.newly_reached_level,
    'newlyCompletedRanks', COALESCE(v_prog.completed_ranks, '[]'::jsonb),
    'rankCoinsAwarded', COALESCE(v_prog.rank_coins, 0),
    'rankXpAwarded', COALESCE(v_prog.rank_xp, 0),
    'inviteWelcomeBonusCoins', v_invite_friend_coins,
    'player', to_jsonb(v_player)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_player_bootstrap(date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.claim_daily_reward(date, boolean, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_daily_guess(date, text, integer) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.get_player_bootstrap(date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_daily_reward(date, boolean, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_daily_guess(date, text, integer) TO authenticated;

NOTIFY pgrst, 'reload schema';


-- =============================================================================
-- PART 5 (Optional): Safe Rollback-Wrapped Verification & Permission Audit
-- Does NOT keep any test row or modify any real player data.
-- =============================================================================
/*
-- A. Check function permissions (internal helpers must NOT appear for anon/authenticated):
SELECT
  p.proname,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_exec,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_can_exec
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'lex_reconcile_player_streak',
    'lex_record_streak_activity',
    'get_player_bootstrap',
    'claim_daily_reward',
    'submit_daily_guess'
  )
ORDER BY p.proname;

-- B. Rollback-only simulation test for freeze, 2-day reset, and same-day idempotency:
BEGIN;
  INSERT INTO public.players (
    telegram_id, display_name, streak, best_streak, streak_freezes,
    last_daily_win_date, last_streak_activity_date
  ) VALUES (
    -999999001, 'SQL Streak Test', 6, 6, 1,
    DATE '2026-12-10', DATE '2026-12-10'
  );

  -- Missed 2026-12-11 (1 day): consumes freeze, keeps streak = 6
  SELECT public.lex_reconcile_player_streak(-999999001, DATE '2026-12-12') AS day_12_reconcile;
  -- Second call on same day returns none and does NOT double-use freeze
  SELECT public.lex_reconcile_player_streak(-999999001, DATE '2026-12-12') AS day_12_second_call;
  -- Activity on 2026-12-12 increments streak to 7 and best_streak to 7
  SELECT (public.lex_record_streak_activity(-999999001, DATE '2026-12-12')).streak AS after_first_activity;
  -- Second activity on 2026-12-12 leaves streak at 7
  SELECT (public.lex_record_streak_activity(-999999001, DATE '2026-12-12')).streak AS after_second_activity;
  -- Missed 2 days (13 and 14) -> resets streak to 0 even if freeze added
  UPDATE public.players SET streak_freezes = 3 WHERE telegram_id = -999999001;
  SELECT public.lex_reconcile_player_streak(-999999001, DATE '2026-12-15') AS after_two_missed_days;
ROLLBACK;
*/
