-- =============================================================================
-- Friendly Match (Part 5): Join Room Preview RPC & Host Metadata
-- =============================================================================
-- Safety audit summary:
--   - Zero DROP, zero TRUNCATE, zero DELETE statements.
--   - Does NOT modify any existing live-game table or function.
--   - Adds read-only public.preview_friendly_room(p_room_code) so invited
--     friends see host name, host avatar, player count, countdown, and players
--     already in the room BEFORE joining (never reveals secret word or guesses).
--   - Updates public.get_friendly_room_state(p_room_code) to include host
--     display name, host avatar, and per-player isHost flag for the Room Ready
--     10-slot player grid.
-- =============================================================================

-- Function 1: preview_friendly_room(p_room_code)
-- Read-only preview called when a friend opens a Match Room invite link.
-- Returns room status (open / full / expired / not_found), host name & avatar,
-- player count, expiry timestamps, and current players BEFORE the user joins.
-- Never exposes the secret word or any player's guesses.
CREATE OR REPLACE FUNCTION public.preview_friendly_room(p_room_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tid bigint := public.auth_telegram_id();
  v_code text := public.lex_normalize_room_code(p_room_code);
  v_room public.friend_rooms%ROWTYPE;
  v_me public.friend_room_players%ROWTYPE;
  v_already_joined boolean := false;
  v_player_count integer := 0;
  v_is_expired boolean := false;
  v_room_status text := 'open';
  v_host_name text := 'Host';
  v_host_avatar text := 'headset_boy';
  v_players jsonb := '[]'::jsonb;
BEGIN
  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  IF v_code IS NULL THEN
    RETURN jsonb_build_object(
      'roomStatus', 'not_found',
      'roomCode', upper(btrim(COALESCE(p_room_code, ''))),
      'createdAt', NULL,
      'expiresAt', NULL,
      'isExpired', false,
      'playerCount', 0,
      'maxPlayers', 10,
      'hostDisplayName', 'Host',
      'hostAvatar', 'headset_boy',
      'alreadyJoined', false,
      'myStatus', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  SELECT * INTO v_room
  FROM public.friend_rooms
  WHERE room_code = v_code;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'roomStatus', 'not_found',
      'roomCode', v_code,
      'createdAt', NULL,
      'expiresAt', NULL,
      'isExpired', false,
      'playerCount', 0,
      'maxPlayers', 10,
      'hostDisplayName', 'Host',
      'hostAvatar', 'headset_boy',
      'alreadyJoined', false,
      'myStatus', NULL,
      'players', '[]'::jsonb
    );
  END IF;

  SELECT * INTO v_me
  FROM public.friend_room_players
  WHERE room_id = v_room.id AND player_id = v_tid;
  v_already_joined := FOUND;

  SELECT count(*)::integer INTO v_player_count
  FROM public.friend_room_players
  WHERE room_id = v_room.id;

  v_is_expired := now() > v_room.expires_at;

  SELECT
    COALESCE(NULLIF(btrim(p.display_name), ''), 'Host'),
    COALESCE(p.avatar, 'headset_boy')
  INTO v_host_name, v_host_avatar
  FROM public.players p
  WHERE p.telegram_id = v_room.creator_telegram_id;

  IF v_host_name IS NULL THEN
    v_host_name := 'Host';
  END IF;
  IF v_host_avatar IS NULL THEN
    v_host_avatar := 'headset_boy';
  END IF;

  IF v_already_joined THEN
    IF v_me.status = 'joined' AND v_me.started_at IS NULL AND v_is_expired THEN
      v_room_status := 'expired';
    ELSE
      v_room_status := 'open';
    END IF;
  ELSIF v_is_expired THEN
    v_room_status := 'expired';
  ELSIF v_player_count >= 10 THEN
    v_room_status := 'full';
  ELSE
    v_room_status := 'open';
  END IF;

  SELECT COALESCE(jsonb_agg(item), '[]'::jsonb)
  INTO v_players
  FROM (
    SELECT jsonb_build_object(
      'displayName', COALESCE(NULLIF(btrim(p.display_name), ''), frp.display_name, 'Player'),
      'avatar', COALESCE(p.avatar, 'headset_boy'),
      'isHost', (frp.player_id = v_room.creator_telegram_id),
      'isCurrentPlayer', (frp.player_id = v_tid)
    ) AS item
    FROM public.friend_room_players frp
    LEFT JOIN public.players p ON p.telegram_id = frp.player_id
    WHERE frp.room_id = v_room.id
    ORDER BY (frp.player_id = v_room.creator_telegram_id) DESC, frp.joined_at ASC
  ) members;

  RETURN jsonb_build_object(
    'roomStatus', v_room_status,
    'roomCode', v_room.room_code,
    'createdAt', v_room.created_at,
    'expiresAt', v_room.expires_at,
    'isExpired', v_is_expired,
    'playerCount', v_player_count,
    'maxPlayers', 10,
    'hostDisplayName', v_host_name,
    'hostAvatar', v_host_avatar,
    'alreadyJoined', v_already_joined,
    'myStatus', CASE WHEN v_already_joined THEN v_me.status ELSE NULL END,
    'players', v_players
  );
END;
$$;

-- Function 2: get_friendly_room_state(p_room_code)
-- Returns the authenticated player's active Match Room board state and live
-- ranked leaderboard (solved by fewer guesses then faster time, playing,
-- waiting, missed), plus hostDisplayName, hostAvatar, and per-row isHost flag.
-- Only touches Friendly Match room tables; leaves all Daily/Practice live-game
-- tables and functions completely untouched.
CREATE OR REPLACE FUNCTION public.get_friendly_room_state(p_room_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tid bigint := public.auth_telegram_id();
  v_code text := public.lex_normalize_room_code(p_room_code);
  v_room public.friend_rooms%ROWTYPE;
  v_me public.friend_room_players%ROWTYPE;
  v_player_count integer := 0;
  v_leaderboard jsonb := '[]'::jsonb;
  v_finished boolean := false;
  v_live_elapsed integer := 0;
  v_host_name text := 'Host';
  v_host_avatar text := 'headset_boy';
BEGIN
  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  IF v_code IS NULL THEN
    RAISE EXCEPTION 'room_not_found';
  END IF;

  SELECT * INTO v_room
  FROM public.friend_rooms
  WHERE room_code = v_code;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'room_not_found';
  END IF;

  SELECT * INTO v_me
  FROM public.friend_room_players
  WHERE room_id = v_room.id AND player_id = v_tid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_in_room';
  END IF;

  SELECT count(*)::integer INTO v_player_count
  FROM public.friend_room_players
  WHERE room_id = v_room.id;

  SELECT
    COALESCE(NULLIF(btrim(p.display_name), ''), 'Host'),
    COALESCE(p.avatar, 'headset_boy')
  INTO v_host_name, v_host_avatar
  FROM public.players p
  WHERE p.telegram_id = v_room.creator_telegram_id;

  v_finished := v_me.status IN ('solved', 'missed');

  IF v_finished THEN
    v_live_elapsed := v_me.time_taken_seconds;
  ELSIF v_me.started_at IS NOT NULL THEN
    v_live_elapsed := GREATEST(
      0,
      LEAST(86400, ROUND(EXTRACT(EPOCH FROM (now() - v_me.started_at)))::integer)
    );
  ELSE
    v_live_elapsed := 0;
  END IF;

  -- Never expose opponent guess letters or secret word in leaderboard rows
  SELECT COALESCE(jsonb_agg(row_obj), '[]'::jsonb)
  INTO v_leaderboard
  FROM (
    SELECT jsonb_build_object(
      'isCurrentPlayer', (frp.player_id = v_tid),
      'isHost', (frp.player_id = v_room.creator_telegram_id),
      'displayName', COALESCE(NULLIF(btrim(p.display_name), ''), frp.display_name, 'Player'),
      'avatar', COALESCE(p.avatar, 'headset_boy'),
      'guessCount', frp.guess_count,
      'solved', frp.solved,
      'status', frp.status,
      'timeTakenSeconds', CASE
        WHEN frp.status IN ('solved', 'missed') THEN frp.time_taken_seconds
        WHEN frp.started_at IS NOT NULL THEN GREATEST(0, LEAST(86400, ROUND(EXTRACT(EPOCH FROM (now() - frp.started_at)))::integer))
        ELSE 0
      END,
      'rank', CASE
        WHEN frp.status = 'solved' THEN ROW_NUMBER() OVER (
          PARTITION BY (frp.status = 'solved')
          ORDER BY frp.guess_count ASC, frp.time_taken_seconds ASC, frp.finished_at ASC, frp.joined_at ASC
        )
        ELSE NULL
      END,
      'joinedAt', frp.joined_at,
      'finishedAt', frp.finished_at
    ) AS row_obj
    FROM public.friend_room_players frp
    LEFT JOIN public.players p ON p.telegram_id = frp.player_id
    WHERE frp.room_id = v_room.id
    ORDER BY
      CASE frp.status
        WHEN 'solved' THEN 0
        WHEN 'playing' THEN 1
        WHEN 'joined' THEN 2
        ELSE 3
      END ASC,
      CASE WHEN frp.status = 'solved' THEN frp.guess_count ELSE 99 END ASC,
      CASE WHEN frp.status = 'solved' THEN frp.time_taken_seconds ELSE 999999 END ASC,
      COALESCE(frp.finished_at, frp.joined_at) ASC
  ) ranked;

  RETURN jsonb_build_object(
    'roomCode', v_room.room_code,
    'createdAt', v_room.created_at,
    'expiresAt', v_room.expires_at,
    'isExpired', (now() > v_room.expires_at),
    'playerCount', v_player_count,
    'maxPlayers', 10,
    'isCreator', (v_room.creator_telegram_id = v_tid),
    'hostDisplayName', COALESCE(v_host_name, 'Host'),
    'hostAvatar', COALESCE(v_host_avatar, 'headset_boy'),
    'playerState', jsonb_build_object(
      'guesses', v_me.guesses,
      'evaluations', v_me.evaluations,
      'guessCount', v_me.guess_count,
      'solved', v_me.solved,
      'status', v_me.status,
      'timeTakenSeconds', v_live_elapsed,
      'startedAt', v_me.started_at,
      'finishedAt', v_me.finished_at,
      'answerWord', CASE WHEN v_finished THEN v_room.word ELSE NULL END
    ),
    'leaderboard', v_leaderboard
  );
END;
$$;

-- Restrict preview_friendly_room execution to authenticated Telegram players
REVOKE ALL ON FUNCTION public.preview_friendly_room(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.preview_friendly_room(text) TO authenticated;

-- Tell PostgREST to reload the schema cache so the new RPC is immediately callable
NOTIFY pgrst, 'reload schema';
