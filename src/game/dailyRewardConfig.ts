import { COIN_ECONOMY_CONFIG } from './coinEconomyConfig';

export type DailyRewardDay = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const TODAY_DAILY_REWARD_COINS = COIN_ECONOMY_CONFIG.dailyReward.coins;
export const TODAY_DAILY_REWARD_DOUBLE_COINS =
  COIN_ECONOMY_CONFIG.dailyReward.coins * COIN_ECONOMY_CONFIG.dailyReward.adDoubleMultiplier;

/**
 * Legacy-compatible map; every day now yields today's unified reward (30 coins).
 */
export const DAILY_REWARD_COINS: Record<DailyRewardDay, number> =
  COIN_ECONOMY_CONFIG.dailyReward.days;

export const DAILY_REWARD_DAYS: readonly DailyRewardDay[] = [1, 2, 3, 4, 5, 6, 7];

export interface DailyRewardCycleRecord {
  lastClaimDateKey: string | null;
  lastClaimedDay: number;
}

export interface ResolvedDailyRewardCycle {
  activeDay: DailyRewardDay;
  claimedToday: boolean;
  completedDays: DailyRewardDay[];
  dayCoins: number;
  doubleCoins: number;
  xpReward: number;
}

export function getDailyRewardAmount(_day: DailyRewardDay = 1, doubled = false): number {
  const base = TODAY_DAILY_REWARD_COINS;
  return doubled ? base * COIN_ECONOMY_CONFIG.dailyReward.adDoubleMultiplier : base;
}

/**
 * Resolves today's daily reward availability (flat 30 coins 1x / 60 coins 2x with ad, 0 XP).
 */
export function resolveDailyRewardCycle(
  record: DailyRewardCycleRecord,
  todayDateKey: string,
  externalClaimedToday = false
): ResolvedDailyRewardCycle {
  const claimedToday = record.lastClaimDateKey === todayDateKey || externalClaimedToday;

  return {
    activeDay: 1,
    claimedToday,
    completedDays: claimedToday ? [1] : [],
    dayCoins: TODAY_DAILY_REWARD_COINS,
    doubleCoins: TODAY_DAILY_REWARD_DOUBLE_COINS,
    xpReward: COIN_ECONOMY_CONFIG.dailyReward.xp,
  };
}

const STORAGE_KEY_PREFIX = 'dailylex_daily_reward_cycle_v1';

function getStorageKey(playerId?: string | null): string {
  const safeId = playerId?.trim();
  return safeId ? `${STORAGE_KEY_PREFIX}:${safeId}` : STORAGE_KEY_PREFIX;
}

export function loadDailyRewardCycleRecord(playerId?: string | null): DailyRewardCycleRecord {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { lastClaimDateKey: null, lastClaimedDay: 0 };
  }
  try {
    const raw = window.localStorage.getItem(getStorageKey(playerId));
    if (!raw) return { lastClaimDateKey: null, lastClaimedDay: 0 };
    const parsed = JSON.parse(raw) as Partial<DailyRewardCycleRecord>;
    return {
      lastClaimDateKey:
        typeof parsed.lastClaimDateKey === 'string' ? parsed.lastClaimDateKey : null,
      lastClaimedDay:
        typeof parsed.lastClaimedDay === 'number' && parsed.lastClaimedDay >= 1 && parsed.lastClaimedDay <= 7
          ? Math.floor(parsed.lastClaimedDay)
          : 0,
    };
  } catch {
    return { lastClaimDateKey: null, lastClaimedDay: 0 };
  }
}

export function saveDailyRewardCycleRecord(
  record: DailyRewardCycleRecord,
  playerId?: string | null
): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(getStorageKey(playerId), JSON.stringify(record));
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}
