-- =============================================================================
-- DailyLex Telegram Stars (XTR) Payments Schema (Supabase Postgres)
-- =============================================================================
-- Safety rules:
-- - Run Parts 1 through 10 in order in the Supabase SQL Editor.
-- - ZERO DROP TABLE, DROP COLUMN, DELETE, or TRUNCATE statements.
-- - Note: Part 5 refreshes coin_transactions_reason_check using the exact same
--   DROP CONSTRAINT + ADD CONSTRAINT pattern used in wallet_schema.sql and
--   invites_schema.sql. No rows are ever deleted or modified.
-- - PAYMENTS_ENABLED defaults to FALSE so no real or test orders can be created
--   until you explicitly flip the row in public.app_settings.
-- =============================================================================


-- =============================================================================
-- PART 1: Master switch table (PAYMENTS_ENABLED = false by default)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.app_settings (
  key text PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT false,
  note text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.app_settings (key, enabled, note)
VALUES (
  'PAYMENTS_ENABLED',
  false,
  'Master switch for Telegram Stars (XTR) payments. Flip to true on launch day.'
)
ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;


-- =============================================================================
-- PART 2: Server-side Stars catalog (single source of truth for prices & coins)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.star_catalog (
  item_id text PRIMARY KEY,
  item_type text NOT NULL CHECK (item_type IN ('coin_pack', 'avatar')),
  title text NOT NULL,
  description text NOT NULL,
  stars_amount integer NOT NULL CHECK (stars_amount > 0),
  coins_amount integer NOT NULL CHECK (coins_amount >= 0),
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.star_catalog (item_id, item_type, title, description, stars_amount, coins_amount, active, sort_order)
VALUES
  ('coins_500', 'coin_pack', '500 DailyLex Coins', 'Adds 500 coins to your DailyLex wallet.', 25, 500, true, 1),
  ('coins_1500', 'coin_pack', '1,500 DailyLex Coins', 'Adds 1,500 coins to your DailyLex wallet.', 65, 1500, true, 2),
  ('coins_3500', 'coin_pack', '3,500 DailyLex Coins', 'Adds 3,500 coins to your DailyLex wallet.', 140, 3500, true, 3),
  ('owl', 'avatar', 'Owl Avatar', 'Unlocks the Owl avatar for your profile and leaderboard.', 20, 0, true, 4),
  ('dragon_knight', 'avatar', 'Dragon Knight Avatar', 'Unlocks the Dragon Knight avatar for your profile and leaderboard.', 50, 0, true, 5)
ON CONFLICT (item_id) DO UPDATE SET
  item_type = EXCLUDED.item_type,
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  stars_amount = EXCLUDED.stars_amount,
  coins_amount = EXCLUDED.coins_amount,
  active = EXCLUDED.active,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();

ALTER TABLE public.star_catalog ENABLE ROW LEVEL SECURITY;


-- =============================================================================
-- PART 3: star_orders table & indexes (no direct client access)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.star_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player bigint NOT NULL REFERENCES public.players(telegram_id),
  item_id text NOT NULL REFERENCES public.star_catalog(item_id),
  item_type text NOT NULL CHECK (item_type IN ('coin_pack', 'avatar')),
  stars_amount integer NOT NULL CHECK (stars_amount > 0),
  coins_amount integer NOT NULL CHECK (coins_amount >= 0),
  status text NOT NULL DEFAULT 'created' CHECK (
    status IN (
      'created',
      'pre_checkout_ok',
      'paid',
      'delivered',
      'expired',
      'cancelled',
      'refunded',
      'failed'
    )
  ),
  invoice_link text,
  telegram_payment_charge_id text UNIQUE,
  provider_payment_charge_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz,
  delivered_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '15 minutes'),
  notified_at timestamptz,
  error_note text
);

-- Guarantees at most ONE open order per (player, item_id)
CREATE UNIQUE INDEX IF NOT EXISTS star_orders_one_open_per_player_item_idx
  ON public.star_orders (player, item_id)
  WHERE status IN ('created', 'pre_checkout_ok');

CREATE INDEX IF NOT EXISTS star_orders_player_unnotified_idx
  ON public.star_orders (player, status, notified_at)
  WHERE status = 'delivered' AND notified_at IS NULL;

CREATE INDEX IF NOT EXISTS star_orders_status_created_idx
  ON public.star_orders (status, created_at);

ALTER TABLE public.star_orders ENABLE ROW LEVEL SECURITY;


-- =============================================================================
-- PART 4: Cross-device Terms of Use acceptance on public.players
-- =============================================================================
ALTER TABLE public.players
  ADD COLUMN IF NOT EXISTS stars_terms_accepted_at timestamptz;

CREATE OR REPLACE FUNCTION public.accept_stars_terms()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tid bigint := public.auth_telegram_id();
  v_accepted_at timestamptz;
BEGIN
  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  UPDATE public.players
     SET stars_terms_accepted_at = COALESCE(stars_terms_accepted_at, now()),
         updated_at = now()
   WHERE telegram_id = v_tid
  RETURNING stars_terms_accepted_at INTO v_accepted_at;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'player_not_found';
  END IF;

  RETURN jsonb_build_object(
    'accepted', true,
    'starsTermsAcceptedAt', v_accepted_at
  );
END;
$$;


-- =============================================================================
-- PART 5: Refresh coin_transactions reason CHECK to add star_purchase & star_refund
-- (Same DROP CONSTRAINT + ADD CONSTRAINT pattern as wallet_schema/invites_schema)
-- =============================================================================
DO $$
DECLARE
  v_conname text;
BEGIN
  SELECT conname INTO v_conname
  FROM pg_constraint
  WHERE conrelid = 'public.coin_transactions'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%daily_reward%'
    AND pg_get_constraintdef(oid) NOT LIKE '%star_purchase%'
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
        'star_purchase',
        'star_refund',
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


-- =============================================================================
-- PART 6: Atomic, idempotent delivery function (service_role / webhook only)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.deliver_star_order(
  p_order_id uuid,
  p_telegram_id bigint,
  p_currency text,
  p_total_amount integer,
  p_telegram_payment_charge_id text,
  p_provider_payment_charge_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.star_orders%ROWTYPE;
  v_existing_charge_order public.star_orders%ROWTYPE;
  v_late_note text := '';
  v_tx record;
  v_new_balance integer;
BEGIN
  IF p_order_id IS NULL OR p_telegram_id IS NULL OR NULLIF(BTRIM(p_telegram_payment_charge_id), '') IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_arguments');
  END IF;

  -- Global charge ID idempotency check
  SELECT * INTO v_existing_charge_order
  FROM public.star_orders
  WHERE telegram_payment_charge_id = p_telegram_payment_charge_id;

  IF FOUND AND v_existing_charge_order.status = 'delivered' THEN
    RETURN jsonb_build_object(
      'ok', true,
      'duplicate', true,
      'status', 'delivered',
      'orderId', v_existing_charge_order.id
    );
  END IF;

  -- Lock order row to prevent pre-checkout / webhook races
  SELECT * INTO v_order
  FROM public.star_orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'order_not_found');
  END IF;

  -- Already delivered or refunded? Do nothing and return OK (idempotent)
  IF v_order.status = 'delivered' THEN
    RETURN jsonb_build_object(
      'ok', true,
      'duplicate', true,
      'status', 'delivered',
      'orderId', v_order.id
    );
  END IF;

  IF v_order.status = 'refunded' THEN
    RETURN jsonb_build_object(
      'ok', true,
      'duplicate', true,
      'status', 'refunded',
      'orderId', v_order.id
    );
  END IF;

  -- Strictly verify user, currency, and exact Stars amount
  IF v_order.player <> p_telegram_id THEN
    UPDATE public.star_orders
       SET error_note = COALESCE(error_note || '; ', '') || 'mismatch_user:' || p_telegram_id::text
     WHERE id = v_order.id;
    RETURN jsonb_build_object('ok', false, 'reason', 'user_mismatch');
  END IF;

  IF p_currency <> 'XTR' THEN
    UPDATE public.star_orders
       SET error_note = COALESCE(error_note || '; ', '') || 'mismatch_currency:' || COALESCE(p_currency, '')
     WHERE id = v_order.id;
    RETURN jsonb_build_object('ok', false, 'reason', 'currency_mismatch');
  END IF;

  IF p_total_amount <> v_order.stars_amount THEN
    UPDATE public.star_orders
       SET error_note = COALESCE(error_note || '; ', '') || 'mismatch_amount:' || p_total_amount::text
     WHERE id = v_order.id;
    RETURN jsonb_build_object('ok', false, 'reason', 'amount_mismatch');
  END IF;

  IF v_order.status = 'expired' OR now() > v_order.expires_at THEN
    v_late_note := 'late_payment_after_expiry';
  END IF;

  -- First persist payment charge ID so a paid order is NEVER lost silently
  UPDATE public.star_orders
     SET status = 'paid',
         paid_at = COALESCE(paid_at, now()),
         telegram_payment_charge_id = p_telegram_payment_charge_id,
         provider_payment_charge_id = COALESCE(p_provider_payment_charge_id, provider_payment_charge_id),
         error_note = CASE
           WHEN v_late_note <> '' THEN COALESCE(error_note || '; ', '') || v_late_note
           ELSE error_note
         END
   WHERE id = v_order.id;

  -- Atomic delivery with subtransaction rollback guard
  BEGIN
    IF v_order.item_type = 'coin_pack' THEN
      SELECT * INTO v_tx FROM public.apply_coin_transaction(
        v_order.player,
        'star_purchase',
        v_order.coins_amount,
        'star_purchase:' || v_order.id::text,
        'Telegram Stars purchase: ' || v_order.item_id || ' (' || v_order.stars_amount::text || ' XTR)'
      );
      v_new_balance := v_tx.balance_after;
    ELSIF v_order.item_type = 'avatar' THEN
      INSERT INTO public.inventory (telegram_id, item_type, item_id, quantity, owned, updated_at)
      VALUES (v_order.player, 'avatar', v_order.item_id, 1, true, now())
      ON CONFLICT (telegram_id, item_type, item_id)
      DO UPDATE SET owned = true, quantity = 1, updated_at = now();

      SELECT coins INTO v_new_balance FROM public.players WHERE telegram_id = v_order.player;
    ELSE
      RAISE EXCEPTION 'invalid_item_type:%', v_order.item_type;
    END IF;

    UPDATE public.star_orders
       SET status = 'delivered',
           delivered_at = now()
     WHERE id = v_order.id;

    RETURN jsonb_build_object(
      'ok', true,
      'duplicate', false,
      'status', 'delivered',
      'orderId', v_order.id,
      'itemId', v_order.item_id,
      'itemType', v_order.item_type,
      'coinsAmount', v_order.coins_amount,
      'starsAmount', v_order.stars_amount,
      'newBalance', v_new_balance,
      'latePayment', v_late_note <> ''
    );
  EXCEPTION WHEN OTHERS THEN
    -- Keep status = 'paid' with error_note so admin can see and retry delivery
    UPDATE public.star_orders
       SET status = 'paid',
           error_note = COALESCE(error_note || '; ', '') || 'delivery_failed:' || SQLERRM
     WHERE id = v_order.id;

    RETURN jsonb_build_object(
      'ok', false,
      'reason', 'delivery_failed',
      'orderId', v_order.id,
      'error', SQLERRM
    );
  END;
END;
$$;


-- =============================================================================
-- PART 7: Admin refund helpers (service_role only)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.prepare_star_refund(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.star_orders%ROWTYPE;
  v_player public.players%ROWTYPE;
BEGIN
  SELECT * INTO v_order FROM public.star_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'order_not_found');
  END IF;

  IF v_order.status = 'refunded' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_refunded');
  END IF;

  IF v_order.status <> 'delivered' OR NULLIF(BTRIM(v_order.telegram_payment_charge_id), '') IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'order_not_refundable', 'status', v_order.status);
  END IF;

  SELECT * INTO v_player FROM public.players WHERE telegram_id = v_order.player FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'player_not_found');
  END IF;

  IF v_order.item_type = 'coin_pack' AND v_player.coins < v_order.coins_amount THEN
    RETURN jsonb_build_object(
      'ok', false,
      'reason', 'insufficient_coins',
      'requiredCoins', v_order.coins_amount,
      'currentCoins', v_player.coins
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'orderId', v_order.id,
    'player', v_order.player,
    'itemId', v_order.item_id,
    'itemType', v_order.item_type,
    'starsAmount', v_order.stars_amount,
    'coinsAmount', v_order.coins_amount,
    'telegramPaymentChargeId', v_order.telegram_payment_charge_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.finalize_star_refund(p_order_id uuid, p_admin_note text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.star_orders%ROWTYPE;
  v_player public.players%ROWTYPE;
  v_tx record;
  v_new_balance integer;
BEGIN
  SELECT * INTO v_order FROM public.star_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'order_not_found');
  END IF;

  IF v_order.status = 'refunded' THEN
    RETURN jsonb_build_object('ok', true, 'duplicate', true, 'status', 'refunded');
  END IF;

  SELECT * INTO v_player FROM public.players WHERE telegram_id = v_order.player FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'player_not_found');
  END IF;

  IF v_order.item_type = 'coin_pack' THEN
    SELECT * INTO v_tx FROM public.apply_coin_transaction(
      v_order.player,
      'star_refund',
      -v_order.coins_amount,
      'star_refund:' || v_order.id::text,
      COALESCE(p_admin_note, 'Refund for Telegram Stars order ' || v_order.id::text)
    );
    v_new_balance := v_tx.balance_after;
  ELSIF v_order.item_type = 'avatar' THEN
    UPDATE public.inventory
       SET owned = false,
           quantity = 0,
           updated_at = now()
     WHERE telegram_id = v_order.player
       AND item_type = 'avatar'
       AND item_id = v_order.item_id;

    -- Unequip if currently active
    UPDATE public.players
       SET avatar = 'headset_boy',
           updated_at = now()
     WHERE telegram_id = v_order.player
       AND avatar = v_order.item_id;

    SELECT coins INTO v_new_balance FROM public.players WHERE telegram_id = v_order.player;
  END IF;

  UPDATE public.star_orders
     SET status = 'refunded',
         error_note = COALESCE(error_note || '; ', '') || COALESCE(p_admin_note, 'refunded_by_admin')
   WHERE id = v_order.id;

  RETURN jsonb_build_object(
    'ok', true,
    'status', 'refunded',
    'orderId', v_order.id,
    'newBalance', v_new_balance
  );
END;
$$;


-- =============================================================================
-- PART 8: Update equip_cosmetic to allow Stars avatars ONLY when owned
-- (purchase_store_item stays unchanged: coin purchases of owl/dragon_knight stay blocked)
-- =============================================================================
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
    IF p_item_id NOT IN (
      'headset_boy', 'headset_girl', 'cyber_girl', 'cyber_boy', 'astronaut',
      'owl', 'dragon_knight', 'headset', 'gamer', 'cyber'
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


-- =============================================================================
-- PART 9: Safe player read RPCs & updated get_player_bootstrap
-- (Preserves publicUid, streakEvent, inviteSummary from public_uid_schema.sql)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.get_star_store_status()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tid bigint := public.auth_telegram_id();
  v_enabled boolean := false;
  v_terms_at timestamptz := NULL;
BEGIN
  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  SELECT COALESCE(enabled, false)
    INTO v_enabled
    FROM public.app_settings
   WHERE key = 'PAYMENTS_ENABLED';

  SELECT stars_terms_accepted_at
    INTO v_terms_at
    FROM public.players
   WHERE telegram_id = v_tid;

  RETURN jsonb_build_object(
    'paymentsEnabled', COALESCE(v_enabled, false),
    'starsTermsAcceptedAt', v_terms_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_unnotified_star_orders()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tid bigint := public.auth_telegram_id();
  v_orders jsonb;
BEGIN
  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'orderId', o.id,
    'itemId', o.item_id,
    'itemType', o.item_type,
    'starsAmount', o.stars_amount,
    'coinsAmount', o.coins_amount,
    'deliveredAt', o.delivered_at
  ) ORDER BY o.delivered_at ASC), '[]'::jsonb)
  INTO v_orders
  FROM public.star_orders o
  WHERE o.player = v_tid
    AND o.status = 'delivered'
    AND o.notified_at IS NULL;

  RETURN jsonb_build_object('orders', v_orders);
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_star_orders_notified(p_order_ids uuid[])
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tid bigint := public.auth_telegram_id();
  v_updated integer := 0;
BEGIN
  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  UPDATE public.star_orders
     SET notified_at = now()
   WHERE player = v_tid
     AND id = ANY(p_order_ids)
     AND status = 'delivered'
     AND notified_at IS NULL;

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN jsonb_build_object('updated', v_updated);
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
  v_streak_event jsonb := jsonb_build_object('type', 'none');
  v_payments_enabled boolean := false;
BEGIN
  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  IF v_target_date > v_ist_today OR v_target_date < (v_ist_today - 1) THEN
    v_target_date := v_ist_today;
  END IF;

  v_streak_event := public.lex_reconcile_player_streak(v_tid, v_ist_today);

  SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'player_not_found';
  END IF;

  SELECT COALESCE(enabled, false)
    INTO v_payments_enabled
    FROM public.app_settings
   WHERE key = 'PAYMENTS_ENABLED';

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
      'paymentsEnabled', COALESCE(v_payments_enabled, false),
      'starsTermsAcceptedAt', v_player.stars_terms_accepted_at,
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
    'paymentsEnabled', COALESCE(v_payments_enabled, false),
    'starsTermsAcceptedAt', v_player.stars_terms_accepted_at,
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
-- PART 10: Permissions, schema reload & manual admin helper queries
-- =============================================================================
REVOKE ALL ON TABLE public.app_settings FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.star_catalog FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.star_orders FROM PUBLIC, anon, authenticated;
REVOKE UPDATE (stars_terms_accepted_at) ON public.players FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.deliver_star_order(uuid, bigint, text, integer, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prepare_star_refund(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.finalize_star_refund(uuid, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.deliver_star_order(uuid, bigint, text, integer, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.prepare_star_refund(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.finalize_star_refund(uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.accept_stars_terms() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_star_store_status() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_unnotified_star_orders() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.mark_star_orders_notified(uuid[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.equip_cosmetic(text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_player_bootstrap(date) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.accept_stars_terms() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_star_store_status() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_unnotified_star_orders() TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_star_orders_notified(uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.equip_cosmetic(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_player_bootstrap(date) TO authenticated;

NOTIFY pgrst, 'reload schema';

-- -----------------------------------------------------------------------------
-- ADMIN REFERENCE QUERIES (run manually only when needed — NOT part of setup):
--
-- 1. Turn payments ON on launch day (no redeploy needed):
--    UPDATE public.app_settings SET enabled = true, updated_at = now() WHERE key = 'PAYMENTS_ENABLED';
--
-- 2. Turn payments OFF immediately (emergency kill switch):
--    UPDATE public.app_settings SET enabled = false, updated_at = now() WHERE key = 'PAYMENTS_ENABLED';
--
-- 3. List stuck open orders older than 30 minutes OR paid-but-undelivered orders:
--    SELECT id, player, item_id, item_type, stars_amount, status, created_at, paid_at, expires_at, telegram_payment_charge_id, error_note
--    FROM public.star_orders
--    WHERE (status IN ('created', 'pre_checkout_ok') AND created_at < now() - interval '30 minutes')
--       OR status = 'paid'
--    ORDER BY created_at DESC;
-- -----------------------------------------------------------------------------
