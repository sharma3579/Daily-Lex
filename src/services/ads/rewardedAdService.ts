/**
 * Centralized rewarded-ad adapter boundary for Practice Mode free hints.
 * Currently backed by a 3-second placeholder countdown overlay.
 * Replace `REWARDED_AD_CONFIG` and `runRewardedAdPlaceholder` / `PracticeAdModal`
 * here when integrating a live Telegram / web rewarded ad SDK.
 */

export const REWARDED_AD_CONFIG = {
  /** Placeholder countdown duration in seconds before granting the free hint */
  placeholderDurationSeconds: 3,
  /** Identifier for future ad-network placement swap */
  placementId: 'practice_free_hint',
} as const;

export type RewardedAdOutcome =
  | { status: 'completed' }
  | { status: 'cancelled' };
