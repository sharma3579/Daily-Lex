-- =============================================================================
-- DailyLex Public Player UID Migration (Run Parts 1..6 in Order)
-- =============================================================================
-- Safety guarantees:
--   • Uses only ALTER TABLE ... ADD COLUMN IF NOT EXISTS,
--     CREATE OR REPLACE FUNCTION, CREATE UNIQUE INDEX IF NOT EXISTS,
--     and guarded CREATE TRIGGER / ADD CONSTRAINT / REVOKE / GRANT.
--   • ZERO DROP TABLE, DROP COLUMN, DELETE, or TRUNCATE statements.
--   • Keeps public.players.telegram_id primary key and all foreign keys intact.
--   • Does NOT touch coins, XP, streak, hints, Store, or Edge Functions.
--   • No Edge Function redeploy required.
-- =============================================================================


-- =============================================================================
-- PART 1: Add nullable public_uid column, format check, and unique index
-- =============================================================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;

ALTER TABLE public.players
  ADD COLUMN IF NOT EXISTS public_uid text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'players_public_uid_format'
      AND conrelid = 'public.players'::regclass
  ) THEN
    ALTER TABLE public.players
      ADD CONSTRAINT players_public_uid_format
      CHECK (public_uid IS NULL OR public_uid ~ '^[1-9][0-9]{7}$');
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_players_public_uid
  ON public.players (public_uid);


-- =============================================================================
-- PART 2: Random unique 8-digit UID generator (first digit always 1..9)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.lex_generate_public_uid()
RETURNS text
LANGUAGE plpgsql
VOLATILE
SET search_path = public, extensions
AS $$
DECLARE
  v_bytes bytea := gen_random_bytes(6);
  v_val bigint;
BEGIN
  -- 48-bit unsigned random integer mapped into [10000000, 99999999]
  -- (first digit is always 1..9; modulo bias < 0.00004%)
  v_val := (get_byte(v_bytes, 0)::bigint << 40)
         | (get_byte(v_bytes, 1)::bigint << 32)
         | (get_byte(v_bytes, 2)::bigint << 24)
         | (get_byte(v_bytes, 3)::bigint << 16)
         | (get_byte(v_bytes, 4)::bigint << 8)
         |  get_byte(v_bytes, 5)::bigint;
  RETURN ((v_val % 90000000) + 10000000)::text;
END;
$$;

CREATE OR REPLACE FUNCTION public.lex_assign_player_public_uid()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_candidate text;
  v_tries integer := 0;
BEGIN
  -- Keep a pre-supplied valid 8-digit UID only if unused; otherwise generate one.
  IF NEW.public_uid IS NOT NULL
     AND NEW.public_uid ~ '^[1-9][0-9]{7}$'
     AND NOT EXISTS (SELECT 1 FROM public.players p WHERE p.public_uid = NEW.public_uid) THEN
    RETURN NEW;
  END IF;

  LOOP
    v_tries := v_tries + 1;
    v_candidate := public.lex_generate_public_uid();
    IF NOT EXISTS (SELECT 1 FROM public.players p WHERE p.public_uid = v_candidate) THEN
      NEW.public_uid := v_candidate;
      RETURN NEW;
    END IF;
    IF v_tries >= 50 THEN
      RAISE EXCEPTION 'could_not_generate_unique_public_uid';
    END IF;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.lex_prevent_public_uid_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Allow NULL -> valid 8-digit UID (for backfill only).
  -- Once assigned, public_uid is permanently immutable.
  IF OLD.public_uid IS NOT NULL AND NEW.public_uid IS DISTINCT FROM OLD.public_uid THEN
    RAISE EXCEPTION 'public_uid_is_immutable';
  END IF;
  RETURN NEW;
END;
$$;


-- =============================================================================
-- PART 3: Attach triggers (auto-assign on INSERT, lock immutability on UPDATE)
-- =============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'trg_players_assign_public_uid'
      AND tgrelid = 'public.players'::regclass
  ) THEN
    CREATE TRIGGER trg_players_assign_public_uid
      BEFORE INSERT ON public.players
      FOR EACH ROW
      EXECUTE FUNCTION public.lex_assign_player_public_uid();
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'trg_players_lock_public_uid'
      AND tgrelid = 'public.players'::regclass
  ) THEN
    CREATE TRIGGER trg_players_lock_public_uid
      BEFORE UPDATE OF public_uid ON public.players
      FOR EACH ROW
      EXECUTE FUNCTION public.lex_prevent_public_uid_change();
  END IF;
END $$;


-- =============================================================================
-- PART 4: Backfill existing players safely (touches ONLY public_uid)
-- =============================================================================
DO $$
DECLARE
  v_row record;
  v_candidate text;
  v_tries integer;
BEGIN
  FOR v_row IN
    SELECT telegram_id
    FROM public.players
    WHERE public_uid IS NULL
  LOOP
    v_tries := 0;
    LOOP
      v_tries := v_tries + 1;
      v_candidate := public.lex_generate_public_uid();
      BEGIN
        UPDATE public.players
           SET public_uid = v_candidate
         WHERE telegram_id = v_row.telegram_id
           AND public_uid IS NULL;
        EXIT;
      EXCEPTION
        WHEN unique_violation THEN
          IF v_tries >= 50 THEN
            RAISE EXCEPTION 'could_not_backfill_unique_public_uid';
          END IF;
      END;
    END LOOP;
  END LOOP;
END $$;


-- =============================================================================
-- PART 5: Return publicUid from get_player_bootstrap (preserves streak_v2 + invites)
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
      'publicUid', v_player.public_uid,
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
    'publicUid', v_player.public_uid,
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


-- =============================================================================
-- PART 6: Lockdown column & function permissions and reload schema cache
-- =============================================================================
REVOKE UPDATE (public_uid) ON public.players FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.lex_generate_public_uid() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lex_assign_player_public_uid() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lex_prevent_public_uid_change() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.get_player_bootstrap(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_player_bootstrap(date) TO authenticated;

NOTIFY pgrst, 'reload schema';


-- =============================================================================
-- PART 7: Fix pgcrypto search_path on lex_generate_public_uid() & verify
-- =============================================================================
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

ALTER FUNCTION public.lex_generate_public_uid()
  SET search_path = public, extensions;

-- Verification: all three counts should match
SELECT
  COUNT(*) AS total_players,
  COUNT(public_uid) AS players_with_public_uid,
  COUNT(DISTINCT public_uid) AS distinct_public_uids
FROM public.players;

-- Test: should return an 8-digit UID (first digit 1..9) with no error
SELECT public.lex_generate_public_uid() AS sample_public_uid;
