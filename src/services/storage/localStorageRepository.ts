import {
  AvatarId,
  BoardThemeId,
  DEFAULT_PROFILE,
  INITIAL_COINS,
  MAX_PLAYER_LEVEL,
  PuzzleHistoryEntry,
  RANKS_CONFIG,
  RankId,
  getLevelInfo,
} from '../../game/lexEngine';
import type { CoinTransactionRecord } from '../../game/coinWallet';
import { MAX_COIN_HISTORY_ENTRIES } from '../../game/coinWallet';
import {
  BOARD_THEMES,
  DEFAULT_AVATAR_ID,
  FREE_STARTER_AVATAR_IDS,
  isStarsLockedAvatar,
  resolveAvatarId,
} from '../../game/storeCatalog';
import {
  GuessDistribution,
  PersistedPuzzleSession,
  STORAGE_SCHEMA_VERSION,
  StorageRepository,
  UserStatsRecord,
} from './types';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const STORAGE_KEYS = {
  PROFILE: 'dailylex_profile_v2',
  LEGACY_PROFILE: 'dailylex_profile_v1',
  DAILY_SESSION: 'dailylex_daily_run_v1',
  ACTIVE_SESSION: 'dailylex_active_session_v1',
} as const;

export const DEFAULT_GUESS_DISTRIBUTION: GuessDistribution = {
  1: 0,
  2: 0,
  3: 0,
  4: 0,
  5: 0,
  6: 0,
};

export function createDefaultStatsRecord(): UserStatsRecord {
  return {
    ...DEFAULT_PROFILE,
    ownedThemes: [...DEFAULT_PROFILE.ownedThemes],
    ownedAvatars: [...DEFAULT_PROFILE.ownedAvatars],
    claimedStreakMilestones: [],
    claimedLevelRewards: [],
    claimedRankRewards: [],
    coinHistory: [],
    history: [],
    schemaVersion: STORAGE_SCHEMA_VERSION,
    userId: 'local-player',
    guessDistribution: { ...DEFAULT_GUESS_DISTRIBUTION },
    updatedAt: new Date().toISOString(),
  };
}

function normalizeDistribution(raw: unknown): GuessDistribution {
  const base = { ...DEFAULT_GUESS_DISTRIBUTION };
  if (!raw || typeof raw !== 'object') return base;
  const record = raw as Record<string, unknown>;
  for (const key of [1, 2, 3, 4, 5, 6] as const) {
    const val = record[String(key)];
    if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
      base[key] = Math.floor(val);
    }
  }
  return base;
}

function normalizeHistoryEntry(raw: unknown): PuzzleHistoryEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const entry = raw as Partial<PuzzleHistoryEntry>;
  if (
    typeof entry.word !== 'string' ||
    typeof entry.dateKey !== 'string' ||
    typeof entry.puzzleNumber !== 'number' ||
    !Number.isInteger(entry.puzzleNumber) ||
    entry.puzzleNumber <= 0
  ) {
    return null;
  }
  return {
    puzzleNumber: entry.puzzleNumber,
    dateKey: entry.dateKey,
    word: entry.word.toUpperCase(),
    guessesUsed: typeof entry.guessesUsed === 'number' ? entry.guessesUsed : 0,
    won: Boolean(entry.won),
    elapsedSeconds:
      typeof entry.elapsedSeconds === 'number' && entry.elapsedSeconds >= 0
        ? Math.floor(entry.elapsedSeconds)
        : 0,
    mode: entry.mode === 'practice' ? 'practice' : 'daily',
    score: typeof entry.score === 'number' && entry.score >= 0 ? Math.floor(entry.score) : 0,
    hintsUsed:
      typeof entry.hintsUsed === 'number' && entry.hintsUsed >= 0 ? Math.floor(entry.hintsUsed) : 0,
    coinsEarned:
      typeof entry.coinsEarned === 'number' && entry.coinsEarned >= 0
        ? Math.floor(entry.coinsEarned)
        : 0,
  };
}

const VALID_THEME_IDS = new Set<string>(BOARD_THEMES.map((t) => t.id));

function normalizeOwnedThemes(raw: unknown): BoardThemeId[] {
  const set = new Set<BoardThemeId>(['midnight']);
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && VALID_THEME_IDS.has(item)) {
        set.add(item as BoardThemeId);
      }
    }
  }
  return Array.from(set);
}

function normalizeOwnedAvatars(raw: unknown): AvatarId[] {
  const set = new Set<AvatarId>(FREE_STARTER_AVATAR_IDS);
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string') {
        const resolved = resolveAvatarId(item);
        if (!isStarsLockedAvatar(resolved)) {
          set.add(resolved);
        }
      }
    }
  }
  return Array.from(set);
}

function normalizeNumberArray(raw: unknown, minValue = 1): number[] {
  if (!Array.isArray(raw)) return [];
  const set = new Set<number>();
  for (const item of raw) {
    if (typeof item === 'number' && Number.isInteger(item) && item >= minValue) {
      set.add(item);
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}

const VALID_RANK_IDS = new Set<string>(RANKS_CONFIG.map((r) => r.id));

function normalizeRankArray(raw: unknown): RankId[] {
  if (!Array.isArray(raw)) return [];
  const set = new Set<RankId>();
  for (const item of raw) {
    if (typeof item === 'string' && VALID_RANK_IDS.has(item)) {
      set.add(item as RankId);
    }
  }
  return Array.from(set);
}

function normalizeCoinHistory(raw: unknown): CoinTransactionRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: CoinTransactionRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Partial<CoinTransactionRecord>;
    if (
      typeof entry.id !== 'string' ||
      typeof entry.reason !== 'string' ||
      typeof entry.amount !== 'number' ||
      !Number.isFinite(entry.amount) ||
      typeof entry.idempotencyKey !== 'string' ||
      typeof entry.createdAt !== 'string'
    ) {
      continue;
    }
    out.push({
      id: entry.id,
      reason: entry.reason,
      amount: Math.trunc(entry.amount),
      balanceBefore:
        typeof entry.balanceBefore === 'number' && Number.isFinite(entry.balanceBefore)
          ? Math.max(0, Math.floor(entry.balanceBefore))
          : 0,
      balanceAfter:
        typeof entry.balanceAfter === 'number' && Number.isFinite(entry.balanceAfter)
          ? Math.max(0, Math.floor(entry.balanceAfter))
          : 0,
      idempotencyKey: entry.idempotencyKey,
      ...(typeof entry.note === 'string' ? { note: entry.note } : {}),
      createdAt: entry.createdAt,
    });
    if (out.length >= MAX_COIN_HISTORY_ENTRIES) break;
  }
  return out;
}

export function migrateProfileRecord(raw: unknown): UserStatsRecord {
  const fallback = createDefaultStatsRecord();
  if (!raw || typeof raw !== 'object') return fallback;
  const parsed = raw as Partial<UserStatsRecord>;

  const xp =
    typeof parsed.xp === 'number' && Number.isFinite(parsed.xp) && parsed.xp >= 0
      ? Math.floor(parsed.xp)
      : 0;
  const derivedLevel = getLevelInfo(xp).level;
  const level = Math.min(
    MAX_PLAYER_LEVEL,
    typeof parsed.level === 'number' && Number.isFinite(parsed.level) && parsed.level >= 1
      ? Math.max(derivedLevel, Math.floor(parsed.level))
      : derivedLevel
  );

  const history = Array.isArray(parsed.history)
    ? parsed.history.map(normalizeHistoryEntry).filter((h): h is PuzzleHistoryEntry => h !== null)
    : [];

  const ownedThemes = normalizeOwnedThemes(parsed.ownedThemes);
  const activeTheme: BoardThemeId =
    typeof parsed.activeTheme === 'string' &&
    ownedThemes.includes(parsed.activeTheme as BoardThemeId)
      ? (parsed.activeTheme as BoardThemeId)
      : 'midnight';

  const ownedAvatars = normalizeOwnedAvatars(parsed.ownedAvatars);
  const resolvedActiveAvatar =
    typeof parsed.activeAvatar === 'string'
      ? resolveAvatarId(parsed.activeAvatar)
      : DEFAULT_AVATAR_ID;
  const activeAvatar: AvatarId =
    !isStarsLockedAvatar(resolvedActiveAvatar) &&
    ownedAvatars.includes(resolvedActiveAvatar)
      ? resolvedActiveAvatar
      : DEFAULT_AVATAR_ID;

  return {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    userId: typeof parsed.userId === 'string' && parsed.userId ? parsed.userId : 'local-player',
    streak:
      typeof parsed.streak === 'number' && Number.isFinite(parsed.streak) && parsed.streak >= 0
        ? Math.floor(parsed.streak)
        : 0,
    maxStreak:
      typeof parsed.maxStreak === 'number' &&
      Number.isFinite(parsed.maxStreak) &&
      parsed.maxStreak >= 0
        ? Math.floor(parsed.maxStreak)
        : 0,
    coins:
      typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) && parsed.coins >= 0
        ? Math.floor(parsed.coins)
        : INITIAL_COINS,
    level,
    xp,
    bestScore:
      typeof parsed.bestScore === 'number' &&
      Number.isFinite(parsed.bestScore) &&
      parsed.bestScore >= 0
        ? Math.floor(parsed.bestScore)
        : 0,
    totalPoints:
      typeof parsed.totalPoints === 'number' &&
      Number.isFinite(parsed.totalPoints) &&
      parsed.totalPoints >= 0
        ? Math.floor(parsed.totalPoints)
        : history.reduce((sum, h) => sum + (h.mode === 'daily' ? (h.score ?? 0) : 0), 0),
    gamesPlayed:
      typeof parsed.gamesPlayed === 'number' &&
      Number.isFinite(parsed.gamesPlayed) &&
      parsed.gamesPlayed >= 0
        ? Math.floor(parsed.gamesPlayed)
        : 0,
    gamesWon:
      typeof parsed.gamesWon === 'number' &&
      Number.isFinite(parsed.gamesWon) &&
      parsed.gamesWon >= 0
        ? Math.floor(parsed.gamesWon)
        : 0,
    lastDailyCompletedKey:
      typeof parsed.lastDailyCompletedKey === 'string' ? parsed.lastDailyCompletedKey : null,
    lastDailyWinDateKey:
      typeof parsed.lastDailyWinDateKey === 'string' ? parsed.lastDailyWinDateKey : null,
    lastDailyRewardClaimDateKey:
      typeof parsed.lastDailyRewardClaimDateKey === 'string'
        ? parsed.lastDailyRewardClaimDateKey
        : null,
    lastStreakActivityDateKey:
      typeof parsed.lastStreakActivityDateKey === 'string'
        ? parsed.lastStreakActivityDateKey
        : null,
    ownedThemes,
    activeTheme,
    ownedAvatars,
    activeAvatar,
    streakFreezes:
      typeof parsed.streakFreezes === 'number' &&
      Number.isFinite(parsed.streakFreezes) &&
      parsed.streakFreezes >= 0
        ? Math.floor(parsed.streakFreezes)
        : 0,
    lastStreakFreezeDateKey:
      typeof parsed.lastStreakFreezeDateKey === 'string'
        ? parsed.lastStreakFreezeDateKey
        : null,
    lastStreakNotificationDateKey:
      typeof parsed.lastStreakNotificationDateKey === 'string'
        ? parsed.lastStreakNotificationDateKey
        : null,
    claimedStreakMilestones: normalizeNumberArray(parsed.claimedStreakMilestones, 1),
    claimedLevelRewards: normalizeNumberArray(parsed.claimedLevelRewards, 2),
    claimedRankRewards: normalizeRankArray(parsed.claimedRankRewards),
    coinHistory: normalizeCoinHistory(parsed.coinHistory),
    history,
    guessDistribution: parsed.guessDistribution
      ? normalizeDistribution(parsed.guessDistribution)
      : { ...DEFAULT_GUESS_DISTRIBUTION },
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : fallback.updatedAt,
  };
}

function normalizeHintedLetters(raw: unknown): Record<number, string> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<number, string> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const idx = Number(key);
    if (
      Number.isInteger(idx) &&
      idx >= 0 &&
      idx < 5 &&
      typeof val === 'string' &&
      /^[A-Za-z]$/.test(val)
    ) {
      result[idx] = val.toUpperCase();
    }
  }
  return result;
}

function normalizeSession(raw: unknown): PersistedPuzzleSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = raw as Partial<PersistedPuzzleSession>;
  if (typeof parsed.dateKey !== 'string' || !Array.isArray(parsed.guesses)) {
    return null;
  }

  const hintedLetters = normalizeHintedLetters(parsed.hintedLetters);
  const hintsUsedFromMap = Object.keys(hintedLetters).length;
  const hintsUsed =
    typeof parsed.hintsUsed === 'number' && parsed.hintsUsed >= 0
      ? Math.max(hintsUsedFromMap, Math.floor(parsed.hintsUsed))
      : hintsUsedFromMap;

  const normalizedMode = parsed.mode === 'practice' ? 'practice' : 'daily';
  const hasValidDailyPuzzleNumber =
    typeof parsed.puzzleNumber === 'number' &&
    Number.isInteger(parsed.puzzleNumber) &&
    parsed.puzzleNumber > 0;
  if (normalizedMode === 'daily' && !hasValidDailyPuzzleNumber) {
    return null;
  }
  const puzzleNumber = hasValidDailyPuzzleNumber ? (parsed.puzzleNumber as number) : 0;

  return {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    mode: normalizedMode,
    puzzleNumber,
    dateKey: parsed.dateKey,
    targetWord: typeof parsed.targetWord === 'string' ? parsed.targetWord.toUpperCase() : '',
    guesses: parsed.guesses
      .filter((g): g is string => typeof g === 'string' && g.length === 5)
      .map((g) => g.toUpperCase())
      .slice(0, 6),
    elapsedSeconds:
      typeof parsed.elapsedSeconds === 'number' && parsed.elapsedSeconds >= 0
        ? Math.floor(parsed.elapsedSeconds)
        : 0,
    won: typeof parsed.won === 'boolean' ? parsed.won : null,
    hintedLetters,
    hintsUsed,
    score: typeof parsed.score === 'number' && parsed.score >= 0 ? Math.floor(parsed.score) : 0,
    coinsEarned:
      typeof parsed.coinsEarned === 'number' && parsed.coinsEarned >= 0
        ? Math.floor(parsed.coinsEarned)
        : 0,
    xpEarned:
      typeof parsed.xpEarned === 'number' && parsed.xpEarned >= 0
        ? Math.floor(parsed.xpEarned)
        : 0,
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
  };
}

export class LocalStorageRepository implements StorageRepository {
  private storage: StorageLike | null;

  constructor(storage?: StorageLike | null) {
    if (storage !== undefined) {
      this.storage = storage;
    } else if (typeof window !== 'undefined' && window.localStorage) {
      this.storage = window.localStorage;
    } else {
      this.storage = null;
    }
  }

  private safeGet(key: string): string | null {
    if (!this.storage) return null;
    try {
      return this.storage.getItem(key);
    } catch {
      return null;
    }
  }

  private safeSet(key: string, value: string): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(key, value);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }

  private safeRemove(key: string): void {
    if (!this.storage) return;
    try {
      this.storage.removeItem(key);
    } catch {
      // Ignore storage removal errors
    }
  }

  loadProfileSync(): UserStatsRecord {
    const raw = this.safeGet(STORAGE_KEYS.PROFILE);
    if (!raw) {
      // Clear any leftover v1 seeded demo profile so fresh v2 users start clean
      this.safeRemove(STORAGE_KEYS.LEGACY_PROFILE);
      return createDefaultStatsRecord();
    }
    try {
      return migrateProfileRecord(JSON.parse(raw));
    } catch {
      return createDefaultStatsRecord();
    }
  }

  saveProfileSync(profile: UserStatsRecord): void {
    const record: UserStatsRecord = {
      ...profile,
      schemaVersion: STORAGE_SCHEMA_VERSION,
      updatedAt: new Date().toISOString(),
    };
    this.safeSet(STORAGE_KEYS.PROFILE, JSON.stringify(record));
  }

  loadDailySessionSync(dateKey: string): PersistedPuzzleSession | null {
    const raw = this.safeGet(STORAGE_KEYS.DAILY_SESSION);
    if (!raw) return null;
    try {
      const normalized = normalizeSession(JSON.parse(raw));
      if (!normalized || normalized.dateKey !== dateKey) return null;
      return normalized;
    } catch {
      return null;
    }
  }

  saveDailySessionSync(session: PersistedPuzzleSession): void {
    const payload: PersistedPuzzleSession = {
      ...session,
      schemaVersion: STORAGE_SCHEMA_VERSION,
      updatedAt: new Date().toISOString(),
    };
    this.safeSet(STORAGE_KEYS.DAILY_SESSION, JSON.stringify(payload));
  }

  loadActiveSessionSync(): PersistedPuzzleSession | null {
    const raw = this.safeGet(STORAGE_KEYS.ACTIVE_SESSION);
    if (!raw) return null;
    try {
      return normalizeSession(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  saveActiveSessionSync(session: PersistedPuzzleSession): void {
    const payload: PersistedPuzzleSession = {
      ...session,
      schemaVersion: STORAGE_SCHEMA_VERSION,
      updatedAt: new Date().toISOString(),
    };
    this.safeSet(STORAGE_KEYS.ACTIVE_SESSION, JSON.stringify(payload));
  }

  async fetchProfile(): Promise<UserStatsRecord> {
    return this.loadProfileSync();
  }

  async saveProfile(profile: UserStatsRecord): Promise<void> {
    this.saveProfileSync(profile);
  }

  async saveDailySession(session: PersistedPuzzleSession): Promise<void> {
    this.saveDailySessionSync(session);
  }

  async saveActiveSession(session: PersistedPuzzleSession): Promise<void> {
    this.saveActiveSessionSync(session);
  }

  async clearActiveSession(): Promise<void> {
    this.safeRemove(STORAGE_KEYS.ACTIVE_SESSION);
  }

  async appendHistoryEntry(entry: PuzzleHistoryEntry): Promise<void> {
    const current = this.loadProfileSync();
    const next: UserStatsRecord = {
      ...current,
      history: [entry, ...current.history].slice(0, 30),
      updatedAt: new Date().toISOString(),
    };
    this.saveProfileSync(next);
  }

  async resetAll(): Promise<UserStatsRecord> {
    this.safeRemove(STORAGE_KEYS.PROFILE);
    this.safeRemove(STORAGE_KEYS.LEGACY_PROFILE);
    this.safeRemove(STORAGE_KEYS.DAILY_SESSION);
    this.safeRemove(STORAGE_KEYS.ACTIVE_SESSION);
    const fresh = createDefaultStatsRecord();
    this.saveProfileSync(fresh);
    return fresh;
  }
}
