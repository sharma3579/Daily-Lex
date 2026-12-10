import { COIN_ECONOMY_CONFIG } from './coinEconomyConfig';

/**
 * Centralized game scoring, points, coins, and XP configuration for DailyLex.
 * Easy-to-edit values for game balancing (coins come from COIN_ECONOMY_CONFIG).
 */

export const DAILY_POINTS_CONFIG = {
  winBasePoints: 500,
  lossPoints: 0,
  guessBonus: {
    1: 300,
    2: 220,
    3: 150,
    4: 90,
    5: 40,
    6: 0,
  } as Record<number, number>,
  hintPenalty: 50,
  timeBonus: {
    maxBonus: 100,
    fullBonusSeconds: 180, // <= 3 minutes: +100 points
    zeroBonusSeconds: 300, // >= 5 minutes: 0 points
  },
} as const;

export const REWARDS_CONFIG = {
  daily: {
    winByGuess: COIN_ECONOMY_CONFIG.dailyChallenge.winByGuess,
    loss: COIN_ECONOMY_CONFIG.dailyChallenge.loss,
    coinsLoss: COIN_ECONOMY_CONFIG.dailyChallenge.loss.coins,
    xpLoss: COIN_ECONOMY_CONFIG.dailyChallenge.loss.xp,
  },
  practice: {
    winByGuess: COIN_ECONOMY_CONFIG.practice.winByGuess,
    loss: COIN_ECONOMY_CONFIG.practice.loss,
  },
} as const;

/**
 * Computes deterministic Daily Challenge win coins strictly by guesses used (1..6).
 * Time and hints do not change coins or XP.
 */
export function calculateDailyWinCoins(params: {
  guessesUsed: number;
  hintsUsed?: number;
  elapsedSeconds?: number;
}): number {
  const clamped = Math.max(1, Math.min(6, Math.floor(params.guessesUsed))) as
    | 1
    | 2
    | 3
    | 4
    | 5
    | 6;
  return COIN_ECONOMY_CONFIG.dailyChallenge.winByGuess[clamped].coins;
}

/**
 * Calculates deterministic round points for a completed Daily Challenge.
 * Practice mode always yields 0 points.
 */
export function calculateDailyPoints(params: {
  won: boolean;
  guessesUsed: number;
  hintsUsed: number;
  elapsedSeconds: number;
}): number {
  if (!params.won) {
    return DAILY_POINTS_CONFIG.lossPoints;
  }

  const base = DAILY_POINTS_CONFIG.winBasePoints;
  const guessBonus = DAILY_POINTS_CONFIG.guessBonus[params.guessesUsed] ?? 0;
  const hintPenalty = params.hintsUsed > 0 ? DAILY_POINTS_CONFIG.hintPenalty : 0;

  let timeBonus = 0;
  const elapsed = Math.max(0, Math.floor(params.elapsedSeconds));
  if (elapsed <= DAILY_POINTS_CONFIG.timeBonus.fullBonusSeconds) {
    timeBonus = DAILY_POINTS_CONFIG.timeBonus.maxBonus;
  } else if (elapsed < DAILY_POINTS_CONFIG.timeBonus.zeroBonusSeconds) {
    const elapsedOver = elapsed - DAILY_POINTS_CONFIG.timeBonus.fullBonusSeconds;
    const window =
      DAILY_POINTS_CONFIG.timeBonus.zeroBonusSeconds -
      DAILY_POINTS_CONFIG.timeBonus.fullBonusSeconds;
    const fraction = 1 - elapsedOver / window;
    timeBonus = Math.max(0, Math.round(DAILY_POINTS_CONFIG.timeBonus.maxBonus * fraction));
  }

  const totalScore = base + guessBonus - hintPenalty + timeBonus;
  return Math.max(0, totalScore);
}
