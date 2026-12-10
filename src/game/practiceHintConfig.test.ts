import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canOpenPracticeHintConfirm,
  createPracticeSetRecord,
  getPracticeHintSummary,
  loadPracticeSetRecord,
  savePracticeSetRecord,
  type StorageLike,
} from './practiceHintConfig';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

test('getPracticeHintSummary computes real hintsLeft label and coin affordability', () => {
  const fresh = getPracticeHintSummary(150, 0);
  assert.equal(fresh.hintsLeft, 2);
  assert.equal(fresh.hintsLeftLabel, '2 of 2');
  assert.equal(fresh.canAfford, true);
  assert.equal(fresh.hasHintsLeft, true);

  const oneUsedLowCoins = getPracticeHintSummary(40, 1);
  assert.equal(oneUsedLowCoins.hintsLeft, 1);
  assert.equal(oneUsedLowCoins.hintsLeftLabel, '1 of 2');
  assert.equal(oneUsedLowCoins.canAfford, false);
  assert.equal(oneUsedLowCoins.hasHintsLeft, true);

  const exhausted = getPracticeHintSummary(500, 2);
  assert.equal(exhausted.hintsLeft, 0);
  assert.equal(exhausted.hintsLeftLabel, '0 of 2');
  assert.equal(exhausted.hasHintsLeft, false);

  const clampedOver = getPracticeHintSummary(-10, 99);
  assert.equal(clampedOver.hintsLeft, 0);
  assert.equal(clampedOver.hintsLeftLabel, '0 of 2');
  assert.equal(clampedOver.canAfford, false);
});

test('canOpenPracticeHintConfirm allows only active Practice play with hints remaining', () => {
  assert.equal(
    canOpenPracticeHintConfirm({
      mode: 'practice',
      gameStatus: 'playing',
      roundWon: null,
      hintsUsed: 0,
      isSaving: false,
    }),
    true
  );

  assert.equal(
    canOpenPracticeHintConfirm({
      mode: 'practice',
      gameStatus: 'playing',
      roundWon: null,
      hintsUsed: 1,
      isSaving: false,
    }),
    true
  );

  assert.equal(
    canOpenPracticeHintConfirm({
      mode: 'practice',
      gameStatus: 'playing',
      roundWon: null,
      hintsUsed: 2,
      isSaving: false,
    }),
    false
  );

  assert.equal(
    canOpenPracticeHintConfirm({
      mode: 'daily',
      gameStatus: 'playing',
      roundWon: null,
      hintsUsed: 0,
      isSaving: false,
    }),
    false
  );

  assert.equal(
    canOpenPracticeHintConfirm({
      mode: 'practice',
      gameStatus: 'gameover',
      roundWon: true,
      hintsUsed: 0,
      isSaving: false,
    }),
    false
  );

  assert.equal(
    canOpenPracticeHintConfirm({
      mode: 'practice',
      gameStatus: 'playing',
      roundWon: null,
      hintsUsed: 0,
      isSaving: true,
    }),
    false
  );
});

test('savePracticeSetRecord and loadPracticeSetRecord persist and restore hintsUsed across sessions', () => {
  const storage = createMemoryStorage();
  const initial = createPracticeSetRecord('plant', 'pset_1');
  assert.equal(initial.targetWord, 'PLANT');
  assert.equal(initial.hintsUsed, 0);

  savePracticeSetRecord(
    {
      ...initial,
      guesses: ['CRANE'],
      hintedLetters: { 2: 'A' },
      hintsUsed: 1,
      elapsedSeconds: 18,
    },
    'player_123',
    storage
  );

  const restored = loadPracticeSetRecord('player_123', storage);
  assert.ok(restored);
  assert.equal(restored.setId, 'pset_1');
  assert.equal(restored.targetWord, 'PLANT');
  assert.deepEqual(restored.guesses, ['CRANE']);
  assert.deepEqual(restored.hintedLetters, { 2: 'A' });
  assert.equal(restored.hintsUsed, 1);
  assert.equal(restored.elapsedSeconds, 18);
  assert.equal(restored.activeOnBoard, true);

  // Isolated by player ID
  assert.equal(loadPracticeSetRecord('other_player', storage), null);
});
