export type ActiveQueuedPopupType =
  | 'streak'
  | 'level_up'
  | 'rank_up'
  | 'invite_welcome'
  | 'invite_joined';

export interface PopupQueueStateInput {
  hasPendingStreak: boolean;
  hasActiveStreak: boolean;
  hasLevelUp: boolean;
  hasRankUp: boolean;
  hasInviteWelcome?: boolean;
  hasInviterJoined?: boolean;
  gameStatus: string;
  showOutcomeModal: boolean;
  showHelp: boolean;
  showDailyHintConfirm: boolean;
  showPracticeHintModal: boolean;
  hasInsufficientCoins: boolean;
  saveFailedModalOpen: boolean;
}

/**
 * Resolves which single queued celebration/notification popup should be visible right now.
 * Strictly enforces one-at-a-time ordering:
 * 1. Streak (Freeze Used / Fresh Start Today)
 * 2. Level-Up
 * 3. Rank-Up
 * 4. Invite Welcome Bonus (25 coins for friend)
 * 5. Inviter Joined Reward (30 coins / combined)
 *
 * Defers while the player is actively typing on the puzzle board or interacting with
 * gameplay/blocking dialogs (Outcome, Help, Hint Confirm, Ad, Not Enough Coins).
 */
export function resolveActiveNotificationPopup(
  input: PopupQueueStateInput
): ActiveQueuedPopupType | null {
  if (
    input.gameStatus === 'playing' ||
    input.gameStatus === 'friendly_room' ||
    input.gameStatus === 'friendly_join' ||
    input.gameStatus === 'friendly_full' ||
    input.gameStatus === 'friendly_expired' ||
    input.showOutcomeModal ||
    input.showHelp ||
    input.showDailyHintConfirm ||
    input.showPracticeHintModal ||
    input.hasInsufficientCoins
  ) {
    return null;
  }

  if (input.hasActiveStreak) {
    return 'streak';
  }
  if (input.hasLevelUp) {
    return 'level_up';
  }
  if (input.hasRankUp) {
    return 'rank_up';
  }
  if (input.hasInviteWelcome) {
    return 'invite_welcome';
  }
  if (input.hasInviterJoined) {
    return 'invite_joined';
  }
  return null;
}
