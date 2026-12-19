-- =============================================================================
-- DailyLex Migration: Remove Achievements from Active RPCs
-- =============================================================================
-- Scope (per project decisions):
--   * Removes the legacy 3-arg claim_progression_rewards overload that accepted
--     p_achievement_ids and replaces it with a 2-arg version (p_levels, p_milestones).
--   * Keeps public.players.claimed_achievements dormant (NO DROP COLUMN).
--   * Keeps historical 'achievement' rows in public.coin_transactions untouched
--     (NO DELETE, and 'achievement' stays permitted in the CHECK constraint).
--   * Preserves streak milestones (7, 14, 30, then every 15 days), level-up
--     coin brackets, and rank completion bonuses identically.
--
-- Deployment order:
--   1. Run this SQL file in the Supabase SQL Editor.
--   2. Redeploy the `award-coins` Edge Function.
-- =============================================================================

-- Drop the legacy 3-argument signature so PostgREST has no overload ambiguity.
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

REVOKE ALL ON FUNCTION public.claim_progression_rewards(integer[], integer[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_progression_rewards(integer[], integer[]) TO authenticated;

NOTIFY pgrst, 'reload schema';
