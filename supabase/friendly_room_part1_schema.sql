-- =============================================================================
-- Friendly Match (Part 1 of 4): Tables, Indexes, RLS & Privileges
-- =============================================================================
-- Safety audit summary:
--   - Zero DROP, zero TRUNCATE, zero DELETE statements.
--   - Creates 4 new tables strictly for Friendly Match rooms & match history:
--       1. public.friend_answer_words   (server-only ~3,000-word pool)
--       2. public.friend_rooms          (active/expired 5-hour rooms)
--       3. public.friend_room_players   (per-room player progress & timing)
--       4. public.friend_match_history  (last 20 finished match summaries/player)
--   - All 4 tables enable Row Level Security with zero client policies and
--     REVOKE ALL from PUBLIC, anon, authenticated. All reads and writes go
--     strictly through SECURITY DEFINER RPCs in Part 3.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Server-only curated 5-letter answer word bank (never readable by clients)
CREATE TABLE IF NOT EXISTS public.friend_answer_words (
  word text PRIMARY KEY CHECK (char_length(word) = 5 AND word ~ '^[A-Z]{5}$')
);

ALTER TABLE public.friend_answer_words ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.friend_answer_words FROM PUBLIC;
REVOKE ALL ON TABLE public.friend_answer_words FROM anon;
REVOKE ALL ON TABLE public.friend_answer_words FROM authenticated;

-- 2. Private Friendly Match rooms (5-hour join window, max 10 players)
CREATE TABLE IF NOT EXISTS public.friend_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code text UNIQUE NOT NULL CHECK (room_code ~ '^[A-Z0-9]{6}$'),
  creator_telegram_id bigint NOT NULL REFERENCES public.players(telegram_id) ON DELETE CASCADE,
  word text NOT NULL CHECK (char_length(word) = 5 AND word ~ '^[A-Z]{5}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_friend_rooms_expires_at
  ON public.friend_rooms (expires_at);

ALTER TABLE public.friend_rooms ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.friend_rooms FROM PUBLIC;
REVOKE ALL ON TABLE public.friend_rooms FROM anon;
REVOKE ALL ON TABLE public.friend_rooms FROM authenticated;

-- 3. Room participants & per-player single-attempt progress
CREATE TABLE IF NOT EXISTS public.friend_room_players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.friend_rooms(id) ON DELETE CASCADE,
  player_id bigint NOT NULL REFERENCES public.players(telegram_id) ON DELETE CASCADE,
  display_name text NOT NULL,
  guesses text[] NOT NULL DEFAULT '{}',
  evaluations jsonb NOT NULL DEFAULT '[]'::jsonb,
  guess_count integer NOT NULL DEFAULT 0 CHECK (guess_count BETWEEN 0 AND 6),
  solved boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'joined' CHECK (status IN ('joined', 'playing', 'solved', 'missed')),
  time_taken_seconds integer NOT NULL DEFAULT 0 CHECK (time_taken_seconds >= 0),
  joined_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz,
  UNIQUE (room_id, player_id)
);

CREATE INDEX IF NOT EXISTS idx_friend_room_players_room_rank
  ON public.friend_room_players (room_id, solved DESC, guess_count ASC, time_taken_seconds ASC, finished_at ASC, joined_at ASC);

CREATE INDEX IF NOT EXISTS idx_friend_room_players_player
  ON public.friend_room_players (player_id, joined_at DESC);

ALTER TABLE public.friend_room_players ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.friend_room_players FROM PUBLIC;
REVOKE ALL ON TABLE public.friend_room_players FROM anon;
REVOKE ALL ON TABLE public.friend_room_players FROM authenticated;

-- 4. Permanent per-player Match History (trimmed to last 20 finished rooms per player)
-- Intentionally does NOT cascade-delete when old rooms are cleaned up after 3 days.
CREATE TABLE IF NOT EXISTS public.friend_match_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id bigint NOT NULL REFERENCES public.players(telegram_id) ON DELETE CASCADE,
  room_id uuid NOT NULL,
  room_code text NOT NULL,
  played_at timestamptz NOT NULL DEFAULT now(),
  guess_count integer NOT NULL CHECK (guess_count BETWEEN 1 AND 6),
  time_taken_seconds integer NOT NULL DEFAULT 0 CHECK (time_taken_seconds >= 0),
  solved boolean NOT NULL,
  final_rank integer,
  total_players integer NOT NULL DEFAULT 1 CHECK (total_players >= 1),
  word text NOT NULL CHECK (char_length(word) = 5 AND word ~ '^[A-Z]{5}$'),
  UNIQUE (player_id, room_id)
);

CREATE INDEX IF NOT EXISTS idx_friend_match_history_player_recent
  ON public.friend_match_history (player_id, played_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_friend_match_history_room_id
  ON public.friend_match_history (room_id);

ALTER TABLE public.friend_match_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.friend_match_history FROM PUBLIC;
REVOKE ALL ON TABLE public.friend_match_history FROM anon;
REVOKE ALL ON TABLE public.friend_match_history FROM authenticated;
