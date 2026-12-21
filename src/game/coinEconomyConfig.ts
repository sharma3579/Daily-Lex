export type EconomyDailyRewardDay = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type RankId =
  | 'newbie'
  | 'learner'
  | 'scholar'
  | 'wordsmith'
  | 'word_wizard'
  | 'word_master'
  | 'mastermind'
  | 'lex_master'
  | 'lex_champion'
  | 'lex_legend'
  | 'lex_grandmaster';

export interface RankConfig {
  id: RankId;
  name: string;
  minLevel: number;
  maxLevel: number;
  /** Player level at which this rank's completion bonus is awarded once */
  completionTriggerLevel: number;
  bonusXp: number;
  bonusCoins: number;
}

export interface EconomyCoinPackConfig {
  id: string;
  coins: number;
  priceInr: string;
  bestValue?: boolean;
}

export interface RoundGuessReward {
  xp: number;
  coins: number;
}

export interface StreakMilestoneReward {
  milestoneDay: number | null;
  bonusXp: number;
  bonusCoins: number;
}

export const MAX_PLAYER_LEVEL = 100;
export const BASE_LEVEL_XP = 100;
export const LEVEL_XP_GROWTH_RATE = 1.038;

export const RANKS_CONFIG: readonly RankConfig[] = [
  { id: 'newbie', name: 'Newbie', minLevel: 1, maxLevel: 5, completionTriggerLevel: 6, bonusXp: 75, bonusCoins: 50 },
  { id: 'learner', name: 'Learner', minLevel: 6, maxLevel: 10, completionTriggerLevel: 11, bonusXp: 75, bonusCoins: 50 },
  { id: 'scholar', name: 'Scholar', minLevel: 11, maxLevel: 15, completionTriggerLevel: 16, bonusXp: 75, bonusCoins: 50 },
  { id: 'wordsmith', name: 'Wordsmith', minLevel: 16, maxLevel: 20, completionTriggerLevel: 21, bonusXp: 125, bonusCoins: 150 },
  { id: 'word_wizard', name: 'Word Wizard', minLevel: 21, maxLevel: 30, completionTriggerLevel: 31, bonusXp: 125, bonusCoins: 150 },
  { id: 'word_master', name: 'Word Master', minLevel: 31, maxLevel: 40, completionTriggerLevel: 41, bonusXp: 125, bonusCoins: 150 },
  { id: 'mastermind', name: 'Mastermind', minLevel: 41, maxLevel: 50, completionTriggerLevel: 51, bonusXp: 400, bonusCoins: 200 },
  { id: 'lex_master', name: 'Lex Master', minLevel: 51, maxLevel: 60, completionTriggerLevel: 61, bonusXp: 600, bonusCoins: 400 },
  { id: 'lex_champion', name: 'Lex Champion', minLevel: 61, maxLevel: 70, completionTriggerLevel: 71, bonusXp: 900, bonusCoins: 400 },
  { id: 'lex_legend', name: 'Lex Legend', minLevel: 71, maxLevel: 85, completionTriggerLevel: 86, bonusXp: 1350, bonusCoins: 400 },
  { id: 'lex_grandmaster', name: 'Lex Grandmaster', minLevel: 86, maxLevel: 100, completionTriggerLevel: 100, bonusXp: 2025, bonusCoins: 400 },
] as const;

/**
 * XP required to advance from level `level` to `level + 1` (valid for 1..99).
 * Level 100 is MAX (returns 0).
 */
export function getXpForLevelStep(level: number): number {
  const safeLevel = Math.floor(level);
  if (safeLevel < 1 || safeLevel >= MAX_PLAYER_LEVEL) {
    return 0;
  }
  return Math.round(BASE_LEVEL_XP * Math.pow(LEVEL_XP_GROWTH_RATE, safeLevel - 1));
}

const CUMULATIVE_XP_BY_LEVEL: number[] = (() => {
  const table: number[] = [0, 0]; // index 1 => 0 total XP
  for (let lvl = 1; lvl < MAX_PLAYER_LEVEL; lvl++) {
    table[lvl + 1] = table[lvl] + getXpForLevelStep(lvl);
  }
  return table;
})();

export const LEVEL_100_TOTAL_XP = CUMULATIVE_XP_BY_LEVEL[MAX_PLAYER_LEVEL];

export function getTotalXpForLevel(level: number): number {
  const clamped = Math.max(1, Math.min(MAX_PLAYER_LEVEL, Math.floor(level)));
  return CUMULATIVE_XP_BY_LEVEL[clamped] ?? 0;
}

export function deriveLevelFromXp(xp: number): number {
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
  return level;
}

export function getRankForLevel(level: number): RankConfig {
  const clamped = Math.max(1, Math.min(MAX_PLAYER_LEVEL, Math.floor(level)));
  return (
    RANKS_CONFIG.find((rank) => clamped >= rank.minLevel && clamped <= rank.maxLevel) ??
    RANKS_CONFIG[0]
  );
}

/**
 * Coin reward granted once when reaching `levelReached` (2..100).
 * Levels 2-10: 30, 11-20: 40, ..., 71-80: 100, 81-100: 200.
 */
export function getLevelUpCoinsForLevel(levelReached: number): number {
  const lvl = Math.floor(levelReached);
  if (lvl < 2 || lvl > MAX_PLAYER_LEVEL) return 0;
  if (lvl <= 10) return 30;
  if (lvl <= 20) return 40;
  if (lvl <= 30) return 50;
  if (lvl <= 40) return 60;
  if (lvl <= 50) return 70;
  if (lvl <= 60) return 80;
  if (lvl <= 70) return 90;
  if (lvl <= 80) return 100;
  return 200;
}

/**
 * Single centralized configuration object for ALL DailyLex progression, XP, coin rewards,
 * prices, milestones, and starter defaults.
 */
export const COIN_ECONOMY_CONFIG = {
  starter: {
    initialCoins: 150,
    initialStreak: 0,
    initialLevel: 1,
  },
  hints: {
    cost: 75,
    dailyMaxHints: 1,
    practiceMaxHints: 2,
  },
  dailyReward: {
    coins: 30,
    xp: 0,
    days: {
      1: 30,
      2: 30,
      3: 30,
      4: 30,
      5: 30,
      6: 30,
      7: 30,
    } as Record<EconomyDailyRewardDay, number>,
    adDoubleMultiplier: 2,
  },
  dailyChallenge: {
    winByGuess: {
      1: { xp: 60, coins: 75 },
      2: { xp: 55, coins: 65 },
      3: { xp: 50, coins: 55 },
      4: { xp: 45, coins: 45 },
      5: { xp: 40, coins: 35 },
      6: { xp: 35, coins: 25 },
    } as Record<1 | 2 | 3 | 4 | 5 | 6, RoundGuessReward>,
    loss: { xp: 20, coins: 10 } as RoundGuessReward,
  },
  practice: {
    winByGuess: {
      1: { xp: 30, coins: 40 },
      2: { xp: 26, coins: 34 },
      3: { xp: 22, coins: 28 },
      4: { xp: 18, coins: 22 },
      5: { xp: 14, coins: 16 },
      6: { xp: 10, coins: 10 },
    } as Record<1 | 2 | 3 | 4 | 5 | 6, RoundGuessReward>,
    loss: { xp: 5, coins: 5 } as RoundGuessReward,
  },
  levelUp: {
    maxLevel: MAX_PLAYER_LEVEL,
    baseXp: BASE_LEVEL_XP,
    growthRate: LEVEL_XP_GROWTH_RATE,
    xpPerLevel: BASE_LEVEL_XP,
    nextLevelXpTarget: getXpForLevelStep(1),
    coinRewardPerLevel: 30,
    previewLevel: 2,
    previewCurrentXp: 0,
  },
  ranks: RANKS_CONFIG,
  streakMilestones: {
    fixed: {
      7: { xp: 30, coins: 100 },
      14: { xp: 45, coins: 150 },
      30: { xp: 60, coins: 200 },
    } as Record<number, { xp: number; coins: number }>,
    post30IntervalDays: 15,
    post30Reward: { xp: 60, coins: 250 },
  },
  store: {
    streakFreezePrice: 250,
    themePrices: {
      midnight: 0,
      neon: 450,
      sunset: 600,
      ocean: 600,
    },
    avatarPrices: {
      headset_boy: 0,
      headset_girl: 0,
      cyber_girl: 300,
      cyber_boy: 300,
      astronaut: 500,
      owl: 0,
      dragon_knight: 0,
    },
    avatarStarsPrices: {
      owl: 20,
      dragon_knight: 50,
    },
    coinPacks: [
      { id: 'coins_500', coins: 500, priceInr: '₹79' },
      { id: 'coins_1500', coins: 1500, priceInr: '₹199', bestValue: true },
      { id: 'coins_3500', coins: 3500, priceInr: '₹399' },
      { id: 'coins_8000', coins: 8000, priceInr: '₹799' },
    ] as readonly EconomyCoinPackConfig[],
  },
} as const;

export function getStreakMilestoneRewardForDay(
  streakDay: number
): { xp: number; coins: number } | null {
  const safeDay = Math.floor(streakDay);
  if (safeDay <= 0) return null;
  const fixed = COIN_ECONOMY_CONFIG.streakMilestones.fixed[safeDay];
  if (fixed) {
    return fixed;
  }
  const { post30IntervalDays, post30Reward } = COIN_ECONOMY_CONFIG.streakMilestones;
  if (safeDay > 30 && (safeDay - 30) % post30IntervalDays === 0) {
    return post30Reward;
  }
  return null;
}

export function getUnclaimedStreakMilestone(
  streak: number,
  claimedMilestones: readonly number[] = []
): StreakMilestoneReward {
  const safeStreak = Math.max(0, Math.floor(streak));
  if (safeStreak <= 0) {
    return { milestoneDay: null, bonusXp: 0, bonusCoins: 0 };
  }
  const reward = getStreakMilestoneRewardForDay(safeStreak);
  if (!reward || (reward.coins <= 0 && reward.xp <= 0)) {
    return { milestoneDay: null, bonusXp: 0, bonusCoins: 0 };
  }
  if (claimedMilestones.includes(safeStreak)) {
    return { milestoneDay: null, bonusXp: 0, bonusCoins: 0 };
  }
  return {
    milestoneDay: safeStreak,
    bonusXp: reward.xp,
    bonusCoins: reward.coins,
  };
}

