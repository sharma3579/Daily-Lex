/**
 * Single centralized configuration for Monetag rewarded ads in DailyLex.
 * Keep zone ID, SDK loader URL, global function name, and timeouts here.
 */
export const ADS_CONFIG = {
  monetagZoneId: '12472142',
  monetagSdkGlobalFn: 'show_12472142',
  monetagSdkUrl: 'https://libtl.com/sdk.js',
  sdkScriptElementId: 'monetag-tma-sdk',
  /** Max wait while loading the SDK script or awaiting ad fill before timing out (15s for mobile) */
  loadTimeoutMs: 15_000,
  /** Generous outer cap once a live ad overlay is visible on screen */
  playbackSafetyTimeoutMs: 90_000,
  placements: {
    dailyRewardDouble: 'daily_reward_double',
    practiceFreeHint: 'practice_free_hint',
  },
} as const;

export type RewardedAdPlacement =
  (typeof ADS_CONFIG.placements)[keyof typeof ADS_CONFIG.placements];
