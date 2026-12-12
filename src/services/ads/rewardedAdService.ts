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
    skipped: 'Ad closed early — watch the full ad for 2x coins, or claim 1x.',
    failed: 'Ad unavailable right now. Try again or claim 1x coins.',
  },
  practice_free_hint: {
    skipped: 'Ad closed early — watch the full ad for a free hint, or use coins.',
    failed: 'Ad unavailable right now. Try again or use 75 coins.',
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
 * Monetag's Rewarded Interstitial may resolve void (completed) or resolve an object
 * carrying `reward_event_type` (`'valued'` vs `'non_valued'`) and/or `done`.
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

function isMonetagFnReady(): boolean {
  if (typeof window === 'undefined') return false;
  const candidate = (window as unknown as Record<string, unknown>)[
    ADS_CONFIG.monetagSdkGlobalFn
  ];
  return typeof candidate === 'function';
}

/**
 * Injects the Monetag TMA SDK script once at app startup.
 * Safe to call repeatedly; idempotent across re-renders and StrictMode.
 */
export function ensureMonetagSdkLoaded(): Promise<boolean> {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return Promise.resolve(false);
  }
  if (isMonetagFnReady()) {
    sdkLoadState = 'loaded';
    return Promise.resolve(true);
  }
  if (sdkLoadState === 'error') {
    return Promise.resolve(false);
  }
  if (sdkLoadPromise) {
    return sdkLoadPromise;
  }

  const existing = document.getElementById(
    ADS_CONFIG.sdkScriptElementId
  ) as HTMLScriptElement | null;

  if (existing) {
    if (existing.dataset.monetagStatus === 'loaded' || isMonetagFnReady()) {
      sdkLoadState = 'loaded';
      return Promise.resolve(true);
    }
    if (existing.dataset.monetagStatus === 'error') {
      sdkLoadState = 'error';
      return Promise.resolve(false);
    }
  }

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
      resolve(ok);
    };

    const onLoad = () => finish(true);
    const onError = () => finish(false);

    scriptEl.addEventListener('load', onLoad, { once: true });
    scriptEl.addEventListener('error', onError, { once: true });
  });

  return sdkLoadPromise;
}

export interface RewardedAdControllerDeps {
  getShowFn: () => MonetagShowFn | null;
  ensureSdkLoaded: () => Promise<boolean>;
  hasActiveAdPresentation: (baselineCount: number) => boolean;
  getOverlayBaselineCount: () => number;
  getDevSimulatedOutcome?: () => RewardedAdOutcomeStatus | null;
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

/**
 * Strictly DEV-only optional simulation query hook (`?dev_ad=complete|skip|fail`).
 * Vite compiles `import.meta.env.DEV` to `false` in production builds so this is never shipped.
 */
function getDevOnlySimulatedOutcome(): RewardedAdOutcomeStatus | null {
  if (typeof import.meta.env === 'undefined' || !import.meta.env.DEV) {
    return null;
  }
  if (typeof window === 'undefined') return null;
  try {
    const param = new URLSearchParams(window.location.search).get('dev_ad');
    if (param === 'complete') return 'completed';
    if (param === 'skip') return 'skipped';
    if (param === 'fail') return 'failed';
  } catch {
    return null;
  }
  return null;
}

export function createRewardedAdController(deps: RewardedAdControllerDeps) {
  let activeAdPromise: Promise<RewardedAdResult> | null = null;

  return async function showRewardedAd(
    placement: RewardedAdPlacement,
    options?: ShowRewardedAdOptions
  ): Promise<RewardedAdResult> {
    if (activeAdPromise) {
      return {
        status: 'failed',
        message: 'An ad is already loading. Please wait.',
      };
    }

    const run = async (): Promise<RewardedAdResult> => {
      const devSim = deps.getDevSimulatedOutcome?.() ?? null;
      if (devSim) {
        if (devSim === 'completed') return { status: 'completed' };
        return {
          status: devSim,
          message: getPlacementMessage(placement, devSim),
        };
      }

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
          return {
            status: 'failed',
            message: getPlacementMessage(placement, 'failed'),
          };
        }
        showFn = deps.getShowFn();
      }

      if (!showFn) {
        return {
          status: 'failed',
          message: getPlacementMessage(placement, 'failed'),
        };
      }

      const baselineCount = deps.getOverlayBaselineCount();

      return new Promise<RewardedAdResult>((resolve) => {
        let settled = false;
        let loadTimer: ReturnType<typeof setTimeout> | null = null;
        let playbackTimer: ReturnType<typeof setTimeout> | null = null;

        const settle = (result: RewardedAdResult) => {
          if (settled) return;
          settled = true;
          if (loadTimer !== null) clearTimeout(loadTimer);
          if (playbackTimer !== null) clearTimeout(playbackTimer);
          resolve(result);
        };

        // Ensure player is never stuck loading forever if SDK hangs without opening an ad.
        // If an ad overlay / visibility switch IS detected, allow playback up to safety cap.
        loadTimer = setTimeout(() => {
          if (!deps.hasActiveAdPresentation(baselineCount)) {
            settle({
              status: 'failed',
              message: getPlacementMessage(placement, 'failed'),
            });
          }
        }, loadTimeoutMs);

        playbackTimer = setTimeout(() => {
          settle({
            status: 'failed',
            message: getPlacementMessage(placement, 'failed'),
          });
        }, playbackSafetyTimeoutMs);

        try {
          const timeoutSeconds = Math.max(1, Math.ceil(loadTimeoutMs / 1000));
          Promise.resolve(showFn({ timeout: timeoutSeconds }))
            .then((rawResult) => {
              const outcome = classifyMonetagSdkResolution(rawResult);
              if (outcome === 'completed') {
                settle({ status: 'completed' });
              } else {
                settle({
                  status: 'skipped',
                  message: getPlacementMessage(placement, 'skipped'),
                });
              }
            })
            .catch((err: unknown) => {
              const kind = classifyMonetagSdkError(err);
              settle({
                status: kind,
                message: getPlacementMessage(placement, kind),
              });
            });
        } catch (err) {
          const kind = classifyMonetagSdkError(err);
          settle({
            status: kind,
            message: getPlacementMessage(placement, kind),
          });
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
  getDevSimulatedOutcome: getDevOnlySimulatedOutcome,
  loadTimeoutMs: ADS_CONFIG.loadTimeoutMs,
  playbackSafetyTimeoutMs: ADS_CONFIG.playbackSafetyTimeoutMs,
});
