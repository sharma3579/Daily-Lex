import {
  FRIENDLY_ROOM_MAX_PLAYERS,
  FriendlyActiveRoomSummary,
  FriendlyGuessSubmitResponse,
  FriendlyHubState,
  FriendlyMatchHistoryItem,
  FriendlyRoomLeaderboardEntry,
  FriendlyRoomPlayerStatus,
  FriendlyRoomPreview,
  FriendlyRoomPreviewPlayer,
  FriendlyRoomPreviewStatus,
  FriendlyRoomState,
  isFriendlyRoomFinished,
  sortFriendlyLeaderboard,
} from '../../game/friendlyRoom';
import { TileState } from '../../game/lexEngine';
import { resolveAvatarId } from '../../game/storeCatalog';
import { assertWritableTelegramSession, isPreviewModeActive } from '../preview/previewMode';
import { getSupabaseClient } from './client';
import { normalizeEvaluationsMatrix } from './dailylexApi';

function normalizeStatus(raw: unknown): FriendlyRoomPlayerStatus {
  if (raw === 'playing' || raw === 'solved' || raw === 'missed') {
    return raw;
  }
  return 'joined';
}

function normalizeRowEvaluation(raw: unknown): TileState[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((cell) =>
    cell === 'correct' || cell === 'present' || cell === 'absent' || cell === 'tbd'
      ? cell
      : 'empty'
  );
}

function normalizeLeaderboardEntries(raw: unknown): FriendlyRoomLeaderboardEntry[] {
  if (!Array.isArray(raw)) return [];
  const mapped: FriendlyRoomLeaderboardEntry[] = raw.map((item) => {
    const row = (item ?? {}) as Record<string, unknown>;
    const status = normalizeStatus(row.status);
    return {
      isCurrentPlayer: Boolean(row.isCurrentPlayer),
      ...(typeof row.isHost === 'boolean' ? { isHost: row.isHost } : {}),
      displayName:
        typeof row.displayName === 'string' && row.displayName.trim().length > 0
          ? row.displayName.trim()
          : 'Player',
      avatarId: resolveAvatarId(typeof row.avatar === 'string' ? row.avatar : undefined),
      guessCount: Math.max(0, Math.min(6, Number(row.guessCount ?? 0) || 0)),
      solved: Boolean(row.solved),
      status,
      timeTakenSeconds: Math.max(0, Number(row.timeTakenSeconds ?? 0) || 0),
      rank:
        status === 'solved' && row.rank !== null && row.rank !== undefined
          ? Math.max(1, Number(row.rank))
          : null,
      joinedAt: typeof row.joinedAt === 'string' ? row.joinedAt : '',
      finishedAt: typeof row.finishedAt === 'string' ? row.finishedAt : null,
    };
  });
  return sortFriendlyLeaderboard(mapped);
}

export function normalizeFriendlyRoomPreview(raw: unknown): FriendlyRoomPreview {
  const data = (raw ?? {}) as Record<string, unknown>;
  const rawStatus = data.roomStatus;
  const roomStatus: FriendlyRoomPreviewStatus =
    rawStatus === 'full' || rawStatus === 'expired' || rawStatus === 'not_found'
      ? rawStatus
      : 'open';
  const myStatusRaw = data.myStatus;
  const myStatus: FriendlyRoomPlayerStatus | null =
    myStatusRaw === 'joined' ||
    myStatusRaw === 'playing' ||
    myStatusRaw === 'solved' ||
    myStatusRaw === 'missed'
      ? myStatusRaw
      : null;

  const players: FriendlyRoomPreviewPlayer[] = Array.isArray(data.players)
    ? data.players.map((item) => {
        const row = (item ?? {}) as Record<string, unknown>;
        return {
          displayName:
            typeof row.displayName === 'string' && row.displayName.trim().length > 0
              ? row.displayName.trim()
              : 'Player',
          avatarId: resolveAvatarId(typeof row.avatar === 'string' ? row.avatar : undefined),
          isHost: Boolean(row.isHost),
          isCurrentPlayer: Boolean(row.isCurrentPlayer),
        };
      })
    : [];

  return {
    roomStatus,
    roomCode: String(data.roomCode ?? '').trim().toUpperCase(),
    createdAt: typeof data.createdAt === 'string' ? data.createdAt : null,
    expiresAt: typeof data.expiresAt === 'string' ? data.expiresAt : null,
    isExpired: Boolean(data.isExpired),
    playerCount: Math.max(0, Number(data.playerCount ?? players.length) || 0),
    maxPlayers: Math.max(
      1,
      Number(data.maxPlayers ?? FRIENDLY_ROOM_MAX_PLAYERS) || FRIENDLY_ROOM_MAX_PLAYERS
    ),
    hostDisplayName:
      typeof data.hostDisplayName === 'string' && data.hostDisplayName.trim().length > 0
        ? data.hostDisplayName.trim()
        : players.find((p) => p.isHost)?.displayName || 'Host',
    hostAvatarId: resolveAvatarId(
      typeof data.hostAvatar === 'string' ? data.hostAvatar : undefined
    ),
    alreadyJoined: Boolean(data.alreadyJoined),
    myStatus,
    players,
  };
}

export function normalizeFriendlyRoomState(raw: unknown): FriendlyRoomState {
  const data = (raw ?? {}) as Record<string, unknown>;
  const ps = (data.playerState ?? {}) as Record<string, unknown>;
  const status = normalizeStatus(ps.status);
  const finished = isFriendlyRoomFinished(status);
  const guesses = Array.isArray(ps.guesses)
    ? ps.guesses.map((g) => String(g).trim().toUpperCase()).filter((g) => g.length === 5)
    : [];

  return {
    roomCode: String(data.roomCode ?? '').trim().toUpperCase(),
    createdAt: typeof data.createdAt === 'string' ? data.createdAt : '',
    expiresAt: typeof data.expiresAt === 'string' ? data.expiresAt : '',
    isExpired: Boolean(data.isExpired),
    playerCount: Math.max(0, Number(data.playerCount ?? 0) || 0),
    maxPlayers: Math.max(1, Number(data.maxPlayers ?? FRIENDLY_ROOM_MAX_PLAYERS) || FRIENDLY_ROOM_MAX_PLAYERS),
    isCreator: Boolean(data.isCreator),
    ...(typeof data.hostDisplayName === 'string' && data.hostDisplayName.trim().length > 0
      ? { hostDisplayName: data.hostDisplayName.trim() }
      : {}),
    ...(typeof data.hostAvatar === 'string' && data.hostAvatar.trim().length > 0
      ? { hostAvatarId: resolveAvatarId(data.hostAvatar) }
      : {}),
    playerState: {
      guesses,
      evaluations: normalizeEvaluationsMatrix(ps.evaluations),
      guessCount: Math.max(0, Math.min(6, Number(ps.guessCount ?? guesses.length) || 0)),
      solved: Boolean(ps.solved),
      status,
      timeTakenSeconds: Math.max(0, Number(ps.timeTakenSeconds ?? 0) || 0),
      startedAt: typeof ps.startedAt === 'string' ? ps.startedAt : null,
      finishedAt: typeof ps.finishedAt === 'string' ? ps.finishedAt : null,
      answerWord:
        finished && typeof ps.answerWord === 'string' && ps.answerWord.trim().length === 5
          ? ps.answerWord.trim().toUpperCase()
          : null,
    },
    leaderboard: normalizeLeaderboardEntries(data.leaderboard),
  };
}

function normalizeActiveRooms(raw: unknown): FriendlyActiveRoomSummary[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => {
    const row = (item ?? {}) as Record<string, unknown>;
    return {
      roomCode: String(row.roomCode ?? '').trim().toUpperCase(),
      createdAt: typeof row.createdAt === 'string' ? row.createdAt : '',
      expiresAt: typeof row.expiresAt === 'string' ? row.expiresAt : '',
      isCreator: Boolean(row.isCreator),
      status: normalizeStatus(row.status),
      guessCount: Math.max(0, Math.min(6, Number(row.guessCount ?? 0) || 0)),
      playerCount: Math.max(1, Number(row.playerCount ?? 1) || 1),
      maxPlayers: Math.max(1, Number(row.maxPlayers ?? FRIENDLY_ROOM_MAX_PLAYERS) || FRIENDLY_ROOM_MAX_PLAYERS),
    };
  });
}

function normalizeHistoryItems(raw: unknown): FriendlyMatchHistoryItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item, idx) => {
    const row = (item ?? {}) as Record<string, unknown>;
    const rawOutcome = typeof row.outcome === 'string' ? row.outcome.toLowerCase() : '';
    const outcome =
      rawOutcome === 'won' || rawOutcome === 'lost' || rawOutcome === 'draw'
        ? rawOutcome
        : undefined;
    const rawCoins = Number(row.coinsEarned ?? row.coins_earned ?? 0);
    const coinsEarned = Number.isFinite(rawCoins) ? Math.max(0, Math.round(rawCoins)) : 0;
    return {
      id: typeof row.id === 'string' ? row.id : `fmh_${idx}`,
      roomCode: String(row.roomCode ?? '').trim().toUpperCase(),
      playedAt: typeof row.playedAt === 'string' ? row.playedAt : '',
      guessCount: Math.max(1, Math.min(6, Number(row.guessCount ?? 6) || 6)),
      timeTakenSeconds: Math.max(0, Number(row.timeTakenSeconds ?? 0) || 0),
      solved: Boolean(row.solved),
      finalRank:
        row.finalRank !== null && row.finalRank !== undefined
          ? Math.max(1, Number(row.finalRank))
          : null,
      totalPlayers: Math.max(1, Number(row.totalPlayers ?? 1) || 1),
      word: String(row.word ?? '').trim().toUpperCase(),
      coinsEarned,
      ...(outcome ? { outcome } : {}),
    };
  });
}

export async function fetchFriendlyHubStateRemote(): Promise<FriendlyHubState> {
  if (isPreviewModeActive()) {
    return { activeRooms: [], history: [] };
  }
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('get_friendly_hub_state');
  if (error) {
    throw new Error(error.message || 'Could not load Friendly Match history.');
  }
  const payload = (data ?? {}) as Record<string, unknown>;
  return {
    activeRooms: normalizeActiveRooms(payload.activeRooms),
    history: normalizeHistoryItems(payload.history),
  };
}

export async function createFriendlyRoomRemote(): Promise<FriendlyRoomState> {
  assertWritableTelegramSession();
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('create_friendly_room');
  if (error) {
    throw new Error(error.message || 'Could not create room.');
  }
  return normalizeFriendlyRoomState(data);
}

export async function previewFriendlyRoomRemote(roomCode: string): Promise<FriendlyRoomPreview> {
  assertWritableTelegramSession();
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('preview_friendly_room', {
    p_room_code: roomCode.trim(),
  });
  if (error) {
    const code = (error as { code?: string }).code ?? '';
    const msg = error.message || 'Could not load room invite.';
    if (code === 'PGRST202' || code === '42883' || msg.toLowerCase().includes('preview_friendly_room')) {
      const err = new Error('preview_rpc_missing');
      err.name = 'PreviewRpcMissingError';
      throw err;
    }
    throw new Error(msg);
  }
  return normalizeFriendlyRoomPreview(data);
}

export async function joinFriendlyRoomRemote(roomCode: string): Promise<FriendlyRoomState> {
  assertWritableTelegramSession();
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('join_friendly_room', {
    p_room_code: roomCode.trim(),
  });
  if (error) {
    throw new Error(error.message || 'Could not join room.');
  }
  return normalizeFriendlyRoomState(data);
}

export async function startFriendlyRoomRemote(roomCode: string): Promise<FriendlyRoomState> {
  assertWritableTelegramSession();
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('start_friendly_room', {
    p_room_code: roomCode.trim(),
  });
  if (error) {
    throw new Error(error.message || 'Could not start room.');
  }
  return normalizeFriendlyRoomState(data);
}

export async function fetchFriendlyRoomStateRemote(roomCode: string): Promise<FriendlyRoomState> {
  assertWritableTelegramSession();
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('get_friendly_room_state', {
    p_room_code: roomCode.trim(),
  });
  if (error) {
    throw new Error(error.message || 'Could not load room.');
  }
  return normalizeFriendlyRoomState(data);
}

export async function submitFriendlyGuessRemote(
  roomCode: string,
  guess: string
): Promise<FriendlyGuessSubmitResponse> {
  assertWritableTelegramSession();
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('submit_friendly_guess', {
    p_room_code: roomCode.trim(),
    p_guess: guess.trim().toUpperCase(),
  });
  if (error) {
    throw new Error(error.message || 'Could not submit guess.');
  }
  const payload = (data ?? {}) as Record<string, unknown>;
  const finished = Boolean(payload.finished);
  const status = normalizeStatus(payload.status);
  return {
    roomCode: String(payload.roomCode ?? roomCode).trim().toUpperCase(),
    rowEvaluation: normalizeRowEvaluation(payload.rowEvaluation),
    guesses: Array.isArray(payload.guesses)
      ? payload.guesses.map((g) => String(g).trim().toUpperCase())
      : [],
    evaluations: normalizeEvaluationsMatrix(payload.evaluations),
    guessCount: Math.max(0, Math.min(6, Number(payload.guessCount ?? 0) || 0)),
    solved: Boolean(payload.solved),
    finished,
    status,
    timeTakenSeconds: Math.max(0, Number(payload.timeTakenSeconds ?? 0) || 0),
    answerWord:
      finished && typeof payload.answerWord === 'string' && payload.answerWord.trim().length === 5
        ? payload.answerWord.trim().toUpperCase()
        : null,
    roomState: normalizeFriendlyRoomState(payload.roomState),
  };
}
