import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COIN_ECONOMY_CONFIG,
  LEVEL_100_TOTAL_XP,
  MAX_PLAYER_LEVEL,
  getLevelUpCoinsForLevel,
  getTotalXpForLevel,
} from './coinEconomyConfig';
import {
  applyCoinTransaction,
  applyProgressionRewards,
  resetCoinBalanceTransaction,
} from './coinWallet';
import {
  applyRoundOutcome,
  buyAvatar,
  buyStreakFreeze,
  buyTheme,
  claimDailyReward,
  creditCoinPack,
  spendHintCoins,
} from './statsManager';
import { createDefaultStatsRecord } from '../services/storage/localStorageRepository';

test('new player starter defaults are 150 coins, streak 0, level 1 from COIN_ECONOMY_CONFIG', () => {
  const starter = createDefaultStatsRecord();
  assert.equal(COIN_ECONOMY_CONFIG.starter.initialCoins, 150);
  assert.equal(COIN_ECONOMY_CONFIG.starter.initialStreak, 0);
  assert.equal(COIN_ECONOMY_CONFIG.starter.initialLevel, 1);
  assert.equal(starter.coins, 150);
  assert.equal(starter.streak, 0);
  assert.equal(starter.level, 1);
  assert.deepEqual(starter.claimedStreakMilestones, []);
  assert.deepEqual(starter.claimedLevelRewards, []);
  assert.deepEqual(starter.claimedRankRewards, []);
  assert.deepEqual(starter.coinHistory, []);
});

test('applyCoinTransaction prevents negative balances, deduplicates idempotencyKey, and records audit history', () => {
  const starter = createDefaultStatsRecord(); // 150 coins

  // Spend exceeding balance fails cleanly without touching coins or history
  const overSpend = applyCoinTransaction(starter, {
    reason: 'store_theme',
    amount: -200,
    idempotencyKey: 'tx_overspend_1',
    note: 'Too expensive',
  });
  assert.equal(overSpend.applied, false);
  assert.equal(overSpend.error, 'insufficient_coins');
  assert.equal(overSpend.nextProfile.coins, 150);
  assert.equal(overSpend.nextProfile.coinHistory?.length ?? 0, 0);

  // Valid earn records exact before/after balances and metadata
  const earn = applyCoinTransaction(starter, {
    reason: 'daily_reward',
    amount: 30,
    idempotencyKey: 'daily_reward:2026-12-08',
    note: 'Daily reward',
    createdAt: '2026-12-08T08:00:00.000Z',
  });
  assert.equal(earn.applied, true);
  assert.equal(earn.nextProfile.coins, 180);
  assert.equal(earn.transaction?.reason, 'daily_reward');
  assert.equal(earn.transaction?.amount, 30);
  assert.equal(earn.transaction?.balanceBefore, 150);
  assert.equal(earn.transaction?.balanceAfter, 180);
  assert.equal(earn.transaction?.createdAt, '2026-12-08T08:00:00.000Z');

  // Retrying the same idempotencyKey (double tap / retry) is rejected
  const duplicateEarn = applyCoinTransaction(earn.nextProfile, {
    reason: 'daily_reward',
    amount: 30,
    idempotencyKey: 'daily_reward:2026-12-08',
  });
  assert.equal(duplicateEarn.applied, false);
  assert.equal(duplicateEarn.error, 'duplicate');
  assert.equal(duplicateEarn.nextProfile.coins, 180);
  assert.equal(duplicateEarn.nextProfile.coinHistory?.length, 1);

  // Valid spend checks balanceAfter and preserves history
  const spend = applyCoinTransaction(earn.nextProfile, {
    reason: 'hint_daily',
    amount: -75,
    idempotencyKey: 'hint_daily:2026-12-08',
  });
  assert.equal(spend.applied, true);
  assert.equal(spend.nextProfile.coins, 105);
  assert.equal(spend.nextProfile.coinHistory?.length, 2);
  assert.equal(spend.nextProfile.coinHistory?.[0].amount, -75);
  assert.equal(spend.nextProfile.coinHistory?.[0].balanceBefore, 180);
  assert.equal(spend.nextProfile.coinHistory?.[0].balanceAfter, 105);
});

test('Daily Challenge coins/XP depend strictly on guesses (not time or hints), and Daily Reward 2x awards 60c', () => {
  const base = createDefaultStatsRecord();

  // Win in 1 guess, 0 hints, fast (60s) -> 75 coins, 60 XP
  const fast1 = applyRoundOutcome(base, {
    mode: 'daily',
    puzzleNumber: 344,
    dateKey: '2026-12-08',
    targetWord: 'CRANE',
    guessesUsed: 1,
    won: true,
    elapsedSeconds: 60,
    hintsUsed: 0,
  });
  assert.equal(fast1.coinsEarned, 75);
  assert.equal(fast1.xpEarned, 60);

  // Win in 5 guesses, 1 hint, slow (400s) -> 35 coins, 40 XP regardless of hints/time
  const slow5 = applyRoundOutcome(base, {
    mode: 'daily',
    puzzleNumber: 344,
    dateKey: '2026-12-08',
    targetWord: 'CRANE',
    guessesUsed: 5,
    won: true,
    elapsedSeconds: 400,
    hintsUsed: 1,
  });
  assert.equal(slow5.coinsEarned, 35);
  assert.equal(slow5.xpEarned, 40);

  // Win in 5 guesses, 0 hints, fast (20s) -> identical coins/XP to slow5
  const fast5 = applyRoundOutcome(base, {
    mode: 'daily',
    puzzleNumber: 344,
    dateKey: '2026-12-08',
    targetWord: 'CRANE',
    guessesUsed: 5,
    won: true,
    elapsedSeconds: 20,
    hintsUsed: 0,
  });
  assert.equal(fast5.coinsEarned, 35);
  assert.equal(fast5.xpEarned, 40);

  // Daily Reward 2x doubling records daily_reward_2x (60c) once per dateKey
  const doubled = claimDailyReward(base, '2026-12-08', {
    coinsAwarded: 60,
    doubled: true,
  });
  assert.equal(doubled.claimed, true);
  assert.equal(doubled.coinsAwarded, 60);
  assert.equal(doubled.nextProfile.coins, 210);
  assert.equal(doubled.nextProfile.coinHistory[0]?.reason, 'daily_reward_2x');

  const secondClaimSameDay = claimDailyReward(doubled.nextProfile, '2026-12-08', {
    coinsAwarded: 60,
    doubled: true,
  });
  assert.equal(secondClaimSameDay.claimed, false);
  assert.equal(secondClaimSameDay.nextProfile.coins, 210);
});

test('Streak milestones (7, 14, 30, and every 15 days after 30) award XP + coins strictly once per milestone', () => {
  const profile = {
    ...createDefaultStatsRecord(),
    streak: 6,
    maxStreak: 6,
    lastDailyWinDateKey: '2026-12-06',
  };

  // Day 7 -> +100 coins, +30 XP
  const day7 = applyRoundOutcome(profile, {
    mode: 'daily',
    puzzleNumber: 343,
    dateKey: '2026-12-07',
    targetWord: 'PLANT',
    guessesUsed: 3,
    won: true,
    elapsedSeconds: 60,
    hintsUsed: 0,
  });
  assert.equal(day7.milestoneDayReached, 7);
  assert.equal(day7.streakMilestoneBonus, 100);
  assert.equal(day7.streakMilestoneXpBonus, 30);
  assert.deepEqual(day7.nextProfile.claimedStreakMilestones, [7]);

  // Day 14 -> +150 coins, +45 XP
  const beforeDay14 = {
    ...day7.nextProfile,
    streak: 13,
    maxStreak: 13,
    lastDailyWinDateKey: '2026-12-13',
    lastStreakActivityDateKey: '2026-12-13',
  };
  const day14 = applyRoundOutcome(beforeDay14, {
    mode: 'daily',
    puzzleNumber: 350,
    dateKey: '2026-12-14',
    targetWord: 'EARTH',
    guessesUsed: 3,
    won: true,
    elapsedSeconds: 60,
    hintsUsed: 0,
  });
  assert.equal(day14.milestoneDayReached, 14);
  assert.equal(day14.streakMilestoneBonus, 150);
  assert.equal(day14.streakMilestoneXpBonus, 45);
  assert.deepEqual(day14.nextProfile.claimedStreakMilestones, [7, 14]);

  // Day 21 -> no milestone bonus
  const beforeDay21 = {
    ...day14.nextProfile,
    streak: 20,
    maxStreak: 20,
    lastDailyWinDateKey: '2026-12-20',
    lastStreakActivityDateKey: '2026-12-20',
  };
  const day21 = applyRoundOutcome(beforeDay21, {
    mode: 'daily',
    puzzleNumber: 357,
    dateKey: '2026-12-21',
    targetWord: 'CLOUD',
    guessesUsed: 3,
    won: true,
    elapsedSeconds: 60,
    hintsUsed: 0,
  });
  assert.equal(day21.milestoneDayReached, null);
  assert.equal(day21.streakMilestoneBonus, 0);
  assert.equal(day21.streakMilestoneXpBonus, 0);

  // Day 30 -> +200 coins, +60 XP
  const beforeDay30 = {
    ...day21.nextProfile,
    streak: 29,
    maxStreak: 29,
    lastDailyWinDateKey: '2026-12-29',
    lastStreakActivityDateKey: '2026-12-29',
  };
  const day30 = applyRoundOutcome(beforeDay30, {
    mode: 'daily',
    puzzleNumber: 366,
    dateKey: '2026-12-30',
    targetWord: 'BRICK',
    guessesUsed: 3,
    won: true,
    elapsedSeconds: 60,
    hintsUsed: 0,
  });
  assert.equal(day30.milestoneDayReached, 30);
  assert.equal(day30.streakMilestoneBonus, 200);
  assert.equal(day30.streakMilestoneXpBonus, 60);

  // Day 45 (30 + 15) -> +250 coins, +60 XP
  const beforeDay45 = {
    ...day30.nextProfile,
    streak: 44,
    maxStreak: 44,
    lastDailyWinDateKey: '2027-01-13',
    lastStreakActivityDateKey: '2027-01-13',
  };
  const day45 = applyRoundOutcome(beforeDay45, {
    mode: 'daily',
    puzzleNumber: 381,
    dateKey: '2027-01-14',
    targetWord: 'STONE',
    guessesUsed: 3,
    won: true,
    elapsedSeconds: 60,
    hintsUsed: 0,
  });
  assert.equal(day45.milestoneDayReached, 45);
  assert.equal(day45.streakMilestoneBonus, 250);
  assert.equal(day45.streakMilestoneXpBonus, 60);
  assert.deepEqual(day45.nextProfile.claimedStreakMilestones, [7, 14, 30, 45]);

  // Losing streak and reaching 7 days again must NOT re-award Day 7 bonus
  const rebuildTo7 = {
    ...day45.nextProfile,
    streak: 6,
    lastDailyWinDateKey: '2027-02-01',
    lastStreakActivityDateKey: '2027-02-01',
  };
  const secondReach7 = applyRoundOutcome(rebuildTo7, {
    mode: 'daily',
    puzzleNumber: 399,
    dateKey: '2027-02-02',
    targetWord: 'SHARD',
    guessesUsed: 3,
    won: true,
    elapsedSeconds: 60,
    hintsUsed: 0,
  });
  assert.equal(secondReach7.milestoneDayReached, null);
  assert.equal(secondReach7.streakMilestoneBonus, 0);
});

test('Level-up coin brackets, Rank completion bonuses, Lv 100 MAX cap, and Achievements award once', () => {
  assert.equal(getLevelUpCoinsForLevel(2), 30);
  assert.equal(getLevelUpCoinsForLevel(10), 30);
  assert.equal(getLevelUpCoinsForLevel(11), 40);
  assert.equal(getLevelUpCoinsForLevel(21), 50);
  assert.equal(getLevelUpCoinsForLevel(80), 100);
  assert.equal(getLevelUpCoinsForLevel(81), 200);
  assert.equal(getLevelUpCoinsForLevel(100), 200);

  const starter = {
    ...createDefaultStatsRecord(),
    coins: 150,
    xp: 90,
    level: 1,
  };

  // Practice win in 3 guesses adds +28 coins and +22 XP -> 112 XP (Level 2) -> +30 level-up = 208 coins
  const lvlUp = applyRoundOutcome(starter, {
    mode: 'practice',
    puzzleNumber: 1001,
    dateKey: '2026-12-08',
    targetWord: 'SMART',
    guessesUsed: 3,
    won: true,
    elapsedSeconds: 40,
    hintsUsed: 0,
  });
  assert.equal(lvlUp.nextProfile.level, 2);
  assert.equal(lvlUp.levelUpCoinsAwarded, 30);
  assert.equal(lvlUp.newlyReachedLevel, 2);
  assert.equal(lvlUp.nextProfile.coins, 208);
  assert.deepEqual(lvlUp.nextProfile.claimedLevelRewards, [2]);

  // Achievements still award strictly once per ID, and re-running Lv 2 gives 0 extra coins
  const prog1 = applyProgressionRewards(lvlUp.nextProfile, {
    previousLevel: 1,
    nextLevel: 2,
    achievements: [
      { id: 'first_win', name: 'First Win', rewardCoins: 25 },
      { id: 'no_hint_hero', name: 'No Hint Hero', rewardCoins: 25 },
    ],
    claimedAchievementIds: [],
  });
  assert.equal(prog1.levelUpCoinsAwarded, 0);
  assert.equal(prog1.achievementCoinsAwarded, 50);
  assert.deepEqual(prog1.newlyClaimedAchievementIds, ['first_win', 'no_hint_hero']);
  assert.equal(prog1.nextProfile.coins, 258);

  const prog2 = applyProgressionRewards(prog1.nextProfile, {
    previousLevel: 1,
    nextLevel: 2,
    achievements: [
      { id: 'first_win', name: 'First Win', rewardCoins: 25 },
      { id: 'no_hint_hero', name: 'No Hint Hero', rewardCoins: 25 },
    ],
    claimedAchievementIds: [],
  });
  assert.equal(prog2.achievementCoinsAwarded, 0);
  assert.equal(prog2.nextProfile.coins, 258);

  // Reaching Level 6 completes Newbie (+75 XP, +50 Coins) and notifies Learner rank-up
  const preRankProfile = {
    ...createDefaultStatsRecord(),
    xp: getTotalXpForLevel(6) - 10,
    level: 5,
    claimedLevelRewards: [2, 3, 4, 5],
  };
  const rankUp = applyRoundOutcome(preRankProfile, {
    mode: 'daily',
    puzzleNumber: 500,
    dateKey: '2026-12-18',
    targetWord: 'TRACE',
    guessesUsed: 2,
    won: true,
    elapsedSeconds: 30,
    hintsUsed: 0,
  });
  // +55 XP from 2-guess win reaches Lv 6 (+45 into Lv 6), then +75 Newbie bonus reaches Lv 7 (+30c Lv6 + 30c Lv7 = 60c)
  assert.equal(rankUp.nextProfile.level, 7);
  assert.equal(rankUp.levelUpCoinsAwarded, 60);
  assert.equal(rankUp.rankCoinsAwarded, 50);
  assert.equal(rankUp.rankXpAwarded, 75);
  assert.equal(rankUp.newlyCompletedRanks.length, 1);
  assert.equal(rankUp.newlyCompletedRanks[0]?.completedRankName, 'Newbie');
  assert.equal(rankUp.newlyCompletedRanks[0]?.newRankName, 'Learner');

  // Level 100 triggers Lex Grandmaster completion bonus once (+2025 XP, +400 Coins),
  // and at Level 100 XP stops accumulating on the bar
  const preMaxProfile = {
    ...createDefaultStatsRecord(),
    xp: LEVEL_100_TOTAL_XP - 10,
    level: 99,
    claimedLevelRewards: Array.from({ length: 98 }, (_, i) => i + 2),
    claimedRankRewards: [
      'newbie',
      'learner',
      'scholar',
      'wordsmith',
      'word_wizard',
      'word_master',
      'mastermind',
      'lex_master',
      'lex_champion',
      'lex_legend',
    ] as any,
  };
  const reachMax = applyRoundOutcome(preMaxProfile, {
    mode: 'practice',
    puzzleNumber: 1200,
    dateKey: '2026-12-19',
    targetWord: 'CRANE',
    guessesUsed: 1,
    won: true,
    elapsedSeconds: 20,
    hintsUsed: 0,
  });
  assert.equal(reachMax.nextProfile.level, MAX_PLAYER_LEVEL);
  assert.equal(reachMax.levelUpCoinsAwarded, 200);
  assert.equal(reachMax.rankCoinsAwarded, 400);
  assert.equal(reachMax.rankXpAwarded, 2025);
  assert.equal(reachMax.newlyCompletedRanks[0]?.completedRankId, 'lex_grandmaster');
  assert.equal(reachMax.newlyCompletedRanks[0]?.newRankId, 'lex_grandmaster');

  // Playing again while already at Level 100 adds 0 XP (coins still awarded)
  const xpAtMax = reachMax.nextProfile.xp;
  const afterMax = applyRoundOutcome(reachMax.nextProfile, {
    mode: 'practice',
    puzzleNumber: 1201,
    dateKey: '2026-12-20',
    targetWord: 'PLANT',
    guessesUsed: 1,
    won: true,
    elapsedSeconds: 15,
    hintsUsed: 0,
  });
  assert.equal(afterMax.xpEarned, 0);
  assert.equal(afterMax.nextProfile.xp, xpAtMax);
  assert.equal(afterMax.coinsEarned, 40);
});

test('Hint spending, Store purchases, Coin Packs, and Dev reset route cleanly through wallet', () => {
  const starter = createDefaultStatsRecord(); // 150 coins

  // Credit 500 Coin Pack via creditCoinPack
  const packRes = creditCoinPack(starter, 'coins_500', 'pack_tx_1');
  assert.equal(packRes.success, true);
  assert.equal(packRes.coinsAdded, 500);
  assert.equal(packRes.nextProfile.coins, 650);

  // Duplicate coin pack key blocked
  const dupPack = creditCoinPack(packRes.nextProfile, 'coins_500', 'pack_tx_1');
  assert.equal(dupPack.success, false);
  assert.equal(dupPack.nextProfile.coins, 650);

  // Spend 75 coins on Practice hint
  const hintRes = spendHintCoins(packRes.nextProfile, 75, {
    mode: 'practice',
    idempotencyKey: 'hint_p_1',
  });
  assert.equal(hintRes.success, true);
  assert.equal(hintRes.nextProfile.coins, 575);

  // Buy Neon Theme (450) -> 125 coins left
  const themeRes = buyTheme(hintRes.nextProfile, 'neon', 'buy_theme_neon');
  assert.equal(themeRes.success, true);
  assert.equal(themeRes.nextProfile.coins, 125);

  // Try buying Avatar Owl (300) with 125 coins -> insufficient_coins
  const avatarFail = buyAvatar(themeRes.nextProfile, 'owl', 'buy_avatar_owl');
  assert.equal(avatarFail.success, false);
  assert.equal(avatarFail.error, 'insufficient_coins');
  assert.equal(avatarFail.nextProfile.coins, 125);

  // Try buying Streak Freeze (250) with 125 coins -> insufficient_coins
  const freezeFail = buyStreakFreeze(themeRes.nextProfile, 'buy_freeze_1');
  assert.equal(freezeFail.success, false);
  assert.equal(freezeFail.error, 'insufficient_coins');

  // Dev Reset restores starter 150 balance via audit ledger
  const resetRes = resetCoinBalanceTransaction(themeRes.nextProfile, 150, 'dev_reset_1');
  assert.equal(resetRes.applied, true);
  assert.equal(resetRes.nextProfile.coins, 150);
  assert.equal(resetRes.nextProfile.coinHistory?.[0].reason, 'dev_reset');
  assert.equal(resetRes.nextProfile.coinHistory?.[0].balanceBefore, 125);
  assert.equal(resetRes.nextProfile.coinHistory?.[0].balanceAfter, 150);
});
