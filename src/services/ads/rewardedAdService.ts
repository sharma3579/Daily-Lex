import { ADS_CONFIG, RewardedAdPlacement } from '../../config/ads';

export type { RewardedAdPlacement };

export type RewardedAdOutcomeStatus = 'completed' | 'skipped' | 'failed';

export type RewardedAdResult =
  | { status: 'completed' }
  | { status: 'skipped'; message: string }
  | { status: 'failed'; message: string };

export interface MonetagShowOptions {
  type?: 'end';
  timeout?: number;
}

export type MonetagShowFn = (options?: MonetagShowOptions) => Promise<unknown>;

export type SdkLoadState = 'idle' | 'loading' | 'loaded' | 'error';

const PLACEMENT_MESSAGES: Record<
  RewardedAdPlacement,
  { skipped: string; failed: string }
> = {
  daily_reward_double: {
    skipped: 'Ad was closed early. Watch the full ad to earn 2x coins, or claim 1x.',
    failed: 'Ad not available, please try again.',
  },
  practice_free_hint: {
    skipped: 'Ad was closed early. Watch the full ad for a free hint, or use coins.',
    failed: 'Ad not available, please try again.',
  },
};

export function getPlacementMessage(
  placement: RewardedAdPlacement,
  status: 'skipped' | 'failed'
): string {
  return PLACEMENT_MESSAGES[placement][status];
}

/**
 * Classifies a resolved Monetag SDK return value.
 * Monetag Rewarded Interstitial resolves when finished. If it returns an object
 * carrying `reward_event_type` (`'valued'` vs `'non_valued'`) or `done`, inspect it.
 */
export function classifyMonetagSdkResolution(
  rawResult: unknown
): 'completed' | 'skipped' {
  if (rawResult === false) {
    return 'skipped';
  }
  if (rawResult && typeof rawResult === 'object') {
    const record = rawResult as Record<string, unknown>;
    if (
      'reward_event_type' in record &&
      record.reward_event_type !== undefined
    ) {
      if (record.reward_event_type !== 'valued') {
        return 'skipped';
      }
      if ('done' in record && record.done === false) {
        return 'skipped';
      }
      return 'completed';
    }
    if ('done' in record && record.done === false) {
      return 'skipped';
    }
    if ('completed' in record && record.completed === false) {
      return 'skipped';
    }
    if ('cancelled' in record && record.cancelled === true) {
      return 'skipped';
    }
  }
  return 'completed';
}

/**
 * Distinguishes user early-close / skip rejections from network / empty-feed / timeout failures.
 */
export function classifyMonetagSdkError(err: unknown): 'skipped' | 'failed' {
  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
      ? err
      : err && typeof err === 'object' && 'message' in err
      ? String((err as { message: unknown }).message)
      : '';
  const normalized = message.toLowerCase();
  if (
    normalized.includes('close') ||
    normalized.includes('cancel') ||
    normalized.includes('skip') ||
    normalized.includes('dismiss') ||
    normalized.includes('abort') ||
    normalized.includes('early')
  ) {
    return 'skipped';
  }
  return 'failed';
}

let sdkLoadState: SdkLoadState = 'idle';
let sdkLoadPromise: Promise<boolean> | null = null;
let loggedSdkReady = false;

function isMonetagFnReady(): boolean {
  if (typeof window === 'undefined') return false;
  const candidate = (window as unknown as Record<string, unknown>)[
    ADS_CONFIG.monetagSdkGlobalFn
  ];
  return typeof candidate === 'function';
}

/**
 * Verifies or loads the Monetag TMA SDK script.
 * The script tag is included in index.html; this helper guarantees readiness
 * and logs the SDK loaded status to the browser console.
 */
export function ensureMonetagSdkLoaded(): Promise<boolean> {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return Promise.resolve(false);
  }
  if (isMonetagFnReady()) {
    sdkLoadState = 'loaded';
    if (!loggedSdkReady) {
      loggedSdkReady = true;
      console.log(
        `[DailyLex Ads] Monetag SDK loaded (zone: ${ADS_CONFIG.monetagZoneId})`
      );
    }
    return Promise.resolve(true);
  }
  if (sdkLoadState === 'error') {
    return Promise.resolve(false);
  }
  if (sdkLoadPromise) {
    return sdkLoadPromise;
  }

  // Look for static script tag in index.html or injected element
  const existing =
    (document.querySelector(
      `script[src*="libtl.com/sdk.js"]`
    ) as HTMLScriptElement | null) ||
    (document.getElementById(
      ADS_CONFIG.sdkScriptElementId
    ) as HTMLScriptElement | null);

  sdkLoadState = 'loading';
  sdkLoadPromise = new Promise<boolean>((resolve) => {
    const scriptEl =
      existing ??
      (() => {
        const script = document.createElement('script');
        script.id = ADS_CONFIG.sdkScriptElementId;
        script.src = ADS_CONFIG.monetagSdkUrl;
        script.async = true;
        script.setAttribute('data-zone', ADS_CONFIG.monetagZoneId);
        script.setAttribute('data-sdk', ADS_CONFIG.monetagSdkGlobalFn);
        document.head.appendChild(script);
        return script;
      })();

    const finish = (ok: boolean) => {
      scriptEl.dataset.monetagStatus = ok ? 'loaded' : 'error';
      sdkLoadState = ok ? 'loaded' : 'error';
      if (ok) {
        if (!loggedSdkReady) {
          loggedSdkReady = true;
          console.log(
            `[DailyLex Ads] Monetag SDK loaded (zone: ${ADS_CONFIG.monetagZoneId})`
          );
        }
      } else {
        console.warn(
          `[DailyLex Ads] Monetag SDK failed to load (zone: ${ADS_CONFIG.monetagZoneId})`
        );
      }
      resolve(ok);
    };

    if (isMonetagFnReady()) {
      finish(true);
      return;
    }

    const onLoad = () => {
      // In some environments, the function appears a tick after script executes
      if (isMonetagFnReady()) {
        finish(true);
      } else {
        setTimeout(() => {
          finish(isMonetagFnReady());
        }, 100);
      }
    };
    const onError = () => finish(false);

    scriptEl.addEventListener('load', onLoad, { once: true });
    scriptEl.addEventListener('error', onError, { once: true });

    // Poll briefly in case load event fired before listener attached
    const pollId = setInterval(() => {
      if (isMonetagFnReady()) {
        clearInterval(pollId);
        finish(true);
      }
    }, 150);

    setTimeout(() => {
      clearInterval(pollId);
      if (sdkLoadState === 'loading') {
        finish(isMonetagFnReady());
      }
    }, ADS_CONFIG.loadTimeoutMs);
  });

  return sdkLoadPromise;
}

export interface RewardedAdControllerDeps {
  getShowFn: () => MonetagShowFn | null;
  ensureSdkLoaded: () => Promise<boolean>;
  hasActiveAdPresentation: (baselineCount: number) => boolean;
  getOverlayBaselineCount: () => number;
  loadTimeoutMs?: number;
  playbackSafetyTimeoutMs?: number;
}

export interface ShowRewardedAdOptions {
  timeoutMs?: number;
}

function getDefaultShowFn(): MonetagShowFn | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as unknown as Record<string, unknown>)[
    ADS_CONFIG.monetagSdkGlobalFn
  ];
  return typeof candidate === 'function' ? (candidate as MonetagShowFn) : null;
}

function getDefaultOverlayBaselineCount(): number {
  if (typeof document === 'undefined' || !document.body) return 0;
  return (
    document.body.children.length +
    document.querySelectorAll('iframe').length
  );
}

function hasDefaultActiveAdPresentation(baselineCount: number): boolean {
  if (typeof document === 'undefined' || !document.body) return false;
  if (document.hidden) return true;
  const currentCount =
    document.body.children.length +
    document.querySelectorAll('iframe').length;
  return currentCount > baselineCount;
}

export function createRewardedAdController(deps: RewardedAdControllerDeps) {
  let activeAdPromise: Promise<RewardedAdResult> | null = null;

  return async function showRewardedAd(
    placement: RewardedAdPlacement,
    options?: ShowRewardedAdOptions
  ): Promise<RewardedAdResult> {
    if (activeAdPromise) {
      console.warn(
        `[DailyLex Ads] Ad requested while an ad is already loading for placement: ${placement}`
      );
      return {
        status: 'failed',
        message: 'An ad is already loading. Please wait.',
      };
    }

    console.log(`[DailyLex Ads] Ad requested for placement: ${placement}`);

    const run = async (): Promise<RewardedAdResult> => {
      const loadTimeoutMs =
        options?.timeoutMs ?? deps.loadTimeoutMs ?? ADS_CONFIG.loadTimeoutMs;
      const playbackSafetyTimeoutMs = Math.max(
        loadTimeoutMs,
        deps.playbackSafetyTimeoutMs ?? ADS_CONFIG.playbackSafetyTimeoutMs
      );

      let showFn = deps.getShowFn();
      if (!showFn) {
        const sdkLoaded = await Promise.race([
          deps.ensureSdkLoaded(),
          new Promise<boolean>((resolve) => {
            setTimeout(() => resolve(false), loadTimeoutMs);
          }),
        ]);
        if (!sdkLoaded) {
          const failMsg = getPlacementMessage(placement, 'failed');
          console.warn(
            `[DailyLex Ads] Ad error for placement: ${placement} - Monetag SDK unavailable`
          );
          return {
            status: 'failed',
            message: failMsg,
          };
        }
        showFn = deps.getShowFn();
      }

      if (!showFn) {
        const failMsg = getPlacementMessage(placement, 'failed');
        console.warn(
          `[DailyLex Ads] Ad error for placement: ${placement} - ${ADS_CONFIG.monetagSdkGlobalFn} not found on window`
        );
        return {
          status: 'failed',
          message: failMsg,
        };
      }

      const baselineCount = deps.getOverlayBaselineCount();

      return new Promise<RewardedAdResult>((resolve) => {
        let settled = false;
        let loadTimer: ReturnType<typeof setTimeout> | null = null;
        let playbackTimer: ReturnType<typeof setTimeout> | null = null;

        const settle = (result: RewardedAdResult, reason?: string) => {
          if (settled) return;
          settled = true;
          if (loadTimer !== null) clearTimeout(loadTimer);
          if (playbackTimer !== null) clearTimeout(playbackTimer);

          if (result.status === 'completed') {
            console.log(
              `[DailyLex Ads] Ad completed successfully for placement: ${placement}`
            );
          } else {
            console.warn(
              `[DailyLex Ads] Ad error for placement: ${placement} - ${
                reason || result.message
              }`
            );
          }
          resolve(result);
        };

        // 15s connection / load timeout guard
        loadTimer = setTimeout(() => {
          if (!deps.hasActiveAdPresentation(baselineCount)) {
            settle(
              {
                status: 'failed',
                message: getPlacementMessage(placement, 'failed'),
              },
              'Ad preload timed out after 15s'
            );
          }
        }, loadTimeoutMs);

        playbackTimer = setTimeout(() => {
          settle(
            {
              status: 'failed',
              message: getPlacementMessage(placement, 'failed'),
            },
            'Ad playback safety limit reached'
          );
        }, playbackSafetyTimeoutMs);

        try {
          const timeoutSeconds = Math.max(1, Math.ceil(loadTimeoutMs / 1000));
          Promise.resolve(showFn({ timeout: timeoutSeconds }))
            .then((rawResult) => {
              const outcome = classifyMonetagSdkResolution(rawResult);
              if (outcome === 'completed') {
                settle({ status: 'completed' });
              } else {
                settle(
                  {
                    status: 'skipped',
                    message: getPlacementMessage(placement, 'skipped'),
                  },
                  'User closed ad early (non_valued outcome)'
                );
              }
            })
            .catch((err: unknown) => {
              const kind = classifyMonetagSdkError(err);
              const errMsg =
                err instanceof Error ? err.message : String(err || 'Unknown error');
              settle(
                {
                  status: kind,
                  message: getPlacementMessage(placement, kind),
                },
                errMsg
              );
            });
        } catch (err) {
          const kind = classifyMonetagSdkError(err);
          const errMsg =
            err instanceof Error ? err.message : String(err || 'Invocation error');
          settle(
            {
              status: kind,
              message: getPlacementMessage(placement, kind),
            },
            errMsg
          );
        }
      });
    };

    activeAdPromise = run().finally(() => {
      activeAdPromise = null;
    });

    return activeAdPromise;
  };
}

export const showRewardedAd = createRewardedAdController({
  getShowFn: getDefaultShowFn,
  ensureSdkLoaded: ensureMonetagSdkLoaded,
  hasActiveAdPresentation: hasDefaultActiveAdPresentation,
  getOverlayBaselineCount: getDefaultOverlayBaselineCount,
  loadTimeoutMs: ADS_CONFIG.loadTimeoutMs,
  playbackSafetyTimeoutMs: ADS_CONFIG.playbackSafetyTimeoutMs,
});
