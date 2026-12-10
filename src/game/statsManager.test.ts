import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyRoundOutcome,
  buyAvatar,
  buyStreakFreeze,
  buyTheme,
  claimDailyReward,
  computeWinRate,
  evaluateStreakReconciliation,
  reconcileStreakForDate,
  selectAvatar,
  selectTheme,
  spendHintCoins,
  statsReducer,
} from './statsManager';
import { createDefaultStatsRecord } from '../services/storage/localStorageRepository';

test('computeWinRate handles zero games and rounding accurately', () => {
  assert.equal(computeWinRate(0, 0), 0);
  assert.equal(computeWinRate(42, 39), 93);
  assert.equal(computeWinRate(10, 10), 100);
});

test('applyRoundOutcome updates streak, games played, XP, level, bestScore, and coins on daily win', () => {
  const initial = createDefaultStatsRecord();
  assert.equal(initial.streak, 0);
  assert.equal(initial.coins, 150);
  assert.equal(initial.level, 1);

  const { nextProfile, score, coinsEarned, xpEarned } = applyRoundOutcome(initial, {
    mode: 'daily',
    puzzleNumber: 343,
    dateKey: '2026-12-04',
    targetWord: 'EARTH',
    guessesUsed: 3,
    won: true,
    elapsedSeconds: 45,
    hintsUsed: 0,
  });

  // Score: 500 + 150 + 100 = 750; Guess 3 Daily Coins: 55; XP: 50
  assert.equal(score, 750);
  assert.equal(coinsEarned, 55);
  assert.equal(xpEarned, 50);
  assert.equal(nextProfile.streak, 1);
  assert.equal(nextProfile.maxStreak, 1);
  assert.equal(nextProfile.gamesPlayed, 1);
  assert.equal(nextProfile.gamesWon, 1);
  assert.equal(nextProfile.coins, 205);
  assert.equal(nextProfile.bestScore, 750);
  assert.equal(nextProfile.totalPoints, 750);
  assert.equal(nextProfile.xp, 50);
  assert.equal(nextProfile.lastDailyCompletedKey, '2026-12-04');
  assert.equal(nextProfile.lastDailyWinDateKey, '2026-12-04');
  assert.equal(nextProfile.guessDistribution[3], 1);
  assert.equal(nextProfile.history[0]?.word, 'EARTH');

  // Consecutive next-day win (2 guesses -> 65c, 55 XP -> total 105 XP = Lv 2 +30c level-up)
  const day2 = applyRoundOutcome(nextProfile, {
    mode: 'daily',
    puzzleNumber: 344,
    dateKey: '2026-12-05',
    targetWord: 'PLANT',
    guessesUsed: 2,
    won: true,
    elapsedSeconds: 30,
    hintsUsed: 0,
  });
  assert.equal(day2.nextProfile.streak, 2);
  assert.equal(day2.nextProfile.maxStreak, 2);
  assert.equal(day2.coinsEarned, 65);
  assert.equal(day2.xpEarned, 55);
  assert.equal(day2.levelUpCoinsAwarded, 30);
  assert.equal(day2.nextProfile.level, 2);
  assert.equal(day2.nextProfile.coins, 205 + 65 + 30);
  assert.equal(day2.nextProfile.totalPoints, 1570);
});

test('reconcileStreakForDate resets streak when a calendar day is missed without freeze', () => {
  const wonOnDec03 = {
    ...createDefaultStatsRecord(),
    streak: 4,
    maxStreak: 4,
    lastDailyWinDateKey: '2026-12-03',
  };

  assert.equal(reconcileStreakForDate(wonOnDec03, '2026-12-04').streak, 4);

  const missed = reconcileStreakForDate(wonOnDec03, '2026-12-05');
  assert.equal(missed.streak, 0);
  assert.equal(missed.maxStreak, 4);
});

test('daily loss resets streak to 0 and awards 10 consolation coins and 20 XP', () => {
  const initial = {
    ...createDefaultStatsRecord(),
    streak: 5,
    maxStreak: 5,
    lastDailyWinDateKey: '2026-12-04',
  };

  const { nextProfile, score, coinsEarned, xpEarned } = applyRoundOutcome(initial, {
    mode: 'daily',
    puzzleNumber: 344,
    dateKey: '2026-12-05',
    targetWord: 'PLANT',
    guessesUsed: 6,
    won: false,
    elapsedSeconds: 120,
    hintsUsed: 1,
  });

  assert.equal(score, 0);
  assert.equal(coinsEarned, 10);
  assert.equal(xpEarned, 20);
  assert.equal(nextProfile.streak, 0);
  assert.equal(nextProfile.maxStreak, 5);
  assert.equal(nextProfile.gamesPlayed, 1);
  assert.equal(nextProfile.gamesWon, 0);
  assert.equal(nextProfile.coins, initial.coins + 10);
  assert.equal(nextProfile.xp, 20);
});

test('practice mode awards guess-based coins and XP without modifying streak or daily profile stats', () => {
  const initial = {
    ...createDefaultStatsRecord(),
    streak: 3,
    maxStreak: 3,
    xp: 120,
    level: 2,
    claimedLevelRewards: [2],
    bestScore: 810,
    gamesPlayed: 4,
    gamesWon: 3,
  };

  // Practice win in 3 guesses -> 28 coins, 22 XP
  const winRes = applyRoundOutcome(initial, {
    mode: 'practice',
    puzzleNumber: 999,
    dateKey: '2026-12-05',
    targetWord: 'CLOUD',
    guessesUsed: 3,
    won: true,
    elapsedSeconds: 30,
    hintsUsed: 0,
  });

  assert.equal(winRes.coinsEarned, 28);
  assert.equal(winRes.score, 0);
  assert.equal(winRes.xpEarned, 22);
  assert.equal(winRes.nextProfile.coins, initial.coins + 28);
  assert.equal(winRes.nextProfile.streak, 3);
  assert.equal(winRes.nextProfile.xp, 142);
  assert.equal(winRes.nextProfile.bestScore, 810);
  assert.equal(winRes.nextProfile.gamesPlayed, 4);
  assert.equal(winRes.nextProfile.gamesWon, 3);

  // Practice loss -> 5 coins, 5 XP
  const lossRes = applyRoundOutcome(winRes.nextProfile, {
    mode: 'practice',
    puzzleNumber: 999,
    dateKey: '2026-12-05',
    targetWord: 'BRICK',
    guessesUsed: 6,
    won: false,
    elapsedSeconds: 90,
    hintsUsed: 1,
  });
  assert.equal(lossRes.coinsEarned, 5);
  assert.equal(lossRes.xpEarned, 5);
  assert.equal(lossRes.nextProfile.streak, 3);
  assert.equal(lossRes.nextProfile.gamesPlayed, 4);
  assert.equal(lossRes.nextProfile.gamesWon, 3);
});

test('applyRoundOutcome prevents duplicate daily puzzle scoring on same dateKey', () => {
  const initial = {
    ...createDefaultStatsRecord(),
    lastDailyCompletedKey: '2026-12-04',
  };
  const result = applyRoundOutcome(initial, {
    mode: 'daily',
    puzzleNumber: 343,
    dateKey: '2026-12-04',
    targetWord: 'EARTH',
    guessesUsed: 2,
    won: true,
    elapsedSeconds: 30,
    hintsUsed: 0,
  });

  assert.equal(result.coinsEarned, 0);
  assert.equal(result.score, 0);
  assert.equal(result.nextProfile.gamesPlayed, initial.gamesPlayed);
});

test('spendHintCoins deducts coins only when balance is sufficient', () => {
  const initial = { ...createDefaultStatsRecord(), coins: 100 };
  const ok = spendHintCoins(initial, 75);
  assert.equal(ok.success, true);
  assert.equal(ok.nextProfile.coins, 25);

  const fail = spendHintCoins(ok.nextProfile, 75);
  assert.equal(fail.success, false);
  assert.equal(fail.nextProfile.coins, 25);
});

test('statsReducer handles SPEND_COINS and RESET actions cleanly', () => {
  const initial = createDefaultStatsRecord();
  const afterSpend = statsReducer(initial, { type: 'SPEND_COINS', amount: 75 });
  assert.equal(afterSpend.coins, initial.coins - 75);

  const resetRecord = { ...initial, streak: 0, coins: 150, gamesPlayed: 0, gamesWon: 0 };
  const afterReset = statsReducer(afterSpend, { type: 'RESET', profile: resetRecord });
  assert.equal(afterReset.streak, 0);
  assert.equal(afterReset.coins, 150);
});

test('claimDailyReward grants 30 coins once per calendar day and persists claim date', () => {
  const initial = createDefaultStatsRecord();
  const first = claimDailyReward(initial, '2026-12-05');
  assert.equal(first.claimed, true);
  assert.equal(first.coinsAwarded, 30);
  assert.equal(first.nextProfile.coins, 180);
  assert.equal(first.nextProfile.lastDailyRewardClaimDateKey, '2026-12-05');

  const duplicate = claimDailyReward(first.nextProfile, '2026-12-05');
  assert.equal(duplicate.claimed, false);
  assert.equal(duplicate.coinsAwarded, 0);
  assert.equal(duplicate.nextProfile.coins, 180);

  const nextDay = statsReducer(first.nextProfile, {
    type: 'CLAIM_DAILY_REWARD',
    dateKey: '2026-12-06',
  });
  assert.equal(nextDay.coins, 210);
  assert.equal(nextDay.lastDailyRewardClaimDateKey, '2026-12-06');
});

test('Store theme purchase checks balance, unlocks, and equips selected theme', () => {
  const lowCoins = createDefaultStatsRecord(); // 150 coins
  const failNeon = buyTheme(lowCoins, 'neon');
  assert.equal(failNeon.success, false);
  assert.equal(failNeon.error, 'insufficient_coins');
  assert.equal(failNeon.nextProfile.coins, 150);
  assert.deepEqual(failNeon.nextProfile.ownedThemes, ['midnight']);

  const wealthy = { ...lowCoins, coins: 500 };
  const bought = buyTheme(wealthy, 'neon');
  assert.equal(bought.success, true);
  assert.equal(bought.nextProfile.coins, 50);
  assert.equal(bought.nextProfile.ownedThemes.includes('neon'), true);
  assert.equal(bought.nextProfile.activeTheme, 'midnight');

  const equipped = selectTheme(bought.nextProfile, 'neon');
  assert.equal(equipped.success, true);
  assert.equal(equipped.nextProfile.activeTheme, 'neon');

  const blockedEquip = selectTheme(lowCoins, 'sunset');
  assert.equal(blockedEquip.success, false);
  assert.equal(blockedEquip.nextProfile.activeTheme, 'midnight');
});

test('Store avatar purchase unlocks and equips active avatar', () => {
  const starter = createDefaultStatsRecord();
  const switchFree = selectAvatar(starter, 'cyber');
  assert.equal(switchFree.success, true);
  assert.equal(switchFree.nextProfile.activeAvatar, 'cyber');

  const tooPoor = buyAvatar(switchFree.nextProfile, 'owl');
  assert.equal(tooPoor.success, false);
  assert.equal(tooPoor.error, 'insufficient_coins');

  const rich = { ...switchFree.nextProfile, coins: 350 };
  const boughtOwl = buyAvatar(rich, 'owl');
  assert.equal(boughtOwl.success, true);
  assert.equal(boughtOwl.nextProfile.coins, 50);
  assert.equal(boughtOwl.nextProfile.ownedAvatars.includes('owl'), true);

  const equippedOwl = selectAvatar(boughtOwl.nextProfile, 'owl');
  assert.equal(equippedOwl.success, true);
  assert.equal(equippedOwl.nextProfile.activeAvatar, 'owl');
});

test('Streak Freeze protects only 1 missed day and resets streak if 2+ consecutive days are missed regardless of freezes owned', () => {
  const base = {
    ...createDefaultStatsRecord(),
    coins: 600,
    streak: 4,
    maxStreak: 4,
    lastDailyWinDateKey: '2026-12-03',
  };

  const freeze1 = buyStreakFreeze(base);
  assert.equal(freeze1.success, true);
  assert.equal(freeze1.nextProfile.streakFreezes, 1);
  assert.equal(freeze1.nextProfile.coins, 350);

  const freeze2 = buyStreakFreeze(freeze1.nextProfile);
  assert.equal(freeze2.success, true);
  assert.equal(freeze2.nextProfile.streakFreezes, 2);
  assert.equal(freeze2.nextProfile.coins, 100);

  const dec05 = reconcileStreakForDate(freeze2.nextProfile, '2026-12-05');
  assert.equal(dec05.streak, 4);
  assert.equal(dec05.streakFreezes, 1);
  assert.equal(dec05.lastStreakFreezeDateKey, '2026-12-04');

  const winDec05 = applyRoundOutcome(dec05, {
    mode: 'daily',
    puzzleNumber: 344,
    dateKey: '2026-12-05',
    targetWord: 'PLANT',
    guessesUsed: 3,
    won: true,
    elapsedSeconds: 40,
    hintsUsed: 0,
  });
  assert.equal(winDec05.nextProfile.streak, 5);
  assert.equal(winDec05.nextProfile.streakFreezes, 1);
  assert.equal(winDec05.nextProfile.lastStreakFreezeDateKey, null);

  const threeFreezes = { ...winDec05.nextProfile, streakFreezes: 3 };
  const dec08 = reconcileStreakForDate(threeFreezes, '2026-12-08');
  assert.equal(dec08.streak, 0);
  assert.equal(dec08.streakFreezes, 3);
});

test('evaluateStreakReconciliation accurately produces freeze_used, streak_lost, and deduplicated none events', () => {
  const base = createDefaultStatsRecord();

  const withFreeze = {
    ...base,
    streak: 4,
    lastDailyWinDateKey: '2026-12-03',
    streakFreezes: 2,
  };
  const resFreezeUsed = evaluateStreakReconciliation(withFreeze, '2026-12-05');
  assert.equal(resFreezeUsed.event.type, 'freeze_used');
  if (resFreezeUsed.event.type === 'freeze_used') {
    assert.equal(resFreezeUsed.event.streakKept, 4);
    assert.equal(resFreezeUsed.event.freezesLeft, 1);
  }
  assert.equal(resFreezeUsed.nextProfile.streak, 4);
  assert.equal(resFreezeUsed.nextProfile.streakFreezes, 1);
  assert.equal(resFreezeUsed.nextProfile.lastStreakFreezeDateKey, '2026-12-04');
  assert.equal(resFreezeUsed.nextProfile.lastStreakNotificationDateKey, '2026-12-05');

  const resSameDay = evaluateStreakReconciliation(resFreezeUsed.nextProfile, '2026-12-05');
  assert.equal(resSameDay.event.type, 'none');
  assert.equal(resSameDay.nextProfile.streakFreezes, 1);
  assert.equal(resSameDay.nextProfile.streak, 4);

  const noFreeze = {
    ...base,
    streak: 5,
    lastDailyWinDateKey: '2026-12-03',
    streakFreezes: 0,
  };
  const resStreakLost = evaluateStreakReconciliation(noFreeze, '2026-12-05');
  assert.equal(resStreakLost.event.type, 'streak_lost');
  if (resStreakLost.event.type === 'streak_lost') {
    assert.equal(resStreakLost.event.previousStreak, 5);
  }
  assert.equal(resStreakLost.nextProfile.streak, 0);
  assert.equal(resStreakLost.nextProfile.lastStreakNotificationDateKey, '2026-12-05');

  const multiDayMiss = {
    ...base,
    streak: 7,
    lastDailyWinDateKey: '2026-12-01',
    streakFreezes: 3,
  };
  const resMultiDay = evaluateStreakReconciliation(multiDayMiss, '2026-12-05');
  assert.equal(resMultiDay.event.type, 'streak_lost');
  if (resMultiDay.event.type === 'streak_lost') {
    assert.equal(resMultiDay.event.previousStreak, 7);
  }
  assert.equal(resMultiDay.nextProfile.streak, 0);
  assert.equal(resMultiDay.nextProfile.streakFreezes, 3);
  assert.equal(resMultiDay.nextProfile.lastStreakNotificationDateKey, '2026-12-05');

  const zeroStreak = {
    ...base,
    streak: 0,
    lastDailyWinDateKey: '2026-12-01',
    streakFreezes: 1,
  };
  const resZero = evaluateStreakReconciliation(zeroStreak, '2026-12-05');
  assert.equal(resZero.event.type, 'none');
  assert.equal(resZero.nextProfile.streak, 0);
  assert.equal(resZero.nextProfile.streakFreezes, 1);
});
