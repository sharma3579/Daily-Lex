import {
  GameMode,
  GameStatus,
  HINT_COST,
  PRACTICE_MAX_HINTS,
  WORD_LENGTH,
} from './lexEngine';

export const PRACTICE_HINT_MODAL_TIMING = {
  /** Quick fade-out duration when dismissing the Practice hint confirm modal */
  closeFadeMs: 180,
} as const;

export interface PracticeHintSummary {
  maxHints: number;
  hintsUsed: number;
  hintsLeft: number;
  hintsLeftLabel: string;
  cost: number;
  canAfford: boolean;
  hasHintsLeft: boolean;
}

/**
 * Computes real remaining hints and coin affordability for Practice Mode
 * without hardcoding values.
 */
export function getPracticeHintSummary(
  currentCoins: number,
  hintsUsed: number,
  cost: number = HINT_COST,
  maxHints: number = PRACTICE_MAX_HINTS
): PracticeHintSummary {
  const safeMax =
    typeof maxHints === 'number' && Number.isFinite(maxHints) && maxHints >= 1
      ? Math.floor(maxHints)
      : PRACTICE_MAX_HINTS;
  const safeUsedRaw =
    typeof hintsUsed === 'number' && Number.isFinite(hintsUsed) && hintsUsed >= 0
      ? Math.floor(hintsUsed)
      : 0;
  const safeUsed = Math.min(safeMax, safeUsedRaw);
  const hintsLeft = Math.max(0, safeMax - safeUsed);

  const safeCoins =
    typeof currentCoins === 'number' && Number.isFinite(currentCoins) && currentCoins > 0
      ? Math.floor(currentCoins)
      : 0;
  const safeCost =
    typeof cost === 'number' && Number.isFinite(cost) && cost >= 0 ? Math.floor(cost) : HINT_COST;

  return {
    maxHints: safeMax,
    hintsUsed: safeUsed,
    hintsLeft,
    hintsLeftLabel: `${hintsLeft} of ${safeMax}`,
    cost: safeCost,
    canAfford: safeCoins >= safeCost,
    hasHintsLeft: hintsLeft > 0,
  };
}

/**
 * Guard ensuring the Practice hint confirmation modal ONLY opens during an active
 * Practice Mode puzzle when at least 1 hint remains in the current set.
 */
export function canOpenPracticeHintConfirm(params: {
  mode: GameMode;
  gameStatus: GameStatus;
  roundWon: boolean | null;
  hintsUsed: number;
  isSaving: boolean;
}): boolean {
  if (params.mode !== 'practice') return false;
  if (params.gameStatus !== 'playing') return false;
  if (params.roundWon !== null) return false;
  if (params.isSaving) return false;
  return params.hintsUsed < PRACTICE_MAX_HINTS;
}

export interface PersistedPracticeSetRecord {
  setId: string;
  targetWord: string;
  guesses: string[];
  hintedLetters: Record<number, string>;
  hintsUsed: number;
  elapsedSeconds: number;
  won: boolean | null;
  activeOnBoard: boolean;
  updatedAt: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

const PRACTICE_SET_STORAGE_PREFIX = 'dailylex_practice_set_v1';

export function getPracticeSetStorageKey(playerId?: string | null): string {
  const safeId = playerId?.trim();
  return safeId ? `${PRACTICE_SET_STORAGE_PREFIX}:${safeId}` : PRACTICE_SET_STORAGE_PREFIX;
}

export function createPracticeSetRecord(
  targetWord: string,
  setId: string = `pset_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
): PersistedPracticeSetRecord {
  return {
    setId,
    targetWord: targetWord.trim().toUpperCase(),
    guesses: [],
    hintedLetters: {},
    hintsUsed: 0,
    elapsedSeconds: 0,
    won: null,
    activeOnBoard: true,
    updatedAt: new Date().toISOString(),
  };
}

function normalizePracticeHintedLetters(raw: unknown): Record<number, string> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<number, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const idx = Number(k);
    if (
      Number.isInteger(idx) &&
      idx >= 0 &&
      idx < WORD_LENGTH &&
      typeof v === 'string' &&
      /^[A-Za-z]$/.test(v.trim())
    ) {
      result[idx] = v.trim().toUpperCase();
    }
  }
  return result;
}

export function loadPracticeSetRecord(
  playerId?: string | null,
  storageOverride?: StorageLike | null
): PersistedPracticeSetRecord | null {
  const storage =
    storageOverride !== undefined
      ? storageOverride
      : typeof window !== 'undefined' && window.localStorage
      ? window.localStorage
      : null;

  if (!storage) return null;

  try {
    const raw = storage.getItem(getPracticeSetStorageKey(playerId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedPracticeSetRecord>;
    if (
      typeof parsed.targetWord !== 'string' ||
      !/^[A-Za-z]{5}$/.test(parsed.targetWord.trim())
    ) {
      return null;
    }

    const hintedLetters = normalizePracticeHintedLetters(parsed.hintedLetters);
    const minHintsFromMap = Object.keys(hintedLetters).length;
    const rawHintsUsed =
      typeof parsed.hintsUsed === 'number' &&
      Number.isFinite(parsed.hintsUsed) &&
      parsed.hintsUsed >= 0
        ? Math.floor(parsed.hintsUsed)
        : minHintsFromMap;
    const hintsUsed = Math.min(PRACTICE_MAX_HINTS, Math.max(minHintsFromMap, rawHintsUsed));

    const guesses = Array.isArray(parsed.guesses)
      ? parsed.guesses
          .filter((g): g is string => typeof g === 'string' && /^[A-Za-z]{5}$/.test(g.trim()))
          .map((g) => g.trim().toUpperCase())
          .slice(0, 6)
      : [];

    return {
      setId:
        typeof parsed.setId === 'string' && parsed.setId.trim()
          ? parsed.setId
          : 'pset_restored',
      targetWord: parsed.targetWord.trim().toUpperCase(),
      guesses,
      hintedLetters,
      hintsUsed,
      elapsedSeconds:
        typeof parsed.elapsedSeconds === 'number' &&
        Number.isFinite(parsed.elapsedSeconds) &&
        parsed.elapsedSeconds >= 0
          ? Math.floor(parsed.elapsedSeconds)
          : 0,
      won: typeof parsed.won === 'boolean' ? parsed.won : null,
      activeOnBoard: Boolean(parsed.activeOnBoard),
      updatedAt:
        typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function savePracticeSetRecord(
  record: PersistedPracticeSetRecord,
  playerId?: string | null,
  storageOverride?: StorageLike | null
): void {
  const storage =
    storageOverride !== undefined
      ? storageOverride
      : typeof window !== 'undefined' && window.localStorage
      ? window.localStorage
      : null;

  if (!storage) return;

  try {
    const payload: PersistedPracticeSetRecord = {
      ...record,
      targetWord: record.targetWord.trim().toUpperCase(),
      hintsUsed: Math.min(PRACTICE_MAX_HINTS, Math.max(0, Math.floor(record.hintsUsed))),
      updatedAt: new Date().toISOString(),
    };
    storage.setItem(getPracticeSetStorageKey(playerId), JSON.stringify(payload));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}
