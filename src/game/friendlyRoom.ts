import type { AvatarId, TileState } from './lexEngine';

export const FRIENDLY_ROOM_MAX_PLAYERS = 10;
export const FRIENDLY_ROOM_EXPIRY_HOURS = 5;
export const FRIENDLY_ROOM_POLL_INTERVAL_MS = 6000;
export const FRIENDLY_MATCH_HISTORY_LIMIT = 20;

export type FriendlyRoomPlayerStatus = 'joined' | 'playing' | 'solved' | 'missed';
export type FriendlyRoomTab = 'play' | 'leaderboard';

export interface FriendlyRoomLeaderboardEntry {
  isCurrentPlayer: boolean;
  isHost?: boolean;
  displayName: string;
  avatarId: AvatarId;
  guessCount: number;
  solved: boolean;
  status: FriendlyRoomPlayerStatus;
  timeTakenSeconds: number;
  rank: number | null;
  joinedAt: string;
  finishedAt: string | null;
}

export interface FriendlyRoomPreviewPlayer {
  displayName: string;
  avatarId: AvatarId;
  isHost: boolean;
  isCurrentPlayer: boolean;
}

export type FriendlyRoomPreviewStatus = 'open' | 'full' | 'expired' | 'not_found';

export interface FriendlyRoomPreview {
  roomStatus: FriendlyRoomPreviewStatus;
  roomCode: string;
  createdAt: string | null;
  expiresAt: string | null;
  isExpired: boolean;
  playerCount: number;
  maxPlayers: number;
  hostDisplayName: string;
  hostAvatarId: AvatarId;
  alreadyJoined: boolean;
  myStatus: FriendlyRoomPlayerStatus | null;
  players: FriendlyRoomPreviewPlayer[];
}

export interface FriendlyRoomPlayerState {
  guesses: string[];
  evaluations: TileState[][];
  guessCount: number;
  solved: boolean;
  status: FriendlyRoomPlayerStatus;
  timeTakenSeconds: number;
  startedAt: string | null;
  finishedAt: string | null;
  /** Strictly null until the player's own game finishes (solved or missed). */
  answerWord: string | null;
}

export interface FriendlyRoomState {
  roomCode: string;
  createdAt: string;
  expiresAt: string;
  isExpired: boolean;
  playerCount: number;
  maxPlayers: number;
  isCreator: boolean;
  hostDisplayName?: string;
  hostAvatarId?: AvatarId;
  playerState: FriendlyRoomPlayerState;
  leaderboard: FriendlyRoomLeaderboardEntry[];
}

export interface FriendlyActiveRoomSummary {
  roomCode: string;
  createdAt: string;
  expiresAt: string;
  isCreator: boolean;
  status: FriendlyRoomPlayerStatus;
  guessCount: number;
  playerCount: number;
  maxPlayers: number;
}

export type FriendlyMatchOutcome = 'won' | 'lost' | 'draw';

export interface FriendlyMatchHistoryItem {
  id: string;
  roomCode: string;
  playedAt: string;
  guessCount: number;
  timeTakenSeconds: number;
  solved: boolean;
  finalRank: number | null;
  totalPlayers: number;
  word: string;
  coinsEarned?: number;
  outcome?: FriendlyMatchOutcome;
}

export interface FriendlyHubState {
  activeRooms: FriendlyActiveRoomSummary[];
  history: FriendlyMatchHistoryItem[];
}

export interface FriendlyGuessSubmitResponse {
  roomCode: string;
  rowEvaluation: TileState[];
  guesses: string[];
  evaluations: TileState[][];
  guessCount: number;
  solved: boolean;
  finished: boolean;
  status: FriendlyRoomPlayerStatus;
  timeTakenSeconds: number;
  answerWord: string | null;
  roomState: FriendlyRoomState;
}

export type FriendlyRoomErrorCode =
  | 'room_full'
  | 'room_expired'
  | 'room_not_found'
  | 'not_in_room'
  | 'preview_blocked'
  | 'unknown';

export interface FriendlyRoomErrorInfo {
  code: FriendlyRoomErrorCode;
  title: string;
  message: string;
}

export function isFriendlyRoomFinished(status: FriendlyRoomPlayerStatus): boolean {
  return status === 'solved' || status === 'missed';
}

export function isFriendlyRoomPrivacyLocked(status: FriendlyRoomPlayerStatus): boolean {
  return !isFriendlyRoomFinished(status);
}

export function classifyFriendlyRoomError(err: unknown): FriendlyRoomErrorInfo {
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();

  if (msg.includes('preview mode') || msg.includes('inside telegram')) {
    return {
      code: 'preview_blocked',
      title: 'Telegram Required',
      message: 'Friendly Match rooms can only be created or joined inside Telegram.',
    };
  }
  if (msg.includes('room_full')) {
    return {
      code: 'room_full',
      title: 'Room is full',
      message: 'This room already reached the maximum of 10 players.',
    };
  }
  if (msg.includes('room_expired')) {
    return {
      code: 'room_expired',
      title: 'Room has expired',
      message: 'This room passed its 5-hour join window and is no longer accepting new players.',
    };
  }
  if (msg.includes('room_not_found')) {
    return {
      code: 'room_not_found',
      title: 'Room not found',
      message: 'Check the room link or start a fresh Friendly Match room.',
    };
  }
  if (msg.includes('not_in_room')) {
    return {
      code: 'not_in_room',
      title: 'Not in room',
      message: 'Join the room via its invite link to view progress and play.',
    };
  }

  return {
    code: 'unknown',
    title: 'Could not open room',
    message:
      err instanceof Error && err.message.trim().length > 0
        ? err.message
        : 'Something went wrong loading this room. Please try again.',
  };
}

export function formatRoomExpiryRemaining(expiresAtIso: string, nowMs = Date.now()): string {
  const expiresMs = Date.parse(expiresAtIso);
  if (!Number.isFinite(expiresMs)) return '5h limit';
  const diffSec = Math.floor((expiresMs - nowMs) / 1000);
  if (diffSec <= 0) return 'Expired';
  const hours = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  if (hours > 0) {
    return `${hours}h ${String(mins).padStart(2, '0')}m left`;
  }
  const secs = diffSec % 60;
  if (mins > 0) {
    return `${mins}m left`;
  }
  return `${secs}s left`;
}

export function formatRoomCountdownHms(expiresAtIso: string | null, nowMs = Date.now()): string {
  if (!expiresAtIso) return '5:00:00';
  const expiresMs = Date.parse(expiresAtIso);
  if (!Number.isFinite(expiresMs)) return '5:00:00';
  const diffSec = Math.max(0, Math.floor((expiresMs - nowMs) / 1000));
  const hours = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatRoomCountdownPaddedHms(
  expiresAtIso: string | null,
  nowMs = Date.now()
): string {
  if (!expiresAtIso) return '00:00:00';
  const expiresMs = Date.parse(expiresAtIso);
  if (!Number.isFinite(expiresMs)) return '00:00:00';
  const diffSec = Math.max(0, Math.floor((expiresMs - nowMs) / 1000));
  const hours = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function filterActiveValidRooms(
  rooms: readonly FriendlyActiveRoomSummary[],
  nowMs = Date.now()
): FriendlyActiveRoomSummary[] {
  return rooms.filter((room) => {
    const expiresMs = Date.parse(room.expiresAt);
    return Number.isFinite(expiresMs) && expiresMs > nowMs;
  });
}

export function resolveFriendlyMatchOutcome(
  item: FriendlyMatchHistoryItem
): FriendlyMatchOutcome {
  if (item.outcome === 'won' || item.outcome === 'lost' || item.outcome === 'draw') {
    return item.outcome;
  }
  if (item.solved && item.finalRank === 1) {
    return 'won';
  }
  return 'lost';
}

export function computeRoomRemainingPercent(
  expiresAtIso: string | null,
  createdAtIso?: string | null,
  nowMs = Date.now()
): number {
  const defaultDurationMs = FRIENDLY_ROOM_EXPIRY_HOURS * 3_600_000;
  if (!expiresAtIso) return 100;
  const expiresMs = Date.parse(expiresAtIso);
  if (!Number.isFinite(expiresMs)) return 100;
  const createdMs = createdAtIso ? Date.parse(createdAtIso) : NaN;
  const totalMs =
    Number.isFinite(createdMs) && expiresMs > createdMs ? expiresMs - createdMs : defaultDurationMs;
  const remainingMs = Math.max(0, Math.min(totalMs, expiresMs - nowMs));
  return Math.round((remainingMs / totalMs) * 100);
}

/**
 * Ensures at most one host flag is resolved for the 10-player grid, even if an older RPC
 * response does not include explicit `isHost` flags.
 */
export function resolveRoomPlayersWithHost(
  entries: readonly FriendlyRoomLeaderboardEntry[],
  isCreator: boolean
): FriendlyRoomLeaderboardEntry[] {
  if (entries.length === 0) return [];
  const hasExplicitHost = entries.some((e) => e.isHost === true);
  if (hasExplicitHost) {
    return [...entries].sort((a, b) => {
      if (Boolean(a.isHost) !== Boolean(b.isHost)) return a.isHost ? -1 : 1;
      return (a.joinedAt ?? '').localeCompare(b.joinedAt ?? '');
    });
  }

  let hostIdx = isCreator ? entries.findIndex((e) => e.isCurrentPlayer) : -1;
  if (hostIdx === -1) {
    let earliestTime = Number.POSITIVE_INFINITY;
    let earliestIdx = 0;
    entries.forEach((e, idx) => {
      const parsed = Date.parse(e.joinedAt ?? '');
      if (Number.isFinite(parsed) && parsed < earliestTime) {
        earliestTime = parsed;
        earliestIdx = idx;
      }
    });
    hostIdx = earliestIdx;
  }

  return entries
    .map((e, idx) => ({ ...e, isHost: idx === hostIdx }))
    .sort((a, b) => {
      if (Boolean(a.isHost) !== Boolean(b.isHost)) return a.isHost ? -1 : 1;
      return (a.joinedAt ?? '').localeCompare(b.joinedAt ?? '');
    });
}

export function formatShortPlayerName(displayName: string, maxChars = 10): string {
  const clean = displayName.trim().replace(/^@+/, '');
  if (!clean) return 'Player';
  const firstToken = clean.split(/\s+/)[0] ?? clean;
  if (firstToken.length <= maxChars) return firstToken;
  return `${firstToken.slice(0, maxChars - 1)}…`;
}

export function sortFriendlyLeaderboard(
  entries: readonly FriendlyRoomLeaderboardEntry[]
): FriendlyRoomLeaderboardEntry[] {
  const copy = entries.map((e) => ({ ...e }));
  const statusWeight = (status: FriendlyRoomPlayerStatus): number => {
    switch (status) {
      case 'solved':
        return 0;
      case 'playing':
        return 1;
      case 'joined':
        return 2;
      case 'missed':
      default:
        return 3;
    }
  };

  copy.sort((a, b) => {
    const sw = statusWeight(a.status) - statusWeight(b.status);
    if (sw !== 0) return sw;
    if (a.status === 'solved' && b.status === 'solved') {
      if (a.guessCount !== b.guessCount) return a.guessCount - b.guessCount;
      if (a.timeTakenSeconds !== b.timeTakenSeconds) {
        return a.timeTakenSeconds - b.timeTakenSeconds;
      }
    }
    const aTime = a.finishedAt ?? a.joinedAt ?? '';
    const bTime = b.finishedAt ?? b.joinedAt ?? '';
    return aTime.localeCompare(bTime);
  });

  let nextRank = 1;
  return copy.map((entry) => ({
    ...entry,
    rank: entry.status === 'solved' ? nextRank++ : null,
  }));
}

export function formatFriendlyMatchDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Recent';
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatFriendlyRankLabel(finalRank: number | null, totalPlayers: number): string {
  const total = Math.max(1, totalPlayers);
  if (finalRank !== null && finalRank >= 1) {
    return `#${finalRank} of ${total}`;
  }
  return `Missed · ${total}p`;
}
