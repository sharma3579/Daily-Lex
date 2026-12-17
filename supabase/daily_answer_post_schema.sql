-- =============================================================================
-- DailyLex Auto-Post Daily Answer SQL Setup (Run Parts 1..4 in Order)
-- =============================================================================
-- Safe to run on top of an existing live DailyLex database with real data.
-- Idempotent: running any part twice causes zero errors and zero data loss.
-- =============================================================================


-- =============================================================================
-- PART 1: Create daily_answer_posts tracking table (server-only, zero client access)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.daily_answer_posts (
  puzzle_date date PRIMARY KEY,
  puzzle_number integer NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'posted', 'failed')),
  telegram_message_id bigint,
  last_error text,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  claimed_at timestamptz NOT NULL DEFAULT now(),
  posted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.daily_answer_posts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.daily_answer_posts FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';


-- =============================================================================
-- PART 2: Create atomic claim and status helper functions (service_role only)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.claim_daily_answer_post(
  p_puzzle_date date,
  p_puzzle_number integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.daily_answer_posts%ROWTYPE;
BEGIN
  IF p_puzzle_date IS NULL OR p_puzzle_number IS NULL OR p_puzzle_number < 1 THEN
    RETURN jsonb_build_object('claimed', false, 'reason', 'invalid_input');
  END IF;

  INSERT INTO public.daily_answer_posts (
    puzzle_date,
    puzzle_number,
    status,
    attempts,
    claimed_at
  )
  VALUES (
    p_puzzle_date,
    p_puzzle_number,
    'pending',
    0,
    now()
  )
  ON CONFLICT (puzzle_date) DO NOTHING;

  SELECT *
    INTO v_row
    FROM public.daily_answer_posts
   WHERE puzzle_date = p_puzzle_date
     FOR UPDATE;

  IF v_row.status = 'posted' THEN
    RETURN jsonb_build_object(
      'claimed', false,
      'reason', 'already_posted',
      'puzzleDate', p_puzzle_date,
      'postedAt', v_row.posted_at
    );
  END IF;

  -- Prevent overlapping runs within 2 minutes, while still allowing retries after crashes or failures
  IF v_row.status = 'pending'
     AND v_row.attempts > 0
     AND v_row.claimed_at > (now() - interval '2 minutes') THEN
    RETURN jsonb_build_object(
      'claimed', false,
      'reason', 'in_progress',
      'puzzleDate', p_puzzle_date
    );
  END IF;

  UPDATE public.daily_answer_posts
     SET puzzle_number = p_puzzle_number,
         status = 'pending',
         attempts = v_row.attempts + 1,
         claimed_at = now(),
         last_error = NULL
   WHERE puzzle_date = p_puzzle_date;

  RETURN jsonb_build_object(
    'claimed', true,
    'attempts', v_row.attempts + 1,
    'puzzleDate', p_puzzle_date
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_daily_answer_posted(
  p_puzzle_date date,
  p_telegram_message_id bigint DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.daily_answer_posts
     SET status = 'posted',
         telegram_message_id = COALESCE(p_telegram_message_id, telegram_message_id),
         posted_at = COALESCE(posted_at, now()),
         last_error = NULL
   WHERE puzzle_date = p_puzzle_date;

  RETURN jsonb_build_object('updated', FOUND, 'puzzleDate', p_puzzle_date);
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_daily_answer_failed(
  p_puzzle_date date,
  p_error text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.daily_answer_posts
     SET status = 'failed',
         last_error = left(COALESCE(NULLIF(btrim(p_error), ''), 'unknown_error'), 1000)
   WHERE puzzle_date = p_puzzle_date
     AND status <> 'posted';

  RETURN jsonb_build_object('updated', FOUND, 'puzzleDate', p_puzzle_date);
END;
$$;

REVOKE ALL ON FUNCTION public.claim_daily_answer_post(date, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mark_daily_answer_posted(date, bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mark_daily_answer_failed(date, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.claim_daily_answer_post(date, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.mark_daily_answer_posted(date, bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.mark_daily_answer_failed(date, text) TO service_role;

NOTIFY pgrst, 'reload schema';


-- =============================================================================
-- PART 3: Enable pg_cron + pg_net and save project_url & cron_secret in Vault
-- Replace <YOUR_PROJECT_REF> and <YOUR_CRON_SECRET> before running Part 3.
-- =============================================================================
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

DO $$
DECLARE
  v_project_url text := 'https://<YOUR_PROJECT_REF>.supabase.co';
  v_cron_secret text := '<YOUR_CRON_SECRET>';
  v_url_id uuid;
  v_cron_id uuid;
BEGIN
  IF v_project_url LIKE '%<YOUR_PROJECT_REF>%' OR v_cron_secret LIKE '%<YOUR_CRON_SECRET>%' THEN
    RAISE EXCEPTION 'Replace <YOUR_PROJECT_REF> and <YOUR_CRON_SECRET> before running Part 3';
  END IF;

  SELECT id INTO v_url_id FROM vault.secrets WHERE name = 'project_url' LIMIT 1;
  IF v_url_id IS NULL THEN
    PERFORM vault.create_secret(v_project_url, 'project_url', 'Supabase project base URL');
  ELSE
    PERFORM vault.update_secret(v_url_id, v_project_url, 'project_url', 'Supabase project base URL');
  END IF;

  SELECT id INTO v_cron_id FROM vault.secrets WHERE name = 'cron_secret' LIMIT 1;
  IF v_cron_id IS NULL THEN
    PERFORM vault.create_secret(v_cron_secret, 'cron_secret', 'Shared cron secret header for post-daily-answer Edge Function');
  ELSE
    PERFORM vault.update_secret(v_cron_id, v_cron_secret, 'cron_secret', 'Shared cron secret header for post-daily-answer Edge Function');
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';


-- =============================================================================
-- PART 4: Schedule post-daily-answer once daily at 1:00 AM IST (19:30 UTC)
-- =============================================================================
DO $$
DECLARE
  v_existing_job_id bigint;
BEGIN
  SELECT jobid
    INTO v_existing_job_id
    FROM cron.job
   WHERE jobname = 'dailylex-post-daily-answer-1am-ist'
   LIMIT 1;

  IF v_existing_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(v_existing_job_id);
  END IF;

  PERFORM cron.schedule(
    'dailylex-post-daily-answer-1am-ist',
    '30 19 * * *',
    $cron$
    SELECT net.http_post(
      url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url') || '/functions/v1/post-daily-answer',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret')
      ),
      body := jsonb_build_object('source', 'pg_cron'),
      timeout_milliseconds := 10000
    );
    $cron$
  );
END $$;

NOTIFY pgrst, 'reload schema';
