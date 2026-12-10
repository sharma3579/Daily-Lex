import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canOpenDailyHintConfirm,
  getDailyHintBalanceSummary,
} from './dailyHintConfig';

test('getDailyHintBalanceSummary calculates real balance and remaining coins when affordable', () => {
  const summary = getDailyHintBalanceSummary(150);
  assert.equal(summary.currentCoins, 150);
  assert.equal(summary.cost, 75);
  assert.equal(summary.canAfford, true);
  assert.equal(summary.balanceAfter, 75);
  assert.equal(summary.currentBalanceLabel, '150');
  assert.equal(summary.balanceAfterLabel, '75');

  const exact = getDailyHintBalanceSummary(75);
  assert.equal(exact.canAfford, true);
  assert.equal(exact.balanceAfter, 0);
  assert.equal(exact.balanceAfterLabel, '0');
});

test('getDailyHintBalanceSummary never shows a negative balance when coins < 75', () => {
  const low = getDailyHintBalanceSummary(40);
  assert.equal(low.currentCoins, 40);
  assert.equal(low.canAfford, false);
  assert.equal(low.balanceAfter, null);
  assert.equal(low.currentBalanceLabel, '40');
  assert.equal(low.balanceAfterLabel, '—');

  const zero = getDailyHintBalanceSummary(0);
  assert.equal(zero.canAfford, false);
  assert.equal(zero.balanceAfter, null);
  assert.equal(zero.balanceAfterLabel, '—');
});

test('canOpenDailyHintConfirm permits only active Daily games with unused hint', () => {
  assert.equal(
    canOpenDailyHintConfirm({
      mode: 'daily',
      gameStatus: 'playing',
      roundWon: null,
      hintsUsed: 0,
      isSaving: false,
    }),
    true
  );

  // Hint already used
  assert.equal(
    canOpenDailyHintConfirm({
      mode: 'daily',
      gameStatus: 'playing',
      roundWon: null,
      hintsUsed: 1,
      isSaving: false,
    }),
    false
  );

  // Practice mode never opens Daily confirm popup
  assert.equal(
    canOpenDailyHintConfirm({
      mode: 'practice',
      gameStatus: 'playing',
      roundWon: null,
      hintsUsed: 0,
      isSaving: false,
    }),
    false
  );

  // Finished or saving guards
  assert.equal(
    canOpenDailyHintConfirm({
      mode: 'daily',
      gameStatus: 'result',
      roundWon: true,
      hintsUsed: 0,
      isSaving: false,
    }),
    false
  );
  assert.equal(
    canOpenDailyHintConfirm({
      mode: 'daily',
      gameStatus: 'playing',
      roundWon: null,
      hintsUsed: 0,
      isSaving: true,
    }),
    false
  );
});
