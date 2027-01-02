-- =============================================================================
-- Friendly Match (Part 3 of 4): Authoritative Room & Leaderboard RPCs
-- =============================================================================
-- Safety audit summary:
--   - Zero DROP, zero TRUNCATE statements.
--   - One scoped DELETE inside submit_friendly_guess strictly trims
--     public.friend_match_history beyond the latest 20 entries for the
--     authenticated player (WHERE player_id = v_tid).
--   - All RPCs are SECURITY DEFINER with SET search_path = public, verify
--     public.auth_telegram_id(), and are granted ONLY to authenticated.
--   - Zero coins or XP are awarded. Opponent guess letters and the secret word
--     are never returned until the caller's own game finishes.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.lex_normalize_room_code(p_raw text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_clean text := upper(btrim(COALESCE(p_raw, '')));
BEGIN
  IF v_clean LIKE 'ROOM\_%' ESCAPE '\' THEN
    v_clean := substr(v_clean, 6);
  END IF;
  IF v_clean !~ '^[A-Z0-9]{6}$' THEN
    RETURN NULL;
  END IF;
  RETURN v_clean;
END;
$$;

REVOKE ALL ON FUNCTION public.lex_normalize_room_code(text) FROM PUBLIC, anon, authenticated;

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

CREATE OR REPLACE FUNCTION public.create_friendly_room()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tid bigint := public.auth_telegram_id();
  v_player public.players%ROWTYPE;
  v_word text;
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_attempt integer := 0;
  v_i integer;
  v_room_id uuid;
  v_now timestamptz := now();
BEGIN
  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'player_not_found';
  END IF;

  SELECT w.word INTO v_word
  FROM public.friend_answer_words w
  ORDER BY random()
  LIMIT 1;

  IF v_word IS NULL THEN
    RAISE EXCEPTION 'word_bank_empty';
  END IF;

  LOOP
    v_attempt := v_attempt + 1;
    v_code := '';
    FOR v_i IN 1..6 LOOP
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::integer, 1);
    END LOOP;

    BEGIN
      INSERT INTO public.friend_rooms (room_code, creator_telegram_id, word, created_at, expires_at)
      VALUES (v_code, v_tid, v_word, v_now, v_now + interval '5 hours')
      RETURNING id INTO v_room_id;
      EXIT;
    EXCEPTION WHEN unique_violation THEN
      IF v_attempt >= 12 THEN
        RAISE EXCEPTION 'could_not_allocate_room_code';
      END IF;
    END;
  END LOOP;

  INSERT INTO public.friend_room_players (
    room_id,
    player_id,
    display_name,
    status,
    joined_at
  )
  VALUES (
    v_room_id,
    v_tid,
    COALESCE(NULLIF(btrim(v_player.display_name), ''), 'Player'),
    'joined',
    v_now
  );

  RETURN public.get_friendly_room_state(v_code);
END;
$$;

CREATE OR REPLACE FUNCTION public.join_friendly_room(p_room_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tid bigint := public.auth_telegram_id();
  v_code text := public.lex_normalize_room_code(p_room_code);
  v_player public.players%ROWTYPE;
  v_room public.friend_rooms%ROWTYPE;
  v_existing public.friend_room_players%ROWTYPE;
  v_count integer := 0;
BEGIN
  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  IF v_code IS NULL THEN
    RAISE EXCEPTION 'room_not_found';
  END IF;

  SELECT * INTO v_player FROM public.players WHERE telegram_id = v_tid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'player_not_found';
  END IF;

  SELECT * INTO v_room
  FROM public.friend_rooms
  WHERE room_code = v_code
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'room_not_found';
  END IF;

  SELECT * INTO v_existing
  FROM public.friend_room_players
  WHERE room_id = v_room.id AND player_id = v_tid;

  IF FOUND THEN
    IF v_existing.status = 'joined' AND v_existing.started_at IS NULL AND now() > v_room.expires_at THEN
      RAISE EXCEPTION 'room_expired';
    END IF;
    RETURN public.get_friendly_room_state(v_code);
  END IF;

  IF now() > v_room.expires_at THEN
    RAISE EXCEPTION 'room_expired';
  END IF;

  SELECT count(*)::integer INTO v_count
  FROM public.friend_room_players
  WHERE room_id = v_room.id;

  IF v_count >= 10 THEN
    RAISE EXCEPTION 'room_full';
  END IF;

  INSERT INTO public.friend_room_players (
    room_id,
    player_id,
    display_name,
    status,
    joined_at
  )
  VALUES (
    v_room.id,
    v_tid,
    COALESCE(NULLIF(btrim(v_player.display_name), ''), 'Player'),
    'joined',
    now()
  )
  ON CONFLICT (room_id, player_id) DO NOTHING;

  RETURN public.get_friendly_room_state(v_code);
END;
$$;

CREATE OR REPLACE FUNCTION public.start_friendly_room(p_room_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tid bigint := public.auth_telegram_id();
  v_code text := public.lex_normalize_room_code(p_room_code);
  v_room public.friend_rooms%ROWTYPE;
  v_rp public.friend_room_players%ROWTYPE;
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

  SELECT * INTO v_rp
  FROM public.friend_room_players
  WHERE room_id = v_room.id AND player_id = v_tid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_in_room';
  END IF;

  IF v_rp.status = 'joined' THEN
    IF now() > v_room.expires_at AND v_rp.started_at IS NULL THEN
      RAISE EXCEPTION 'room_expired';
    END IF;

    UPDATE public.friend_room_players
       SET status = 'playing',
           started_at = COALESCE(started_at, now())
     WHERE id = v_rp.id;
  END IF;

  RETURN public.get_friendly_room_state(v_code);
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_friendly_guess(
  p_room_code text,
  p_guess text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tid bigint := public.auth_telegram_id();
  v_code text := public.lex_normalize_room_code(p_room_code);
  v_guess text := upper(btrim(COALESCE(p_guess, '')));
  v_room public.friend_rooms%ROWTYPE;
  v_rp public.friend_room_players%ROWTYPE;
  v_row_eval jsonb;
  v_next_guesses text[];
  v_next_evals jsonb;
  v_guess_count integer;
  v_solved boolean;
  v_finished boolean;
  v_started_at timestamptz;
  v_now timestamptz := now();
  v_elapsed integer;
  v_total_players integer := 1;
BEGIN
  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  IF v_code IS NULL THEN
    RAISE EXCEPTION 'room_not_found';
  END IF;

  IF v_guess !~ '^[A-Z]{5}$' THEN
    RAISE EXCEPTION 'invalid_guess_format';
  END IF;

  SELECT * INTO v_room
  FROM public.friend_rooms
  WHERE room_code = v_code
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'room_not_found';
  END IF;

  SELECT * INTO v_rp
  FROM public.friend_room_players
  WHERE room_id = v_room.id AND player_id = v_tid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_in_room';
  END IF;

  -- Idempotent guard if player already completed this room
  IF v_rp.status IN ('solved', 'missed') THEN
    RETURN jsonb_build_object(
      'roomCode', v_room.room_code,
      'rowEvaluation', COALESCE(v_rp.evaluations -> (jsonb_array_length(v_rp.evaluations) - 1), '[]'::jsonb),
      'guesses', v_rp.guesses,
      'evaluations', v_rp.evaluations,
      'guessCount', v_rp.guess_count,
      'solved', v_rp.solved,
      'finished', true,
      'status', v_rp.status,
      'timeTakenSeconds', v_rp.time_taken_seconds,
      'answerWord', v_room.word,
      'roomState', public.get_friendly_room_state(v_code)
    );
  END IF;

  IF v_rp.started_at IS NULL AND v_now > v_room.expires_at THEN
    RAISE EXCEPTION 'room_expired';
  END IF;

  IF COALESCE(array_length(v_rp.guesses, 1), 0) >= 6 THEN
    RAISE EXCEPTION 'already_completed';
  END IF;

  v_started_at := COALESCE(v_rp.started_at, v_now);
  v_row_eval := public.lex_evaluate_guess(v_guess, v_room.word);
  v_next_guesses := array_append(COALESCE(v_rp.guesses, '{}'), v_guess);
  v_next_evals := COALESCE(v_rp.evaluations, '[]'::jsonb) || jsonb_build_array(v_row_eval);
  v_guess_count := array_length(v_next_guesses, 1);
  v_solved := (v_guess = v_room.word);
  v_finished := v_solved OR (v_guess_count >= 6);
  v_elapsed := GREATEST(1, LEAST(86400, ROUND(EXTRACT(EPOCH FROM (v_now - v_started_at)))::integer));

  IF NOT v_finished THEN
    UPDATE public.friend_room_players
       SET status = 'playing',
           started_at = v_started_at,
           guesses = v_next_guesses,
           evaluations = v_next_evals,
           guess_count = v_guess_count,
           time_taken_seconds = v_elapsed
     WHERE id = v_rp.id;

    RETURN jsonb_build_object(
      'roomCode', v_room.room_code,
      'rowEvaluation', v_row_eval,
      'guesses', v_next_guesses,
      'evaluations', v_next_evals,
      'guessCount', v_guess_count,
      'solved', false,
      'finished', false,
      'status', 'playing',
      'timeTakenSeconds', v_elapsed,
      'answerWord', NULL,
      'roomState', public.get_friendly_room_state(v_code)
    );
  END IF;

  UPDATE public.friend_room_players
     SET status = CASE WHEN v_solved THEN 'solved' ELSE 'missed' END,
         solved = v_solved,
         started_at = v_started_at,
         finished_at = v_now,
         guesses = v_next_guesses,
         evaluations = v_next_evals,
         guess_count = v_guess_count,
         time_taken_seconds = v_elapsed
   WHERE id = v_rp.id;

  SELECT count(*)::integer INTO v_total_players
  FROM public.friend_room_players
  WHERE room_id = v_room.id;

  INSERT INTO public.friend_match_history (
    player_id,
    room_id,
    room_code,
    played_at,
    guess_count,
    time_taken_seconds,
    solved,
    final_rank,
    total_players,
    word
  )
  VALUES (
    v_tid,
    v_room.id,
    v_room.room_code,
    v_now,
    v_guess_count,
    v_elapsed,
    v_solved,
    NULL,
    v_total_players,
    v_room.word
  )
  ON CONFLICT (player_id, room_id) DO UPDATE
    SET played_at = EXCLUDED.played_at,
        guess_count = EXCLUDED.guess_count,
        time_taken_seconds = EXCLUDED.time_taken_seconds,
        solved = EXCLUDED.solved,
        total_players = EXCLUDED.total_players,
        word = EXCLUDED.word;

  -- Refresh final_rank and total_players across all finished participants in this room
  WITH computed_ranks AS (
    SELECT
      frp.player_id,
      CASE
        WHEN frp.status = 'solved' THEN ROW_NUMBER() OVER (
          PARTITION BY (frp.status = 'solved')
          ORDER BY frp.guess_count ASC, frp.time_taken_seconds ASC, frp.finished_at ASC, frp.joined_at ASC
        )::integer
        ELSE NULL
      END AS computed_rank
    FROM public.friend_room_players frp
    WHERE frp.room_id = v_room.id
      AND frp.status IN ('solved', 'missed')
  )
  UPDATE public.friend_match_history fmh
     SET final_rank = cr.computed_rank,
         total_players = v_total_players
    FROM computed_ranks cr
   WHERE fmh.room_id = v_room.id
     AND fmh.player_id = cr.player_id;

  -- Keep only the newest 20 match history entries for this player
  DELETE FROM public.friend_match_history
   WHERE player_id = v_tid
     AND id NOT IN (
       SELECT id
       FROM public.friend_match_history
       WHERE player_id = v_tid
       ORDER BY played_at DESC, id DESC
       LIMIT 20
     );

  RETURN jsonb_build_object(
    'roomCode', v_room.room_code,
    'rowEvaluation', v_row_eval,
    'guesses', v_next_guesses,
    'evaluations', v_next_evals,
    'guessCount', v_guess_count,
    'solved', v_solved,
    'finished', true,
    'status', CASE WHEN v_solved THEN 'solved' ELSE 'missed' END,
    'timeTakenSeconds', v_elapsed,
    'answerWord', v_room.word,
    'roomState', public.get_friendly_room_state(v_code)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_friendly_match_history()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tid bigint := public.auth_telegram_id();
  v_history jsonb := '[]'::jsonb;
BEGIN
  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  SELECT COALESCE(jsonb_agg(item), '[]'::jsonb)
  INTO v_history
  FROM (
    SELECT jsonb_build_object(
      'id', fmh.id::text,
      'roomCode', fmh.room_code,
      'playedAt', fmh.played_at,
      'guessCount', fmh.guess_count,
      'timeTakenSeconds', fmh.time_taken_seconds,
      'solved', fmh.solved,
      'finalRank', fmh.final_rank,
      'totalPlayers', fmh.total_players,
      'word', fmh.word
    ) AS item
    FROM public.friend_match_history fmh
    WHERE fmh.player_id = v_tid
    ORDER BY fmh.played_at DESC, fmh.id DESC
    LIMIT 20
  ) rows_q;

  RETURN v_history;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_friendly_hub_state()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tid bigint := public.auth_telegram_id();
  v_active_rooms jsonb := '[]'::jsonb;
  v_history jsonb := '[]'::jsonb;
BEGIN
  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  SELECT COALESCE(jsonb_agg(item), '[]'::jsonb)
  INTO v_active_rooms
  FROM (
    SELECT jsonb_build_object(
      'roomCode', fr.room_code,
      'createdAt', fr.created_at,
      'expiresAt', fr.expires_at,
      'isCreator', (fr.creator_telegram_id = v_tid),
      'status', frp.status,
      'guessCount', frp.guess_count,
      'playerCount', (
        SELECT count(*)::integer
        FROM public.friend_room_players p2
        WHERE p2.room_id = fr.id
      ),
      'maxPlayers', 10
    ) AS item
    FROM public.friend_room_players frp
    JOIN public.friend_rooms fr ON fr.id = frp.room_id
    WHERE frp.player_id = v_tid
      AND (
        fr.expires_at > now()
        OR frp.status = 'playing'
      )
    ORDER BY frp.joined_at DESC
    LIMIT 5
  ) active_q;

  v_history := public.get_friendly_match_history();

  RETURN jsonb_build_object(
    'activeRooms', v_active_rooms,
    'history', v_history
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_friendly_room_state(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_friendly_room() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.join_friendly_room(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.start_friendly_room(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_friendly_guess(text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_friendly_match_history() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_friendly_hub_state() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.get_friendly_room_state(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_friendly_room() TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_friendly_room(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_friendly_room(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_friendly_guess(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_friendly_match_history() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_friendly_hub_state() TO authenticated;

NOTIFY pgrst, 'reload schema';
