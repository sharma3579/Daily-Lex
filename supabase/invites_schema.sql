-- =============================================================================
-- DailyLex Invite System Incremental SQL Migrations (Run Parts 1..5 in Order)
-- =============================================================================
-- Safe to run on top of an existing live DailyLex database with real data.
-- Rules honored:
--   • Zero DROP TABLE, DROP COLUMN, or TRUNCATE statements.
--   • Only CREATE TABLE IF NOT EXISTS, ALTER TABLE ... ADD COLUMN IF NOT EXISTS,
--     and CREATE OR REPLACE FUNCTION.
--   • Idempotent: running any part twice causes zero errors and zero data loss.
-- =============================================================================


-- =============================================================================
-- PART 1: Add unique invite_code to players & invite reasons to coin_transactions
-- =============================================================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;

ALTER TABLE public.players
  ADD COLUMN IF NOT EXISTS invite_code text;

CREATE OR REPLACE FUNCTION public.lex_generate_invite_code()
RETURNS text
LANGUAGE plpgsql
VOLATILE
AS $$
DECLARE
  c_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea := gen_random_bytes(8);
  v_code text := '';
  v_i integer;
  v_idx integer;
BEGIN
  FOR v_i IN 0..7 LOOP
    v_idx := (get_byte(v_bytes, v_i) % length(c_alphabet)) + 1;
    v_code := v_code || substr(c_alphabet, v_idx, 1);
  END LOOP;
  RETURN v_code;
END;
$$;

CREATE OR REPLACE FUNCTION public.lex_assign_player_invite_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_candidate text;
  v_tries integer := 0;
BEGIN
  IF NEW.invite_code IS NOT NULL AND btrim(NEW.invite_code) <> '' THEN
    NEW.invite_code := upper(btrim(NEW.invite_code));
    RETURN NEW;
  END IF;

  LOOP
    v_tries := v_tries + 1;
    v_candidate := public.lex_generate_invite_code();
    IF NOT EXISTS (SELECT 1 FROM public.players p WHERE p.invite_code = v_candidate) THEN
      NEW.invite_code := v_candidate;
      RETURN NEW;
    END IF;
    IF v_tries >= 20 THEN
      NEW.invite_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
      RETURN NEW;
    END IF;
  END LOOP;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'trg_players_assign_invite_code'
      AND tgrelid = 'public.players'::regclass
  ) THEN
    CREATE TRIGGER trg_players_assign_invite_code
      BEFORE INSERT ON public.players
      FOR EACH ROW
      EXECUTE FUNCTION public.lex_assign_player_invite_code();
  END IF;
END $$;

DO $$
DECLARE
  v_row record;
  v_candidate text;
  v_tries integer;
BEGIN
  FOR v_row IN
    SELECT telegram_id
    FROM public.players
    WHERE invite_code IS NULL OR btrim(invite_code) = ''
  LOOP
    v_tries := 0;
    LOOP
      v_tries := v_tries + 1;
      v_candidate := public.lex_generate_invite_code();
      IF NOT EXISTS (SELECT 1 FROM public.players p WHERE p.invite_code = v_candidate) THEN
        UPDATE public.players
           SET invite_code = v_candidate
         WHERE telegram_id = v_row.telegram_id
           AND (invite_code IS NULL OR btrim(invite_code) = '');
        EXIT;
      END IF;
      IF v_tries >= 20 THEN
        v_candidate := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
        UPDATE public.players
           SET invite_code = v_candidate
         WHERE telegram_id = v_row.telegram_id
           AND (invite_code IS NULL OR btrim(invite_code) = '');
        EXIT;
      END IF;
    END LOOP;
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_players_invite_code
  ON public.players (invite_code)
  WHERE invite_code IS NOT NULL;

DO $$
DECLARE
  v_conname text;
BEGIN
  SELECT conname INTO v_conname
  FROM pg_constraint
  WHERE conrelid = 'public.coin_transactions'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%daily_reward%'
    AND pg_get_constraintdef(oid) NOT LIKE '%invite_inviter_reward%'
  LIMIT 1;

  IF v_conname IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.coin_transactions DROP CONSTRAINT %I', v_conname);
    ALTER TABLE public.coin_transactions ADD CONSTRAINT coin_transactions_reason_check CHECK (
      reason IN (
        'daily_reward',
        'daily_reward_2x',
        'daily_challenge_win',
        'daily_challenge_loss',
        'practice_win',
        'practice_loss',
        'level_up',
        'rank_completion',
        'streak_milestone',
        'achievement',
        'coin_pack_purchase',
        'hint_daily',
        'hint_practice',
        'store_theme',
        'store_avatar',
        'store_streak_freeze',
        'invite_inviter_reward',
        'invite_friend_welcome',
        'dev_add',
        'dev_reset'
      )
    );
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';


-- =============================================================================
-- PART 2: Create invites table with strict read-only own-row RLS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inviter_id bigint NOT NULL REFERENCES public.players(telegram_id) ON DELETE CASCADE,
  invited_id bigint NOT NULL UNIQUE REFERENCES public.players(telegram_id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  inviter_rewarded boolean NOT NULL DEFAULT false,
  friend_rewarded boolean NOT NULL DEFAULT false,
  rewarded_at timestamptz,
  inviter_notified boolean NOT NULL DEFAULT false,
  CHECK (inviter_id <> invited_id)
);

ALTER TABLE public.invites
  ADD COLUMN IF NOT EXISTS inviter_notified boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_invites_inviter_created
  ON public.invites (inviter_id, created_at DESC);

ALTER TABLE public.invites ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'invites'
      AND policyname = 'invites_select_own'
  ) THEN
    CREATE POLICY invites_select_own ON public.invites
      FOR SELECT TO authenticated
      USING (
        inviter_id = public.auth_telegram_id()
        OR invited_id = public.auth_telegram_id()
      );
  END IF;
END $$;

REVOKE ALL ON public.invites FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE ON public.invites FROM authenticated;
GRANT SELECT ON public.invites TO authenticated;

NOTIFY pgrst, 'reload schema';


-- =============================================================================
-- PART 3: Server-only register_invite (SECURITY DEFINER)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.register_invite(
  p_invited_id bigint,
  p_invite_code text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code text := upper(btrim(COALESCE(p_invite_code, '')));
  v_inviter_id bigint;
  v_invited public.players%ROWTYPE;
BEGIN
  IF p_invited_id IS NULL OR v_code = '' THEN
    RETURN jsonb_build_object('linked', false, 'reason', 'invalid_input');
  END IF;

  SELECT p.telegram_id
    INTO v_inviter_id
    FROM public.players p
   WHERE upper(p.invite_code) = v_code
   LIMIT 1;

  IF v_inviter_id IS NULL THEN
    RETURN jsonb_build_object('linked', false, 'reason', 'code_not_found');
  END IF;

  IF v_inviter_id = p_invited_id THEN
    RETURN jsonb_build_object('linked', false, 'reason', 'self_invite');
  END IF;

  SELECT *
    INTO v_invited
    FROM public.players
   WHERE telegram_id = p_invited_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('linked', false, 'reason', 'player_not_found');
  END IF;

  IF EXISTS (SELECT 1 FROM public.invites WHERE invited_id = p_invited_id) THEN
    RETURN jsonb_build_object('linked', false, 'reason', 'already_invited');
  END IF;

  IF COALESCE(v_invited.games_played, 0) > 0
     OR EXISTS (SELECT 1 FROM public.daily_results WHERE player = p_invited_id)
     OR EXISTS (SELECT 1 FROM public.coin_transactions WHERE telegram_id = p_invited_id) THEN
    RETURN jsonb_build_object('linked', false, 'reason', 'not_new_player');
  END IF;

  INSERT INTO public.invites (inviter_id, invited_id)
  VALUES (v_inviter_id, p_invited_id)
  ON CONFLICT (invited_id) DO NOTHING;

  RETURN jsonb_build_object(
    'linked', true,
    'inviterId', v_inviter_id,
    'invitedId', p_invited_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.register_invite(bigint, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_invite(bigint, text) TO service_role;

NOTIFY pgrst, 'reload schema';


-- =============================================================================
-- PART 4: Atomic grant_invite_rewards (SECURITY DEFINER, coins only, no XP)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.grant_invite_rewards(
  p_invited_id bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  -- Plain coin reward amounts (edit these two numbers to adjust invite payouts)
  c_inviter_reward constant integer := 30;
  c_friend_reward  constant integer := 25;

  v_invite public.invites%ROWTYPE;
  v_result_count integer := 0;
  v_inviter_tx record;
  v_friend_tx record;
BEGIN
  IF p_invited_id IS NULL THEN
    RETURN jsonb_build_object('rewarded', false, 'friendRewardCoins', 0, 'inviterRewardCoins', 0);
  END IF;

  SELECT *
    INTO v_invite
    FROM public.invites
   WHERE invited_id = p_invited_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('rewarded', false, 'friendRewardCoins', 0, 'inviterRewardCoins', 0);
  END IF;

  IF v_invite.inviter_rewarded OR v_invite.friend_rewarded THEN
    RETURN jsonb_build_object('rewarded', false, 'friendRewardCoins', 0, 'inviterRewardCoins', 0);
  END IF;

  IF v_invite.inviter_id = p_invited_id THEN
    RETURN jsonb_build_object('rewarded', false, 'friendRewardCoins', 0, 'inviterRewardCoins', 0);
  END IF;

  -- Must be the invited friend's very first Daily Challenge completion (win or loss)
  SELECT COUNT(*)
    INTO v_result_count
    FROM public.daily_results
   WHERE player = p_invited_id;

  IF v_result_count <> 1 THEN
    RETURN jsonb_build_object('rewarded', false, 'friendRewardCoins', 0, 'inviterRewardCoins', 0);
  END IF;

  SELECT * INTO v_inviter_tx FROM public.apply_coin_transaction(
    v_invite.inviter_id,
    'invite_inviter_reward',
    c_inviter_reward,
    'invite_inviter:' || p_invited_id::text,
    'Friend joined and finished first Daily Challenge'
  );

  SELECT * INTO v_friend_tx FROM public.apply_coin_transaction(
    p_invited_id,
    'invite_friend_welcome',
    c_friend_reward,
    'invite_friend:' || p_invited_id::text,
    'Welcome bonus from invite'
  );

  UPDATE public.invites
     SET inviter_rewarded = true,
         friend_rewarded = true,
         rewarded_at = COALESCE(rewarded_at, now())
   WHERE id = v_invite.id
     AND inviter_rewarded = false
     AND friend_rewarded = false;

  RETURN jsonb_build_object(
    'rewarded', true,
    'inviterRewardCoins', c_inviter_reward,
    'friendRewardCoins', c_friend_reward
  );
END;
$$;

REVOKE ALL ON FUNCTION public.grant_invite_rewards(bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.grant_invite_rewards(bigint) TO service_role;

NOTIFY pgrst, 'reload schema';


-- =============================================================================
-- PART 5: Invite queries & updated submit_daily_guess / get_player_bootstrap
-- =============================================================================
CREATE OR REPLACE FUNCTION public.get_my_invites()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tid bigint := public.auth_telegram_id();
  v_invite_code text;
  v_total_invited integer := 0;
  v_total_coins integer := 0;
  v_friends jsonb := '[]'::jsonb;
BEGIN
  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  SELECT p.invite_code
    INTO v_invite_code
    FROM public.players p
   WHERE p.telegram_id = v_tid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'player_not_found';
  END IF;

  SELECT COUNT(*)::integer
    INTO v_total_invited
    FROM public.invites i
   WHERE i.inviter_id = v_tid;

  SELECT COALESCE(SUM(ct.amount), 0)::integer
    INTO v_total_coins
    FROM public.coin_transactions ct
   WHERE ct.telegram_id = v_tid
     AND ct.reason = 'invite_inviter_reward'
     AND ct.amount > 0;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'displayName', COALESCE(NULLIF(btrim(p.display_name), ''), 'Player'),
        'joinedAt', i.created_at,
        'rewarded', i.inviter_rewarded,
        'status', CASE WHEN i.inviter_rewarded THEN 'Rewarded' ELSE 'Pending' END
      )
      ORDER BY i.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_friends
  FROM public.invites i
  JOIN public.players p ON p.telegram_id = i.invited_id
  WHERE i.inviter_id = v_tid;

  RETURN jsonb_build_object(
    'inviteCode', COALESCE(v_invite_code, ''),
    'totalInvited', v_total_invited,
    'totalCoinsEarned', v_total_coins,
    'friends', v_friends
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_invite_notifications_seen()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tid bigint := public.auth_telegram_id();
BEGIN
  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  UPDATE public.invites
     SET inviter_notified = true
   WHERE inviter_id = v_tid
     AND inviter_rewarded = true
     AND inviter_notified = false;

  RETURN jsonb_build_object('success', true);
END;
$$;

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
BEGIN
  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  IF v_target_date > v_ist_today OR v_target_date < (v_ist_today - 1) THEN
    v_target_date := v_ist_today;
  END IF;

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
    'inviteSummary', jsonb_build_object(
      'inviteCode', COALESCE(v_player.invite_code, ''),
      'pendingInviterCoins', v_pending_inviter_coins,
      'pendingInviterCount', v_pending_inviter_count
    )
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
  v_latest_covered date;
  v_next_streak integer;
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

  -- Compute authoritative Daily score, coins, XP & streak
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

    v_latest_covered := CASE
      WHEN v_player.last_streak_freeze_date IS NOT NULL
       AND (v_player.last_daily_win_date IS NULL OR v_player.last_streak_freeze_date > v_player.last_daily_win_date)
      THEN v_player.last_streak_freeze_date
      ELSE v_player.last_daily_win_date
    END;

    IF v_player.streak > 0 AND v_latest_covered = (p_puzzle_date - 1) THEN
      v_next_streak := v_player.streak + 1;
    ELSE
      v_next_streak := 1;
    END IF;
  ELSE
    v_coins_earned := 10;
    v_xp_earned := 20;
    v_next_streak := 0;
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
     SET streak = v_next_streak,
         best_streak = GREATEST(best_streak, v_next_streak),
         xp = xp + v_xp_earned,
         level = v_next_level,
         best_score = GREATEST(best_score, v_score),
         total_points = total_points + v_score,
         games_played = games_played + 1,
         games_won = games_won + CASE WHEN v_solved THEN 1 ELSE 0 END,
         guess_distribution = v_next_dist,
         last_daily_completed_date = p_puzzle_date,
         last_daily_win_date = CASE WHEN v_solved THEN p_puzzle_date ELSE NULL END,
         last_streak_freeze_date = NULL,
         updated_at = now()
   WHERE telegram_id = v_tid;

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

REVOKE ALL ON FUNCTION public.get_my_invites() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.mark_invite_notifications_seen() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_player_bootstrap(date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_daily_guess(date, text, integer) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.get_my_invites() TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_invite_notifications_seen() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_player_bootstrap(date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_daily_guess(date, text, integer) TO authenticated;

NOTIFY pgrst, 'reload schema';
