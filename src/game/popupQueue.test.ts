import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PopupQueueStateInput,
  resolveActiveNotificationPopup,
} from './popupQueue';

function createBaseInput(overrides: Partial<PopupQueueStateInput> = {}): PopupQueueStateInput {
  return {
    hasPendingStreak: false,
    hasActiveStreak: false,
    hasLevelUp: false,
    hasRankUp: false,
    hasInviteWelcome: false,
    hasInviterJoined: false,
    gameStatus: 'result',
    showOutcomeModal: false,
    showHelp: false,
    showDailyHintConfirm: false,
    showPracticeHintModal: false,
    hasInsufficientCoins: false,
    saveFailedModalOpen: false,
    ...overrides,
  };
}

test('resolveActiveNotificationPopup enforces Streak -> Level-Up -> Rank-Up -> Invite order', () => {
  // All present -> Streak first
  assert.equal(
    resolveActiveNotificationPopup(
      createBaseInput({
        hasActiveStreak: true,
        hasLevelUp: true,
        hasRankUp: true,
        hasInviteWelcome: true,
        hasInviterJoined: true,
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
        hasInviteWelcome: true,
        hasInviterJoined: true,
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
        hasInviteWelcome: true,
        hasInviterJoined: true,
      })
    ),
    'rank_up'
  );

  // Rank-Up dismissed -> Invite Welcome fourth
  assert.equal(
    resolveActiveNotificationPopup(
      createBaseInput({
        hasActiveStreak: false,
        hasLevelUp: false,
        hasRankUp: false,
        hasInviteWelcome: true,
        hasInviterJoined: true,
      })
    ),
    'invite_welcome'
  );

  // Invite Welcome dismissed -> Inviter Joined fifth
  assert.equal(
    resolveActiveNotificationPopup(
      createBaseInput({
        hasActiveStreak: false,
        hasLevelUp: false,
        hasRankUp: false,
        hasInviteWelcome: false,
        hasInviterJoined: true,
      })
    ),
    'invite_joined'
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
