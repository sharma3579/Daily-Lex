import {
  COIN_ECONOMY_CONFIG,
  MAX_PLAYER_LEVEL,
  RANKS_CONFIG,
  RankId,
  deriveLevelFromXp,
  getLevelUpCoinsForLevel,
  getUnclaimedStreakMilestone,
} from './coinEconomyConfig';

export type CoinTransactionReason =
  | 'daily_reward'
  | 'daily_reward_2x'
  | 'daily_challenge_win'
  | 'daily_challenge_loss'
  | 'practice_win'
  | 'practice_loss'
  | 'level_up'
  | 'rank_completion'
  | 'streak_milestone'
  | 'achievement'
  | 'coin_pack_purchase'
  | 'hint_daily'
  | 'hint_practice'
  | 'store_theme'
  | 'store_avatar'
  | 'store_streak_freeze'
  | 'invite_inviter_reward'
  | 'invite_friend_welcome'
  | 'dev_add'
  | 'dev_reset';

export interface CoinTransactionRecord {
  id: string;
  reason: CoinTransactionReason;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  idempotencyKey: string;
  note?: string;
  createdAt: string;
}

export interface WalletProfileFields {
  coins: number;
  xp?: number;
  level?: number;
  claimedStreakMilestones?: number[];
  claimedLevelRewards?: number[];
  claimedRankRewards?: RankId[];
  coinHistory?: CoinTransactionRecord[];
  updatedAt?: string;
}

export interface RankCompletionAward {
  completedRankId: RankId;
  completedRankName: string;
  newRankId: RankId;
  newRankName: string;
  bonusXp: number;
  bonusCoins: number;
}

export const MAX_COIN_HISTORY_ENTRIES = 100;

export function generateWalletTxId(prefix: string): string {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '_');
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `${safePrefix}_${Date.now()}_${randomPart}`;
}

/**
 * Single authoritative coin transaction gateway for every earn and spend:
 * - Prevents negative balances (< 0).
 * - Deduplicates repeated taps / retries using `idempotencyKey`.
 * - Appends an auditable CoinTransactionRecord (reason, amount, timestamp, balances).
 */
export function applyCoinTransaction<T extends WalletProfileFields>(
  profile: T,
  tx: {
    reason: CoinTransactionReason;
    amount: number;
    idempotencyKey: string;
    note?: string;
    createdAt?: string;
  }
): {
  nextProfile: T;
  applied: boolean;
  error?: 'insufficient_coins' | 'duplicate' | 'invalid_amount';
  transaction?: CoinTransactionRecord;
} {
  if (!Number.isFinite(tx.amount)) {
    return { nextProfile: profile, applied: false, error: 'invalid_amount' };
  }

  const normalizedAmount = Math.trunc(tx.amount);
  const balanceBefore =
    typeof profile.coins === 'number' && Number.isFinite(profile.coins) && profile.coins > 0
      ? Math.floor(profile.coins)
      : 0;
  const existingHistory = Array.isArray(profile.coinHistory) ? profile.coinHistory : [];
  const cleanKey = tx.idempotencyKey.trim() || generateWalletTxId(tx.reason);

  if (existingHistory.some((entry) => entry.idempotencyKey === cleanKey)) {
    return { nextProfile: profile, applied: false, error: 'duplicate' };
  }

  if (normalizedAmount < 0 && balanceBefore + normalizedAmount < 0) {
    return { nextProfile: profile, applied: false, error: 'insufficient_coins' };
  }

  const balanceAfter = Math.max(0, balanceBefore + normalizedAmount);
  const timestamp = tx.createdAt ?? new Date().toISOString();

  const transaction: CoinTransactionRecord = {
    id: generateWalletTxId('ctx'),
    reason: tx.reason,
    amount: normalizedAmount,
    balanceBefore,
    balanceAfter,
    idempotencyKey: cleanKey,
    ...(tx.note ? { note: tx.note } : {}),
    createdAt: timestamp,
  };

  const nextHistory = [transaction, ...existingHistory].slice(0, MAX_COIN_HISTORY_ENTRIES);

  const nextProfile: T = {
    ...profile,
    coins: balanceAfter,
    coinHistory: nextHistory,
    ...(profile.updatedAt !== undefined ? { updatedAt: timestamp } : {}),
  };

  return {
    nextProfile,
    applied: true,
    transaction,
  };
}

/**
 * Resets a player's coin balance back to starter coins via the single ledger gateway
 * (for Dev Mode testing only).
 */
export function resetCoinBalanceTransaction<T extends WalletProfileFields>(
  profile: T,
  targetCoins: number = COIN_ECONOMY_CONFIG.starter.initialCoins,
  idempotencyKey: string = generateWalletTxId('dev_reset')
): {
  nextProfile: T;
  applied: boolean;
  transaction?: CoinTransactionRecord;
} {
  const current =
    typeof profile.coins === 'number' && Number.isFinite(profile.coins) && profile.coins > 0
      ? Math.floor(profile.coins)
      : 0;
  const safeTarget = Math.max(0, Math.floor(targetCoins));
  const delta = safeTarget - current;
  return applyCoinTransaction(profile, {
    reason: 'dev_reset',
    amount: delta,
    idempotencyKey,
    note: `Reset balance to ${safeTarget}`,
  });
}

/**
 * Credits one-time progression rewards through the single ledger gateway:
 * - Configurable streak milestones (7, 14, 30, 45, 60... — once per milestone, coins + XP)
 * - Bracketed level-up rewards (once per newly reached level 2..100)
 * - Cascading rank completion bonuses (once per rank completion trigger level, bonus XP + bonus coins)
 * - Achievement rewards (once per achievement ID)
 */
export function applyProgressionRewards<T extends WalletProfileFields>(
  profile: T,
  params: {
    streakForMilestone?: number;
    previousLevel: number;
    nextLevel: number;
    addMilestoneXpToProfile?: boolean;
    achievements?: readonly { id: string; name?: string; rewardCoins: number }[];
    claimedAchievementIds?: readonly string[];
    timestampIso?: string;
  }
): {
  nextProfile: T;
  streakMilestoneBonus: number;
  streakMilestoneXpBonus: number;
  milestoneDayReached: number | null;
  levelUpCoinsAwarded: number;
  newlyClaimedLevels: number[];
  newlyCompletedRanks: RankCompletionAward[];
  rankCoinsAwarded: number;
  rankXpAwarded: number;
  achievementCoinsAwarded: number;
  newlyClaimedAchievementIds: string[];
} {
  const timestamp = params.timestampIso ?? new Date().toISOString();
  let working: T = {
    ...profile,
    claimedStreakMilestones: [...(profile.claimedStreakMilestones ?? [])],
    claimedLevelRewards: [...(profile.claimedLevelRewards ?? [])],
    claimedRankRewards: [...(profile.claimedRankRewards ?? [])],
    coinHistory: [...(profile.coinHistory ?? [])],
  };

  let currentXp =
    typeof working.xp === 'number' && Number.isFinite(working.xp) && working.xp >= 0
      ? Math.floor(working.xp)
      : 0;
  const startingLevel = Math.min(
    MAX_PLAYER_LEVEL,
    Math.max(1, Math.floor(params.previousLevel), deriveLevelFromXp(currentXp))
  );

  let streakMilestoneBonus = 0;
  let streakMilestoneXpBonus = 0;
  let milestoneDayReached: number | null = null;
  let levelUpCoinsAwarded = 0;
  const newlyClaimedLevels: number[] = [];
  const newlyCompletedRanks: RankCompletionAward[] = [];
  let rankCoinsAwarded = 0;
  let rankXpAwarded = 0;
  let achievementCoinsAwarded = 0;
  const newlyClaimedAchievementIds: string[] = [];

  if (typeof params.streakForMilestone === 'number') {
    const claimed = working.claimedStreakMilestones ?? [];
    const { milestoneDay, bonusXp, bonusCoins } = getUnclaimedStreakMilestone(
      params.streakForMilestone,
      claimed
    );
    if (milestoneDay !== null && (bonusCoins > 0 || bonusXp > 0)) {
      const txRes = applyCoinTransaction(working, {
        reason: 'streak_milestone',
        amount: bonusCoins,
        idempotencyKey: `streak_milestone:${milestoneDay}`,
        note: `${milestoneDay}-day streak milestone`,
        createdAt: timestamp,
      });
      if (txRes.applied) {
        working = {
          ...txRes.nextProfile,
          claimedStreakMilestones: [...(txRes.nextProfile.claimedStreakMilestones ?? []), milestoneDay],
        };
        streakMilestoneBonus = bonusCoins;
        milestoneDayReached = milestoneDay;
        if (bonusXp > 0 && startingLevel < MAX_PLAYER_LEVEL) {
          streakMilestoneXpBonus = bonusXp;
          if (params.addMilestoneXpToProfile !== false && typeof working.xp === 'number') {
            currentXp += bonusXp;
          }
        }
      }
    }
  }

  let targetLevel = Math.min(
    MAX_PLAYER_LEVEL,
    Math.max(
      startingLevel,
      Math.floor(params.nextLevel),
      typeof working.xp === 'number' ? deriveLevelFromXp(currentXp) : 1
    )
  );

  // Resolve cascading level-ups and rank completion bonuses deterministically
  for (let guard = 0; guard < RANKS_CONFIG.length + 2; guard++) {
    let progressed = false;

    for (let lvl = 2; lvl <= targetLevel; lvl++) {
      if ((working.claimedLevelRewards ?? []).includes(lvl)) {
        continue;
      }
      const reward = getLevelUpCoinsForLevel(lvl);
      const txRes = applyCoinTransaction(working, {
        reason: 'level_up',
        amount: reward,
        idempotencyKey: `level_up:${lvl}`,
        note: `Reached Level ${lvl}`,
        createdAt: timestamp,
      });
      if (txRes.applied) {
        working = {
          ...txRes.nextProfile,
          claimedLevelRewards: [...(txRes.nextProfile.claimedLevelRewards ?? []), lvl],
        };
        levelUpCoinsAwarded += reward;
        newlyClaimedLevels.push(lvl);
        progressed = true;
      }
    }

    for (let i = 0; i < RANKS_CONFIG.length; i++) {
      const rank = RANKS_CONFIG[i];
      if (targetLevel < rank.completionTriggerLevel) continue;
      if ((working.claimedRankRewards ?? []).includes(rank.id)) continue;

      const nextRank = RANKS_CONFIG[i + 1] ?? rank;
      const txRes = applyCoinTransaction(working, {
        reason: 'rank_completion',
        amount: rank.bonusCoins,
        idempotencyKey: `rank_completion:${rank.id}`,
        note: `Completed ${rank.name} rank`,
        createdAt: timestamp,
      });

      if (txRes.applied) {
        working = {
          ...txRes.nextProfile,
          claimedRankRewards: [...(txRes.nextProfile.claimedRankRewards ?? []), rank.id],
        };
        rankCoinsAwarded += rank.bonusCoins;
        rankXpAwarded += rank.bonusXp;
        if (typeof working.xp === 'number') {
          currentXp += rank.bonusXp;
        }
        newlyCompletedRanks.push({
          completedRankId: rank.id,
          completedRankName: rank.name,
          newRankId: nextRank.id,
          newRankName: nextRank.name,
          bonusXp: rank.bonusXp,
          bonusCoins: rank.bonusCoins,
        });
        progressed = true;
      }
    }

    const nextTargetLevel = Math.min(
      MAX_PLAYER_LEVEL,
      Math.max(
        targetLevel,
        typeof working.xp === 'number' ? deriveLevelFromXp(currentXp) : targetLevel
      )
    );
    if (!progressed && nextTargetLevel === targetLevel) {
      break;
    }
    targetLevel = nextTargetLevel;
  }

  if (typeof working.xp === 'number') {
    working = {
      ...working,
      xp: currentXp,
    };
  }
  if (typeof working.level === 'number') {
    working = {
      ...working,
      level: Math.min(MAX_PLAYER_LEVEL, Math.max(working.level, targetLevel)),
    };
  }

  if (params.achievements && params.achievements.length > 0) {
    const alreadyClaimed = new Set(params.claimedAchievementIds ?? []);
    for (const ach of params.achievements) {
      if (alreadyClaimed.has(ach.id)) continue;
      const reward = Math.max(0, Math.floor(ach.rewardCoins));
      if (reward <= 0) {
        newlyClaimedAchievementIds.push(ach.id);
        continue;
      }
      const txRes = applyCoinTransaction(working, {
        reason: 'achievement',
        amount: reward,
        idempotencyKey: `achievement:${ach.id}`,
        note: ach.name ? `Achievement: ${ach.name}` : `Achievement: ${ach.id}`,
        createdAt: timestamp,
      });
      if (txRes.applied) {
        working = txRes.nextProfile;
        achievementCoinsAwarded += reward;
        newlyClaimedAchievementIds.push(ach.id);
        alreadyClaimed.add(ach.id);
      }
    }
  }

  return {
    nextProfile: working,
    streakMilestoneBonus,
    streakMilestoneXpBonus,
    milestoneDayReached,
    levelUpCoinsAwarded,
    newlyClaimedLevels,
    newlyCompletedRanks,
    rankCoinsAwarded,
    rankXpAwarded,
    achievementCoinsAwarded,
    newlyClaimedAchievementIds,
  };
}
