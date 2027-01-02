import { CLEAN_TARGETS, VALID_WORD_SET } from './words';
import { REWARDS_CONFIG, calculateDailyPoints } from './scoringConfig';
import {
  COIN_ECONOMY_CONFIG,
  LEVEL_100_TOTAL_XP,
  MAX_PLAYER_LEVEL,
  RANKS_CONFIG,
  RankConfig,
  RankId,
  getLevelUpCoinsForLevel,
  getRankForLevel,
  getTotalXpForLevel,
  getUnclaimedStreakMilestone,
  getXpForLevelStep,
} from './coinEconomyConfig';
import type { CoinTransactionRecord } from './coinWallet';

export type { RankConfig, RankId } from './coinEconomyConfig';
export {
  MAX_PLAYER_LEVEL,
  RANKS_CONFIG,
  LEVEL_100_TOTAL_XP,
  getXpForLevelStep,
  getTotalXpForLevel,
  getRankForLevel,
  getLevelUpCoinsForLevel,
};

export type TileState = 'empty' | 'tbd' | 'correct' | 'present' | 'absent';
export type GameStatus =
  | 'title'
  | 'playing'
  | 'paused'
  | 'gameover'
  | 'store'
  | 'result'
  | 'profile'
  | 'ranks'
  | 'invite'
  | 'friendly_hub'
  | 'friendly_join'
  | 'friendly_room'
  | 'friendly_full'
  | 'friendly_expired'
  | 'leaderboard'
  | 'settings';
export type GameMode = 'daily' | 'practice';
export type BoardThemeId = 'midnight' | 'neon' | 'sunset' | 'ocean';
export type AvatarId =
  | 'headset_boy'
  | 'headset_girl'
  | 'cyber_girl'
  | 'cyber_boy'
  | 'astronaut'
  | 'owl'
  | 'dragon_knight';

export const MAX_GUESSES = 6;
export const WORD_LENGTH = 5;
export const MAX_LEVEL = MAX_PLAYER_LEVEL;
export const HINT_COST = COIN_ECONOMY_CONFIG.hints.cost;
export const DAILY_MAX_HINTS = COIN_ECONOMY_CONFIG.hints.dailyMaxHints;
export const PRACTICE_MAX_HINTS = COIN_ECONOMY_CONFIG.hints.practiceMaxHints;
export const MAX_HINTS = PRACTICE_MAX_HINTS;
export const INITIAL_COINS = COIN_ECONOMY_CONFIG.starter.initialCoins;
export const DAILY_REWARD_COINS = COIN_ECONOMY_CONFIG.dailyReward.coins;
export const XP_PER_LEVEL = COIN_ECONOMY_CONFIG.levelUp.baseXp;

export function getMaxHintsForMode(mode: GameMode): number {
  return mode === 'daily' ? DAILY_MAX_HINTS : PRACTICE_MAX_HINTS;
}

export const QWERTY_ROWS: readonly (readonly string[])[] = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACKSPACE'],
];

export interface PuzzleHistoryEntry {
  puzzleNumber: number;
  dateKey: string;
  word: string;
  guessesUsed: number;
  won: boolean;
  elapsedSeconds: number;
  mode: GameMode;
  score: number;
  hintsUsed: number;
  coinsEarned: number;
}

export interface PlayerProfile {
  /** Read-only 8-digit public Player UID (display only; never used in game logic). */
  publicUid?: string | null;
  streak: number;
  maxStreak: number;
  coins: number;
  level: number;
  xp: number;
  bestScore: number;
  totalPoints: number;
  gamesPlayed: number;
  gamesWon: number;
  lastDailyCompletedKey: string | null;
  lastDailyWinDateKey: string | null;
  lastDailyRewardClaimDateKey: string | null;
  lastStreakActivityDateKey?: string | null;
  ownedThemes: BoardThemeId[];
  activeTheme: BoardThemeId;
  ownedAvatars: AvatarId[];
  activeAvatar: AvatarId;
  streakFreezes: number;
  lastStreakFreezeDateKey: string | null;
  lastStreakNotificationDateKey: string | null;
  claimedStreakMilestones: number[];
  claimedLevelRewards: number[];
  claimedRankRewards: RankId[];
  coinHistory: CoinTransactionRecord[];
  history: PuzzleHistoryEntry[];
}

export const DEFAULT_PROFILE: PlayerProfile = {
  streak: COIN_ECONOMY_CONFIG.starter.initialStreak,
  maxStreak: 0,
  coins: INITIAL_COINS,
  level: COIN_ECONOMY_CONFIG.starter.initialLevel,
  xp: 0,
  bestScore: 0,
  totalPoints: 0,
  gamesPlayed: 0,
  gamesWon: 0,
  lastDailyCompletedKey: null,
  lastDailyWinDateKey: null,
  lastDailyRewardClaimDateKey: null,
  lastStreakActivityDateKey: null,
  ownedThemes: ['midnight'],
  activeTheme: 'midnight',
  ownedAvatars: ['headset_boy', 'headset_girl'],
  activeAvatar: 'headset_boy',
  streakFreezes: 0,
  lastStreakFreezeDateKey: null,
  lastStreakNotificationDateKey: null,
  claimedStreakMilestones: [],
  claimedLevelRewards: [],
  claimedRankRewards: [],
  coinHistory: [],
  history: [],
};

/**
 * Evaluates a 5-letter guess against the 5-letter target word in two passes:
 * 1. Exact position matches are marked 'correct' (green) and removed from remaining target letter pool.
 * 2. Remaining letters left-to-right are marked 'present' (amber) if available in the pool, else 'absent' (grey).
 */
export function evaluateGuess(guess: string, target: string): TileState[] {
  const g = guess.trim().toUpperCase();
  const t = target.trim().toUpperCase();
  const result: TileState[] = Array(WORD_LENGTH).fill('absent');
  const remainingCounts: Record<string, number> = {};

  for (let i = 0; i < WORD_LENGTH; i++) {
    if (g[i] === t[i]) {
      result[i] = 'correct';
    } else {
      const ch = t[i];
      remainingCounts[ch] = (remainingCounts[ch] ?? 0) + 1;
    }
  }

  for (let i = 0; i < WORD_LENGTH; i++) {
    if (result[i] === 'correct') continue;
    const ch = g[i];
    if ((remainingCounts[ch] ?? 0) > 0) {
      result[i] = 'present';
      remainingCounts[ch] -= 1;
    }
  }

  return result;
}

const STATE_PRIORITY: Record<TileState, number> = {
  empty: 0,
  tbd: 1,
  absent: 2,
  present: 3,
  correct: 4,
};

export function getKeyboardStatesFromEvaluations(
  guesses: readonly string[],
  rowEvaluations: readonly (readonly TileState[])[],
  hintedLetters: Readonly<Record<number, string>> = {}
): Record<string, TileState> {
  const map: Record<string, TileState> = {};

  for (let rowIdx = 0; rowIdx < guesses.length; rowIdx++) {
    const guess = guesses[rowIdx];
    const evals = rowEvaluations[rowIdx] ?? [];
    for (let i = 0; i < WORD_LENGTH; i++) {
      const ch = guess[i]?.toUpperCase();
      if (!ch) continue;
      const nextState = evals[i] ?? 'absent';
      const prevState = map[ch] ?? 'empty';
      if (STATE_PRIORITY[nextState] > STATE_PRIORITY[prevState]) {
        map[ch] = nextState;
      }
    }
  }

  // Known hint letters always count as 'correct' (green) on the keyboard
  for (const letter of Object.values(hintedLetters)) {
    const ch = letter?.toUpperCase();
    if (ch) {
      map[ch] = 'correct';
    }
  }

  return map;
}

/**
 * Computes highest-priority state for each guessed letter across all submitted guesses
 * and marks any locked hint letters as 'correct' (green).
 */
export function getKeyboardStates(
  guesses: readonly string[],
  target: string,
  hintedLetters: Readonly<Record<number, string>> = {}
): Record<string, TileState> {
  const rowEvaluations = guesses.map((guess) => evaluateGuess(guess, target));
  return getKeyboardStatesFromEvaluations(guesses, rowEvaluations, hintedLetters);
}

export type RoundOutcome = 'playing' | 'won' | 'lost';

export interface RoundResolution {
  outcome: RoundOutcome;
  rowEvaluations: TileState[][];
  keyboardStates: Record<string, TileState>;
  remainingGuesses: number;
}

/**
 * Evaluates all submitted guesses against the hidden target word and determines
 * whether the 5x6 puzzle is still active, won, or lost after MAX_GUESSES.
 */
export function resolveRoundState(
  guesses: readonly string[],
  target: string,
  hintedLetters: Readonly<Record<number, string>> = {}
): RoundResolution {
  const normalizedTarget = target.toUpperCase();
  const rowEvaluations = guesses.map((g) => evaluateGuess(g, normalizedTarget));
  const keyboardStates = getKeyboardStates(guesses, normalizedTarget, hintedLetters);

  const hasWinningGuess = rowEvaluations.some((row) => row.every((s) => s === 'correct'));
  const outcome: RoundOutcome = hasWinningGuess
    ? 'won'
    : guesses.length >= MAX_GUESSES
    ? 'lost'
    : 'playing';

  return {
    outcome,
    rowEvaluations,
    keyboardStates,
    remainingGuesses: Math.max(0, MAX_GUESSES - guesses.length),
  };
}

let expandedValidGuessSet: ReadonlySet<string> | null = null;
let validGuessPreloadPromise: Promise<ReadonlySet<string>> | null = null;

export function isExpandedValidGuessesLoaded(): boolean {
  return expandedValidGuessSet !== null;
}

export async function ensureValidGuessesLoaded(): Promise<ReadonlySet<string>> {
  if (expandedValidGuessSet) {
    return expandedValidGuessSet;
  }
  if (!validGuessPreloadPromise) {
    validGuessPreloadPromise = import('./validGuesses')
      .then((mod) => {
        expandedValidGuessSet = mod.VALID_GUESS_WORDS;
        return mod.VALID_GUESS_WORDS;
      })
      .catch((err) => {
        validGuessPreloadPromise = null;
        throw err;
      });
  }
  return validGuessPreloadPromise;
}

export function preloadValidGuesses(): void {
  if (expandedValidGuessSet || validGuessPreloadPromise) return;
  void ensureValidGuessesLoaded().catch(() => {
    // Non-fatal: guess submission retries ensureValidGuessesLoaded and falls back to VALID_WORD_SET
  });
}

/**
 * Checks if a submitted 5-letter word is in the accepted dictionary or matches the target.
 */
export function isValidGuessWord(
  word: string,
  targetWord?: string,
  extraSet?: ReadonlySet<string>
): boolean {
  const upper = word.trim().toUpperCase();
  if (upper.length !== WORD_LENGTH || !/^[A-Z]{5}$/.test(upper)) {
    return false;
  }
  if (targetWord && upper === targetWord.toUpperCase()) {
    return true;
  }
  if (extraSet?.has(upper)) {
    return true;
  }
  if (expandedValidGuessSet?.has(upper)) {
    return true;
  }
  return VALID_WORD_SET.has(upper);
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function getIstCalendarParts(date: Date = new Date()): {
  year: number;
  monthIndex: number;
  day: number;
  dateKey: string;
  shiftedMs: number;
} {
  const shiftedMs = date.getTime() + IST_OFFSET_MS;
  const ist = new Date(shiftedMs);
  const year = ist.getUTCFullYear();
  const monthIndex = ist.getUTCMonth();
  const day = ist.getUTCDate();
  const monthStr = String(monthIndex + 1).padStart(2, '0');
  const dayStr = String(day).padStart(2, '0');
  return {
    year,
    monthIndex,
    day,
    dateKey: `${year}-${monthStr}-${dayStr}`,
    shiftedMs,
  };
}

export function getLocalDateKey(date: Date = new Date()): string {
  return getIstCalendarParts(date).dateKey;
}

export function getPreviousLocalDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return '';
  const prev = new Date(Date.UTC(y, m - 1, d - 1));
  const year = prev.getUTCFullYear();
  const month = String(prev.getUTCMonth() + 1).padStart(2, '0');
  const day = String(prev.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDaysBetweenLocalDateKeys(
  fromDateKey: string,
  toDateKey: string
): number {
  const [fy, fm, fd] = fromDateKey.split('-').map(Number);
  const [ty, tm, td] = toDateKey.split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return 0;
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

export function isConsecutiveDay(
  previousWinDateKey: string | null,
  currentDateKey: string
): boolean {
  if (!previousWinDateKey) return false;
  return previousWinDateKey === getPreviousLocalDateKey(currentDateKey);
}

/**
 * Ensures stale streaks from missed days reset cleanly to 0 on load or midnight rollover,
 * respecting any days already protected by consumed Streak Freezes.
 */
export function getEffectiveStreak(
  profile: Pick<PlayerProfile, 'streak' | 'lastDailyWinDateKey'> & {
    lastStreakActivityDateKey?: string | null;
    lastStreakFreezeDateKey?: string | null;
  },
  currentDateKey: string
): number {
  const lastCounted = profile.lastStreakActivityDateKey ?? profile.lastDailyWinDateKey;
  if (profile.streak <= 0 || !lastCounted) {
    return 0;
  }
  const latestCovered =
    profile.lastStreakFreezeDateKey &&
    profile.lastStreakFreezeDateKey > lastCounted
      ? profile.lastStreakFreezeDateKey
      : lastCounted;

  if (
    latestCovered === currentDateKey ||
    isConsecutiveDay(latestCovered, currentDateKey)
  ) {
    return profile.streak;
  }
  return 0;
}

/**
 * Returns today's IST calendar dateKey and display label.
 * Daily puzzle numbers are authored strictly on the server (daily_puzzles / lex_get_or_create_daily_puzzle).
 */
export function getDailyPuzzleInfo(date: Date = new Date()): {
  dateKey: string;
  formattedDate: string;
} {
  const { year, monthIndex, day, dateKey } = getIstCalendarParts(date);

  const formattedDate = new Date(Date.UTC(year, monthIndex, day)).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });

  return {
    dateKey,
    formattedDate,
  };
}

export function getSecondsUntilLocalMidnight(now: Date = new Date()): number {
  const { year, monthIndex, day, shiftedMs } = getIstCalendarParts(now);
  const nextIstMidnightShiftedMs = Date.UTC(year, monthIndex, day + 1, 0, 0, 0, 0);
  return Math.max(0, Math.ceil((nextIstMidnightShiftedMs - shiftedMs) / 1000));
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = String(Math.floor(safe / 3600)).padStart(2, '0');
  const mins = String(Math.floor((safe % 3600) / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
}

/**
 * Picks a random practice target word different from the excluded word if possible.
 */
export function getRandomPracticeWord(excludeWord?: string): string {
  const pool = CLEAN_TARGETS.filter((w) => w !== excludeWord?.toUpperCase());
  const source = pool.length > 0 ? pool : CLEAN_TARGETS;
  const idx = Math.floor(Math.random() * source.length);
  return source[idx] ?? 'CLOUD';
}

/**
 * Maps total XP to deterministic player level (1..100), progress %, MAX flag, and 11-tier Rank.
 */
export function getLevelInfo(xp: number): {
  level: number;
  isMaxLevel: boolean;
  xpIntoLevel: number;
  xpForNextLevel: number;
  xpProgress: number;
  tier: string;
  rank: RankConfig;
} {
  const safeXp = Math.max(0, Math.floor(xp));
  let level = 1;
  let remainingXp = safeXp;

  while (level < MAX_PLAYER_LEVEL) {
    const stepXp = getXpForLevelStep(level);
    if (remainingXp < stepXp) {
      break;
    }
    remainingXp -= stepXp;
    level += 1;
  }

  const isMaxLevel = level >= MAX_PLAYER_LEVEL;
  const rank = getRankForLevel(level);
  const xpForNextLevel = isMaxLevel ? 0 : getXpForLevelStep(level);
  const xpIntoLevel = isMaxLevel ? 0 : remainingXp;
  const xpProgress = isMaxLevel
    ? 100
    : xpForNextLevel > 0
    ? Math.min(100, Math.round((xpIntoLevel / xpForNextLevel) * 100))
    : 100;

  return {
    level,
    isMaxLevel,
    xpIntoLevel,
    xpForNextLevel,
    xpProgress,
    tier: rank.name,
    rank,
  };
}

/**
 * Picks ONE random un-solved and un-hinted position from the target word.
 * Uses the same Wordle evaluation knowledge:
 * - Never picks a position that is already green or already locked by a hint.
 * - Prefers positions where the player has not yet found the letter (green or yellow,
 *   accounting for duplicate letter counts).
 * - Enforces the mode hint limit and never reveals the full word.
 */
export function pickHintPosition(
  guesses: readonly string[],
  target: string,
  hintedIndices: readonly number[],
  randomFn: () => number = Math.random,
  maxHints: number = PRACTICE_MAX_HINTS
): { index: number; letter: string } | null {
  const validHinted = new Set<number>(
    hintedIndices.filter((idx) => Number.isInteger(idx) && idx >= 0 && idx < WORD_LENGTH)
  );
  if (validHinted.size >= maxHints) {
    return null;
  }

  const upperTarget = target.trim().toUpperCase();
  const excludedIndices = new Set<number>(validHinted);
  const maxKnownPerLetter: Record<string, number> = {};

  for (const g of guesses) {
    const normalizedGuess = g.trim().toUpperCase();
    const evals = evaluateGuess(normalizedGuess, upperTarget);
    const knownInGuess: Record<string, number> = {};

    evals.forEach((state, idx) => {
      if (state === 'correct') {
        excludedIndices.add(idx);
      }
      if (state === 'correct' || state === 'present') {
        const ch = normalizedGuess[idx];
        if (ch) {
          knownInGuess[ch] = (knownInGuess[ch] ?? 0) + 1;
        }
      }
    });

    for (const [ch, count] of Object.entries(knownInGuess)) {
      maxKnownPerLetter[ch] = Math.max(maxKnownPerLetter[ch] ?? 0, count);
    }
  }

  const greenOrHintedCounts: Record<string, number> = {};
  for (const idx of excludedIndices) {
    const ch = upperTarget[idx];
    if (ch) {
      greenOrHintedCounts[ch] = (greenOrHintedCounts[ch] ?? 0) + 1;
    }
  }

  const alreadyKnownYellow: Record<string, number> = {};
  for (const [ch, maxCount] of Object.entries(maxKnownPerLetter)) {
    alreadyKnownYellow[ch] = Math.max(0, maxCount - (greenOrHintedCounts[ch] ?? 0));
  }

  const candidates: number[] = [];
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (!excludedIndices.has(i)) {
      candidates.push(i);
    }
  }

  // Never reveal the final remaining unknown letter so a hint never reveals the full word
  if (candidates.length <= 1) {
    return null;
  }

  const preferred = candidates.filter((idx) => (alreadyKnownYellow[upperTarget[idx]] ?? 0) === 0);
  const pool = preferred.length > 0 ? preferred : candidates;

  const chosenIdx =
    pool[Math.min(pool.length - 1, Math.floor(Math.max(0, randomFn()) * pool.length))];
  return { index: chosenIdx, letter: upperTarget[chosenIdx] };
}

// --- Slot-aware active row helpers (auto-skipping locked green hint columns) ---

export function createEmptySlots(): string[] {
  return Array(WORD_LENGTH).fill('');
}

export function insertLetterIntoSlots(
  slots: readonly string[],
  hintedLetters: Readonly<Record<number, string>>,
  letter: string
): string[] {
  const upper = letter.toUpperCase();
  if (!/^[A-Z]$/.test(upper)) return [...slots];
  const next = [...slots];
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (!hintedLetters[i] && !next[i]) {
      next[i] = upper;
      return next;
    }
  }
  return next;
}

export function removeLetterFromSlots(
  slots: readonly string[],
  hintedLetters: Readonly<Record<number, string>>
): string[] {
  const next = [...slots];
  for (let i = WORD_LENGTH - 1; i >= 0; i--) {
    if (!hintedLetters[i] && next[i]) {
      next[i] = '';
      return next;
    }
  }
  return next;
}

export function applyHintToSlots(
  slots: readonly string[],
  hintedLetters: Readonly<Record<number, string>>,
  hintIndex: number
): string[] {
  const next = [...slots];
  const displaced = next[hintIndex];
  next[hintIndex] = '';
  if (displaced) {
    // Shift displaced typed letter into the next free non-hinted slot if available
    for (let i = hintIndex + 1; i < WORD_LENGTH; i++) {
      if (!hintedLetters[i] && !next[i]) {
        next[i] = displaced;
        break;
      }
    }
  }
  return next;
}

export function getActiveCursorIndex(
  slots: readonly string[],
  hintedLetters: Readonly<Record<number, string>>
): number {
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (!hintedLetters[i] && !slots[i]) {
      return i;
    }
  }
  return -1;
}

export function areAllSlotsFilled(
  slots: readonly string[],
  hintedLetters: Readonly<Record<number, string>>
): boolean {
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (!hintedLetters[i] && !slots[i]) {
      return false;
    }
  }
  return true;
}

export function buildMergedGuess(
  slots: readonly string[],
  hintedLetters: Readonly<Record<number, string>>
): string {
  let out = '';
  for (let i = 0; i < WORD_LENGTH; i++) {
    out += (hintedLetters[i] ?? slots[i] ?? '').toUpperCase();
  }
  return out;
}

// --- Exact Scoring, Coins & XP Rules ---

export function calculateRoundScore(params: {
  guessesUsed: number;
  won: boolean;
  elapsedSeconds: number;
  hintsUsed: number;
}): number {
  return calculateDailyPoints(params);
}

export function calculateOutcomeRewards(params: {
  mode: GameMode;
  guessesUsed: number;
  won: boolean;
  nextStreak: number;
  elapsedSeconds: number;
  hintsUsed: number;
  claimedStreakMilestones?: readonly number[];
}): {
  score: number;
  coinsEarned: number;
  xpEarned: number;
  streakMilestoneBonus: number;
  streakMilestoneXpBonus: number;
  milestoneDay: number | null;
} {
  const clampedGuesses = Math.max(1, Math.min(MAX_GUESSES, Math.floor(params.guessesUsed || 6))) as
    | 1
    | 2
    | 3
    | 4
    | 5
    | 6;

  if (params.mode === 'practice') {
    const reward = params.won
      ? REWARDS_CONFIG.practice.winByGuess[clampedGuesses]
      : REWARDS_CONFIG.practice.loss;
    return {
      score: 0,
      coinsEarned: reward.coins,
      xpEarned: reward.xp,
      streakMilestoneBonus: 0,
      streakMilestoneXpBonus: 0,
      milestoneDay: null,
    };
  }

  const score = calculateDailyPoints({
    won: params.won,
    guessesUsed: clampedGuesses,
    hintsUsed: params.hintsUsed,
    elapsedSeconds: params.elapsedSeconds,
  });

  const {
    milestoneDay,
    bonusCoins: streakMilestoneBonus,
    bonusXp: streakMilestoneXpBonus,
  } = getUnclaimedStreakMilestone(params.nextStreak, params.claimedStreakMilestones ?? []);

  if (!params.won) {
    return {
      score: 0,
      coinsEarned: REWARDS_CONFIG.daily.loss.coins + streakMilestoneBonus,
      xpEarned: REWARDS_CONFIG.daily.loss.xp + streakMilestoneXpBonus,
      streakMilestoneBonus,
      streakMilestoneXpBonus,
      milestoneDay,
    };
  }

  const roundReward = REWARDS_CONFIG.daily.winByGuess[clampedGuesses];

  return {
    score,
    coinsEarned: roundReward.coins + streakMilestoneBonus,
    xpEarned: roundReward.xp + streakMilestoneXpBonus,
    streakMilestoneBonus,
    streakMilestoneXpBonus,
    milestoneDay,
  };
}

export function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = String(Math.floor(safe / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export function buildShareSummary(
  guesses: readonly string[],
  target: string,
  puzzleNumber: number,
  won: boolean
): string {
  const score = won ? `${guesses.length}/${MAX_GUESSES}` : `X/${MAX_GUESSES}`;
  const rows = guesses.map((g) =>
    evaluateGuess(g, target)
      .map((state) => {
        if (state === 'correct') return '🟩';
        if (state === 'present') return '🟨';
        return '⬛';
      })
      .join('')
  );
  return `DailyLex #${puzzleNumber} ${score}\n\n${rows.join('\n')}`;
}
