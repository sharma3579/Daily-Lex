import { DAILY_MAX_HINTS, GameMode, GameStatus, HINT_COST } from './lexEngine';

export const DAILY_HINT_MODAL_TIMING = {
  /** Quick fade-out duration when dismissing the confirmation modal */
  closeFadeMs: 180,
} as const;

export interface DailyHintBalanceSummary {
  currentCoins: number;
  cost: number;
  canAfford: boolean;
  balanceAfter: number | null;
  currentBalanceLabel: string;
  balanceAfterLabel: string;
}

/**
 * Computes real balance & post-hint balance without ever returning negative numbers.
 */
export function getDailyHintBalanceSummary(
  currentCoins: number,
  cost: number = HINT_COST
): DailyHintBalanceSummary {
  const safeCurrent =
    typeof currentCoins === 'number' && Number.isFinite(currentCoins) && currentCoins > 0
      ? Math.floor(currentCoins)
      : 0;
  const safeCost =
    typeof cost === 'number' && Number.isFinite(cost) && cost >= 0 ? Math.floor(cost) : HINT_COST;
  const canAfford = safeCurrent >= safeCost;
  const balanceAfter = canAfford ? safeCurrent - safeCost : null;

  return {
    currentCoins: safeCurrent,
    cost: safeCost,
    canAfford,
    balanceAfter,
    currentBalanceLabel: safeCurrent.toLocaleString('en-US'),
    balanceAfterLabel: balanceAfter !== null ? balanceAfter.toLocaleString('en-US') : '—',
  };
}

/**
 * Guard ensuring the Daily hint confirmation modal ONLY opens during an active
 * Daily Challenge game when today's single hint has not been used yet.
 */
export function canOpenDailyHintConfirm(params: {
  mode: GameMode;
  gameStatus: GameStatus;
  roundWon: boolean | null;
  hintsUsed: number;
  isSaving: boolean;
}): boolean {
  if (params.mode !== 'daily') return false;
  if (params.gameStatus !== 'playing') return false;
  if (params.roundWon !== null) return false;
  if (params.isSaving) return false;
  return params.hintsUsed < DAILY_MAX_HINTS;
}
