import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACHIEVEMENTS_CATALOG,
  applyAchievementUnlocksToRecord,
  buildAchievementShareText,
  createEmptyAchievementsRecord,
  evaluateNewAchievementUnlocks,
  loadAchievementsRecord,
  saveAchievementsRecord,
} from './achievementsConfig';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

function emptyProfile(overrides?: Partial<{
  gamesWon: number;
  streak: number;
  maxStreak: number;
  guessDistribution: { 1: number; 2: number; 3: number; 4: number; 5: number; 6: number };
  history: {
    puzzleNumber: number;
    dateKey: string;
    word: string;
    guessesUsed: number;
    won: boolean;
    elapsedSeconds: number;
    mode: 'daily' | 'practice';
    score: number;
    hintsUsed: number;
    coinsEarned: number;
  }[];
}>) {
  return {
    gamesWon: 0,
    streak: 0,
    maxStreak: 0,
    guessDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 },
    history: [],
    ...overrides,
  };
}

test('ACHIEVEMENTS_CATALOG contains the exact 6 starter achievements', () => {
  assert.deepEqual(
    ACHIEVEMENTS_CATALOG.map((a) => a.id),
    ['first_win', 'quick_thinker', 'no_hint_hero', 'streak_3', 'streak_7', 'streak_30']
  );
  const byId = Object.fromEntries(ACHIEVEMENTS_CATALOG.map((a) => [a.id, a]));
  assert.equal(byId.first_win.rewardCoins, 25);
  assert.equal(byId.quick_thinker.rewardCoins, 50);
  assert.equal(byId.no_hint_hero.rewardCoins, 25);
  assert.equal(byId.streak_3.rewardCoins, 30);
  assert.equal(byId.streak_7.rewardCoins, 75);
  assert.equal(byId.streak_30.rewardCoins, 300);
});

test('new players start with zero achievements unlocked', () => {
  const unlocks = evaluateNewAchievementUnlocks(
    { mode: 'daily', profile: emptyProfile() },
    []
  );
  assert.equal(unlocks.length, 0);
});

test('Practice Mode never unlocks achievements even on a 1-guess hintless win', () => {
  const unlocks = evaluateNewAchievementUnlocks(
    {
      mode: 'practice',
      dailyRound: { won: true, guessesUsed: 1, hintsUsed: 0 },
      profile: emptyProfile({ gamesWon: 10, streak: 30, maxStreak: 30 }),
    },
    []
  );
  assert.equal(unlocks.length, 0);
});

test('winning first Daily in 2 guesses with 0 hints unlocks First Win, Quick Thinker, and No Hint Hero together', () => {
  const unlocks = evaluateNewAchievementUnlocks(
    {
      mode: 'daily',
      dailyRound: { won: true, guessesUsed: 2, hintsUsed: 0 },
      profile: emptyProfile({ gamesWon: 1, streak: 1, maxStreak: 1 }),
    },
    []
  );
  assert.deepEqual(
    unlocks.map((a) => a.id),
    ['first_win', 'quick_thinker', 'no_hint_hero']
  );
});

test('winning Daily in 4 guesses with 1 hint unlocks only First Win', () => {
  const unlocks = evaluateNewAchievementUnlocks(
    {
      mode: 'daily',
      dailyRound: { won: true, guessesUsed: 4, hintsUsed: 1 },
      profile: emptyProfile({ gamesWon: 1, streak: 1, maxStreak: 1 }),
    },
    []
  );
  assert.deepEqual(
    unlocks.map((a) => a.id),
    ['first_win']
  );
});

test('losing Daily Challenge does not unlock First Win, Quick Thinker, or No Hint Hero', () => {
  const unlocks = evaluateNewAchievementUnlocks(
    {
      mode: 'daily',
      dailyRound: { won: false, guessesUsed: 6, hintsUsed: 0 },
      profile: emptyProfile({ gamesWon: 0, streak: 0, maxStreak: 0 }),
    },
    []
  );
  assert.equal(unlocks.length, 0);
});

test('streak milestones unlock at 3, 7, and 30 days on Daily Challenge', () => {
  const unlocks3 = evaluateNewAchievementUnlocks(
    {
      mode: 'daily',
      dailyRound: { won: true, guessesUsed: 4, hintsUsed: 1 },
      profile: emptyProfile({ gamesWon: 3, streak: 3, maxStreak: 3 }),
    },
    ['first_win']
  );
  assert.deepEqual(unlocks3.map((a) => a.id), ['streak_3']);

  const unlocks7 = evaluateNewAchievementUnlocks(
    {
      mode: 'daily',
      dailyRound: { won: true, guessesUsed: 5, hintsUsed: 1 },
      profile: emptyProfile({ gamesWon: 7, streak: 7, maxStreak: 7 }),
    },
    ['first_win', 'streak_3']
  );
  assert.deepEqual(unlocks7.map((a) => a.id), ['streak_7']);

  const unlocks30 = evaluateNewAchievementUnlocks(
    {
      mode: 'daily',
      dailyRound: { won: true, guessesUsed: 3, hintsUsed: 1 },
      profile: emptyProfile({ gamesWon: 30, streak: 30, maxStreak: 30 }),
    },
    ['first_win', 'streak_3', 'streak_7']
  );
  assert.deepEqual(unlocks30.map((a) => a.id), ['streak_30']);
});

test('unlocking the same achievement twice is ignored and never double-awards coins', () => {
  const storage = createMemoryStorage();
  const initial = createEmptyAchievementsRecord();

  const firstUnlocks = evaluateNewAchievementUnlocks(
    {
      mode: 'daily',
      dailyRound: { won: true, guessesUsed: 2, hintsUsed: 0 },
      profile: emptyProfile({ gamesWon: 1, streak: 1, maxStreak: 1 }),
    },
    initial.unlockedIds
  );

  const firstApply = applyAchievementUnlocksToRecord(
    initial,
    firstUnlocks,
    '2026-12-08T00:00:00.000Z'
  );
  assert.equal(firstApply.appliedUnlocks.length, 3);
  assert.equal(firstApply.coinsDelta, 100);
  saveAchievementsRecord(firstApply.nextRecord, '999000111', storage);

  const reloaded = loadAchievementsRecord('999000111', storage);
  assert.deepEqual(reloaded.unlockedIds, ['first_win', 'quick_thinker', 'no_hint_hero']);
  assert.equal(reloaded.bonusCoins, 100);

  // Re-evaluating same round & applying again produces zero new unlocks & zero bonus coins
  const duplicateEval = evaluateNewAchievementUnlocks(
    {
      mode: 'daily',
      dailyRound: { won: true, guessesUsed: 2, hintsUsed: 0 },
      profile: emptyProfile({ gamesWon: 1, streak: 1, maxStreak: 1 }),
    },
    reloaded.unlockedIds
  );
  assert.equal(duplicateEval.length, 0);

  const duplicateApply = applyAchievementUnlocksToRecord(reloaded, firstUnlocks);
  assert.equal(duplicateApply.appliedUnlocks.length, 0);
  assert.equal(duplicateApply.coinsDelta, 0);
  assert.equal(duplicateApply.nextRecord.bonusCoins, 100);
});

test('share text never mentions any answer word', () => {
  for (const ach of ACHIEVEMENTS_CATALOG) {
    const text = buildAchievementShareText(ach);
    assert.ok(text.includes(ach.name));
    assert.ok(!text.includes('CRANE'));
  }
});
