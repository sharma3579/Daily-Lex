-- =============================================================================
-- Friendly Match (Part 4 of 4): Optional 3-Day Room Cleanup Helper
-- =============================================================================
-- Safety audit summary:
--   - Zero DROP, zero TRUNCATE statements.
--   - Strictly deletes ONLY old rows (> 3 days old) from:
--       1. public.friend_room_players
--       2. public.friend_rooms
--   - Never touches public.friend_match_history, public.friend_answer_words,
--     public.players, public.daily_*, or any other table.
--   - Revoked from PUBLIC, anon, and authenticated (service_role / SQL / cron only).
-- =============================================================================

CREATE OR REPLACE FUNCTION public.cleanup_expired_friendly_rooms()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted_rooms integer := 0;
BEGIN
  DELETE FROM public.friend_room_players frp
  USING public.friend_rooms fr
  WHERE frp.room_id = fr.id
    AND fr.created_at < now() - interval '3 days';

  DELETE FROM public.friend_rooms
  WHERE created_at < now() - interval '3 days';

  GET DIAGNOSTICS v_deleted_rooms = ROW_COUNT;
  RETURN v_deleted_rooms;
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_expired_friendly_rooms() FROM PUBLIC, anon, authenticated;

-- Optional: if pg_cron is enabled in your Supabase project, you can run once:
-- SELECT cron.schedule(
--   'cleanup-friendly-rooms-daily',
--   '15 3 * * *',
--   $$SELECT public.cleanup_expired_friendly_rooms();$$
-- );
