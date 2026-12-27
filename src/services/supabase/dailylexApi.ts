import type { CoinTransactionRecord, RankCompletionAward } from '../../game/coinWallet';
import {
  AvatarId,
  BoardThemeId,
  INITIAL_COINS,
  PuzzleHistoryEntry,
  RANKS_CONFIG,
  RankId,
  TileState,
} from '../../game/lexEngine';
import {
  BOARD_THEMES,
  DEFAULT_AVATAR_ID,
  FREE_STARTER_AVATAR_IDS,
  isStarsLockedAvatar,
  resolveAvatarId,
} from '../../game/storeCatalog';
import type { GuessBucket, GuessDistribution, UserStatsRecord } from '../storage/types';
import type { StreakNotificationEvent } from '../../game/statsManager';
import { normalizePublicUid } from '../../game/publicUid';
import type {
  StarOrderStatusSnapshot,
  UnnotifiedStarOrder,
} from '../../game/starPayments';
import { STORAGE_SCHEMA_VERSION } from '../storage/types';
import { getTelegramInitData, hasNonEmptyTelegramInitData } from '../telegram/telegramApp';
import {
  PreviewModeBlockedError,
  assertWritableTelegramSession,
  buildPreviewBootstrapState,
  isPreviewModeActive,
} from '../preview/previewMode';
import { getSupabaseClient } from './client';

export const STARS_DEBUG_ERRORS = true; // TEMP-DEBUG-STARS

export interface RawPlayerRow {
  telegram_id: number | string;
  display_name: string;
  avatar: string;
  level: number;
  xp: number;
  coins: number;
  streak: number;
  best_streak: number;
  streak_freezes: number;
  active_theme: string;
  best_score: number;
  total_points: number;
  games_played: number;
  games_won: number;
  guess_distribution: Record<string, number> | null;
  last_daily_completed_date: string | null;
  last_daily_win_date: string | null;
  last_daily_reward_date: string | null;
  last_streak_activity_date?: string | null;
  last_streak_freeze_date: string | null;
  last_streak_notification_date?: string | null;
  claimed_streak_milestones?: number[] | null;
  claimed_level_rewards?: number[] | null;
  claimed_rank_rewards?: string[] | null;
  invite_code?: string | null;
  public_uid?: string | null;
  stars_terms_accepted_at?: string | null;
  updated_at?: string;
}

export interface RawInventoryRow {
  item_type: 'theme' | 'avatar' | 'streak_freeze';
  item_id: string;
  quantity: number;
  owned: boolean;
}

export interface RawDailyAttemptRow {
  player: number | string;
  puzzle_date: string;
  guesses: string[];
  evaluations: unknown;
  hinted_positions: Record<string, string> | null;
  hints_used: number;
  elapsed_seconds: number;
  updated_at?: string;
}

export interface RawDailyResultRow {
  id: string;
  player: number | string;
  puzzle_date: string;
  puzzle_number: number;
  solved: boolean;
  guesses_used: number;
  hints_used: number;
  time_taken_seconds: number;
  score: number;
  xp_earned: number;
  coins_earned: number;
  guesses: string[];
  evaluations: unknown;
  finished_at: string;
}

export interface RawHistoryItem {
  puzzleNumber: number;
  dateKey: string;
  guessesUsed: number;
  won: boolean;
  elapsedSeconds: number;
  score: number;
  hintsUsed: number;
  coinsEarned: number;
}

export interface RawInviteSummary {
  inviteCode?: string | null;
  pendingInviterCoins?: number;
  pendingInviterCount?: number;
}

export interface InviteSummaryData {
  inviteCode: string;
  pendingInviterCoins: number;
  pendingInviterCount: number;
}

export interface InviteFriendItem {
  displayName: string;
  joinedAt: string;
  rewarded: boolean;
  status: 'Rewarded' | 'Pending';
}

export interface InvitesOverviewResponse {
  inviteCode: string;
  totalInvited: number;
  totalCoinsEarned: number;
  friends: InviteFriendItem[];
}

export interface RawBootstrapPayload {
  player: RawPlayerRow;
  inventory: RawInventoryRow[] | null;
  history: RawHistoryItem[] | null;
  puzzleNumber: number;
  dailyResult: RawDailyResultRow | null;
  dailyAttempt: RawDailyAttemptRow | null;
  solvedAnswerWord: string | null;
  coinTransactions?: CoinTransactionRecord[] | null;
  streakEvent?: StreakNotificationEvent | null;
  inviteSummary?: RawInviteSummary | null;
  publicUid?: string | null;
  paymentsEnabled?: boolean | null;
  starsTermsAcceptedAt?: string | null;
}

export interface DailyRemoteSessionState {
  puzzleNumber: number;
  dateKey: string;
  guesses: string[];
  evaluations: TileState[][];
  hintedLetters: Record<number, string>;
  hintsUsed: number;
  elapsedSeconds: number;
  won: boolean | null;
  /** Strictly populated ONLY when won === true; empty string during play or on loss */
  solvedAnswerWord: string;
  score: number;
  coinsEarned: number;
  xpEarned: number;
}

export interface MappedBootstrapState {
  telegramId: string;
  displayName: string;
  profile: UserStatsRecord;
  puzzleNumber: number;
  dailySession: DailyRemoteSessionState;
  streakEvent: StreakNotificationEvent;
  inviteSummary: InviteSummaryData;
  paymentsEnabled: boolean;
  starsTermsAcceptedAt: string | null;
}

export interface TelegramAuthResponse {
  telegramId: string;
  displayName: string;
}

const VALID_THEME_IDS = new Set<BoardThemeId>(BOARD_THEMES.map((t) => t.id));

function isValidThemeId(id: string): id is BoardThemeId {
  return VALID_THEME_IDS.has(id as BoardThemeId);
}

function normalizeTileState(val: unknown): TileState {
  if (val === 'correct' || val === 'present' || val === 'absent' || val === 'tbd') {
    return val;
  }
  return 'empty';
}

export function normalizeEvaluationsMatrix(raw: unknown): TileState[][] {
  if (!Array.isArray(raw)) return [];
  return raw.map((row) =>
    Array.isArray(row) ? row.map((cell) => normalizeTileState(cell)) : []
  );
}

export function normalizeHintedPositions(
  raw: Record<string, string> | null | undefined
): Record<number, string> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<number, string> = {};
  for (const [key, val] of Object.entries(raw)) {
    const idx = Number(key);
    if (Number.isInteger(idx) && idx >= 0 && idx < 5 && typeof val === 'string' && val.length > 0) {
      out[idx] = val.trim().toUpperCase();
    }
  }
  return out;
}

export function normalizeGuessDistribution(
  raw: Record<string, number> | null | undefined
): GuessDistribution {
  const dist: GuessDistribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  if (!raw || typeof raw !== 'object') return dist;
  for (const bucket of [1, 2, 3, 4, 5, 6] as GuessBucket[]) {
    const count = Number(raw[String(bucket)] ?? 0);
    dist[bucket] = Number.isFinite(count) && count >= 0 ? Math.floor(count) : 0;
  }
  return dist;
}

function normalizeIntArray(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const out = new Set<number>();
  for (const val of raw) {
    const num = Number(val);
    if (Number.isInteger(num) && num >= 0) {
      out.add(num);
    }
  }
  return Array.from(out);
}

const VALID_RANK_IDS = new Set<string>(RANKS_CONFIG.map((r) => r.id));

function normalizeRankArray(raw: unknown): RankId[] {
  if (!Array.isArray(raw)) return [];
  const out = new Set<RankId>();
  for (const val of raw) {
    if (typeof val === 'string' && VALID_RANK_IDS.has(val)) {
      out.add(val as RankId);
    }
  }
  return Array.from(out);
}

export function mapRawPlayerToProfile(
  player: RawPlayerRow,
  ownedThemes: readonly BoardThemeId[],
  ownedAvatars: readonly AvatarId[],
  history: readonly PuzzleHistoryEntry[],
  options?: {
    coinHistory?: readonly CoinTransactionRecord[];
    claimedStreakMilestones?: readonly number[];
    claimedLevelRewards?: readonly number[];
    claimedRankRewards?: readonly RankId[];
    publicUid?: string | null;
  }
): UserStatsRecord {
  const themes = Array.from(new Set<BoardThemeId>(['midnight', ...ownedThemes]));
  const avatars = Array.from(
    new Set<AvatarId>([
      ...FREE_STARTER_AVATAR_IDS,
      ...ownedAvatars
        .map((id) => resolveAvatarId(id))
        .filter((id) => !isStarsLockedAvatar(id)),
    ])
  );

  const activeTheme: BoardThemeId =
    isValidThemeId(player.active_theme) && themes.includes(player.active_theme)
      ? player.active_theme
      : 'midnight';
  const resolvedAvatar = resolveAvatarId(player.avatar);
  const activeAvatar: AvatarId =
    !isStarsLockedAvatar(resolvedAvatar) && avatars.includes(resolvedAvatar)
      ? resolvedAvatar
      : DEFAULT_AVATAR_ID;

  const claimedStreakMilestones =
    Array.isArray(player.claimed_streak_milestones)
      ? normalizeIntArray(player.claimed_streak_milestones)
      : normalizeIntArray(options?.claimedStreakMilestones);

  const claimedLevelRewards =
    Array.isArray(player.claimed_level_rewards)
      ? normalizeIntArray(player.claimed_level_rewards)
      : normalizeIntArray(options?.claimedLevelRewards);

  const claimedRankRewards =
    Array.isArray(player.claimed_rank_rewards)
      ? normalizeRankArray(player.claimed_rank_rewards)
      : normalizeRankArray(options?.claimedRankRewards);

  return {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    userId: String(player.telegram_id),
    publicUid: normalizePublicUid(player.public_uid) ?? normalizePublicUid(options?.publicUid),
    streak: Math.max(0, Number(player.streak ?? 0)),
    maxStreak: Math.max(0, Number(player.best_streak ?? 0)),
    coins: Math.max(0, Number(player.coins ?? INITIAL_COINS)),
    level: Math.max(1, Number(player.level ?? 1)),
    xp: Math.max(0, Number(player.xp ?? 0)),
    bestScore: Math.max(0, Number(player.best_score ?? 0)),
    totalPoints: Math.max(0, Number(player.total_points ?? 0)),
    gamesPlayed: Math.max(0, Number(player.games_played ?? 0)),
    gamesWon: Math.max(0, Number(player.games_won ?? 0)),
    lastDailyCompletedKey: player.last_daily_completed_date ?? null,
    lastDailyWinDateKey: player.last_daily_win_date ?? null,
    lastDailyRewardClaimDateKey: player.last_daily_reward_date ?? null,
    lastStreakActivityDateKey:
      player.last_streak_activity_date ?? player.last_daily_win_date ?? null,
    ownedThemes: themes,
    activeTheme,
    ownedAvatars: avatars,
    activeAvatar,
    streakFreezes: Math.max(0, Number(player.streak_freezes ?? 0)),
    lastStreakFreezeDateKey: player.last_streak_freeze_date ?? null,
    lastStreakNotificationDateKey: player.last_streak_notification_date ?? null,
    claimedStreakMilestones,
    claimedLevelRewards,
    claimedRankRewards,
    coinHistory: Array.isArray(options?.coinHistory) ? [...options.coinHistory] : [],
    history: [...history],
    guessDistribution: normalizeGuessDistribution(player.guess_distribution),
    updatedAt: player.updated_at ?? new Date().toISOString(),
  };
}

function normalizeStreakEvent(raw: unknown): StreakNotificationEvent {
  if (!raw || typeof raw !== 'object') {
    return { type: 'none' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.type === 'freeze_used') {
    return {
      type: 'freeze_used',
      streakKept: Math.max(0, Math.floor(Number(obj.streakKept ?? 0))),
      freezesLeft: Math.max(0, Math.floor(Number(obj.freezesLeft ?? 0))),
    };
  }
  if (obj.type === 'streak_lost') {
    return {
      type: 'streak_lost',
      previousStreak: Math.max(0, Math.floor(Number(obj.previousStreak ?? 0))),
    };
  }
  return { type: 'none' };
}

function parsePositivePuzzleNumber(val: unknown): number | null {
  const num = Number(val);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export function mapBootstrapPayload(
  raw: RawBootstrapPayload,
  dateKey: string
): MappedBootstrapState {
  const invRows = Array.isArray(raw.inventory) ? raw.inventory : [];
  const ownedThemes: BoardThemeId[] = ['midnight'];
  const ownedAvatars: AvatarId[] = [...FREE_STARTER_AVATAR_IDS];

  for (const item of invRows) {
    if (!item.owned) continue;
    if (item.item_type === 'theme' && isValidThemeId(item.item_id)) {
      if (!ownedThemes.includes(item.item_id)) ownedThemes.push(item.item_id);
    } else if (item.item_type === 'avatar') {
      const resolved = resolveAvatarId(item.item_id);
      if (!isStarsLockedAvatar(resolved) && !ownedAvatars.includes(resolved)) {
        ownedAvatars.push(resolved);
      }
    }
  }

  const rawHistory = Array.isArray(raw.history) ? raw.history : [];
  const history: PuzzleHistoryEntry[] = rawHistory
    .map((h): PuzzleHistoryEntry | null => {
      const entryPuzzleNumber = parsePositivePuzzleNumber(h.puzzleNumber);
      if (entryPuzzleNumber === null) {
        return null;
      }
      return {
        puzzleNumber: entryPuzzleNumber,
        dateKey: String(h.dateKey ?? ''),
        // Strictly never store or reveal Daily answer words in history list
        word: '',
        guessesUsed: Number(h.guessesUsed ?? 0),
        won: Boolean(h.won),
        elapsedSeconds: Number(h.elapsedSeconds ?? 0),
        mode: 'daily',
        score: Number(h.score ?? 0),
        hintsUsed: Number(h.hintsUsed ?? 0),
        coinsEarned: Number(h.coinsEarned ?? 0),
      };
    })
    .filter((entry): entry is PuzzleHistoryEntry => entry !== null);

  const coinHistory = Array.isArray(raw.coinTransactions) ? raw.coinTransactions : [];

  const profile = mapRawPlayerToProfile(raw.player, ownedThemes, ownedAvatars, history, {
    coinHistory,
    publicUid: normalizePublicUid(raw.publicUid) ?? normalizePublicUid(raw.player?.public_uid),
  });
  const puzzleNumber = parsePositivePuzzleNumber(raw.puzzleNumber);
  if (puzzleNumber === null) {
    throw new Error('Server did not return a valid daily puzzle number.');
  }

  let dailySession: DailyRemoteSessionState;
  if (raw.dailyResult) {
    const solved = Boolean(raw.dailyResult.solved);
    dailySession = {
      puzzleNumber: parsePositivePuzzleNumber(raw.dailyResult.puzzle_number) ?? puzzleNumber,
      dateKey: String(raw.dailyResult.puzzle_date ?? dateKey),
      guesses: Array.isArray(raw.dailyResult.guesses) ? raw.dailyResult.guesses : [],
      evaluations: normalizeEvaluationsMatrix(raw.dailyResult.evaluations),
      hintedLetters: {},
      hintsUsed: Number(raw.dailyResult.hints_used ?? 0),
      elapsedSeconds: Number(raw.dailyResult.time_taken_seconds ?? 0),
      won: solved,
      // Strictly keep answer confidential if unsolved
      solvedAnswerWord:
        solved && typeof raw.solvedAnswerWord === 'string'
          ? raw.solvedAnswerWord.trim().toUpperCase()
          : '',
      score: Number(raw.dailyResult.score ?? 0),
      coinsEarned: Number(raw.dailyResult.coins_earned ?? 0),
      xpEarned: Number(raw.dailyResult.xp_earned ?? 0),
    };
  } else if (raw.dailyAttempt) {
    const hinted = normalizeHintedPositions(raw.dailyAttempt.hinted_positions);
    dailySession = {
      puzzleNumber,
      dateKey: String(raw.dailyAttempt.puzzle_date ?? dateKey),
      guesses: Array.isArray(raw.dailyAttempt.guesses) ? raw.dailyAttempt.guesses : [],
      evaluations: normalizeEvaluationsMatrix(raw.dailyAttempt.evaluations),
      hintedLetters: hinted,
      hintsUsed: Math.max(
        Number(raw.dailyAttempt.hints_used ?? 0),
        Object.keys(hinted).length
      ),
      elapsedSeconds: Number(raw.dailyAttempt.elapsed_seconds ?? 0),
      won: null,
      solvedAnswerWord: '',
      score: 0,
      coinsEarned: 0,
      xpEarned: 0,
    };
  } else {
    dailySession = {
      puzzleNumber,
      dateKey,
      guesses: [],
      evaluations: [],
      hintedLetters: {},
      hintsUsed: 0,
      elapsedSeconds: 0,
      won: null,
      solvedAnswerWord: '',
      score: 0,
      coinsEarned: 0,
      xpEarned: 0,
    };
  }

  const inviteCode =
    (typeof raw.inviteSummary?.inviteCode === 'string' && raw.inviteSummary.inviteCode.trim()) ||
    (typeof raw.player.invite_code === 'string' && raw.player.invite_code.trim()) ||
    '';
  const pendingInviterCoins = Math.max(0, Number(raw.inviteSummary?.pendingInviterCoins ?? 0));
  const pendingInviterCount = Math.max(0, Number(raw.inviteSummary?.pendingInviterCount ?? 0));

  return {
    telegramId: String(raw.player.telegram_id),
    displayName: raw.player.display_name || 'Player',
    profile,
    puzzleNumber,
    dailySession,
    streakEvent: normalizeStreakEvent(raw.streakEvent),
    inviteSummary: {
      inviteCode,
      pendingInviterCoins: Number.isFinite(pendingInviterCoins) ? Math.floor(pendingInviterCoins) : 0,
      pendingInviterCount: Number.isFinite(pendingInviterCount) ? Math.floor(pendingInviterCount) : 0,
    },
    paymentsEnabled: Boolean(raw.paymentsEnabled === true),
    starsTermsAcceptedAt:
      typeof raw.starsTermsAcceptedAt === 'string' && raw.starsTermsAcceptedAt.trim()
        ? raw.starsTermsAcceptedAt.trim()
        : typeof raw.player.stars_terms_accepted_at === 'string' && raw.player.stars_terms_accepted_at.trim()
        ? raw.player.stars_terms_accepted_at.trim()
        : null,
  };
}

export async function extractReadableSupabaseError(
  error: unknown,
  fallback: string,
  options?: { preserveFunctionsFetchError?: boolean } // TEMP-DEBUG-STARS
): Promise<Error> {
  if (!error) return new Error(fallback);

  const errObj = error as {
    name?: string;
    message?: string;
    code?: string;
    details?: string;
    context?: unknown;
  };
  const starsDebug = Boolean(STARS_DEBUG_ERRORS && options?.preserveFunctionsFetchError); // TEMP-DEBUG-STARS
  let debugStatus: number | undefined; // TEMP-DEBUG-STARS
  let debugBody: string | undefined; // TEMP-DEBUG-STARS

  let rawMessage =
    error instanceof Error
      ? error.message
      : typeof errObj.message === 'string'
      ? errObj.message
      : fallback;

  // Unwrap Edge Function HTTP response body if present (FunctionsHttpError)
  if (errObj.context && typeof (errObj.context as Response).clone === 'function') {
    try {
      const res = (errObj.context as Response).clone();
      if (starsDebug && typeof res.status === 'number') debugStatus = res.status; // TEMP-DEBUG-STARS
      const bodyText = await res.text();
      if (starsDebug && bodyText) { // TEMP-DEBUG-STARS
        debugBody = bodyText.replace(/\s+/g, ' ').trim().slice(0, 150); // TEMP-DEBUG-STARS
      } // TEMP-DEBUG-STARS
      if (bodyText) {
        try {
          const parsed = JSON.parse(bodyText) as { error?: string; message?: string; msg?: string };
          const serverMsg = parsed.error || parsed.message || parsed.msg;
          if (serverMsg) {
            rawMessage = `${serverMsg} (HTTP ${res.status})`;
          }
        } catch {
          rawMessage = `${bodyText} (HTTP ${res.status})`;
        }
      }
    } catch {
      // Ignore body read failures
    }
  }

  const lower = rawMessage.toLowerCase();
  const code = typeof errObj.code === 'string' ? errObj.code : '';

  if (
    !starsDebug && // TEMP-DEBUG-STARS
    (errObj.name === 'FunctionsFetchError' ||
      lower.includes('failed to send a request to the edge function'))
  ) {
    return new Error(
      "Edge Function 'telegram-auth' is not deployed or unreachable."
    );
  }

  if (
    code === '42P01' ||
    code === 'PGRST205' ||
    (lower.includes('relation') && lower.includes('does not exist')) ||
    lower.includes('could not find the table')
  ) {
    return new Error(
      `Supabase tables not found (${rawMessage}). Run the SQL setup script in Supabase SQL Editor.`
    );
  }

  if (
    code === 'PGRST202' ||
    lower.includes('could not find the function') ||
    (lower.includes('function') && lower.includes('does not exist'))
  ) {
    return new Error(
      `Supabase SQL function not found (${rawMessage}). Run the SQL setup script in Supabase SQL Editor.`
    );
  }

  if (lower.includes('anonymous sign-ins are disabled')) {
    return new Error(
      'Anonymous sign-ins are disabled in Supabase Dashboard > Authentication > Providers (Allow anonymous sign-ins).'
    );
  }

  const outErr = new Error(rawMessage || fallback) as Error & { // TEMP-DEBUG-STARS
    debugStatus?: number; // TEMP-DEBUG-STARS
    debugBody?: string; // TEMP-DEBUG-STARS
  }; // TEMP-DEBUG-STARS
  if (starsDebug) { // TEMP-DEBUG-STARS
    if (typeof errObj.name === 'string' && errObj.name) outErr.name = errObj.name; // TEMP-DEBUG-STARS
    if (debugStatus !== undefined) outErr.debugStatus = debugStatus; // TEMP-DEBUG-STARS
    if (debugBody !== undefined) outErr.debugBody = debugBody; // TEMP-DEBUG-STARS
  } // TEMP-DEBUG-STARS
  return outErr; // TEMP-DEBUG-STARS
}

function isEdgeFunctionUnavailable(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const errObj = error as { name?: string; message?: string; context?: unknown };
  const msg = typeof errObj.message === 'string' ? errObj.message.toLowerCase() : '';
  if (
    errObj.name === 'FunctionsFetchError' ||
    msg.includes('failed to send a request to the edge function')
  ) {
    return true;
  }
  const ctx = errObj.context as { status?: number } | undefined;
  return ctx?.status === 404;
}

async function invokeVerifiedEdgeOrRpc<T>(
  functionName: 'daily-guess' | 'daily-hint' | 'award-coins',
  payload: Record<string, unknown>,
  fallbackError: string,
  rpcFallback: () => PromiseLike<{ data: unknown; error: unknown }>
): Promise<T> {
  assertWritableTelegramSession();
  const supabase = getSupabaseClient();
  const initData = getTelegramInitData();

  if (initData) {
    const { data, error } = await supabase.functions.invoke<T>(functionName, {
      body: {
        ...payload,
        initData,
      },
      headers: {
        'x-telegram-init-data': initData,
      },
    });

    if (!error) {
      return data as T;
    }

    if (!isEdgeFunctionUnavailable(error)) {
      throw await extractReadableSupabaseError(error, fallbackError);
    }
  }

  const { data, error } = await rpcFallback();
  if (error) {
    throw await extractReadableSupabaseError(error, fallbackError);
  }
  return data as T;
}

export async function authenticateWithTelegram(options: {
  initData: string | null;
}): Promise<TelegramAuthResponse> {
  if (isPreviewModeActive() || !hasNonEmptyTelegramInitData(options.initData)) {
    throw new PreviewModeBlockedError();
  }
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.functions.invoke<{
    session?: { access_token: string; refresh_token: string };
    telegramId?: string;
    displayName?: string;
    error?: string;
  }>('telegram-auth', {
    body: {
      initData: options.initData,
    },
  });

  if (error) {
    throw await extractReadableSupabaseError(error, 'Telegram verification failed');
  }
  if (!data || !data.session?.access_token || !data.session?.refresh_token) {
    throw new Error(data?.error || 'Invalid authentication response from server');
  }

  const { error: sessionError } = await supabase.auth.setSession({
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
  });

  if (sessionError) {
    throw await extractReadableSupabaseError(sessionError, 'Could not initialize player session');
  }

  return {
    telegramId: String(data.telegramId ?? ''),
    displayName: data.displayName || 'Player',
  };
}

export async function fetchPlayerBootstrap(dateKey: string): Promise<MappedBootstrapState> {
  if (isPreviewModeActive()) {
    return buildPreviewBootstrapState(dateKey);
  }
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('get_player_bootstrap', {
    p_puzzle_date: dateKey,
  });

  if (error) {
    throw await extractReadableSupabaseError(error, 'Could not load player profile');
  }
  if (!data) {
    throw new Error('Empty player profile returned from server');
  }

  return mapBootstrapPayload(data as RawBootstrapPayload, dateKey);
}

export async function claimDailyRewardRemote(
  dateKey: string,
  options?: { doubled?: boolean; idempotencyKey?: string }
): Promise<{
  claimed: boolean;
  coinsAwarded: number;
  coins: number;
  lastDailyRewardDate: string | null;
  player?: RawPlayerRow;
}> {
  assertWritableTelegramSession();
  const supabase = getSupabaseClient();
  return invokeVerifiedEdgeOrRpc(
    'award-coins',
    {
      type: 'claim_daily_reward',
      dateKey,
      doubled: Boolean(options?.doubled),
      idempotencyKey: options?.idempotencyKey ?? null,
    },
    'Could not claim daily reward',
    () =>
      supabase.rpc('claim_daily_reward', {
        p_puzzle_date: dateKey,
        p_doubled: Boolean(options?.doubled),
        p_idempotency_key: options?.idempotencyKey ?? null,
      })
  );
}

export async function useDailyHintRemote(
  dateKey: string,
  elapsedSeconds: number
): Promise<{
  colIndex: number;
  letter: string;
  hintedPositions: Record<string, string>;
  hintsUsed: number;
  coins: number;
}> {
  assertWritableTelegramSession();
  const supabase = getSupabaseClient();
  const safeElapsed = Math.max(0, Math.floor(elapsedSeconds));
  return invokeVerifiedEdgeOrRpc(
    'daily-hint',
    {
      dateKey,
      elapsedSeconds: safeElapsed,
    },
    'Could not reveal daily hint',
    () =>
      supabase.rpc('use_daily_hint', {
        p_puzzle_date: dateKey,
        p_elapsed_seconds: safeElapsed,
      })
  );
}

export interface SubmitDailyGuessResponse {
  puzzleNumber?: number;
  rowEvaluation: TileState[];
  guesses: string[];
  evaluations: TileState[][];
  solved: boolean;
  finished: boolean;
  answerWord: string | null;
  score?: number;
  coinsEarned?: number;
  xpEarned?: number;
  levelUpCoinsAwarded?: number;
  newlyReachedLevel?: number | null;
  streakMilestoneBonus?: number;
  streakMilestoneXpBonus?: number;
  newlyCompletedRanks?: RankCompletionAward[];
  rankCoinsAwarded?: number;
  rankXpAwarded?: number;
  inviteWelcomeBonusCoins?: number;
  player?: RawPlayerRow;
}

export async function submitDailyGuessRemote(
  dateKey: string,
  guess: string,
  elapsedSeconds: number
): Promise<SubmitDailyGuessResponse> {
  assertWritableTelegramSession();
  const supabase = getSupabaseClient();
  const normalizedGuess = guess.trim().toUpperCase();
  const safeElapsed = Math.max(1, Math.min(86400, Math.floor(elapsedSeconds)));

  const raw = await invokeVerifiedEdgeOrRpc<{
    puzzleNumber?: number;
    rowEvaluation: unknown[];
    guesses: string[];
    evaluations: unknown;
    solved: boolean;
    finished: boolean;
    answerWord: string | null;
    score?: number;
    coinsEarned?: number;
    xpEarned?: number;
    levelUpCoinsAwarded?: number;
    newlyReachedLevel?: number | null;
    streakMilestoneBonus?: number;
    streakMilestoneXpBonus?: number;
    newlyCompletedRanks?: RankCompletionAward[];
    rankCoinsAwarded?: number;
    rankXpAwarded?: number;
    inviteWelcomeBonusCoins?: number;
    player?: RawPlayerRow;
  }>(
    'daily-guess',
    {
      dateKey,
      guess: normalizedGuess,
      elapsedSeconds: safeElapsed,
    },
    'Could not submit daily guess',
    () =>
      supabase.rpc('submit_daily_guess', {
        p_puzzle_date: dateKey,
        p_guess: normalizedGuess,
        p_elapsed_seconds: safeElapsed,
      })
  );
  const parsedPuzzleNumber = parsePositivePuzzleNumber(raw.puzzleNumber);
  return {
    ...(parsedPuzzleNumber !== null ? { puzzleNumber: parsedPuzzleNumber } : {}),
    rowEvaluation: Array.isArray(raw.rowEvaluation)
      ? raw.rowEvaluation.map((c) => normalizeTileState(c))
      : [],
    guesses: Array.isArray(raw.guesses) ? raw.guesses : [],
    evaluations: normalizeEvaluationsMatrix(raw.evaluations),
    solved: Boolean(raw.solved),
    finished: Boolean(raw.finished),
    answerWord:
      raw.solved && typeof raw.answerWord === 'string'
        ? raw.answerWord.trim().toUpperCase()
        : null,
    score: raw.score,
    coinsEarned: raw.coinsEarned,
    xpEarned: raw.xpEarned,
    levelUpCoinsAwarded: raw.levelUpCoinsAwarded,
    newlyReachedLevel: raw.newlyReachedLevel ?? null,
    streakMilestoneBonus: raw.streakMilestoneBonus,
    streakMilestoneXpBonus: raw.streakMilestoneXpBonus,
    newlyCompletedRanks: Array.isArray(raw.newlyCompletedRanks) ? raw.newlyCompletedRanks : [],
    rankCoinsAwarded: raw.rankCoinsAwarded,
    rankXpAwarded: raw.rankXpAwarded,
    inviteWelcomeBonusCoins:
      typeof raw.inviteWelcomeBonusCoins === 'number' && raw.inviteWelcomeBonusCoins > 0
        ? Math.floor(raw.inviteWelcomeBonusCoins)
        : 0,
    player: raw.player,
  };
}

export async function purchaseStoreItemRemote(
  itemType: 'theme' | 'avatar' | 'streak_freeze',
  itemId: string,
  idempotencyKey?: string
): Promise<{ success: boolean; player: RawPlayerRow }> {
  assertWritableTelegramSession();
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('purchase_store_item', {
    p_item_type: itemType,
    p_item_id: itemId,
    p_idempotency_key: idempotencyKey ?? null,
  });
  if (error) {
    throw await extractReadableSupabaseError(error, 'Store purchase failed');
  }
  return data as { success: boolean; player: RawPlayerRow };
}

export async function creditCoinPackRemote(
  packId: string,
  idempotencyKey?: string
): Promise<{ success: boolean; coinsAdded: number; player: RawPlayerRow }> {
  assertWritableTelegramSession();
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('credit_coin_pack', {
    p_pack_id: packId,
    p_idempotency_key: idempotencyKey ?? null,
  });
  if (error) {
    throw await extractReadableSupabaseError(error, 'Coin pack purchase failed');
  }
  return data as { success: boolean; coinsAdded: number; player: RawPlayerRow };
}

export async function claimProgressionRewardsRemote(params: {
  levels?: readonly number[];
  milestones?: readonly number[];
}): Promise<{ coinsAwarded: number; player: RawPlayerRow }> {
  assertWritableTelegramSession();
  const supabase = getSupabaseClient();
  return invokeVerifiedEdgeOrRpc(
    'award-coins',
    {
      type: 'claim_progression_rewards',
      levels: params.levels ?? [],
      milestones: params.milestones ?? [],
    },
    'Could not sync progression rewards',
    () =>
      supabase.rpc('claim_progression_rewards', {
        p_levels: params.levels ?? [],
        p_milestones: params.milestones ?? [],
      })
  );
}

export async function equipCosmeticRemote(
  itemType: 'theme' | 'avatar',
  itemId: string
): Promise<{ success: boolean; player: RawPlayerRow }> {
  assertWritableTelegramSession();
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('equip_cosmetic', {
    p_item_type: itemType,
    p_item_id: itemId,
  });
  if (error) {
    throw await extractReadableSupabaseError(error, 'Could not equip item');
  }
  return data as { success: boolean; player: RawPlayerRow };
}

export interface RecordPracticeActionResponse {
  rewarded?: boolean;
  capReached?: boolean;
  rateLimited?: boolean;
  rewardsRemainingToday?: number;
  dailyCap?: number;
  coinsDelta: number;
  xpDelta: number;
  levelUpCoinsAwarded?: number;
  newlyReachedLevel?: number | null;
  newlyCompletedRanks?: RankCompletionAward[];
  rankCoinsAwarded?: number;
  rankXpAwarded?: number;
  player: RawPlayerRow;
}

export async function recordPracticeActionRemote(
  action: 'hint_coins' | 'practice_finish',
  won = false,
  idempotencyKey?: string,
  guessesUsed = 4
): Promise<RecordPracticeActionResponse> {
  assertWritableTelegramSession();
  const supabase = getSupabaseClient();
  const safeGuesses = Math.max(1, Math.min(6, Math.floor(guessesUsed)));
  return invokeVerifiedEdgeOrRpc(
    'award-coins',
    {
      type: 'record_practice_action',
      action,
      won,
      idempotencyKey: idempotencyKey ?? null,
      guessesUsed: safeGuesses,
    },
    'Could not save practice progress',
    () =>
      supabase.rpc('record_practice_action', {
        p_action: action,
        p_won: won,
        p_idempotency_key: idempotencyKey ?? null,
        p_guesses_used: safeGuesses,
      })
  );
}

export async function fetchMyInvites(): Promise<InvitesOverviewResponse> {
  if (isPreviewModeActive()) {
    const { buildPreviewInvitesOverview } = await import('../preview/previewMode');
    return buildPreviewInvitesOverview();
  }
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('get_my_invites');
  if (error) {
    throw await extractReadableSupabaseError(error, 'Could not load invites');
  }
  const raw = (data ?? {}) as {
    inviteCode?: unknown;
    totalInvited?: unknown;
    totalCoinsEarned?: unknown;
    friends?: unknown;
  };
  const friendsRaw = Array.isArray(raw.friends) ? raw.friends : [];
  const friends: InviteFriendItem[] = friendsRaw.map((item) => {
    const row = (item ?? {}) as {
      displayName?: unknown;
      joinedAt?: unknown;
      rewarded?: unknown;
      status?: unknown;
    };
    const rewarded = Boolean(row.rewarded);
    return {
      displayName:
        typeof row.displayName === 'string' && row.displayName.trim()
          ? row.displayName.trim()
          : 'Player',
      joinedAt: typeof row.joinedAt === 'string' ? row.joinedAt : new Date().toISOString(),
      rewarded,
      status: rewarded ? 'Rewarded' : 'Pending',
    };
  });

  return {
    inviteCode: typeof raw.inviteCode === 'string' ? raw.inviteCode.trim() : '',
    totalInvited: Math.max(0, Number(raw.totalInvited ?? friends.length) || 0),
    totalCoinsEarned: Math.max(0, Number(raw.totalCoinsEarned ?? 0) || 0),
    friends,
  };
}

export async function markInviteNotificationsSeenRemote(): Promise<void> {
  assertWritableTelegramSession();
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('mark_invite_notifications_seen');
  if (error) {
    throw await extractReadableSupabaseError(error, 'Could not update invite notification status');
  }
}

export interface CreateStarInvoiceResponse {
  orderId: string;
  invoiceLink: string;
  itemId: string;
  itemType: 'coin_pack' | 'avatar';
  starsAmount: number;
  coinsAmount: number;
  expiresAt: string;
  reused?: boolean;
}

export async function acceptStarsTermsRemote(): Promise<string | null> {
  assertWritableTelegramSession();
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('accept_stars_terms');
  if (error) {
    throw await extractReadableSupabaseError(error, 'Could not save Terms agreement');
  }
  const res = (data ?? {}) as { starsTermsAcceptedAt?: unknown };
  return typeof res.starsTermsAcceptedAt === 'string' ? res.starsTermsAcceptedAt : null;
}

export async function createStarInvoiceRemote(itemId: string): Promise<CreateStarInvoiceResponse> {
  assertWritableTelegramSession();
  const supabase = getSupabaseClient();
  const initData = getTelegramInitData();
  const { data, error } = await supabase.functions.invoke('create-star-invoice', {
    body: { itemId, initData },
    headers: initData ? { 'x-telegram-init-data': initData } : undefined,
  });
  if (error) {
    throw await extractReadableSupabaseError(error, 'Could not start Telegram Stars payment', {
      preserveFunctionsFetchError: true, // TEMP-DEBUG-STARS
    });
  }
  const res = (data ?? {}) as Partial<CreateStarInvoiceResponse> & { error?: string };
  if (!res.orderId || !res.invoiceLink) {
    throw new Error(res.error || 'Could not create Telegram Stars invoice');
  }
  return res as CreateStarInvoiceResponse;
}

export async function checkStarOrderStatusRemote(orderId: string): Promise<{
  order: StarOrderStatusSnapshot;
  currentCoins: number | null;
}> {
  assertWritableTelegramSession();
  const supabase = getSupabaseClient();
  const initData = getTelegramInitData();
  const { data, error } = await supabase.functions.invoke('star-payment-status', {
    body: { action: 'check_order', orderId, initData },
    headers: initData ? { 'x-telegram-init-data': initData } : undefined,
  });
  if (error) {
    throw await extractReadableSupabaseError(error, 'Could not check payment status');
  }
  return data as { order: StarOrderStatusSnapshot; currentCoins: number | null };
}

export async function listUnnotifiedStarOrdersRemote(): Promise<{
  orders: UnnotifiedStarOrder[];
  currentCoins: number | null;
}> {
  if (isPreviewModeActive()) {
    return { orders: [], currentCoins: null };
  }
  const supabase = getSupabaseClient();
  const initData = getTelegramInitData();
  const { data, error } = await supabase.functions.invoke('star-payment-status', {
    body: { action: 'list_unnotified', initData },
    headers: initData ? { 'x-telegram-init-data': initData } : undefined,
  });
  if (error) {
    // Soft fallback to authenticated RPC if Edge Function isn't deployed yet
    const rpcRes = await supabase.rpc('get_unnotified_star_orders');
    if (rpcRes.error) {
      return { orders: [], currentCoins: null };
    }
    const raw = (rpcRes.data ?? {}) as { orders?: UnnotifiedStarOrder[] };
    return { orders: Array.isArray(raw.orders) ? raw.orders : [], currentCoins: null };
  }
  const res = (data ?? {}) as { orders?: UnnotifiedStarOrder[]; currentCoins?: number | null };
  return {
    orders: Array.isArray(res.orders) ? res.orders : [],
    currentCoins: typeof res.currentCoins === 'number' ? res.currentCoins : null,
  };
}

export async function markStarOrdersNotifiedRemote(orderIds: string[]): Promise<void> {
  if (isPreviewModeActive() || orderIds.length === 0) return;
  const supabase = getSupabaseClient();
  const initData = getTelegramInitData();
  const { error } = await supabase.functions.invoke('star-payment-status', {
    body: { action: 'mark_notified', orderIds, initData },
    headers: initData ? { 'x-telegram-init-data': initData } : undefined,
  });
  if (error) {
    await supabase.rpc('mark_star_orders_notified', { p_order_ids: orderIds });
  }
}
