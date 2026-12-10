import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PopupQueueStateInput,
  canDequeueNextAchievement,
  resolveActiveNotificationPopup,
} from './popupQueue';

function createBaseInput(overrides: Partial<PopupQueueStateInput> = {}): PopupQueueStateInput {
  return {
    hasPendingStreak: false,
    hasActiveStreak: false,
    hasLevelUp: false,
    hasRankUp: false,
    hasActiveAchievement: false,
    hasQueuedAchievement: false,
    gameStatus: 'result',
    showOutcomeModal: false,
    showHelp: false,
    showDailyHintConfirm: false,
    showPracticeHintModal: false,
    showPracticeAd: false,
    hasInsufficientCoins: false,
    saveFailedModalOpen: false,
    ...overrides,
  };
}

test('resolveActiveNotificationPopup enforces Streak -> Level-Up -> Rank-Up -> Achievement order', () => {
  // All four present -> Streak first
  assert.equal(
    resolveActiveNotificationPopup(
      createBaseInput({
        hasActiveStreak: true,
        hasLevelUp: true,
        hasRankUp: true,
        hasActiveAchievement: true,
      })
    ),
    'streak'
  );

  // Streak dismissed -> Level-Up second
  assert.equal(
    resolveActiveNotificationPopup(
      createBaseInput({
        hasActiveStreak: false,
        hasLevelUp: true,
        hasRankUp: true,
        hasActiveAchievement: true,
      })
    ),
    'level_up'
  );

  // Level-Up dismissed -> Rank-Up third
  assert.equal(
    resolveActiveNotificationPopup(
      createBaseInput({
        hasActiveStreak: false,
        hasLevelUp: false,
        hasRankUp: true,
        hasActiveAchievement: true,
      })
    ),
    'rank_up'
  );

  // Rank-Up dismissed -> Achievement fourth
  assert.equal(
    resolveActiveNotificationPopup(
      createBaseInput({
        hasActiveStreak: false,
        hasLevelUp: false,
        hasRankUp: false,
        hasActiveAchievement: true,
      })
    ),
    'achievement'
  );

  // All dismissed -> null
  assert.equal(resolveActiveNotificationPopup(createBaseInput()), null);
});

test('resolveActiveNotificationPopup defers during active play or blocking gameplay dialogs', () => {
  assert.equal(
    resolveActiveNotificationPopup(
      createBaseInput({
        gameStatus: 'playing',
        hasLevelUp: true,
        hasRankUp: true,
      })
    ),
    null
  );

  assert.equal(
    resolveActiveNotificationPopup(
      createBaseInput({
        showOutcomeModal: true,
        hasLevelUp: true,
      })
    ),
    null
  );

  assert.equal(
    resolveActiveNotificationPopup(
      createBaseInput({
        showHelp: true,
        hasActiveStreak: true,
      })
    ),
    null
  );

  assert.equal(
    resolveActiveNotificationPopup(
      createBaseInput({
        hasInsufficientCoins: true,
        hasLevelUp: true,
      })
    ),
    null
  );
});

test('canDequeueNextAchievement waits for streak, level-up, rank-up, and blocking modals', () => {
  assert.equal(
    canDequeueNextAchievement(createBaseInput({ hasQueuedAchievement: true })),
    true
  );

  for (const blocker of [
    { hasPendingStreak: true },
    { hasActiveStreak: true },
    { hasLevelUp: true },
    { hasRankUp: true },
    { hasActiveAchievement: true },
    { gameStatus: 'playing' },
    { showOutcomeModal: true },
    { showHelp: true },
    { showDailyHintConfirm: true },
    { showPracticeHintModal: true },
    { showPracticeAd: true },
    { hasInsufficientCoins: true },
    { saveFailedModalOpen: true },
  ] satisfies Partial<PopupQueueStateInput>[]) {
    assert.equal(
      canDequeueNextAchievement(
        createBaseInput({
          hasQueuedAchievement: true,
          ...blocker,
        })
      ),
      false
    );
  }
});
