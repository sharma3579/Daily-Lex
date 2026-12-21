import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LocalStorageRepository,
  STORAGE_KEYS,
  StorageLike,
  createDefaultStatsRecord,
} from './localStorageRepository';
import { PersistedPuzzleSession, STORAGE_SCHEMA_VERSION } from './types';
import { INITIAL_COINS } from '../../game/lexEngine';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('createDefaultStatsRecord starts clean with 0 streak, level 1, and 150 coins', () => {
  const defaults = createDefaultStatsRecord();
  assert.equal(defaults.streak, 0);
  assert.equal(defaults.maxStreak, 0);
  assert.equal(defaults.level, 1);
  assert.equal(defaults.xp, 0);
  assert.equal(defaults.bestScore, 0);
  assert.equal(defaults.gamesPlayed, 0);
  assert.equal(defaults.coins, INITIAL_COINS);
  assert.equal(defaults.coins, 150);
});

test('LocalStorageRepository persists and restores user profile synchronously across sessions', () => {
  const storage = createMemoryStorage();
  const repo = new LocalStorageRepository(storage);

  const profile = createDefaultStatsRecord();
  profile.streak = 22;
  profile.coins = 3100;
  profile.gamesPlayed = 55;
  profile.gamesWon = 50;
  profile.bestScore = 940;
  profile.xp = 650;
  profile.level = 7;
  profile.lastDailyRewardClaimDateKey = '2026-12-05';

  repo.saveProfileSync(profile);

  const freshRepoInstance = new LocalStorageRepository(storage);
  const restored = freshRepoInstance.loadProfileSync();

  assert.equal(restored.streak, 22);
  assert.equal(restored.coins, 3100);
  assert.equal(restored.gamesPlayed, 55);
  assert.equal(restored.gamesWon, 50);
  assert.equal(restored.bestScore, 940);
  assert.equal(restored.xp, 650);
  assert.equal(restored.level, 7);
  assert.equal(restored.lastDailyRewardClaimDateKey, '2026-12-05');
  assert.equal(restored.schemaVersion, STORAGE_SCHEMA_VERSION);
});

test('LocalStorageRepository persists mid-game hints, guesses, and score & clears stale dates', async () => {
  const storage = createMemoryStorage();
  const repo = new LocalStorageRepository(storage);

  const dailySession: PersistedPuzzleSession = {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    mode: 'daily',
    puzzleNumber: 343,
    dateKey: '2026-12-04',
    targetWord: 'EARTH',
    guesses: ['TRACE'],
    elapsedSeconds: 18,
    won: null,
    hintedLetters: { 0: 'E' },
    hintsUsed: 1,
    score: 0,
    coinsEarned: 0,
    xpEarned: 0,
    updatedAt: new Date().toISOString(),
  };

  repo.saveDailySessionSync(dailySession);

  const restored = repo.loadDailySessionSync('2026-12-04');
  assert.deepEqual(restored?.guesses, ['TRACE']);
  assert.deepEqual(restored?.hintedLetters, { 0: 'E' });
  assert.equal(restored?.hintsUsed, 1);
  assert.equal(restored?.elapsedSeconds, 18);
  assert.equal(repo.loadDailySessionSync('2026-12-05'), null);

  await repo.saveActiveSession({ ...dailySession, mode: 'practice', targetWord: 'CLOUD' });
  assert.equal(repo.loadActiveSessionSync()?.targetWord, 'CLOUD');

  await repo.clearActiveSession();
  assert.equal(repo.loadActiveSessionSync(), null);
});

test('LocalStorageRepository recovers gracefully from corrupted JSON and resets to 150 coins', async () => {
  const storage = createMemoryStorage();
  storage.setItem(STORAGE_KEYS.PROFILE, '{corrupted_json');
  storage.setItem(STORAGE_KEYS.DAILY_SESSION, 'not-json');

  const repo = new LocalStorageRepository(storage);
  const recovered = repo.loadProfileSync();
  assert.equal(recovered.schemaVersion, STORAGE_SCHEMA_VERSION);
  assert.equal(recovered.coins, INITIAL_COINS);
  assert.equal(repo.loadDailySessionSync('2026-12-04'), null);

  const reset = await repo.resetAll();
  assert.equal(reset.streak, 0);
  assert.equal(reset.gamesPlayed, 0);
  assert.equal(reset.coins, 150);
  assert.equal(reset.level, 1);
  assert.deepEqual(reset.ownedThemes, ['midnight']);
  assert.equal(reset.activeTheme, 'midnight');
  assert.deepEqual(reset.ownedAvatars, ['headset_boy', 'headset_girl']);
  assert.equal(reset.activeAvatar, 'headset_boy');
  assert.equal(reset.streakFreezes, 0);
});

test('LocalStorageRepository persists and migrates Store items, active theme, active avatar, and freezes', () => {
  const storage = createMemoryStorage();
  storage.setItem(
    STORAGE_KEYS.PROFILE,
    JSON.stringify({
      coins: 920,
      ownedThemes: ['midnight', 'neon'],
      activeTheme: 'neon',
      ownedAvatars: ['headset_boy', 'headset_girl', 'cyber_girl'],
      activeAvatar: 'cyber_girl',
      streakFreezes: 2,
      lastStreakFreezeDateKey: '2026-12-04',
    })
  );

  const repo = new LocalStorageRepository(storage);
  const restored = repo.loadProfileSync();
  assert.equal(restored.coins, 920);
  assert.deepEqual(restored.ownedThemes, ['midnight', 'neon']);
  assert.equal(restored.activeTheme, 'neon');
  assert.deepEqual(restored.ownedAvatars, ['headset_boy', 'headset_girl', 'cyber_girl']);
  assert.equal(restored.activeAvatar, 'cyber_girl');
  assert.equal(restored.streakFreezes, 2);
  assert.equal(restored.lastStreakFreezeDateKey, '2026-12-04');

  // Legacy/unowned activeTheme falls back safely to midnight
  storage.setItem(
    STORAGE_KEYS.PROFILE,
    JSON.stringify({
      coins: 150,
      activeTheme: 'sunset',
      activeAvatar: 'astronaut',
    })
  );
  const migrated = repo.loadProfileSync();
  assert.deepEqual(migrated.ownedThemes, ['midnight']);
  assert.equal(migrated.activeTheme, 'midnight');
  assert.deepEqual(migrated.ownedAvatars, ['headset_boy', 'headset_girl']);
  assert.equal(migrated.activeAvatar, 'headset_boy');

  // Legacy 'headset', 'gamer', and 'cyber' map cleanly to new IDs; Star-locked 'owl' is excluded
  storage.setItem(
    STORAGE_KEYS.PROFILE,
    JSON.stringify({
      coins: 150,
      ownedAvatars: ['headset', 'gamer', 'cyber', 'owl'],
      activeAvatar: 'cyber',
    })
  );
  const legacyMapped = repo.loadProfileSync();
  assert.deepEqual(legacyMapped.ownedAvatars, ['headset_boy', 'headset_girl', 'cyber_boy']);
  assert.equal(legacyMapped.activeAvatar, 'cyber_boy');

  // Star-locked activeAvatar 'owl' falls back safely to 'headset_boy'
  storage.setItem(
    STORAGE_KEYS.PROFILE,
    JSON.stringify({
      coins: 150,
      ownedAvatars: ['headset', 'owl'],
      activeAvatar: 'owl',
    })
  );
  const starFallback = repo.loadProfileSync();
  assert.deepEqual(starFallback.ownedAvatars, ['headset_boy', 'headset_girl']);
  assert.equal(starFallback.activeAvatar, 'headset_boy');
});

test('LocalStorageRepository rejects daily sessions and history entries missing a valid positive puzzleNumber', () => {
  const storage = createMemoryStorage();
  storage.setItem(
    STORAGE_KEYS.DAILY_SESSION,
    JSON.stringify({
      dateKey: '2026-12-11',
      mode: 'daily',
      guesses: ['PLANT'],
    })
  );
  storage.setItem(
    STORAGE_KEYS.PROFILE,
    JSON.stringify({
      coins: 150,
      history: [
        { dateKey: '2026-12-11', word: 'PLANT', guessesUsed: 3, won: true },
        { puzzleNumber: 7, dateKey: '2026-12-12', word: 'CLOUD', guessesUsed: 4, won: true },
      ],
    })
  );

  const repo = new LocalStorageRepository(storage);
  assert.equal(repo.loadDailySessionSync('2026-12-11'), null);
  const profile = repo.loadProfileSync();
  assert.equal(profile.history.length, 1);
  assert.equal(profile.history[0].puzzleNumber, 7);
});
