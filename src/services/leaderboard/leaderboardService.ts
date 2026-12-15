import { AvatarId } from '../../game/lexEngine';
import { AVATAR_CATALOG } from '../../game/storeCatalog';
import { buildPreviewLeaderboardEntries, isPreviewModeActive } from '../preview/previewMode';
import { getSupabaseClient, isSupabaseConfigured } from '../supabase/client';

export interface LeaderboardEntry {
  id: string;
  userId: string;
  username: string;
  avatarId: AvatarId;
  dateKey: string;
  puzzleNumber: number;
  won: boolean;
  elapsedSeconds: number;
  guessesUsed: number;
  hintsUsed: number;
  finishedAt: string; // ISO string
  isCurrentPlayer?: boolean;
}

export interface RankedLeaderboardEntry extends LeaderboardEntry {
  rank: number | null; // null for failed players (displayed as '—')
}

export interface RemoteLeaderboardRow {
  is_current_player: boolean;
  display_name: string;
  avatar: string;
  rank: number | null;
  time_taken_seconds: number;
  hints_used: number;
  guesses_used: number;
  solved: boolean;
  finished_at: string;
}

const VALID_AVATAR_IDS = new Set<AvatarId>(AVATAR_CATALOG.map((a) => a.id));

function normalizeAvatarId(raw: string | null | undefined): AvatarId {
  if (raw && VALID_AVATAR_IDS.has(raw as AvatarId)) {
    return raw as AvatarId;
  }
  return 'headset';
}

/**
 * Deterministically sorts leaderboard entries according to the 4-tier rules:
 * 1. Solved players beat unsolved players.
 * 2. Solved: Shortest elapsedSeconds ranks higher.
 * 3. Solved: Fewer hintsUsed ranks higher (0 before 1).
 * 4. Solved: Fewer guessesUsed ranks higher.
 * 5. Solved: Finished earlier ranks higher.
 *
 * Failed players (won === false):
 * - Always placed below every solved player.
 * - Ordered among themselves by who finished first (finishedAt).
 * - Rank is assigned as null (renders as '—').
 */
export function sortLeaderboardEntries(entries: readonly LeaderboardEntry[]): RankedLeaderboardEntry[] {
  const solved = entries.filter((e) => e.won);
  const failed = entries.filter((e) => !e.won);

  solved.sort((a, b) => {
    if (a.elapsedSeconds !== b.elapsedSeconds) {
      return a.elapsedSeconds - b.elapsedSeconds;
    }
    if (a.hintsUsed !== b.hintsUsed) {
      return a.hintsUsed - b.hintsUsed;
    }
    if (a.guessesUsed !== b.guessesUsed) {
      return a.guessesUsed - b.guessesUsed;
    }
    return a.finishedAt.localeCompare(b.finishedAt);
  });

  failed.sort((a, b) => a.finishedAt.localeCompare(b.finishedAt));

  const rankedSolved: RankedLeaderboardEntry[] = solved.map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
  }));

  const rankedFailed: RankedLeaderboardEntry[] = failed.map((entry) => ({
    ...entry,
    rank: null,
  }));

  return [...rankedSolved, ...rankedFailed];
}

export function mapRemoteLeaderboardRows(
  rows: readonly RemoteLeaderboardRow[],
  dateKey: string,
  puzzleNumber = 0
): RankedLeaderboardEntry[] {
  const mapped: RankedLeaderboardEntry[] = rows.map((row, idx) => ({
    id: `${dateKey}_${idx}_${row.is_current_player ? 'me' : 'p'}`,
    userId: row.is_current_player ? 'me' : `player_${idx}`,
    username: row.display_name?.trim() || 'Player',
    avatarId: normalizeAvatarId(row.avatar),
    dateKey,
    puzzleNumber,
    won: Boolean(row.solved),
    elapsedSeconds: Math.max(0, Number(row.time_taken_seconds ?? 0)),
    guessesUsed: Math.max(0, Number(row.guesses_used ?? 0)),
    hintsUsed: Math.max(0, Number(row.hints_used ?? 0)),
    finishedAt: row.finished_at ?? '',
    isCurrentPlayer: Boolean(row.is_current_player),
    rank: row.solved && row.rank !== null ? Number(row.rank) : null,
  }));
  return mapped;
}

/**
 * Loads today's leaderboard records via Supabase RPC `get_today_leaderboard`.
 * Only exposes ranked display_name, avatar, solve metrics, and current-player highlight.
 */
export async function getTodayLeaderboard(
  dateKey: string,
  puzzleNumber = 0
): Promise<RankedLeaderboardEntry[]> {
  if (isPreviewModeActive()) {
    if (!isSupabaseConfigured()) {
      return buildPreviewLeaderboardEntries(dateKey, puzzleNumber);
    }
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.rpc('get_today_leaderboard', {
        p_puzzle_date: dateKey,
      });
      if (!error && Array.isArray(data) && data.length > 0) {
        return mapRemoteLeaderboardRows(data as RemoteLeaderboardRow[], dateKey, puzzleNumber);
      }
    } catch {
      // Fall back cleanly to local sample data when read needs a real user
    }
    return buildPreviewLeaderboardEntries(dateKey, puzzleNumber);
  }

  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('get_today_leaderboard', {
    p_puzzle_date: dateKey,
  });

  if (error) {
    throw new Error(error.message || 'Could not load today leaderboard');
  }

  if (!Array.isArray(data)) {
    return [];
  }

  return mapRemoteLeaderboardRows(data as RemoteLeaderboardRow[], dateKey, puzzleNumber);
}
