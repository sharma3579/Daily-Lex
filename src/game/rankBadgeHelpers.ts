import {
  MAX_PLAYER_LEVEL,
  RANKS_CONFIG,
  RankConfig,
  RankId,
  getRankForLevel,
} from './coinEconomyConfig';

export type RankBadgeSize = 'small' | 'medium' | 'large';
export type RankUnlockStatus = 'unlocked' | 'current' | 'locked';

export interface RankOverviewItem {
  rank: RankConfig;
  status: RankUnlockStatus;
  isNext: boolean;
  levelRangeLabel: string;
}

export interface NextRankMilestoneInfo {
  currentRank: RankConfig;
  nextRank: RankConfig | null;
  unlockLevel: number | null;
  bonusXp: number;
  bonusCoins: number;
  isMaxRank: boolean;
}

export interface RankBadgeAnimationFlags {
  /** Simple ambient glow (kept at all sizes when unlocked; disabled when locked) */
  allowSimpleGlow: boolean;
  /** Periodic shine sweep + floating sparkles (enabled on medium & large when unlocked) */
  allowMediumEffects: boolean;
  /** Rays, flame aura, wing light pulses, and orbiting sparkles (medium & large when unlocked) */
  allowHeavyEffects: boolean;
}

const VALID_RANK_IDS = new Set<RankId>(RANKS_CONFIG.map((r) => r.id));

export function getRankById(rankId: RankId): RankConfig {
  return RANKS_CONFIG.find((rank) => rank.id === rankId) ?? RANKS_CONFIG[0];
}

export function resolveRankConfig(input: { rank?: RankId; level?: number }): RankConfig {
  if (input.rank && VALID_RANK_IDS.has(input.rank)) {
    return getRankById(input.rank);
  }
  const safeLevel =
    typeof input.level === 'number' && Number.isFinite(input.level)
      ? Math.max(1, Math.min(MAX_PLAYER_LEVEL, Math.floor(input.level)))
      : 1;
  return getRankForLevel(safeLevel);
}

export function formatRankLevelRange(rank: Pick<RankConfig, 'minLevel' | 'maxLevel'>): string {
  return `L${rank.minLevel}–${rank.maxLevel}`;
}

export function getNextRankMilestone(currentLevel: number): NextRankMilestoneInfo {
  const currentRank = resolveRankConfig({ level: currentLevel });
  const currentIndex = RANKS_CONFIG.findIndex((r) => r.id === currentRank.id);
  const nextRank =
    currentIndex >= 0 && currentIndex < RANKS_CONFIG.length - 1
      ? RANKS_CONFIG[currentIndex + 1]
      : null;

  if (!nextRank) {
    return {
      currentRank,
      nextRank: null,
      unlockLevel: null,
      bonusXp: 0,
      bonusCoins: 0,
      isMaxRank: true,
    };
  }

  return {
    currentRank,
    nextRank,
    unlockLevel: nextRank.minLevel,
    bonusXp: currentRank.bonusXp,
    bonusCoins: currentRank.bonusCoins,
    isMaxRank: false,
  };
}

export function getRankOverviewItems(currentLevel: number): RankOverviewItem[] {
  const activeRank = resolveRankConfig({ level: currentLevel });
  const activeIndex = RANKS_CONFIG.findIndex((r) => r.id === activeRank.id);

  return RANKS_CONFIG.map((rank, index) => {
    let status: RankUnlockStatus = 'locked';
    if (index < activeIndex) {
      status = 'unlocked';
    } else if (index === activeIndex) {
      status = 'current';
    }
    return {
      rank,
      status,
      isNext: index === activeIndex + 1,
      levelRangeLabel: formatRankLevelRange(rank),
    };
  });
}

/**
 * Governs badge animation intensity by size and lock status so small Telegram HUD chips
 * stay crisp and light while medium/large emblems showcase progressive prestige.
 */
export function getRankBadgeAnimationFlags(
  size: RankBadgeSize,
  locked: boolean
): RankBadgeAnimationFlags {
  if (locked) {
    return {
      allowSimpleGlow: false,
      allowMediumEffects: false,
      allowHeavyEffects: false,
    };
  }
  if (size === 'small') {
    return {
      allowSimpleGlow: true,
      allowMediumEffects: false,
      allowHeavyEffects: false,
    };
  }
  return {
    allowSimpleGlow: true,
    allowMediumEffects: true,
    allowHeavyEffects: true,
  };
}
