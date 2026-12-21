-- =============================================================================
-- DailyLex Store Avatars Update — Complete Replacement SQL (Safe, Non-Destructive)
-- - Replaces earlier avatar SQL. Run Parts 1, 2, and 3 in order in Supabase SQL Editor.
-- - Store order:
--     1. headset_boy   (Free starter)
--     2. headset_girl  (Free starter)
--     3. cyber_girl    (300 coins)
--     4. cyber_boy     (300 coins)
--     5. astronaut     (500 coins)
--     6. owl           (Locked — 20 Telegram Stars, coin purchase rejected)
--     7. dragon_knight (Locked — 50 Telegram Stars, coin purchase rejected)
-- - Keeps legacy IDs ('headset', 'gamer', 'cyber') working seamlessly.
-- - Zero DROP TABLE, DROP COLUMN, TRUNCATE, or DELETE statements.
-- After running this SQL, redeploy ONLY the `telegram-auth` Edge Function.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- PART 1: Update public.purchase_store_item
-- (cyber_girl = 300, cyber_boy = 300, astronaut = 500; reject owl & dragon_knight)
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

-- -----------------------------------------------------------------------------
-- PART 2: Update public.equip_cosmetic
-- (Free starters: headset_boy, headset_girl + legacy headset, gamer;
--  Coin avatars: cyber_girl, cyber_boy (also accepts legacy cyber), astronaut;
--  Rejects owl & dragon_knight while Star-locked)
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- PART 3: Permissions & PostgREST Schema Reload
-- -----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.purchase_store_item(text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.equip_cosmetic(text, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.purchase_store_item(text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.equip_cosmetic(text, text) TO authenticated;

NOTIFY pgrst, 'reload schema';
