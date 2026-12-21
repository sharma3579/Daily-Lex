-- =============================================================================
-- DailyLex Unified Coin Wallet & Atomic Economy Schema (Supabase Postgres)
-- =============================================================================
-- Single source of truth for player balance, progression milestones,
-- and immutable coin_transactions audit ledger.
-- Safe to run repeatedly on an existing DailyLex project.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Helper: Extract authenticated Telegram ID strictly from server-signed app_metadata
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.auth_telegram_id()
RETURNS bigint
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(
    COALESCE(
      auth.jwt() -> 'app_metadata' ->> 'telegram_id',
      ''
    ),
    ''
  )::bigint;
$$;

-- -----------------------------------------------------------------------------
-- 2. Tables & Wallet Constraints
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.players (
  telegram_id bigint PRIMARY KEY,
  display_name text NOT NULL DEFAULT 'Player',
  avatar text NOT NULL DEFAULT 'headset',
  level integer NOT NULL DEFAULT 1 CHECK (level >= 1),
  xp integer NOT NULL DEFAULT 0 CHECK (xp >= 0),
  coins integer NOT NULL DEFAULT 150 CHECK (coins >= 0),
  streak integer NOT NULL DEFAULT 0 CHECK (streak >= 0),
  best_streak integer NOT NULL DEFAULT 0 CHECK (best_streak >= 0),
  streak_freezes integer NOT NULL DEFAULT 0 CHECK (streak_freezes >= 0),
  active_theme text NOT NULL DEFAULT 'midnight',
  best_score integer NOT NULL DEFAULT 0 CHECK (best_score >= 0),
  total_points integer NOT NULL DEFAULT 0 CHECK (total_points >= 0),
  games_played integer NOT NULL DEFAULT 0 CHECK (games_played >= 0),
  games_won integer NOT NULL DEFAULT 0 CHECK (games_won >= 0),
  guess_distribution jsonb NOT NULL DEFAULT '{"1":0,"2":0,"3":0,"4":0,"5":0,"6":0}'::jsonb,
  last_daily_completed_date date,
  last_daily_win_date date,
  last_daily_reward_date date,
  daily_reward_day integer NOT NULL DEFAULT 0 CHECK (daily_reward_day BETWEEN 0 AND 7),
  last_streak_freeze_date date,
  last_streak_notification_date date,
  claimed_streak_milestones integer[] NOT NULL DEFAULT '{}',
  claimed_level_rewards integer[] NOT NULL DEFAULT '{}',
  claimed_rank_rewards text[] NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.players ADD COLUMN IF NOT EXISTS total_points integer NOT NULL DEFAULT 0;
ALTER TABLE public.players ADD COLUMN IF NOT EXISTS daily_reward_day integer NOT NULL DEFAULT 0;
ALTER TABLE public.players ADD COLUMN IF NOT EXISTS last_streak_notification_date date;
ALTER TABLE public.players ADD COLUMN IF NOT EXISTS claimed_streak_milestones integer[] NOT NULL DEFAULT '{}';
ALTER TABLE public.players ADD COLUMN IF NOT EXISTS claimed_level_rewards integer[] NOT NULL DEFAULT '{}';
ALTER TABLE public.players ADD COLUMN IF NOT EXISTS claimed_rank_rewards text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.players ADD COLUMN IF NOT EXISTS auth_user_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'players_coins_nonnegative' AND conrelid = 'public.players'::regclass
  ) THEN
    ALTER TABLE public.players ADD CONSTRAINT players_coins_nonnegative CHECK (coins >= 0);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.inventory (
  telegram_id bigint NOT NULL REFERENCES public.players(telegram_id) ON DELETE CASCADE,
  item_type text NOT NULL CHECK (item_type IN ('theme', 'avatar', 'streak_freeze')),
  item_id text NOT NULL,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity >= 0),
  owned boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (telegram_id, item_type, item_id)
);

CREATE TABLE IF NOT EXISTS public.coin_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  telegram_id bigint NOT NULL REFERENCES public.players(telegram_id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (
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
      'dev_add',
      'dev_reset'
    )
  ),
  amount integer NOT NULL,
  balance_before integer NOT NULL CHECK (balance_before >= 0),
  balance_after integer NOT NULL CHECK (balance_after >= 0),
  idempotency_key text NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (telegram_id, idempotency_key)
);

-- Ensure existing coin_transactions check constraint also allows 'rank_completion'
DO $$
DECLARE
  v_conname text;
BEGIN
  SELECT conname INTO v_conname
  FROM pg_constraint
  WHERE conrelid = 'public.coin_transactions'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%level_up%'
    AND pg_get_constraintdef(oid) NOT LIKE '%rank_completion%'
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
        'dev_add',
        'dev_reset'
      )
    );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_coin_transactions_player_created
  ON public.coin_transactions (telegram_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 3. Strict Row Level Security & Write Lockdown (Mutate ONLY via RPCs)
-- -----------------------------------------------------------------------------
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coin_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS players_select_own ON public.players;
CREATE POLICY players_select_own ON public.players
  FOR SELECT TO authenticated
  USING (telegram_id = public.auth_telegram_id());

DROP POLICY IF EXISTS inventory_select_own ON public.inventory;
CREATE POLICY inventory_select_own ON public.inventory
  FOR SELECT TO authenticated
  USING (telegram_id = public.auth_telegram_id());

DROP POLICY IF EXISTS coin_tx_select_own ON public.coin_transactions;
CREATE POLICY coin_tx_select_own ON public.coin_transactions
  FOR SELECT TO authenticated
  USING (telegram_id = public.auth_telegram_id());

REVOKE INSERT, UPDATE, DELETE ON public.players FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.inventory FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.coin_transactions FROM anon, authenticated;
REVOKE ALL ON public.players FROM anon;
REVOKE ALL ON public.inventory FROM anon;
REVOKE ALL ON public.coin_transactions FROM anon;

-- -----------------------------------------------------------------------------
-- 4. Single Authoritative Internal Wallet Gateway Function
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.apply_coin_transaction(
  p_telegram_id bigint,
  p_reason text,
  p_amount integer,
  p_idempotency_key text,
  p_note text DEFAULT NULL
)
RETURNS TABLE (
  applied boolean,
  balance_before integer,
  balance_after integer,
  transaction_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_player public.players%ROWTYPE;
  v_existing public.coin_transactions%ROWTYPE;
  v_key text;
  v_after integer;
  v_tx_id uuid;
BEGIN
  v_key := NULLIF(BTRIM(p_idempotency_key), '');
  IF v_key IS NULL THEN
    v_key := p_reason || ':' || gen_random_uuid()::text;
  END IF;

  SELECT *
    INTO v_player
    FROM public.players
   WHERE telegram_id = p_telegram_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'player_not_found';
  END IF;

  -- Idempotent deduplication on (telegram_id, idempotency_key)
  SELECT *
    INTO v_existing
    FROM public.coin_transactions
   WHERE telegram_id = p_telegram_id
     AND idempotency_key = v_key;

  IF FOUND THEN
    RETURN QUERY SELECT false, v_player.coins, v_player.coins, v_existing.id;
    RETURN;
  END IF;

  v_after := v_player.coins + p_amount;
  IF v_after < 0 THEN
    RAISE EXCEPTION 'insufficient_coins';
  END IF;

  UPDATE public.players
     SET coins = v_after,
         updated_at = now()
   WHERE telegram_id = p_telegram_id;

  INSERT INTO public.coin_transactions (
    telegram_id,
    reason,
    amount,
    balance_before,
    balance_after,
    idempotency_key,
    note
  )
  VALUES (
    p_telegram_id,
    p_reason,
    p_amount,
    v_player.coins,
    v_after,
    v_key,
    p_note
  )
  RETURNING id INTO v_tx_id;

  RETURN QUERY SELECT true, v_player.coins, v_after, v_tx_id;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_coin_transaction(bigint, text, integer, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.apply_coin_transaction(bigint, text, integer, text, text) FROM anon;
REVOKE ALL ON FUNCTION public.apply_coin_transaction(bigint, text, integer, text, text) FROM authenticated;

-- -----------------------------------------------------------------------------
-- 4b. Level (1..100), Coin Bracket, Streak Milestone & Cascading Rank Helpers
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.lex_xp_for_step(p_level integer)
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_level < 1 OR p_level >= 100 THEN 0
    ELSE ROUND(100.0 * POWER(1.038::double precision, p_level - 1))::integer
  END;
$$;

CREATE OR REPLACE FUNCTION public.lex_level_from_xp(p_xp integer)
RETURNS integer
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_lvl integer := 1;
  v_rem integer := GREATEST(0, COALESCE(p_xp, 0));
  v_step integer;
BEGIN
  WHILE v_lvl < 100 LOOP
    v_step := public.lex_xp_for_step(v_lvl);
    EXIT WHEN v_rem < v_step;
    v_rem := v_rem - v_step;
    v_lvl := v_lvl + 1;
  END LOOP;
  RETURN v_lvl;
END;
$$;

CREATE OR REPLACE FUNCTION public.lex_level_up_coins(p_level integer)
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_level < 2 OR p_level > 100 THEN 0
    WHEN p_level <= 10 THEN 30
    WHEN p_level <= 20 THEN 40
    WHEN p_level <= 30 THEN 50
    WHEN p_level <= 40 THEN 60
    WHEN p_level <= 50 THEN 70
    WHEN p_level <= 60 THEN 80
    WHEN p_level <= 70 THEN 90
    WHEN p_level <= 80 THEN 100
    ELSE 200
  END;
$$;

CREATE OR REPLACE FUNCTION public.lex_streak_milestone_reward(p_streak integer)
RETURNS TABLE (
  bonus_xp integer,
  bonus_coins integer
)
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT
    CASE
      WHEN p_streak = 7 THEN 30
      WHEN p_streak = 14 THEN 45
      WHEN p_streak = 30 THEN 60
      WHEN p_streak > 30 AND (p_streak - 30) % 15 = 0 THEN 60
      ELSE 0
    END AS bonus_xp,
    CASE
      WHEN p_streak = 7 THEN 100
      WHEN p_streak = 14 THEN 150
      WHEN p_streak = 30 THEN 200
      WHEN p_streak > 30 AND (p_streak - 30) % 15 = 0 THEN 250
      ELSE 0
    END AS bonus_coins;
$$;

CREATE OR REPLACE FUNCTION public.lex_resolve_progression(
  p_telegram_id bigint,
  p_prev_level integer,
  p_target_level integer
)
RETURNS TABLE (
  level_coins integer,
  newly_reached_level integer,
  rank_coins integer,
  rank_xp integer,
  completed_ranks jsonb,
  final_level integer,
  final_xp integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_player public.players%ROWTYPE;
  v_target_lvl integer;
  v_next_derived integer;
  v_lvl integer;
  v_lvl_reward integer;
  v_tx record;
  v_progressed boolean;
  v_rank record;
  v_ranks_out jsonb := '[]'::jsonb;
  v_level_coins integer := 0;
  v_newly_reached integer := NULL;
  v_rank_coins integer := 0;
  v_rank_xp integer := 0;
  v_guard integer := 0;
BEGIN
  SELECT * INTO v_player FROM public.players WHERE telegram_id = p_telegram_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'player_not_found';
  END IF;

  v_target_lvl := LEAST(
    100,
    GREATEST(
      1,
      COALESCE(p_prev_level, 1),
      COALESCE(p_target_level, 1),
      public.lex_level_from_xp(v_player.xp),
      v_player.level
    )
  );

  WHILE v_guard < 14 LOOP
    v_guard := v_guard + 1;
    v_progressed := false;

    FOR v_lvl IN 2..v_target_lvl LOOP
      IF NOT (v_lvl = ANY(v_player.claimed_level_rewards)) THEN
        v_lvl_reward := public.lex_level_up_coins(v_lvl);
        SELECT * INTO v_tx FROM public.apply_coin_transaction(
          p_telegram_id,
          'level_up',
          v_lvl_reward,
          'level_up:' || v_lvl::text,
          'Reached Level ' || v_lvl::text
        );
        UPDATE public.players
           SET claimed_level_rewards = array_append(claimed_level_rewards, v_lvl),
               updated_at = now()
         WHERE telegram_id = p_telegram_id
           AND NOT (v_lvl = ANY(claimed_level_rewards))
        RETURNING * INTO v_player;
        IF v_tx.applied THEN
          v_level_coins := v_level_coins + v_lvl_reward;
          v_newly_reached := v_lvl;
          v_progressed := true;
        END IF;
      END IF;
    END LOOP;

    FOR v_rank IN
      SELECT * FROM (VALUES
        ('newbie', 'Newbie', 6, 75, 50, 'learner', 'Learner'),
        ('learner', 'Learner', 11, 75, 50, 'scholar', 'Scholar'),
        ('scholar', 'Scholar', 16, 75, 50, 'wordsmith', 'Wordsmith'),
        ('wordsmith', 'Wordsmith', 21, 125, 150, 'word_wizard', 'Word Wizard'),
        ('word_wizard', 'Word Wizard', 31, 125, 150, 'word_master', 'Word Master'),
        ('word_master', 'Word Master', 41, 125, 150, 'mastermind', 'Mastermind'),
        ('mastermind', 'Mastermind', 51, 400, 200, 'lex_master', 'Lex Master'),
        ('lex_master', 'Lex Master', 61, 600, 400, 'lex_champion', 'Lex Champion'),
        ('lex_champion', 'Lex Champion', 71, 900, 400, 'lex_legend', 'Lex Legend'),
        ('lex_legend', 'Lex Legend', 86, 1350, 400, 'lex_grandmaster', 'Lex Grandmaster'),
        ('lex_grandmaster', 'Lex Grandmaster', 100, 2025, 400, 'lex_grandmaster', 'Lex Grandmaster')
      ) AS t(rank_id, rank_name, trigger_lvl, bonus_xp, bonus_coins, new_rank_id, new_rank_name)
    LOOP
      IF v_target_lvl >= v_rank.trigger_lvl AND NOT (v_rank.rank_id = ANY(v_player.claimed_rank_rewards)) THEN
        SELECT * INTO v_tx FROM public.apply_coin_transaction(
          p_telegram_id,
          'rank_completion',
          v_rank.bonus_coins,
          'rank_completion:' || v_rank.rank_id,
          'Completed ' || v_rank.rank_name || ' rank'
        );
        IF v_tx.applied THEN
          UPDATE public.players
             SET claimed_rank_rewards = array_append(claimed_rank_rewards, v_rank.rank_id),
                 xp = xp + v_rank.bonus_xp,
                 updated_at = now()
           WHERE telegram_id = p_telegram_id
             AND NOT (v_rank.rank_id = ANY(claimed_rank_rewards))
          RETURNING * INTO v_player;
          v_rank_coins := v_rank_coins + v_rank.bonus_coins;
          v_rank_xp := v_rank_xp + v_rank.bonus_xp;
          v_ranks_out := v_ranks_out || jsonb_build_array(
            jsonb_build_object(
              'completedRankId', v_rank.rank_id,
              'completedRankName', v_rank.rank_name,
              'newRankId', v_rank.new_rank_id,
              'newRankName', v_rank.new_rank_name,
              'bonusXp', v_rank.bonus_xp,
              'bonusCoins', v_rank.bonus_coins
            )
          );
          v_progressed := true;
        END IF;
      END IF;
    END LOOP;

    SELECT * INTO v_player FROM public.players WHERE telegram_id = p_telegram_id;
    v_next_derived := LEAST(100, GREATEST(v_target_lvl, public.lex_level_from_xp(v_player.xp)));
    EXIT WHEN NOT v_progressed AND v_next_derived = v_target_lvl;
    v_target_lvl := v_next_derived;
  END LOOP;

  UPDATE public.players
     SET level = LEAST(100, GREATEST(level, v_target_lvl)),
         updated_at = now()
   WHERE telegram_id = p_telegram_id
  RETURNING * INTO v_player;

  RETURN QUERY SELECT
    v_level_coins,
    v_newly_reached,
    v_rank_coins,
    v_rank_xp,
    v_ranks_out,
    v_player.level,
    v_player.xp;
END;
$$;

REVOKE ALL ON FUNCTION public.lex_resolve_progression(bigint, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.lex_resolve_progression(bigint, integer, integer) FROM anon;
REVOKE ALL ON FUNCTION public.lex_resolve_progression(bigint, integer, integer) FROM authenticated;

-- -----------------------------------------------------------------------------
-- 5. Progression Rewards RPC (Level Ups, Milestones, Ranks)
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.claim_progression_rewards(text[], integer[], integer[]);

CREATE OR REPLACE FUNCTION public.claim_progression_rewards(
  p_levels integer[] DEFAULT '{}',
  p_milestones integer[] DEFAULT '{}'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tid bigint := public.auth_telegram_id();
  v_player public.players%ROWTYPE;
  v_milestone integer;
  v_ms record;
  v_prog record;
  v_tx record;
  v_total_coins integer := 0;
  v_prev_level integer;
BEGIN
  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'player_not_found';
  END IF;

  v_prev_level := v_player.level;

  -- 1. Streak Milestones (7, 14, 30, then every 15 days after 30)
  IF p_milestones IS NOT NULL THEN
    FOREACH v_milestone IN ARRAY p_milestones LOOP
      IF v_milestone > v_player.best_streak OR v_milestone = ANY(v_player.claimed_streak_milestones) THEN
        CONTINUE;
      END IF;
      SELECT * INTO v_ms FROM public.lex_streak_milestone_reward(v_milestone);
      IF COALESCE(v_ms.bonus_coins, 0) <= 0 AND COALESCE(v_ms.bonus_xp, 0) <= 0 THEN
        CONTINUE;
      END IF;
      SELECT * INTO v_tx FROM public.apply_coin_transaction(
        v_tid,
        'streak_milestone',
        v_ms.bonus_coins,
        'streak_milestone:' || v_milestone::text,
        v_milestone::text || '-day streak milestone'
      );
      UPDATE public.players
         SET claimed_streak_milestones = array_append(claimed_streak_milestones, v_milestone),
             xp = CASE WHEN level < 100 THEN xp + v_ms.bonus_xp ELSE xp END
       WHERE telegram_id = v_tid
         AND NOT (v_milestone = ANY(claimed_streak_milestones))
      RETURNING * INTO v_player;
      IF v_tx.applied THEN
        v_total_coins := v_total_coins + v_ms.bonus_coins;
      END IF;
    END LOOP;
  END IF;

  -- 2. Resolve cascading level-up brackets & rank completions up to player's level/XP
  SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid;
  SELECT * INTO v_prog FROM public.lex_resolve_progression(
    v_tid,
    v_prev_level,
    GREATEST(v_player.level, public.lex_level_from_xp(v_player.xp))
  );
  v_total_coins := v_total_coins + COALESCE(v_prog.level_coins, 0) + COALESCE(v_prog.rank_coins, 0);

  SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid;
  RETURN jsonb_build_object(
    'coinsAwarded', v_total_coins,
    'newlyCompletedRanks', COALESCE(v_prog.completed_ranks, '[]'::jsonb),
    'player', to_jsonb(v_player)
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. Daily Reward RPC (Once/Day: Flat 30 Coins 1x or 60 Coins 2x Ad, 0 XP)
-- -----------------------------------------------------------------------------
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
    RETURN jsonb_build_object(
      'claimed', false,
      'coinsAwarded', 0,
      'coins', v_player.coins,
      'lastDailyRewardDate', v_player.last_daily_reward_date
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
   WHERE telegram_id = v_tid
  RETURNING * INTO v_player;

  RETURN jsonb_build_object(
    'claimed', true,
    'coinsAwarded', CASE WHEN v_tx.applied THEN v_awarded ELSE 0 END,
    'coins', v_player.coins,
    'lastDailyRewardDate', v_player.last_daily_reward_date
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 7. Store Purchases & Coin Packs (Fail-Closed Atomic Balance Checks)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.purchase_store_item(
  p_item_type text,
  p_item_id text,
  p_idempotency_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tid bigint := public.auth_telegram_id();
  v_player public.players%ROWTYPE;
  v_price integer;
  v_reason text;
  v_key text;
  v_already_owned boolean := false;
  v_tx record;
BEGIN
  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'player_not_found';
  END IF;

  IF p_item_type = 'theme' THEN
    v_reason := 'store_theme';
    v_price := CASE p_item_id
      WHEN 'neon' THEN 450
      WHEN 'sunset' THEN 600
      WHEN 'ocean' THEN 600
      ELSE NULL
    END;
    IF v_price IS NULL THEN
      RAISE EXCEPTION 'not_found';
    END IF;
    SELECT EXISTS(
      SELECT 1 FROM public.inventory
       WHERE telegram_id = v_tid AND item_type = 'theme' AND item_id = p_item_id AND owned = true
    ) INTO v_already_owned;
    IF v_already_owned THEN
      RAISE EXCEPTION 'already_owned';
    END IF;
    v_key := COALESCE(NULLIF(BTRIM(p_idempotency_key), ''), 'store_theme:' || p_item_id);

  ELSIF p_item_type = 'avatar' THEN
    IF p_item_id IN ('owl', 'dragon_knight') THEN
      RAISE EXCEPTION 'stars_only: Coming soon with Telegram Stars';
    END IF;
    v_reason := 'store_avatar';
    v_price := CASE p_item_id
      WHEN 'cyber_girl' THEN 300
      WHEN 'cyber_boy' THEN 300
      WHEN 'astronaut' THEN 500
      ELSE NULL
    END;
    IF v_price IS NULL THEN
      RAISE EXCEPTION 'not_found';
    END IF;
    SELECT EXISTS(
      SELECT 1 FROM public.inventory
       WHERE telegram_id = v_tid AND item_type = 'avatar' AND item_id = p_item_id AND owned = true
    ) INTO v_already_owned;
    IF v_already_owned THEN
      RAISE EXCEPTION 'already_owned';
    END IF;
    v_key := COALESCE(NULLIF(BTRIM(p_idempotency_key), ''), 'store_avatar:' || p_item_id);

  ELSIF p_item_type = 'streak_freeze' THEN
    v_reason := 'store_streak_freeze';
    v_price := 250;
    v_key := COALESCE(NULLIF(BTRIM(p_idempotency_key), ''), 'store_streak_freeze:' || gen_random_uuid()::text);

  ELSE
    RAISE EXCEPTION 'not_found';
  END IF;

  SELECT * INTO v_tx FROM public.apply_coin_transaction(
    v_tid,
    v_reason,
    -v_price,
    v_key,
    'Purchased ' || p_item_type || ': ' || p_item_id
  );

  IF p_item_type IN ('theme', 'avatar') THEN
    INSERT INTO public.inventory (telegram_id, item_type, item_id, quantity, owned, updated_at)
    VALUES (v_tid, p_item_type, p_item_id, 1, true, now())
    ON CONFLICT (telegram_id, item_type, item_id)
    DO UPDATE SET owned = true, quantity = 1, updated_at = now();
  ELSE
    UPDATE public.players
       SET streak_freezes = streak_freezes + 1,
           updated_at = now()
     WHERE telegram_id = v_tid;
  END IF;

  SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid;
  RETURN jsonb_build_object('success', true, 'player', to_jsonb(v_player));
END;
$$;

CREATE OR REPLACE FUNCTION public.credit_coin_pack(
  p_pack_id text,
  p_idempotency_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'coin_packs_disabled: Coin packs are coming soon';
END;
$$;

-- -----------------------------------------------------------------------------
-- 8. Practice Action RPC (75-Coin Hint OR Guess-Based Practice Finish + Cascading Ranks)
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.record_practice_action(text, boolean, text);
DROP FUNCTION IF EXISTS public.record_practice_action(text, boolean, text, integer);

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
-- 9. Dev Mode Test Player Wallet & Progression RPC (Scoped to Fake ID 999000111)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.dev_wallet_action(
  p_action text,
  p_amount integer DEFAULT 150,
  p_idempotency_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tid bigint := public.auth_telegram_id();
  v_player public.players%ROWTYPE;
  v_delta integer;
  v_xp_delta integer := 0;
  v_prev_level integer;
  v_next_level integer;
  v_step_xp integer;
  v_rem_xp integer;
  v_lvl integer;
  v_target_trigger integer;
  v_next_milestone integer;
  v_ms record;
  v_prog record;
  v_key text;
  v_tx record;
BEGIN
  IF v_tid IS DISTINCT FROM 999000111 THEN
    RAISE EXCEPTION 'forbidden_dev_only';
  END IF;

  SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'player_not_found';
  END IF;

  IF p_action = 'add' THEN
    v_delta := GREATEST(1, LEAST(10000, COALESCE(p_amount, 150)));
    v_key := COALESCE(NULLIF(BTRIM(p_idempotency_key), ''), 'dev_add:' || gen_random_uuid()::text);
    SELECT * INTO v_tx FROM public.apply_coin_transaction(
      v_tid,
      'dev_add',
      v_delta,
      v_key,
      'Dev Mode +Coins'
    );
    SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid;
    RETURN jsonb_build_object('success', true, 'player', to_jsonb(v_player));

  ELSIF p_action = 'reset' THEN
    v_delta := 150 - v_player.coins;
    v_key := COALESCE(NULLIF(BTRIM(p_idempotency_key), ''), 'dev_reset:' || gen_random_uuid()::text);
    SELECT * INTO v_tx FROM public.apply_coin_transaction(
      v_tid,
      'dev_reset',
      v_delta,
      v_key,
      'Dev Mode reset balance to 150'
    );
    SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid;
    RETURN jsonb_build_object('success', true, 'player', to_jsonb(v_player));

  ELSIF p_action = 'give_xp' THEN
    v_prev_level := LEAST(100, GREATEST(v_player.level, public.lex_level_from_xp(v_player.xp)));
    IF v_prev_level < 100 THEN
      v_xp_delta := GREATEST(1, LEAST(50000, COALESCE(p_amount, 50)));
      UPDATE public.players
         SET xp = xp + v_xp_delta,
             level = LEAST(100, GREATEST(level, public.lex_level_from_xp(xp + v_xp_delta))),
             updated_at = now()
       WHERE telegram_id = v_tid
      RETURNING * INTO v_player;
    END IF;
    SELECT * INTO v_prog FROM public.lex_resolve_progression(v_tid, v_prev_level, v_player.level);
    SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid;
    RETURN jsonb_build_object(
      'success', true,
      'xpDelta', v_xp_delta + COALESCE(v_prog.rank_xp, 0),
      'levelUpCoinsAwarded', COALESCE(v_prog.level_coins, 0),
      'newlyReachedLevel', v_prog.newly_reached_level,
      'newlyCompletedRanks', COALESCE(v_prog.completed_ranks, '[]'::jsonb),
      'rankCoinsAwarded', COALESCE(v_prog.rank_coins, 0),
      'rankXpAwarded', COALESCE(v_prog.rank_xp, 0),
      'player', to_jsonb(v_player)
    );

  ELSIF p_action = 'force_level_up' THEN
    v_prev_level := LEAST(100, GREATEST(v_player.level, public.lex_level_from_xp(v_player.xp)));
    IF v_prev_level < 100 THEN
      v_next_level := v_prev_level + 1;
      v_rem_xp := 0;
      FOR v_lvl IN 1..(v_next_level - 1) LOOP
        v_rem_xp := v_rem_xp + public.lex_xp_for_step(v_lvl);
      END LOOP;
      v_xp_delta := GREATEST(0, v_rem_xp - v_player.xp);
      UPDATE public.players
         SET xp = GREATEST(xp, v_rem_xp),
             level = v_next_level,
             updated_at = now()
       WHERE telegram_id = v_tid
      RETURNING * INTO v_player;
      SELECT * INTO v_prog FROM public.lex_resolve_progression(v_tid, v_prev_level, v_next_level);
    END IF;
    SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid;
    RETURN jsonb_build_object(
      'success', true,
      'xpDelta', v_xp_delta + COALESCE(v_prog.rank_xp, 0),
      'levelUpCoinsAwarded', COALESCE(v_prog.level_coins, 0),
      'newlyReachedLevel', v_prog.newly_reached_level,
      'newlyCompletedRanks', COALESCE(v_prog.completed_ranks, '[]'::jsonb),
      'rankCoinsAwarded', COALESCE(v_prog.rank_coins, 0),
      'rankXpAwarded', COALESCE(v_prog.rank_xp, 0),
      'player', to_jsonb(v_player)
    );

  ELSIF p_action = 'force_rank_up' THEN
    v_prev_level := LEAST(100, GREATEST(v_player.level, public.lex_level_from_xp(v_player.xp)));
    SELECT MIN(t.trigger_lvl) INTO v_target_trigger
    FROM (VALUES (6), (11), (16), (21), (31), (41), (51), (61), (71), (86), (100)) AS t(trigger_lvl)
    WHERE t.trigger_lvl > v_prev_level;

    IF v_target_trigger IS NOT NULL THEN
      v_rem_xp := 0;
      FOR v_lvl IN 1..(v_target_trigger - 1) LOOP
        v_rem_xp := v_rem_xp + public.lex_xp_for_step(v_lvl);
      END LOOP;
      v_xp_delta := GREATEST(0, v_rem_xp - v_player.xp);
      UPDATE public.players
         SET xp = GREATEST(xp, v_rem_xp),
             level = v_target_trigger,
             updated_at = now()
       WHERE telegram_id = v_tid
      RETURNING * INTO v_player;
      SELECT * INTO v_prog FROM public.lex_resolve_progression(v_tid, v_prev_level, v_target_trigger);
    END IF;
    SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid;
    RETURN jsonb_build_object(
      'success', true,
      'xpDelta', v_xp_delta + COALESCE(v_prog.rank_xp, 0),
      'levelUpCoinsAwarded', COALESCE(v_prog.level_coins, 0),
      'newlyReachedLevel', v_prog.newly_reached_level,
      'newlyCompletedRanks', COALESCE(v_prog.completed_ranks, '[]'::jsonb),
      'rankCoinsAwarded', COALESCE(v_prog.rank_coins, 0),
      'rankXpAwarded', COALESCE(v_prog.rank_xp, 0),
      'player', to_jsonb(v_player)
    );

  ELSIF p_action = 'force_streak_milestone' THEN
    v_prev_level := LEAST(100, GREATEST(v_player.level, public.lex_level_from_xp(v_player.xp)));
    IF NOT (7 = ANY(v_player.claimed_streak_milestones)) THEN
      v_next_milestone := 7;
    ELSIF NOT (14 = ANY(v_player.claimed_streak_milestones)) THEN
      v_next_milestone := 14;
    ELSIF NOT (30 = ANY(v_player.claimed_streak_milestones)) THEN
      v_next_milestone := 30;
    ELSE
      v_next_milestone := 45;
      WHILE v_next_milestone = ANY(v_player.claimed_streak_milestones) LOOP
        v_next_milestone := v_next_milestone + 15;
      END LOOP;
    END IF;

    SELECT * INTO v_ms FROM public.lex_streak_milestone_reward(v_next_milestone);
    SELECT * INTO v_tx FROM public.apply_coin_transaction(
      v_tid,
      'streak_milestone',
      v_ms.bonus_coins,
      'streak_milestone:' || v_next_milestone::text,
      v_next_milestone::text || '-day streak milestone (Dev)'
    );
    UPDATE public.players
       SET streak = GREATEST(streak, v_next_milestone),
           best_streak = GREATEST(best_streak, v_next_milestone),
           claimed_streak_milestones = array_append(claimed_streak_milestones, v_next_milestone),
           xp = CASE WHEN level < 100 THEN xp + v_ms.bonus_xp ELSE xp END,
           level = CASE WHEN level < 100 THEN LEAST(100, GREATEST(level, public.lex_level_from_xp(xp + v_ms.bonus_xp))) ELSE level END,
           updated_at = now()
     WHERE telegram_id = v_tid
       AND NOT (v_next_milestone = ANY(claimed_streak_milestones))
    RETURNING * INTO v_player;

    SELECT * INTO v_prog FROM public.lex_resolve_progression(v_tid, v_prev_level, v_player.level);
    SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid;
    RETURN jsonb_build_object(
      'success', true,
      'milestoneDayReached', v_next_milestone,
      'streakMilestoneBonus', v_ms.bonus_coins,
      'streakMilestoneXpBonus', CASE WHEN v_prev_level < 100 THEN v_ms.bonus_xp ELSE 0 END,
      'levelUpCoinsAwarded', COALESCE(v_prog.level_coins, 0),
      'newlyReachedLevel', v_prog.newly_reached_level,
      'newlyCompletedRanks', COALESCE(v_prog.completed_ranks, '[]'::jsonb),
      'rankCoinsAwarded', COALESCE(v_prog.rank_coins, 0),
      'rankXpAwarded', COALESCE(v_prog.rank_xp, 0),
      'player', to_jsonb(v_player)
    );

  ELSE
    RAISE EXCEPTION 'invalid_dev_action';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_progression_rewards(integer[], integer[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.claim_daily_reward(date, boolean, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.purchase_store_item(text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.credit_coin_pack(text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_practice_action(text, boolean, text, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.dev_wallet_action(text, integer, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.claim_progression_rewards(integer[], integer[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_daily_reward(date, boolean, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.purchase_store_item(text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.credit_coin_pack(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_practice_action(text, boolean, text, integer) TO authenticated;

NOTIFY pgrst, 'reload schema';
