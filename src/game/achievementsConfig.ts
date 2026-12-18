import type { PlayerProfile } from './lexEngine';
import type { GuessDistribution } from '../services/storage/types';
import { COIN_ECONOMY_CONFIG } from './coinEconomyConfig';

/**
 * Feature flag for Achievements & achievement rewards.
 * Set to false while rewards and achievement list are paused ("Coming Soon").
 */
export const ACHIEVEMENTS_ENABLED = false;

export type AchievementId =
  | 'first_win'
  | 'quick_thinker'
  | 'no_hint_hero'
  | 'streak_3'
  | 'streak_7'
  | 'streak_30';

export type AchievementIconId = 'trophy' | 'bolt' | 'sparkles' | 'flame' | 'award' | 'crown';

export interface AchievementDefinition {
  id: AchievementId;
  name: string;
  description: string;
  rewardCoins: number;
  rewardXp: number;
  icon: AchievementIconId;
  accent: 'amber' | 'emerald';
}

/**
 * Single centralized starter achievements list & reward config sourced from COIN_ECONOMY_CONFIG.
 */
export const ACHIEVEMENTS_CATALOG: readonly AchievementDefinition[] = [
  {
    id: 'first_win',
    name: 'First Win',
    description: 'Solved your very first Daily Challenge puzzle.',
    rewardCoins: COIN_ECONOMY_CONFIG.achievements.first_win,
    rewardXp: 0,
    icon: 'trophy',
    accent: 'amber',
  },
  {
    id: 'quick_thinker',
    name: 'Quick Thinker',
    description: 'Solved the Daily Challenge in 2 guesses or fewer.',
    rewardCoins: COIN_ECONOMY_CONFIG.achievements.quick_thinker,
    rewardXp: 0,
    icon: 'bolt',
    accent: 'emerald',
  },
  {
    id: 'no_hint_hero',
    name: 'No Hint Hero',
    description: 'Solved a Daily Challenge without using a hint.',
    rewardCoins: COIN_ECONOMY_CONFIG.achievements.no_hint_hero,
    rewardXp: 0,
    icon: 'sparkles',
    accent: 'emerald',
  },
  {
    id: 'streak_3',
    name: '3 Day Streak',
    description: 'Reached a 3-day Daily Challenge streak.',
    rewardCoins: COIN_ECONOMY_CONFIG.achievements.streak_3,
    rewardXp: 0,
    icon: 'flame',
    accent: 'amber',
  },
  {
    id: 'streak_7',
    name: '7 Day Streak',
    description: 'Reached a 7-day Daily Challenge streak.',
    rewardCoins: COIN_ECONOMY_CONFIG.achievements.streak_7,
    rewardXp: 0,
    icon: 'award',
    accent: 'amber',
  },
  {
    id: 'streak_30',
    name: '30 Day Streak',
    description: 'Reached a 30-day Daily Challenge streak.',
    rewardCoins: COIN_ECONOMY_CONFIG.achievements.streak_30,
    rewardXp: 0,
    icon: 'crown',
    accent: 'amber',
  },
];

export const ACHIEVEMENT_TIMING_CONFIG = {
  /** Wait after transitioning to Daily Result before displaying the first popup */
  dailyResultDelayMs: 1000,
  /** Pause between closing one queued achievement popup and opening the next */
  queueGapMs: 500,
  /** Quick fade-out duration when dismissing the popup */
  closeFadeMs: 180,
} as const;

export interface DailyAchievementContext {
  mode: 'daily' | 'practice';
  /** Present when called immediately after finishing a Daily Challenge round */
  dailyRound?: {
    won: boolean;
    guessesUsed: number;
    hintsUsed: number;
  };
  /** True whenever today's Daily Reward or Daily Challenge updated the streak */
  checkStreakMilestone?: boolean;
  profile: Pick<
    PlayerProfile,
    'gamesWon' | 'streak' | 'maxStreak' | 'history'
  > & {
    guessDistribution?: GuessDistribution;
  };
}

export interface PersistedAchievementsRecord {
  unlockedIds: AchievementId[];
  bonusCoins: number;
  bonusXp: number;
  unlockedAt: Partial<Record<AchievementId, string>>;
}

const VALID_ACHIEVEMENT_IDS = new Set<string>(ACHIEVEMENTS_CATALOG.map((a) => a.id));

export function getAchievementById(id: AchievementId): AchievementDefinition {
  return ACHIEVEMENTS_CATALOG.find((a) => a.id === id) ?? ACHIEVEMENTS_CATALOG[0];
}

export function isAchievementEarned(
  id: AchievementId,
  ctx: DailyAchievementContext
): boolean {
  // Practice Mode must NEVER unlock or trigger achievements
  if (ctx.mode !== 'daily') {
    return false;
  }

  const { dailyRound, profile } = ctx;
  const bestStreak = Math.max(profile.streak, profile.maxStreak);
  const solvedInTwoOrFewerOnProfile =
    ((profile.guessDistribution?.[1] ?? 0) + (profile.guessDistribution?.[2] ?? 0)) >= 1;
  const solvedNoHintInHistory = (profile.history ?? []).some(
    (entry) => entry.mode === 'daily' && entry.won && entry.hintsUsed === 0
  );

  switch (id) {
    case 'first_win':
      return Boolean(dailyRound?.won) || profile.gamesWon >= 1;
    case 'quick_thinker':
      return (
        Boolean(
          dailyRound &&
            dailyRound.won &&
            dailyRound.guessesUsed >= 1 &&
            dailyRound.guessesUsed <= 2
        ) || solvedInTwoOrFewerOnProfile
      );
    case 'no_hint_hero':
      return (
        Boolean(dailyRound && dailyRound.won && dailyRound.hintsUsed === 0) ||
        solvedNoHintInHistory
      );
    case 'streak_3':
      return bestStreak >= 3;
    case 'streak_7':
      return bestStreak >= 7;
    case 'streak_30':
      return bestStreak >= 30;
    default:
      return false;
  }
}

/**
 * Evaluates which achievements are newly unlocked in this Daily Context,
 * filtering out anything already present in `alreadyUnlockedIds`.
 */
export function evaluateNewAchievementUnlocks(
  ctx: DailyAchievementContext,
  alreadyUnlockedIds: readonly AchievementId[]
): AchievementDefinition[] {
  if (ctx.mode !== 'daily') {
    return [];
  }
  const unlockedSet = new Set<AchievementId>(alreadyUnlockedIds);
  const newlyUnlocked: AchievementDefinition[] = [];

  for (const achievement of ACHIEVEMENTS_CATALOG) {
    if (unlockedSet.has(achievement.id)) continue;
    if (isAchievementEarned(achievement.id, ctx)) {
      newlyUnlocked.push(achievement);
    }
  }

  return newlyUnlocked;
}

/**
 * Pure atomic helper that records newly unlocked achievements and adds their
 * rewards ONCE before any popup is shown.
 */
export function applyAchievementUnlocksToRecord(
  current: PersistedAchievementsRecord,
  newlyUnlocked: readonly AchievementDefinition[],
  timestampIso: string = new Date().toISOString()
): {
  nextRecord: PersistedAchievementsRecord;
  appliedUnlocks: AchievementDefinition[];
  coinsDelta: number;
  xpDelta: number;
} {
  if (newlyUnlocked.length === 0) {
    return {
      nextRecord: current,
      appliedUnlocks: [],
      coinsDelta: 0,
      xpDelta: 0,
    };
  }

  const seen = new Set<AchievementId>(current.unlockedIds);
  const appliedUnlocks: AchievementDefinition[] = [];
  const nextUnlockedAt = { ...current.unlockedAt };
  let coinsDelta = 0;
  let xpDelta = 0;

  for (const ach of newlyUnlocked) {
    if (seen.has(ach.id)) continue;
    seen.add(ach.id);
    appliedUnlocks.push(ach);
    nextUnlockedAt[ach.id] = timestampIso;
    coinsDelta += Math.max(0, Math.floor(ach.rewardCoins));
    xpDelta += Math.max(0, Math.floor(ach.rewardXp));
  }

  if (appliedUnlocks.length === 0) {
    return {
      nextRecord: current,
      appliedUnlocks: [],
      coinsDelta: 0,
      xpDelta: 0,
    };
  }

  return {
    nextRecord: {
      unlockedIds: Array.from(seen),
      bonusCoins: current.bonusCoins + coinsDelta,
      bonusXp: current.bonusXp + xpDelta,
      unlockedAt: nextUnlockedAt,
    },
    appliedUnlocks,
    coinsDelta,
    xpDelta,
  };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const ACHIEVEMENTS_STORAGE_PREFIX = 'dailylex_achievements_v1';

export function getAchievementsStorageKey(playerId?: string | null): string {
  const safeId = playerId?.trim();
  return safeId ? `${ACHIEVEMENTS_STORAGE_PREFIX}:${safeId}` : ACHIEVEMENTS_STORAGE_PREFIX;
}

export function createEmptyAchievementsRecord(): PersistedAchievementsRecord {
  return {
    unlockedIds: [],
    bonusCoins: 0,
    bonusXp: 0,
    unlockedAt: {},
  };
}

export function loadAchievementsRecord(
  playerId?: string | null,
  storageOverride?: StorageLike | null
): PersistedAchievementsRecord {
  const storage =
    storageOverride !== undefined
      ? storageOverride
      : typeof window !== 'undefined' && window.localStorage
      ? window.localStorage
      : null;

  if (!storage) return createEmptyAchievementsRecord();

  try {
    const raw = storage.getItem(getAchievementsStorageKey(playerId));
    if (!raw) return createEmptyAchievementsRecord();
    const parsed = JSON.parse(raw) as Partial<PersistedAchievementsRecord>;
    const unlockedIds: AchievementId[] = [];
    const seen = new Set<AchievementId>();
    if (Array.isArray(parsed.unlockedIds)) {
      for (const id of parsed.unlockedIds) {
        if (typeof id === 'string' && VALID_ACHIEVEMENT_IDS.has(id) && !seen.has(id as AchievementId)) {
          seen.add(id as AchievementId);
          unlockedIds.push(id as AchievementId);
        }
      }
    }
    const unlockedAt: Partial<Record<AchievementId, string>> = {};
    if (parsed.unlockedAt && typeof parsed.unlockedAt === 'object') {
      for (const [k, v] of Object.entries(parsed.unlockedAt)) {
        if (VALID_ACHIEVEMENT_IDS.has(k) && typeof v === 'string') {
          unlockedAt[k as AchievementId] = v;
        }
      }
    }
    return {
      unlockedIds,
      bonusCoins:
        typeof parsed.bonusCoins === 'number' && Number.isFinite(parsed.bonusCoins) && parsed.bonusCoins >= 0
          ? Math.floor(parsed.bonusCoins)
          : 0,
      bonusXp:
        typeof parsed.bonusXp === 'number' && Number.isFinite(parsed.bonusXp) && parsed.bonusXp >= 0
          ? Math.floor(parsed.bonusXp)
          : 0,
      unlockedAt,
    };
  } catch {
    return createEmptyAchievementsRecord();
  }
}

export function saveAchievementsRecord(
  record: PersistedAchievementsRecord,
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
    storage.setItem(getAchievementsStorageKey(playerId), JSON.stringify(record));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function buildAchievementShareText(achievement: AchievementDefinition): string {
  return `🏆 Achievement Unlocked in DailyLex: ${achievement.name} — ${achievement.description}`;
}
