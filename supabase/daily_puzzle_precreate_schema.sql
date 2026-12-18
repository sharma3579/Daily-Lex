-- =============================================================================
-- DailyLex 00:05 IST Daily Puzzle Pre-Creation SQL (Run Parts 1..3 in Order)
-- =============================================================================
-- Safe to run on top of an existing live DailyLex database with real data.
-- Idempotent: running any part twice causes zero errors and zero data loss.
-- Zero frontend, Edge Function, or existing daily_puzzles RLS changes.
-- =============================================================================


-- =============================================================================
-- PART 1: Create admin-only daily_puzzle_alerts table (zero client access)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.daily_puzzle_alerts (
  id bigserial PRIMARY KEY,
  alert_date date NOT NULL,
  alert_type text NOT NULL,
  unused_words_remaining integer NOT NULL,
  total_word_pool integer NOT NULL,
  message text NOT NULL,
  acknowledged boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (alert_date, alert_type)
);

ALTER TABLE public.daily_puzzle_alerts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.daily_puzzle_alerts FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.daily_puzzle_alerts_id_seq FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';


-- =============================================================================
-- PART 2: Create server-only ensure_daily_puzzle_for_ist_date(date) function
-- Reuses existing lex_get_or_create_daily_puzzle(date) and alerts when < 7
-- unused words remain in the 90-day repeat window.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.ensure_daily_puzzle_for_ist_date(
  p_target_date date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ist_date date := COALESCE(p_target_date, (now() AT TIME ZONE 'Asia/Kolkata')::date);
  v_puzzle_number integer;
  v_already_existed boolean := false;
  v_func_def text;
  v_total_pool integer := 0;
  v_unused_count integer := 0;
  v_low_word_alert boolean := false;
BEGIN
  -- 1. Check if the IST date already has a puzzle row
  SELECT dp.puzzle_number
    INTO v_puzzle_number
    FROM public.daily_puzzles dp
   WHERE dp.puzzle_date = v_ist_date;

  IF FOUND THEN
    v_already_existed := true;
  ELSE
    -- Reuse the exact existing puzzle generator (advisory lock + next puzzle_number + 90-day picker + ON CONFLICT DO NOTHING)
    SELECT r.puzzle_number
      INTO v_puzzle_number
      FROM public.lex_get_or_create_daily_puzzle(v_ist_date) AS r
     LIMIT 1;
  END IF;

  -- 2. Non-fatal low-word-pool check (< 7 unused words left in the 90-day repeat window)
  BEGIN
    SELECT pg_get_functiondef('public.lex_get_or_create_daily_puzzle(date)'::regproc)
      INTO v_func_def;

    IF v_func_def IS NOT NULL THEN
      WITH extracted_words AS (
        SELECT DISTINCT m[1] AS word
        FROM regexp_matches(v_func_def, '''([A-Z]{5})''', 'g') AS m
      ),
      recent_words AS (
        SELECT dp.answer_word
        FROM public.daily_puzzles dp
        WHERE dp.puzzle_date >= (v_ist_date - 90)
      )
      SELECT
        COUNT(*)::integer,
        COUNT(*) FILTER (
          WHERE ew.word NOT IN (SELECT rw.answer_word FROM recent_words rw)
        )::integer
      INTO v_total_pool, v_unused_count
      FROM extracted_words ew;

      IF v_total_pool > 0 AND v_unused_count < 7 THEN
        v_low_word_alert := true;

        INSERT INTO public.daily_puzzle_alerts (
          alert_date,
          alert_type,
          unused_words_remaining,
          total_word_pool,
          message
        )
        VALUES (
          v_ist_date,
          'low_word_pool',
          v_unused_count,
          v_total_pool,
          format(
            'Only %s unused 5-letter words remain in the 90-day window (pool size: %s). Add more words to lex_get_or_create_daily_puzzle.',
            v_unused_count,
            v_total_pool
          )
        )
        ON CONFLICT (alert_date, alert_type) DO NOTHING;

        RAISE WARNING '[DailyLex] Low word pool on %: only % unused words remain in 90-day window (pool size: %)',
          v_ist_date, v_unused_count, v_total_pool;
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING '[DailyLex] Low-word check skipped safely on %: %', v_ist_date, SQLERRM;
  END;

  RETURN jsonb_build_object(
    'puzzleDate', v_ist_date,
    'puzzleNumber', v_puzzle_number,
    'created', NOT v_already_existed,
    'alreadyExisted', v_already_existed,
    'unusedWordsIn90Days', v_unused_count,
    'totalWordPool', v_total_pool,
    'lowWordAlert', v_low_word_alert
  );
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_daily_puzzle_for_ist_date(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_daily_puzzle_for_ist_date(date) TO service_role;

NOTIFY pgrst, 'reload schema';


-- =============================================================================
-- PART 3: Schedule pg_cron job at 00:05 IST (18:35 UTC) every day
-- =============================================================================
CREATE EXTENSION IF NOT EXISTS pg_cron;

DO $$
DECLARE
  v_existing_job_id bigint;
BEGIN
  SELECT jobid
    INTO v_existing_job_id
    FROM cron.job
   WHERE jobname = 'dailylex-create-daily-puzzle-ist-midnight'
   LIMIT 1;

  IF v_existing_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(v_existing_job_id);
  END IF;

  PERFORM cron.schedule(
    'dailylex-create-daily-puzzle-ist-midnight',
    '35 18 * * *',
    $$SELECT public.ensure_daily_puzzle_for_ist_date();$$
  );
END $$;

NOTIFY pgrst, 'reload schema';
