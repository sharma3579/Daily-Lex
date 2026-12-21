import {
  AvatarId,
  BoardThemeId,
  DAILY_REWARD_COINS,
  calculateOutcomeRewards,
  getDaysBetweenLocalDateKeys,
  getLevelInfo,
  getPreviousLocalDateKey,
  isConsecutiveDay,
} from './lexEngine';
import {
  STREAK_FREEZE_PRICE,
  getAvatarDefinition,
  getCoinPackDefinition,
  getThemeDefinition,
} from './storeCatalog';
import {
  applyCoinTransaction,
  applyProgressionRewards,
  generateWalletTxId,
  type RankCompletionAward,
} from './coinWallet';
import { MAX_PLAYER_LEVEL } from './coinEconomyConfig';
import type {
  GuessBucket,
  RoundOutcomePayload,
  UserStatsRecord,
} from '../services/storage/types';

export function computeWinRate(gamesPlayed: number, gamesWon: number): number {
  if (gamesPlayed <= 0 || gamesWon <= 0) return 0;
  return Math.min(100, Math.round((gamesWon / gamesPlayed) * 100));
}

export interface AppliedOutcomeResult {
  nextProfile: UserStatsRecord;
  score: number;
  coinsEarned: number;
  xpEarned: number;
  streakMilestoneBonus: number;
  streakMilestoneXpBonus: number;
  milestoneDayReached: number | null;
  levelUpCoinsAwarded: number;
  newlyReachedLevel: number | null;
  newlyCompletedRanks: RankCompletionAward[];
  rankCoinsAwarded: number;
  rankXpAwarded: number;
}

export type StreakNotificationEvent =
  | { type: 'none' }
  | {
      type: 'freeze_used';
      streakKept: number;
      freezesLeft: number;
    }
  | {
      type: 'streak_lost';
      previousStreak: number;
    };

export interface StreakReconciliationResult {
  nextProfile: UserStatsRecord;
  event: StreakNotificationEvent;
}

/**
 * Evaluates streak status for the current calendar date in one atomic step:
 * - If today's streak notification was already shown, returns event: { type: 'none' }.
 * - If streak is 0 before the missed day, returns event: { type: 'none' }.
 * - If 1 day missed and user owns >= 1 freeze: consumes 1 freeze, protects streak, returns 'freeze_used'.
 * - If 1 day missed with 0 freezes: resets streak = 0, returns 'streak_lost'.
 * - If 2+ consecutive days missed: resets streak = 0 (freezes do not stack; none used), returns 'streak_lost'.
 */
export function evaluateStreakReconciliation(
  profile: UserStatsRecord,
  currentDateKey: string
): StreakReconciliationResult {
  if (profile.lastStreakNotificationDateKey === currentDateKey) {
    return {
      nextProfile: profile,
      event: { type: 'none' },
    };
  }

  const lastCounted = profile.lastStreakActivityDateKey ?? profile.lastDailyWinDateKey;

  if (profile.streak <= 0 || !lastCounted) {
    if (profile.streak === 0 && !profile.lastStreakFreezeDateKey) {
      return { nextProfile: profile, event: { type: 'none' } };
    }
    return {
      nextProfile: {
        ...profile,
        streak: 0,
        lastStreakFreezeDateKey: null,
        updatedAt: new Date().toISOString(),
      },
      event: { type: 'none' },
    };
  }

  const latestCovered =
    profile.lastStreakFreezeDateKey &&
    profile.lastStreakFreezeDateKey > lastCounted
      ? profile.lastStreakFreezeDateKey
      : lastCounted;

  const dayDiff = getDaysBetweenLocalDateKeys(latestCovered, currentDateKey);
  if (dayDiff <= 1) {
    return { nextProfile: profile, event: { type: 'none' } };
  }

  const missedDays = dayDiff - 1;

  // A Streak Freeze protects only 1 missed day
  if (missedDays === 1 && profile.streakFreezes >= 1) {
    const nextFreezes = profile.streakFreezes - 1;
    const nextProfile: UserStatsRecord = {
      ...profile,
      streakFreezes: nextFreezes,
      lastStreakFreezeDateKey: getPreviousLocalDateKey(currentDateKey),
      lastStreakNotificationDateKey: currentDateKey,
      updatedAt: new Date().toISOString(),
    };
    return {
      nextProfile,
      event: {
        type: 'freeze_used',
        streakKept: profile.streak,
        freezesLeft: nextFreezes,
      },
    };
  }

  // Missed 1 day without freeze OR missed 2+ days in a row (freezes do not stack and are not consumed)
  const previousStreak = profile.streak;
  const nextProfile: UserStatsRecord = {
    ...profile,
    streak: 0,
    lastStreakFreezeDateKey: null,
    lastStreakNotificationDateKey: currentDateKey,
    updatedAt: new Date().toISOString(),
  };
  return {
    nextProfile,
    event: {
      type: 'streak_lost',
      previousStreak,
    },
  };
}

/**
 * Normalizes a loaded profile for the active calendar date:
 * - If days were missed while streak > 0, consumes 1 Streak Freeze per missed day if sufficient freezes exist.
 * - Otherwise resets streak = 0 cleanly across all screens.
 */
export function reconcileStreakForDate(
  profile: UserStatsRecord,
  currentDateKey: string
): UserStatsRecord {
  return evaluateStreakReconciliation(profile, currentDateKey).nextProfile;
}

/**
 * Pure state transition applying a finished puzzle round to UserStatsRecord.
 * - Daily mode updates streak (consecutive day wins or Streak-Freeze-bridged wins), XP, level, bestScore, coins, distribution, and history.
 * - Practice mode awards a small win coin bonus (15 coins) without touching streak, XP, level, or daily score.
 * - Duplicate daily completions on the same dateKey are ignored to prevent stat inflation.
 */
export function applyRoundOutcome(
  profile: UserStatsRecord,
  payload: RoundOutcomePayload
): AppliedOutcomeResult {
  if (
    payload.mode === 'daily' &&
    profile.lastDailyCompletedKey === payload.dateKey
  ) {
    return {
      nextProfile: profile,
      score: 0,
      coinsEarned: 0,
      xpEarned: 0,
      streakMilestoneBonus: 0,
      streakMilestoneXpBonus: 0,
      milestoneDayReached: null,
      levelUpCoinsAwarded: 0,
      newlyReachedLevel: null,
      newlyCompletedRanks: [],
      rankCoinsAwarded: 0,
      rankXpAwarded: 0,
    };
  }

  if (payload.mode === 'practice') {
    const rewards = calculateOutcomeRewards({
      mode: 'practice',
      guessesUsed: payload.guessesUsed,
      won: payload.won,
      nextStreak: profile.streak,
      elapsedSeconds: payload.elapsedSeconds,
      hintsUsed: payload.hintsUsed,
    });

    const previousLevel = Math.min(
      MAX_PLAYER_LEVEL,
      Math.max(profile.level, getLevelInfo(profile.xp).level)
    );
    const addedRoundXp = previousLevel >= MAX_PLAYER_LEVEL ? 0 : rewards.xpEarned;
    const nextXp = profile.xp + addedRoundXp;
    const nextLevel = Math.min(
      MAX_PLAYER_LEVEL,
      Math.max(previousLevel, getLevelInfo(nextXp).level)
    );
    const nowIso = new Date().toISOString();

    const baseDraft: UserStatsRecord = {
      ...profile,
      xp: nextXp,
      level: nextLevel,
      history: [
        {
          puzzleNumber: payload.puzzleNumber,
          dateKey: payload.dateKey,
          word: payload.targetWord.toUpperCase(),
          guessesUsed: payload.guessesUsed,
          won: payload.won,
          elapsedSeconds: payload.elapsedSeconds,
          mode: 'practice' as const,
          score: 0,
          hintsUsed: payload.hintsUsed,
          coinsEarned: rewards.coinsEarned,
        },
        ...profile.history,
      ].slice(0, 30),
      updatedAt: nowIso,
    };

    const roundTx = applyCoinTransaction(baseDraft, {
      reason: payload.won ? 'practice_win' : 'practice_loss',
      amount: rewards.coinsEarned,
      idempotencyKey: generateWalletTxId('practice_round'),
      note: payload.won
        ? `Practice puzzle solved in ${payload.guessesUsed}`
        : 'Practice puzzle finished',
      createdAt: nowIso,
    });

    const progression = applyProgressionRewards(roundTx.nextProfile, {
      previousLevel,
      nextLevel,
      timestampIso: nowIso,
    });

    return {
      nextProfile: progression.nextProfile,
      score: 0,
      coinsEarned: rewards.coinsEarned,
      xpEarned: addedRoundXp + progression.rankXpAwarded,
      streakMilestoneBonus: 0,
      streakMilestoneXpBonus: 0,
      milestoneDayReached: null,
      levelUpCoinsAwarded: progression.levelUpCoinsAwarded,
      newlyReachedLevel:
        progression.newlyClaimedLevels.length > 0
          ? progression.newlyClaimedLevels[progression.newlyClaimedLevels.length - 1]
          : null,
      newlyCompletedRanks: progression.newlyCompletedRanks,
      rankCoinsAwarded: progression.rankCoinsAwarded,
      rankXpAwarded: progression.rankXpAwarded,
    };
  }

  // Daily mode transition (reconcile freeze protection first; win OR loss counts today once)
  const reconciled = reconcileStreakForDate(profile, payload.dateKey);
  const lastCounted = reconciled.lastStreakActivityDateKey ?? reconciled.lastDailyWinDateKey;
  const alreadyCountedToday = lastCounted === payload.dateKey;
  const latestCovered =
    reconciled.lastStreakFreezeDateKey &&
    (!lastCounted || reconciled.lastStreakFreezeDateKey > lastCounted)
      ? reconciled.lastStreakFreezeDateKey
      : lastCounted;

  const nextStreak = alreadyCountedToday
    ? reconciled.streak
    : reconciled.streak > 0 && isConsecutiveDay(latestCovered, payload.dateKey)
    ? reconciled.streak + 1
    : 1;

  const rewards = calculateOutcomeRewards({
    mode: 'daily',
    guessesUsed: payload.guessesUsed,
    won: payload.won,
    nextStreak,
    elapsedSeconds: payload.elapsedSeconds,
    hintsUsed: payload.hintsUsed,
    claimedStreakMilestones: reconciled.claimedStreakMilestones,
  });

  const previousLevel = Math.min(
    MAX_PLAYER_LEVEL,
    Math.max(reconciled.level, getLevelInfo(reconciled.xp).level)
  );
  const baseRoundXp = Math.max(0, rewards.xpEarned - rewards.streakMilestoneXpBonus);
  const addedRoundXp = previousLevel >= MAX_PLAYER_LEVEL ? 0 : baseRoundXp;
  const nextXp = reconciled.xp + addedRoundXp;
  const nextLevel = Math.min(
    MAX_PLAYER_LEVEL,
    Math.max(previousLevel, getLevelInfo(nextXp).level)
  );
  const nextDistribution = { ...reconciled.guessDistribution };
  if (payload.won && payload.guessesUsed >= 1 && payload.guessesUsed <= 6) {
    const bucket = payload.guessesUsed as GuessBucket;
    nextDistribution[bucket] = (nextDistribution[bucket] ?? 0) + 1;
  }

  const nowIso = new Date().toISOString();
  const baseRoundCoins = Math.max(0, rewards.coinsEarned - rewards.streakMilestoneBonus);

  const baseDraft: UserStatsRecord = {
    ...reconciled,
    streak: nextStreak,
    maxStreak: Math.max(reconciled.maxStreak, nextStreak),
    xp: nextXp,
    level: nextLevel,
    bestScore: Math.max(reconciled.bestScore, rewards.score),
    totalPoints: (reconciled.totalPoints ?? 0) + rewards.score,
    gamesPlayed: reconciled.gamesPlayed + 1,
    gamesWon: reconciled.gamesWon + (payload.won ? 1 : 0),
    lastDailyCompletedKey: payload.dateKey,
    lastDailyWinDateKey: payload.won ? payload.dateKey : reconciled.lastDailyWinDateKey,
    lastStreakActivityDateKey: payload.dateKey,
    lastStreakFreezeDateKey: null,
    guessDistribution: nextDistribution,
    history: [
      {
        puzzleNumber: payload.puzzleNumber,
        dateKey: payload.dateKey,
        word: payload.targetWord.toUpperCase(),
        guessesUsed: payload.guessesUsed,
        won: payload.won,
        elapsedSeconds: payload.elapsedSeconds,
        mode: 'daily' as const,
        score: rewards.score,
        hintsUsed: payload.hintsUsed,
        coinsEarned: rewards.coinsEarned,
      },
      ...reconciled.history,
    ].slice(0, 30),
    updatedAt: nowIso,
  };

  const roundTx = applyCoinTransaction(baseDraft, {
    reason: payload.won ? 'daily_challenge_win' : 'daily_challenge_loss',
    amount: baseRoundCoins,
    idempotencyKey: `daily_round:${payload.dateKey}`,
    note: payload.won
      ? `Daily #${payload.puzzleNumber} solved in ${payload.guessesUsed}`
      : `Daily #${payload.puzzleNumber} consolation`,
    createdAt: nowIso,
  });

  const progression = applyProgressionRewards(roundTx.nextProfile, {
    streakForMilestone: nextStreak,
    previousLevel,
    nextLevel,
    addMilestoneXpToProfile: true,
    timestampIso: nowIso,
  });

  return {
    nextProfile: progression.nextProfile,
    score: rewards.score,
    coinsEarned: baseRoundCoins + progression.streakMilestoneBonus,
    xpEarned: addedRoundXp + progression.streakMilestoneXpBonus + progression.rankXpAwarded,
    streakMilestoneBonus: progression.streakMilestoneBonus,
    streakMilestoneXpBonus: progression.streakMilestoneXpBonus,
    milestoneDayReached: progression.milestoneDayReached,
    levelUpCoinsAwarded: progression.levelUpCoinsAwarded,
    newlyReachedLevel:
      progression.newlyClaimedLevels.length > 0
        ? progression.newlyClaimedLevels[progression.newlyClaimedLevels.length - 1]
        : null,
    newlyCompletedRanks: progression.newlyCompletedRanks,
    rankCoinsAwarded: progression.rankCoinsAwarded,
    rankXpAwarded: progression.rankXpAwarded,
  };
}

export function spendHintCoins(
  profile: UserStatsRecord,
  cost: number,
  options?: { mode?: 'daily' | 'practice'; idempotencyKey?: string }
): { nextProfile: UserStatsRecord; success: boolean } {
  if (cost < 0 || profile.coins < cost) {
    return { nextProfile: profile, success: false };
  }
  const safeCost = Math.floor(cost);
  const mode = options?.mode ?? 'daily';
  const txRes = applyCoinTransaction(profile, {
    reason: mode === 'practice' ? 'hint_practice' : 'hint_daily',
    amount: -safeCost,
    idempotencyKey: options?.idempotencyKey ?? generateWalletTxId(`hint_${mode}`),
    note: `${mode === 'practice' ? 'Practice' : 'Daily'} hint`,
  });
  return {
    success: txRes.applied,
    nextProfile: txRes.nextProfile,
  };
}

export function claimDailyReward(
  profile: UserStatsRecord,
  dateKey: string,
  options?: { coinsAwarded?: number; doubled?: boolean; idempotencyKey?: string }
): { nextProfile: UserStatsRecord; claimed: boolean; coinsAwarded: number } {
  const reconciled = reconcileStreakForDate(profile, dateKey);
  if (reconciled.lastDailyRewardClaimDateKey === dateKey) {
    return { nextProfile: reconciled, claimed: false, coinsAwarded: 0 };
  }
  const amount =
    typeof options?.coinsAwarded === 'number' && Number.isFinite(options.coinsAwarded)
      ? Math.max(0, Math.floor(options.coinsAwarded))
      : DAILY_REWARD_COINS;

  const lastCounted = reconciled.lastStreakActivityDateKey ?? reconciled.lastDailyWinDateKey;
  const alreadyCountedToday = lastCounted === dateKey;
  const latestCovered =
    reconciled.lastStreakFreezeDateKey &&
    (!lastCounted || reconciled.lastStreakFreezeDateKey > lastCounted)
      ? reconciled.lastStreakFreezeDateKey
      : lastCounted;

  const nextStreak = alreadyCountedToday
    ? reconciled.streak
    : reconciled.streak > 0 && isConsecutiveDay(latestCovered, dateKey)
    ? reconciled.streak + 1
    : 1;

  const previousLevel = Math.min(
    MAX_PLAYER_LEVEL,
    Math.max(reconciled.level, getLevelInfo(reconciled.xp).level)
  );

  const draft: UserStatsRecord = {
    ...reconciled,
    streak: nextStreak,
    maxStreak: Math.max(reconciled.maxStreak, nextStreak),
    lastDailyRewardClaimDateKey: dateKey,
    lastStreakActivityDateKey: dateKey,
    lastStreakFreezeDateKey: null,
  };
  const txRes = applyCoinTransaction(draft, {
    reason: options?.doubled ? 'daily_reward_2x' : 'daily_reward',
    amount,
    idempotencyKey: options?.idempotencyKey ?? `daily_reward:${dateKey}`,
    note: options?.doubled ? `Daily reward 2x (${dateKey})` : `Daily reward (${dateKey})`,
  });

  if (!txRes.applied) {
    return { nextProfile: reconciled, claimed: false, coinsAwarded: 0 };
  }

  const progression = applyProgressionRewards(txRes.nextProfile, {
    streakForMilestone: nextStreak,
    previousLevel,
    nextLevel: previousLevel,
    addMilestoneXpToProfile: true,
  });

  return {
    claimed: true,
    coinsAwarded: amount,
    nextProfile: progression.nextProfile,
  };
}

export type StorePurchaseError =
  | 'already_owned'
  | 'insufficient_coins'
  | 'not_found'
  | 'stars_only'
  | 'save_failed';

export function buyTheme(
  profile: UserStatsRecord,
  themeId: BoardThemeId,
  idempotencyKey?: string
): { nextProfile: UserStatsRecord; success: boolean; error?: StorePurchaseError } {
  const theme = getThemeDefinition(themeId);
  if (!theme) return { nextProfile: profile, success: false, error: 'not_found' };
  if (profile.ownedThemes.includes(themeId)) {
    return { nextProfile: profile, success: false, error: 'already_owned' };
  }
  if (profile.coins < theme.price) {
    return { nextProfile: profile, success: false, error: 'insufficient_coins' };
  }

  const draft: UserStatsRecord = {
    ...profile,
    ownedThemes: [...profile.ownedThemes, themeId],
  };
  const txRes = applyCoinTransaction(draft, {
    reason: 'store_theme',
    amount: -theme.price,
    idempotencyKey: idempotencyKey ?? `store_theme:${themeId}`,
    note: `Purchased ${theme.name} Theme`,
  });

  if (!txRes.applied) {
    return {
      nextProfile: profile,
      success: false,
      error: txRes.error === 'insufficient_coins' ? 'insufficient_coins' : 'already_owned',
    };
  }

  return {
    success: true,
    nextProfile: txRes.nextProfile,
  };
}

export function selectTheme(
  profile: UserStatsRecord,
  themeId: BoardThemeId
): { nextProfile: UserStatsRecord; success: boolean } {
  if (!profile.ownedThemes.includes(themeId)) {
    return { nextProfile: profile, success: false };
  }
  if (profile.activeTheme === themeId) {
    return { nextProfile: profile, success: true };
  }
  return {
    success: true,
    nextProfile: {
      ...profile,
      activeTheme: themeId,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function buyAvatar(
  profile: UserStatsRecord,
  avatarId: AvatarId,
  idempotencyKey?: string
): { nextProfile: UserStatsRecord; success: boolean; error?: StorePurchaseError } {
  const avatar = getAvatarDefinition(avatarId);
  if (!avatar) return { nextProfile: profile, success: false, error: 'not_found' };
  if (avatar.starsLocked || avatar.currency === 'stars') {
    return { nextProfile: profile, success: false, error: 'stars_only' };
  }
  if (profile.ownedAvatars.includes(avatarId)) {
    return { nextProfile: profile, success: false, error: 'already_owned' };
  }
  if (profile.coins < avatar.price) {
    return { nextProfile: profile, success: false, error: 'insufficient_coins' };
  }

  const draft: UserStatsRecord = {
    ...profile,
    ownedAvatars: [...profile.ownedAvatars, avatarId],
  };
  const txRes = applyCoinTransaction(draft, {
    reason: 'store_avatar',
    amount: -avatar.price,
    idempotencyKey: idempotencyKey ?? `store_avatar:${avatarId}`,
    note: `Purchased ${avatar.name} Avatar`,
  });

  if (!txRes.applied) {
    return {
      nextProfile: profile,
      success: false,
      error: txRes.error === 'insufficient_coins' ? 'insufficient_coins' : 'already_owned',
    };
  }

  return {
    success: true,
    nextProfile: txRes.nextProfile,
  };
}

export function selectAvatar(
  profile: UserStatsRecord,
  avatarId: AvatarId
): { nextProfile: UserStatsRecord; success: boolean } {
  const avatar = getAvatarDefinition(avatarId);
  if (!avatar || avatar.starsLocked || avatar.currency === 'stars') {
    return { nextProfile: profile, success: false };
  }
  if (!profile.ownedAvatars.includes(avatarId)) {
    return { nextProfile: profile, success: false };
  }
  if (profile.activeAvatar === avatarId) {
    return { nextProfile: profile, success: true };
  }
  return {
    success: true,
    nextProfile: {
      ...profile,
      activeAvatar: avatarId,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function buyStreakFreeze(
  profile: UserStatsRecord,
  idempotencyKey?: string
): { nextProfile: UserStatsRecord; success: boolean; error?: StorePurchaseError } {
  if (profile.coins < STREAK_FREEZE_PRICE) {
    return { nextProfile: profile, success: false, error: 'insufficient_coins' };
  }

  const draft: UserStatsRecord = {
    ...profile,
    streakFreezes: profile.streakFreezes + 1,
  };
  const txRes = applyCoinTransaction(draft, {
    reason: 'store_streak_freeze',
    amount: -STREAK_FREEZE_PRICE,
    idempotencyKey: idempotencyKey ?? generateWalletTxId('store_streak_freeze'),
    note: 'Purchased Streak Freeze',
  });

  if (!txRes.applied) {
    return {
      nextProfile: profile,
      success: false,
      error: txRes.error === 'insufficient_coins' ? 'insufficient_coins' : 'save_failed',
    };
  }

  return {
    success: true,
    nextProfile: txRes.nextProfile,
  };
}

export function creditCoinPack(
  profile: UserStatsRecord,
  packId: string,
  idempotencyKey?: string
): { nextProfile: UserStatsRecord; success: boolean; coinsAdded: number; error?: StorePurchaseError } {
  const pack = getCoinPackDefinition(packId);
  if (!pack) {
    return { nextProfile: profile, success: false, coinsAdded: 0, error: 'not_found' };
  }
  const txRes = applyCoinTransaction(profile, {
    reason: 'coin_pack_purchase',
    amount: pack.coins,
    idempotencyKey: idempotencyKey ?? generateWalletTxId(`coin_pack_${packId}`),
    note: `Purchased ${pack.coins} Coin Pack (${pack.priceInr})`,
  });
  if (!txRes.applied) {
    return { nextProfile: profile, success: false, coinsAdded: 0, error: 'save_failed' };
  }
  return {
    success: true,
    coinsAdded: pack.coins,
    nextProfile: txRes.nextProfile,
  };
}

export type StatsAction =
  | { type: 'HYDRATE'; profile: UserStatsRecord }
  | { type: 'RECONCILE_DATE'; dateKey: string }
  | { type: 'RECORD_OUTCOME'; payload: RoundOutcomePayload }
  | { type: 'SPEND_COINS'; amount: number }
  | { type: 'CLAIM_DAILY_REWARD'; dateKey: string }
  | { type: 'BUY_THEME'; themeId: BoardThemeId }
  | { type: 'SELECT_THEME'; themeId: BoardThemeId }
  | { type: 'BUY_AVATAR'; avatarId: AvatarId }
  | { type: 'SELECT_AVATAR'; avatarId: AvatarId }
  | { type: 'BUY_STREAK_FREEZE' }
  | { type: 'RESET'; profile: UserStatsRecord };

export function statsReducer(state: UserStatsRecord, action: StatsAction): UserStatsRecord {
  switch (action.type) {
    case 'HYDRATE':
      return action.profile;
    case 'RECONCILE_DATE':
      return reconcileStreakForDate(state, action.dateKey);
    case 'RECORD_OUTCOME':
      return applyRoundOutcome(state, action.payload).nextProfile;
    case 'SPEND_COINS':
      return spendHintCoins(state, action.amount).nextProfile;
    case 'CLAIM_DAILY_REWARD':
      return claimDailyReward(state, action.dateKey).nextProfile;
    case 'BUY_THEME':
      return buyTheme(state, action.themeId).nextProfile;
    case 'SELECT_THEME':
      return selectTheme(state, action.themeId).nextProfile;
    case 'BUY_AVATAR':
      return buyAvatar(state, action.avatarId).nextProfile;
    case 'SELECT_AVATAR':
      return selectAvatar(state, action.avatarId).nextProfile;
    case 'BUY_STREAK_FREEZE':
      return buyStreakFreeze(state).nextProfile;
    case 'RESET':
      return action.profile;
    default:
      return state;
  }
}
