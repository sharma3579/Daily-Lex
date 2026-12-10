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
  assert.deepEqual(reset.ownedAvatars, ['headset', 'cyber']);
  assert.equal(reset.activeAvatar, 'headset');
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
      ownedAvatars: ['headset', 'cyber', 'owl'],
      activeAvatar: 'owl',
      streakFreezes: 2,
      lastStreakFreezeDateKey: '2026-12-04',
    })
  );

  const repo = new LocalStorageRepository(storage);
  const restored = repo.loadProfileSync();
  assert.equal(restored.coins, 920);
  assert.deepEqual(restored.ownedThemes, ['midnight', 'neon']);
  assert.equal(restored.activeTheme, 'neon');
  assert.deepEqual(restored.ownedAvatars, ['headset', 'cyber', 'owl']);
  assert.equal(restored.activeAvatar, 'owl');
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
  assert.deepEqual(migrated.ownedAvatars, ['headset', 'cyber']);
  assert.equal(migrated.activeAvatar, 'headset');
});
