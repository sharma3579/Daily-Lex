import { GameMode, PlayerProfile, PuzzleHistoryEntry } from '../../game/lexEngine';

export const STORAGE_SCHEMA_VERSION = 2;

export type GuessBucket = 1 | 2 | 3 | 4 | 5 | 6;
export type GuessDistribution = Record<GuessBucket, number>;

export interface UserStatsRecord extends PlayerProfile {
  schemaVersion: number;
  userId: string;
  guessDistribution: GuessDistribution;
  updatedAt: string;
}

export interface PersistedPuzzleSession {
  schemaVersion: number;
  mode: GameMode;
  puzzleNumber: number;
  dateKey: string;
  targetWord: string;
  guesses: string[];
  elapsedSeconds: number;
  won: boolean | null;
  hintedLetters: Record<number, string>;
  hintsUsed: number;
  score: number;
  coinsEarned: number;
  xpEarned: number;
  updatedAt: string;
}

export interface RoundOutcomePayload {
  mode: GameMode;
  puzzleNumber: number;
  dateKey: string;
  targetWord: string;
  guessesUsed: number;
  won: boolean;
  elapsedSeconds: number;
  hintsUsed: number;
}

/**
 * StorageRepository defines the persistence contract for DailyLex.
 * LocalStorageRepository implements this locally today; a future database adapter
 * (e.g. Firestore, Cloud SQL / REST API) can implement the exact same interface.
 */
export interface StorageRepository {
  // Synchronous hydration & write-through helpers for single-source-of-truth local persistence
  loadProfileSync(): UserStatsRecord;
  saveProfileSync(profile: UserStatsRecord): void;
  loadDailySessionSync(dateKey: string): PersistedPuzzleSession | null;
  saveDailySessionSync(session: PersistedPuzzleSession): void;
  loadActiveSessionSync(): PersistedPuzzleSession | null;
  saveActiveSessionSync(session: PersistedPuzzleSession): void;

  // Async persistence methods aligned with future remote DB operations
  fetchProfile(): Promise<UserStatsRecord>;
  saveProfile(profile: UserStatsRecord): Promise<void>;
  saveDailySession(session: PersistedPuzzleSession): Promise<void>;
  saveActiveSession(session: PersistedPuzzleSession): Promise<void>;
  clearActiveSession(): Promise<void>;
  appendHistoryEntry(entry: PuzzleHistoryEntry): Promise<void>;
  resetAll(): Promise<UserStatsRecord>;
}
