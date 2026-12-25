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
import type { UserStatsRecord } from '../services/storage/types';
import { AVATAR_CATALOG, resolveAvatarId } from './storeCatalog';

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

test('daily loss continues streak (+1) without resetting to 0 and awards 10 consolation coins and 20 XP', () => {
  const initial = {
    ...createDefaultStatsRecord(),
    streak: 5,
    maxStreak: 5,
    lastDailyWinDateKey: '2026-12-04',
    lastStreakActivityDateKey: '2026-12-04',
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
  assert.equal(nextProfile.streak, 6);
  assert.equal(nextProfile.maxStreak, 6);
  assert.equal(nextProfile.gamesPlayed, 1);
  assert.equal(nextProfile.gamesWon, 0);
  assert.equal(nextProfile.lastDailyCompletedKey, '2026-12-05');
  assert.equal(nextProfile.lastDailyWinDateKey, '2026-12-04');
  assert.equal(nextProfile.lastStreakActivityDateKey, '2026-12-05');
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

test('Store avatar catalog order, names, coin & Stars prices, Star-lock rejection, and legacy ID resolution', () => {
  assert.deepEqual(
    AVATAR_CATALOG.map((item) => ({
      id: item.id,
      name: item.name,
      price: item.price,
      freeByDefault: item.freeByDefault,
      currency: item.currency,
      starsPrice: item.starsPrice ?? null,
      starsLocked: Boolean(item.starsLocked),
    })),
    [
      { id: 'headset_boy', name: 'Headset Boy', price: 0, freeByDefault: true, currency: 'coins', starsPrice: null, starsLocked: false },
      { id: 'headset_girl', name: 'Headset Girl', price: 0, freeByDefault: true, currency: 'coins', starsPrice: null, starsLocked: false },
      { id: 'cyber_girl', name: 'Cyber Girl', price: 300, freeByDefault: false, currency: 'coins', starsPrice: null, starsLocked: false },
      { id: 'cyber_boy', name: 'Cyber Boy', price: 300, freeByDefault: false, currency: 'coins', starsPrice: null, starsLocked: false },
      { id: 'astronaut', name: 'Astronaut', price: 500, freeByDefault: false, currency: 'coins', starsPrice: null, starsLocked: false },
      { id: 'owl', name: 'Owl', price: 0, freeByDefault: false, currency: 'stars', starsPrice: 20, starsLocked: true },
      { id: 'dragon_knight', name: 'Dragon Knight', price: 0, freeByDefault: false, currency: 'stars', starsPrice: 50, starsLocked: true },
    ]
  );

  // Legacy alias mapping and unknown fallback
  assert.equal(resolveAvatarId('headset'), 'headset_boy');
  assert.equal(resolveAvatarId('gamer'), 'headset_girl');
  assert.equal(resolveAvatarId('cyber'), 'cyber_boy');
  assert.equal(resolveAvatarId('owl'), 'owl');
  assert.equal(resolveAvatarId('dragon_knight'), 'dragon_knight');
  assert.equal(resolveAvatarId('does_not_exist'), 'headset_boy');
  assert.equal(resolveAvatarId(null), 'headset_boy');

  const starter = createDefaultStatsRecord();
  assert.deepEqual(starter.ownedAvatars, ['headset_boy', 'headset_girl']);
  assert.equal(starter.activeAvatar, 'headset_boy');

  const switchFree = selectAvatar(starter, 'headset_girl');
  assert.equal(switchFree.success, true);
  assert.equal(switchFree.nextProfile.activeAvatar, 'headset_girl');

  // Coin purchases: cyber_girl (300), cyber_boy (300), astronaut (500)
  const cyberGirlTooPoor = buyAvatar({ ...starter, coins: 299 }, 'cyber_girl');
  assert.equal(cyberGirlTooPoor.success, false);
  assert.equal(cyberGirlTooPoor.error, 'insufficient_coins');

  const boughtCyberGirl = buyAvatar({ ...starter, coins: 350 }, 'cyber_girl');
  assert.equal(boughtCyberGirl.success, true);
  assert.equal(boughtCyberGirl.nextProfile.coins, 50);
  assert.equal(boughtCyberGirl.nextProfile.ownedAvatars.includes('cyber_girl'), true);

  const equippedCyberGirl = selectAvatar(boughtCyberGirl.nextProfile, 'cyber_girl');
  assert.equal(equippedCyberGirl.success, true);
  assert.equal(equippedCyberGirl.nextProfile.activeAvatar, 'cyber_girl');

  const boughtCyberBoy = buyAvatar({ ...starter, coins: 300 }, 'cyber_boy');
  assert.equal(boughtCyberBoy.success, true);
  assert.equal(boughtCyberBoy.nextProfile.coins, 0);
  assert.equal(boughtCyberBoy.nextProfile.ownedAvatars.includes('cyber_boy'), true);

  const astroTooPoor = buyAvatar({ ...starter, coins: 499 }, 'astronaut');
  assert.equal(astroTooPoor.success, false);
  assert.equal(astroTooPoor.error, 'insufficient_coins');

  const boughtAstro = buyAvatar({ ...starter, coins: 600 }, 'astronaut');
  assert.equal(boughtAstro.success, true);
  assert.equal(boughtAstro.nextProfile.coins, 100);
  assert.equal(boughtAstro.nextProfile.ownedAvatars.includes('astronaut'), true);

  // Stars avatars cannot be bought with coins, can be equipped only when owned
  const buyOwl = buyAvatar({ ...starter, coins: 9999 }, 'owl');
  assert.equal(buyOwl.success, false);
  assert.equal(buyOwl.error, 'stars_only');
  assert.equal(buyOwl.nextProfile.coins, 9999);

  const buyDragon = buyAvatar({ ...starter, coins: 9999 }, 'dragon_knight');
  assert.equal(buyDragon.success, false);
  assert.equal(buyDragon.error, 'stars_only');
  assert.equal(buyDragon.nextProfile.coins, 9999);

  assert.equal(selectAvatar(starter, 'owl').success, false);
  assert.equal(selectAvatar(starter, 'dragon_knight').success, false);
  assert.equal(selectAvatar({ ...starter, ownedAvatars: [...starter.ownedAvatars, 'owl'] }, 'owl').success, true);
  assert.equal(selectAvatar({ ...starter, ownedAvatars: [...starter.ownedAvatars, 'dragon_knight'] }, 'dragon_knight').success, true);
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

test('Daily Reward only increments streak, and Daily Challenge + Daily Reward on the same day counts only once', () => {
  const day1Start = createDefaultStatsRecord();

  // Case A: Daily Reward only on Day 1 starts streak at 1
  const day1Reward = claimDailyReward(day1Start, '2026-12-10');
  assert.equal(day1Reward.claimed, true);
  assert.equal(day1Reward.nextProfile.streak, 1);
  assert.equal(day1Reward.nextProfile.maxStreak, 1);
  assert.equal(day1Reward.nextProfile.lastStreakActivityDateKey, '2026-12-10');

  // Playing & losing Daily Challenge later on Day 1 must NOT double-increment streak
  const day1Loss = applyRoundOutcome(day1Reward.nextProfile, {
    mode: 'daily',
    puzzleNumber: 1,
    dateKey: '2026-12-10',
    targetWord: 'CRANE',
    guessesUsed: 6,
    won: false,
    elapsedSeconds: 80,
    hintsUsed: 0,
  });
  assert.equal(day1Loss.nextProfile.streak, 1);
  assert.equal(day1Loss.nextProfile.maxStreak, 1);
  assert.equal(day1Loss.nextProfile.lastStreakActivityDateKey, '2026-12-10');

  // Case B: Day 2 finishes Daily Challenge (loss) first -> streak becomes 2
  const day2Loss = applyRoundOutcome(day1Loss.nextProfile, {
    mode: 'daily',
    puzzleNumber: 2,
    dateKey: '2026-12-11',
    targetWord: 'PLANT',
    guessesUsed: 6,
    won: false,
    elapsedSeconds: 95,
    hintsUsed: 0,
  });
  assert.equal(day2Loss.nextProfile.streak, 2);
  assert.equal(day2Loss.nextProfile.maxStreak, 2);
  assert.equal(day2Loss.nextProfile.lastStreakActivityDateKey, '2026-12-11');

  // Claiming Daily Reward later on Day 2 awards coins, but streak remains 2
  const day2Reward = claimDailyReward(day2Loss.nextProfile, '2026-12-11');
  assert.equal(day2Reward.claimed, true);
  assert.equal(day2Reward.coinsAwarded, 30);
  assert.equal(day2Reward.nextProfile.streak, 2);
  assert.equal(day2Reward.nextProfile.maxStreak, 2);

  // Day 3: Daily Reward only continues streak to 3
  const day3Reward = claimDailyReward(day2Reward.nextProfile, '2026-12-12');
  assert.equal(day3Reward.nextProfile.streak, 3);
  assert.equal(day3Reward.nextProfile.maxStreak, 3);
});

test('Missed days (1 day with/without freeze, 2+ days) followed by Daily Reward starts/continues streak accurately', () => {
  // 1 missed day WITH freeze: Dec 10 counted -> Dec 11 missed -> Dec 12 claim Daily Reward
  const withFreeze = {
    ...createDefaultStatsRecord(),
    streak: 4,
    maxStreak: 4,
    streakFreezes: 1,
    lastStreakActivityDateKey: '2026-12-10',
  };
  const dec12RewardWithFreeze = claimDailyReward(withFreeze, '2026-12-12');
  assert.equal(dec12RewardWithFreeze.nextProfile.streak, 5);
  assert.equal(dec12RewardWithFreeze.nextProfile.maxStreak, 5);
  assert.equal(dec12RewardWithFreeze.nextProfile.streakFreezes, 0);
  assert.equal(dec12RewardWithFreeze.nextProfile.lastStreakFreezeDateKey, null);

  // 1 missed day WITHOUT freeze: Dec 10 counted -> Dec 11 missed -> Dec 12 resets to 0 then starts at 1
  const noFreeze = {
    ...createDefaultStatsRecord(),
    streak: 4,
    maxStreak: 4,
    streakFreezes: 0,
    lastStreakActivityDateKey: '2026-12-10',
  };
  const dec12Reconcile = evaluateStreakReconciliation(noFreeze, '2026-12-12');
  assert.equal(dec12Reconcile.event.type, 'streak_lost');
  assert.equal(dec12Reconcile.nextProfile.streak, 0);
  const dec12AfterReset = claimDailyReward(dec12Reconcile.nextProfile, '2026-12-12');
  assert.equal(dec12AfterReset.nextProfile.streak, 1);
  assert.equal(dec12AfterReset.nextProfile.maxStreak, 4);

  // 2 missed days WITH freezes owned: Dec 10 counted -> Dec 11 & 12 missed -> Dec 13 uses 0 freezes, resets to 0, then starts at 1
  const twoMissedWithFreezes = {
    ...createDefaultStatsRecord(),
    streak: 9,
    maxStreak: 9,
    streakFreezes: 3,
    lastStreakActivityDateKey: '2026-12-10',
  };
  const dec13Reconcile = evaluateStreakReconciliation(twoMissedWithFreezes, '2026-12-13');
  assert.equal(dec13Reconcile.event.type, 'streak_lost');
  assert.equal(dec13Reconcile.nextProfile.streak, 0);
  assert.equal(dec13Reconcile.nextProfile.streakFreezes, 3);
  const dec13Loss = applyRoundOutcome(dec13Reconcile.nextProfile, {
    mode: 'daily',
    puzzleNumber: 12,
    dateKey: '2026-12-13',
    targetWord: 'EARTH',
    guessesUsed: 6,
    won: false,
    elapsedSeconds: 70,
    hintsUsed: 0,
  });
  assert.equal(dec13Loss.nextProfile.streak, 1);
  assert.equal(dec13Loss.nextProfile.streakFreezes, 3);
});

test('Milestones (7, 14, 30, 45) award once whether reached via Daily Reward or Daily Challenge loss', () => {
  // Reach Day 7 via Daily Reward
  const beforeDay7 = {
    ...createDefaultStatsRecord(),
    coins: 100,
    xp: 0,
    streak: 6,
    maxStreak: 6,
    lastStreakActivityDateKey: '2026-12-10',
  };
  const day7Reward = claimDailyReward(beforeDay7, '2026-12-11');
  assert.equal(day7Reward.nextProfile.streak, 7);
  assert.equal(day7Reward.nextProfile.maxStreak, 7);
  // 100 base + 30 Daily Reward + 100 Day-7 Milestone = 230 coins; +30 XP
  assert.equal(day7Reward.nextProfile.coins, 230);
  assert.equal(day7Reward.nextProfile.xp, 30);
  assert.deepEqual(day7Reward.nextProfile.claimedStreakMilestones, [7]);

  // Later on Day 7, finishing Daily Challenge (win) must NOT re-increment streak or re-award Day 7 milestone
  const day7Win = applyRoundOutcome(day7Reward.nextProfile, {
    mode: 'daily',
    puzzleNumber: 7,
    dateKey: '2026-12-11',
    targetWord: 'PLANT',
    guessesUsed: 3,
    won: true,
    elapsedSeconds: 45,
    hintsUsed: 0,
  });
  assert.equal(day7Win.nextProfile.streak, 7);
  assert.equal(day7Win.streakMilestoneBonus, 0);
  assert.equal(day7Win.nextProfile.coins, 230 + 55);

  // Reach Day 14 via Daily Challenge LOSS
  const beforeDay14 = {
    ...day7Win.nextProfile,
    streak: 13,
    maxStreak: 13,
    lastStreakActivityDateKey: '2026-12-17',
  };
  const day14Loss = applyRoundOutcome(beforeDay14, {
    mode: 'daily',
    puzzleNumber: 14,
    dateKey: '2026-12-18',
    targetWord: 'STONE',
    guessesUsed: 6,
    won: false,
    elapsedSeconds: 110,
    hintsUsed: 0,
  });
  assert.equal(day14Loss.nextProfile.streak, 14);
  assert.equal(day14Loss.nextProfile.maxStreak, 14);
  assert.equal(day14Loss.milestoneDayReached, 14);
  assert.equal(day14Loss.streakMilestoneBonus, 150);
  assert.equal(day14Loss.streakMilestoneXpBonus, 45);
  assert.deepEqual(day14Loss.nextProfile.claimedStreakMilestones, [7, 14]);
});

test('Two-device serialized reconciliation & action simulation never double-uses freeze, double-increments streak, or double-pays coins', () => {
  // Simulates serialized FOR UPDATE row access when Device A and Device B open simultaneously on Dec 12
  let dbPlayer: UserStatsRecord = {
    ...createDefaultStatsRecord(),
    coins: 150,
    streak: 6,
    maxStreak: 6,
    streakFreezes: 1,
    lastStreakActivityDateKey: '2026-12-10',
  };

  // Device A opens first: consumes freeze for Dec 11, returns freeze_used event
  const deviceAOpen = evaluateStreakReconciliation(dbPlayer, '2026-12-12');
  dbPlayer = deviceAOpen.nextProfile;
  assert.equal(deviceAOpen.event.type, 'freeze_used');
  assert.equal(dbPlayer.streak, 6);
  assert.equal(dbPlayer.streakFreezes, 0);

  // Device B opens immediately after against committed row: gets 'none', no second freeze deducted
  const deviceBOpen = evaluateStreakReconciliation(dbPlayer, '2026-12-12');
  dbPlayer = deviceBOpen.nextProfile;
  assert.equal(deviceBOpen.event.type, 'none');
  assert.equal(dbPlayer.streak, 6);
  assert.equal(dbPlayer.streakFreezes, 0);

  // Device A claims Daily Reward -> streak becomes 7 + Day-7 milestone (+30 +100 = +130 coins)
  const deviceAClaim = claimDailyReward(dbPlayer, '2026-12-12');
  dbPlayer = deviceAClaim.nextProfile;
  assert.equal(deviceAClaim.claimed, true);
  assert.equal(dbPlayer.streak, 7);
  assert.equal(dbPlayer.coins, 280);

  // Device B taps Daily Reward right after -> rejected idempotently (claimed: false, 0 coins, streak stays 7)
  const deviceBClaim = claimDailyReward(dbPlayer, '2026-12-12');
  dbPlayer = deviceBClaim.nextProfile;
  assert.equal(deviceBClaim.claimed, false);
  assert.equal(deviceBClaim.coinsAwarded, 0);
  assert.equal(dbPlayer.streak, 7);
  assert.equal(dbPlayer.coins, 280);
});

