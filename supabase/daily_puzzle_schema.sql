-- =============================================================================
-- DailyLex Authoritative Daily Puzzle, Guess Checking, Hints & Leaderboard Schema
-- =============================================================================
-- Security invariants:
-- 1. public.daily_puzzles (containing answer_word) has RLS enabled with ZERO
--    client policies and REVOKE ALL from PUBLIC, anon, authenticated.
--    The browser can NEVER query or see today's answer word directly.
-- 2. Guess checking (submit_daily_guess), hint reveals (use_daily_hint),
--    and score/coin/XP/streak updates execute strictly inside SECURITY DEFINER
--    functions authenticated by app_metadata.telegram_id (and Edge Function initData).
-- 3. solvedAnswerWord / answerWord is strictly NULL unless dailyResult.solved = true.
-- 4. Safe & idempotent: uses CREATE IF NOT EXISTS / CREATE OR REPLACE only.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Daily Puzzle Tables & Strict Row Level Security
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.daily_puzzles (
  puzzle_date date PRIMARY KEY,
  puzzle_number integer UNIQUE NOT NULL,
  answer_word text NOT NULL CHECK (char_length(answer_word) = 5 AND answer_word = upper(answer_word)),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.daily_puzzles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.daily_puzzles FROM PUBLIC;
REVOKE ALL ON TABLE public.daily_puzzles FROM anon;
REVOKE ALL ON TABLE public.daily_puzzles FROM authenticated;

CREATE TABLE IF NOT EXISTS public.daily_attempts (
  player bigint NOT NULL REFERENCES public.players(telegram_id) ON DELETE CASCADE,
  puzzle_date date NOT NULL,
  guesses text[] NOT NULL DEFAULT '{}',
  evaluations jsonb NOT NULL DEFAULT '[]'::jsonb,
  hinted_positions jsonb NOT NULL DEFAULT '{}'::jsonb,
  hints_used integer NOT NULL DEFAULT 0 CHECK (hints_used BETWEEN 0 AND 1),
  elapsed_seconds integer NOT NULL DEFAULT 0 CHECK (elapsed_seconds >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (player, puzzle_date)
);

ALTER TABLE public.daily_attempts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS daily_attempts_select_own ON public.daily_attempts;
CREATE POLICY daily_attempts_select_own ON public.daily_attempts
  FOR SELECT TO authenticated
  USING (player = public.auth_telegram_id());

REVOKE INSERT, UPDATE, DELETE ON TABLE public.daily_attempts FROM anon, authenticated;
REVOKE ALL ON TABLE public.daily_attempts FROM anon;

CREATE TABLE IF NOT EXISTS public.daily_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player bigint NOT NULL REFERENCES public.players(telegram_id) ON DELETE CASCADE,
  puzzle_date date NOT NULL,
  puzzle_number integer NOT NULL,
  solved boolean NOT NULL,
  guesses_used integer NOT NULL CHECK (guesses_used BETWEEN 1 AND 6),
  hints_used integer NOT NULL DEFAULT 0 CHECK (hints_used BETWEEN 0 AND 1),
  time_taken_seconds integer NOT NULL DEFAULT 0 CHECK (time_taken_seconds >= 0),
  score integer NOT NULL DEFAULT 0 CHECK (score >= 0),
  xp_earned integer NOT NULL DEFAULT 0 CHECK (xp_earned >= 0),
  coins_earned integer NOT NULL DEFAULT 0 CHECK (coins_earned >= 0),
  guesses text[] NOT NULL DEFAULT '{}',
  evaluations jsonb NOT NULL DEFAULT '[]'::jsonb,
  finished_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (player, puzzle_date)
);

ALTER TABLE public.daily_results ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS daily_results_select_own ON public.daily_results;
CREATE POLICY daily_results_select_own ON public.daily_results
  FOR SELECT TO authenticated
  USING (player = public.auth_telegram_id());

REVOKE INSERT, UPDATE, DELETE ON TABLE public.daily_results FROM anon, authenticated;
REVOKE ALL ON TABLE public.daily_results FROM anon;

CREATE INDEX IF NOT EXISTS idx_daily_results_date_rank
  ON public.daily_results (puzzle_date, solved DESC, time_taken_seconds ASC, hints_used ASC, guesses_used ASC, finished_at ASC);

-- -----------------------------------------------------------------------------
-- 2. Internal Wordle Evaluation & Scoring Helpers (Server-Only)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.lex_evaluate_guess(
  p_guess text,
  p_target text
)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_guess text := upper(btrim(COALESCE(p_guess, '')));
  v_target text := upper(btrim(COALESCE(p_target, '')));
  v_states text[] := ARRAY['absent', 'absent', 'absent', 'absent', 'absent'];
  v_pool integer[] := ARRAY[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];
  v_i integer;
  v_ch_code integer;
  v_g_ch text;
  v_t_ch text;
BEGIN
  IF char_length(v_guess) <> 5 OR char_length(v_target) <> 5 THEN
    RAISE EXCEPTION 'invalid_word_length';
  END IF;

  -- Pass 1: exact matches
  FOR v_i IN 1..5 LOOP
    v_g_ch := substr(v_guess, v_i, 1);
    v_t_ch := substr(v_target, v_i, 1);
    IF v_g_ch = v_t_ch THEN
      v_states[v_i] := 'correct';
    ELSE
      v_ch_code := ascii(v_t_ch) - 64;
      IF v_ch_code BETWEEN 1 AND 26 THEN
        v_pool[v_ch_code] := v_pool[v_ch_code] + 1;
      END IF;
    END IF;
  END LOOP;

  -- Pass 2: present (yellow) vs absent
  FOR v_i IN 1..5 LOOP
    IF v_states[v_i] <> 'correct' THEN
      v_g_ch := substr(v_guess, v_i, 1);
      v_ch_code := ascii(v_g_ch) - 64;
      IF v_ch_code BETWEEN 1 AND 26 AND v_pool[v_ch_code] > 0 THEN
        v_states[v_i] := 'present';
        v_pool[v_ch_code] := v_pool[v_ch_code] - 1;
      END IF;
    END IF;
  END LOOP;

  RETURN to_jsonb(v_states);
END;
$$;

REVOKE ALL ON FUNCTION public.lex_evaluate_guess(text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.lex_calculate_daily_points(
  p_won boolean,
  p_guesses_used integer,
  p_hints_used integer,
  p_elapsed_seconds integer
)
RETURNS integer
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_guess_bonus integer;
  v_hint_penalty integer;
  v_elapsed integer := GREATEST(0, COALESCE(p_elapsed_seconds, 0));
  v_time_bonus integer := 0;
BEGIN
  IF NOT COALESCE(p_won, false) THEN
    RETURN 0;
  END IF;

  v_guess_bonus := CASE p_guesses_used
    WHEN 1 THEN 300
    WHEN 2 THEN 220
    WHEN 3 THEN 150
    WHEN 4 THEN 90
    WHEN 5 THEN 40
    ELSE 0
  END;

  v_hint_penalty := CASE WHEN COALESCE(p_hints_used, 0) > 0 THEN 50 ELSE 0 END;

  IF v_elapsed <= 180 THEN
    v_time_bonus := 100;
  ELSIF v_elapsed < 300 THEN
    v_time_bonus := GREATEST(0, ROUND(100.0 * (1.0 - ((v_elapsed - 180)::double precision / 120.0)))::integer);
  END IF;

  RETURN GREATEST(0, 500 + v_guess_bonus - v_hint_penalty + v_time_bonus);
END;
$$;

REVOKE ALL ON FUNCTION public.lex_calculate_daily_points(boolean, integer, integer, integer) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.lex_get_or_create_daily_puzzle(p_puzzle_date date)
RETURNS TABLE (
  puzzle_date date,
  puzzle_number integer,
  answer_word text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.daily_puzzles%ROWTYPE;
  v_next_num integer;
  v_words text[] := ARRAY[
    'PLANT','CLOUD','FLAME','TRACE','SHAPE','CRANE','SLATE','BRICK','STONE','GLIDE',
    'SPARK','CRISP','BLAZE','FROST','DREAM','SHARD','PRISM','CROWN','VAULT','SWIFT',
    'LIGHT','SHORE','DRIFT','PULSE','QUIET','BRAVE','CHARM','FLUTE','GRAIN','HAVEN',
    'JOUST','KNIGHT','ORBIT','QUEST','REALM','STORM','TIDAL','UMBRA','VIGOR','WRATH',
    'YIELD','ZESTY','AMBER','BLOOM','CEDAR','DUSKY','EMBER','FJORD','GLEAM','HASTE',
    'IVORY','JOLLY','KARMA','LUNAR','MIRTH','NOBLE','OASIS','PEARL','QUART','RIDGE',
    'SOLAR','THORN','UNITY','VERVE','WHIRL','XENON','YACHT','ZEBRA','ACORN','BADGE',
    'CABIN','DAISY','EAGLE','FABLE','GAUGE','HONEY','INDEX','JEWEL','KAYAK','LEMON',
    'MANGO','NERVE','OLIVE','PIANO','QUILT','ROBIN','SAUCE','TIGER','ULTRA','VIVID',
    'WAGON','YOUTH','ZONAL','ALBUM','BENCH','CHESS','DELTA','ELITE','FORGE','GLOBE',
    'HOTEL','IMAGE','JOKER','KNEEL','LASER','MAPLE','NORTH','OPERA','PILOT','QUEEN',
    'RADIO','SCALE','TEMPO','URBAN','VALVE','WHEEL','YEARN','AGENT','BLADE','CORAL',
    'DRAFT','EPOCH','FOCUS','GRACE','HEART','IRONY','JUDGE','KOALA','LOGIC','MAGIC',
    'NIGHT','OCEAN','POWER','QUOTA','RIVER','SOUND','TOWER','USHER','VOICE','WORLD',
    'ARROW','BEACH','CLEAR','DANCE','EARTH','FAITH','GIANT','HOUSE','IDEAL','JOINT',
    'KNOWN','LEVEL','METAL','NOVEL','ORDER','PEACE','QUICK','ROUND','SPACE','TRUST',
    'VALUE','WATCH','YOUNG','ANGLE','BASIC','CLEAN','DEPTH','EVENT','FIELD','GREEN',
    'HUMAN','INPUT','LABEL','MODEL','NOISE','OFFER','PANEL','RANGE','SMART','TREND',
    'VALID','WORTH','ALERT','BOUND','CHART','DRIVE','EQUAL','FRAME','GRANT','HOVER',
    'INNER','LAYER','MATCH','MOUNT','OUTER','PRIME','RATIO','SHIFT','STYLE','TRACK'
  ];
  v_five_words text[];
  v_pick text;
BEGIN
  SELECT * INTO v_row FROM public.daily_puzzles dp WHERE dp.puzzle_date = p_puzzle_date;
  IF FOUND THEN
    RETURN QUERY SELECT v_row.puzzle_date, v_row.puzzle_number, v_row.answer_word;
    RETURN;
  END IF;

  -- Filter strictly to 5-letter words
  SELECT array_agg(w) INTO v_five_words
  FROM unnest(v_words) AS w
  WHERE char_length(w) = 5;

  PERFORM pg_advisory_xact_lock(hashtext('daily_puzzle:' || p_puzzle_date::text));

  SELECT * INTO v_row FROM public.daily_puzzles dp WHERE dp.puzzle_date = p_puzzle_date;
  IF FOUND THEN
    RETURN QUERY SELECT v_row.puzzle_date, v_row.puzzle_number, v_row.answer_word;
    RETURN;
  END IF;

  SELECT COALESCE(MAX(dp.puzzle_number), 0) + 1 INTO v_next_num FROM public.daily_puzzles dp;

  -- Pick a word not recently used in last 90 days when available
  SELECT w INTO v_pick
  FROM unnest(v_five_words) AS w
  WHERE w NOT IN (
    SELECT dp.answer_word
    FROM public.daily_puzzles dp
    WHERE dp.puzzle_date >= (p_puzzle_date - 90)
  )
  ORDER BY md5(p_puzzle_date::text || ':' || w)
  LIMIT 1;

  IF v_pick IS NULL THEN
    v_pick := v_five_words[1 + (abs(hashtext(p_puzzle_date::text)) % array_length(v_five_words, 1))];
  END IF;

  INSERT INTO public.daily_puzzles (puzzle_date, puzzle_number, answer_word)
  VALUES (p_puzzle_date, v_next_num, v_pick)
  ON CONFLICT (puzzle_date) DO NOTHING;

  SELECT * INTO v_row FROM public.daily_puzzles dp WHERE dp.puzzle_date = p_puzzle_date;
  RETURN QUERY SELECT v_row.puzzle_date, v_row.puzzle_number, v_row.answer_word;
END;
$$;

REVOKE ALL ON FUNCTION public.lex_get_or_create_daily_puzzle(date) FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. Authoritative Bootstrap, Hint, Guess & Leaderboard RPCs
-- -----------------------------------------------------------------------------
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
      'coinTransactions', v_txs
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
    'coinTransactions', v_txs
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.use_daily_hint(
  p_puzzle_date date,
  p_elapsed_seconds integer DEFAULT 0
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
  v_puzzle record;
  v_attempt public.daily_attempts%ROWTYPE;
  v_green_mask boolean[] := ARRAY[false, false, false, false, false];
  v_evals jsonb;
  v_row jsonb;
  v_i integer;
  v_candidates integer[] := '{}';
  v_chosen_idx integer;
  v_letter text;
  v_hinted jsonb := '{}'::jsonb;
  v_tx record;
BEGIN
  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  IF p_puzzle_date IS NULL OR p_puzzle_date > v_ist_today OR p_puzzle_date < (v_ist_today - 1) THEN
    RAISE EXCEPTION 'invalid_puzzle_date';
  END IF;

  IF EXISTS (SELECT 1 FROM public.daily_results WHERE player = v_tid AND puzzle_date = p_puzzle_date) THEN
    RAISE EXCEPTION 'already_completed';
  END IF;

  SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'player_not_found';
  END IF;

  SELECT * INTO v_puzzle FROM public.lex_get_or_create_daily_puzzle(p_puzzle_date);

  INSERT INTO public.daily_attempts (player, puzzle_date, elapsed_seconds)
  VALUES (v_tid, p_puzzle_date, GREATEST(0, COALESCE(p_elapsed_seconds, 0)))
  ON CONFLICT (player, puzzle_date) DO NOTHING;

  SELECT * INTO v_attempt
  FROM public.daily_attempts
  WHERE player = v_tid AND puzzle_date = p_puzzle_date
  FOR UPDATE;

  IF v_attempt.hints_used >= 1 THEN
    RAISE EXCEPTION 'no_hints_left';
  END IF;

  v_evals := COALESCE(v_attempt.evaluations, '[]'::jsonb);
  FOR v_row IN SELECT value FROM jsonb_array_elements(v_evals) LOOP
    FOR v_i IN 0..4 LOOP
      IF v_row ->> v_i = 'correct' THEN
        v_green_mask[v_i + 1] := true;
      END IF;
    END LOOP;
  END LOOP;

  v_hinted := COALESCE(v_attempt.hinted_positions, '{}'::jsonb);
  FOR v_i IN 0..4 LOOP
    IF NOT v_green_mask[v_i + 1] AND NOT (v_hinted ? v_i::text) THEN
      v_candidates := array_append(v_candidates, v_i);
    END IF;
  END LOOP;

  -- Never reveal the final remaining unknown letter
  IF COALESCE(array_length(v_candidates, 1), 0) <= 1 THEN
    RAISE EXCEPTION 'Only 1 letter left — solve without full reveal';
  END IF;

  SELECT * INTO v_tx FROM public.apply_coin_transaction(
    v_tid,
    'hint_daily',
    -75,
    'hint_daily:' || p_puzzle_date::text,
    'Daily Challenge hint (' || p_puzzle_date::text || ')'
  );

  v_chosen_idx := v_candidates[1 + floor(random() * array_length(v_candidates, 1))::integer];
  v_letter := substr(v_puzzle.answer_word, v_chosen_idx + 1, 1);
  v_hinted := v_hinted || jsonb_build_object(v_chosen_idx::text, v_letter);

  UPDATE public.daily_attempts
     SET hinted_positions = v_hinted,
         hints_used = 1,
         elapsed_seconds = GREATEST(elapsed_seconds, GREATEST(0, COALESCE(p_elapsed_seconds, 0))),
         updated_at = now()
   WHERE player = v_tid AND puzzle_date = p_puzzle_date;

  SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid;
  RETURN jsonb_build_object(
    'colIndex', v_chosen_idx,
    'letter', v_letter,
    'hintedPositions', v_hinted,
    'hintsUsed', 1,
    'coins', v_player.coins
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
    'player', to_jsonb(v_player)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_today_leaderboard(p_puzzle_date date)
RETURNS TABLE (
  is_current_player boolean,
  display_name text,
  avatar text,
  rank bigint,
  time_taken_seconds integer,
  hints_used integer,
  guesses_used integer,
  solved boolean,
  finished_at timestamptz
)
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

  RETURN QUERY
  SELECT
    (dr.player = v_tid) AS is_current_player,
    p.display_name,
    p.avatar,
    CASE
      WHEN dr.solved THEN ROW_NUMBER() OVER (
        PARTITION BY dr.solved
        ORDER BY dr.time_taken_seconds ASC, dr.hints_used ASC, dr.guesses_used ASC, dr.finished_at ASC
      )
      ELSE NULL
    END AS rank,
    dr.time_taken_seconds,
    dr.hints_used,
    dr.guesses_used,
    dr.solved,
    dr.finished_at
  FROM public.daily_results dr
  JOIN public.players p ON p.telegram_id = dr.player
  WHERE dr.puzzle_date = p_puzzle_date
  ORDER BY
    dr.solved DESC,
    dr.time_taken_seconds ASC,
    dr.hints_used ASC,
    dr.guesses_used ASC,
    dr.finished_at ASC
  LIMIT 100;
END;
$$;

CREATE OR REPLACE FUNCTION public.equip_cosmetic(
  p_item_type text,
  p_item_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tid bigint := public.auth_telegram_id();
  v_player public.players%ROWTYPE;
  v_owned boolean := false;
BEGIN
  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  IF p_item_type = 'theme' THEN
    IF p_item_id = 'midnight' THEN
      v_owned := true;
    ELSE
      SELECT EXISTS(
        SELECT 1 FROM public.inventory
        WHERE telegram_id = v_tid AND item_type = 'theme' AND item_id = p_item_id AND owned = true
      ) INTO v_owned;
    END IF;
    IF NOT v_owned THEN
      RAISE EXCEPTION 'theme not owned';
    END IF;
    UPDATE public.players
       SET active_theme = p_item_id,
           updated_at = now()
     WHERE telegram_id = v_tid
    RETURNING * INTO v_player;
  ELSIF p_item_type = 'avatar' THEN
    IF p_item_id IN ('owl', 'dragon_knight') THEN
      RAISE EXCEPTION 'stars_only: Coming soon with Telegram Stars';
    END IF;
    IF p_item_id NOT IN (
      'headset_boy', 'headset_girl', 'cyber_girl', 'cyber_boy', 'astronaut',
      'headset', 'gamer', 'cyber'
    ) THEN
      RAISE EXCEPTION 'invalid_item';
    END IF;
    IF p_item_id IN ('headset_boy', 'headset_girl', 'headset', 'gamer') THEN
      v_owned := true;
    ELSIF p_item_id IN ('cyber_boy', 'cyber') THEN
      SELECT EXISTS(
        SELECT 1 FROM public.inventory
        WHERE telegram_id = v_tid
          AND item_type = 'avatar'
          AND item_id IN ('cyber_boy', 'cyber')
          AND owned = true
      ) INTO v_owned;
    ELSE
      SELECT EXISTS(
        SELECT 1 FROM public.inventory
        WHERE telegram_id = v_tid AND item_type = 'avatar' AND item_id = p_item_id AND owned = true
      ) INTO v_owned;
    END IF;
    IF NOT v_owned THEN
      RAISE EXCEPTION 'avatar not owned';
    END IF;
    UPDATE public.players
       SET avatar = CASE p_item_id
             WHEN 'headset' THEN 'headset_boy'
             WHEN 'gamer' THEN 'headset_girl'
             WHEN 'cyber' THEN 'cyber_boy'
             ELSE p_item_id
           END,
           updated_at = now()
     WHERE telegram_id = v_tid
    RETURNING * INTO v_player;
  ELSE
    RAISE EXCEPTION 'invalid_item';
  END IF;

  RETURN jsonb_build_object('success', true, 'player', to_jsonb(v_player));
END;
$$;

REVOKE ALL ON FUNCTION public.get_player_bootstrap(date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.use_daily_hint(date, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_daily_guess(date, text, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_today_leaderboard(date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.equip_cosmetic(text, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.get_player_bootstrap(date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.use_daily_hint(date, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_daily_guess(date, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_today_leaderboard(date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.equip_cosmetic(text, text) TO authenticated;

NOTIFY pgrst, 'reload schema';
