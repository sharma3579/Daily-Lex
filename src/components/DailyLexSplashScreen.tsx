import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';

interface DailyLexSplashScreenProps {
  isDataReady: boolean;
  hasError?: boolean;
  onRetry: () => void;
  onComplete: () => void;
  minDurationMs?: number;
  timeoutMs?: number;
}

export const SPLASH_MIN_DURATION_MS = 2500;
export const SPLASH_TIMEOUT_MS = 10000;
export const SPLASH_FADE_OUT_MS = 300;

export interface SplashProgressSnapshot {
  progress: number;
  shouldComplete: boolean;
  shouldShowError: boolean;
}

export function computeSplashProgress(params: {
  elapsedMs: number;
  minDurationMs: number;
  timeoutMs: number;
  isDataReady: boolean;
  hasError: boolean;
}): SplashProgressSnapshot {
  const { elapsedMs, minDurationMs, timeoutMs, isDataReady, hasError } = params;
  const safeElapsed = Math.max(0, elapsedMs);
  const safeMin = Math.max(1, minDurationMs);
  const safeTimeout = Math.max(safeMin, timeoutMs);

  if ((hasError || safeElapsed >= safeTimeout) && !isDataReady) {
    return {
      progress: Math.min(95, (safeElapsed / safeMin) * 90),
      shouldComplete: false,
      shouldShowError: true,
    };
  }

  if (safeElapsed < safeMin) {
    return {
      progress: Math.min(90, (safeElapsed / safeMin) * 90),
      shouldComplete: false,
      shouldShowError: false,
    };
  }

  if (isDataReady) {
    return {
      progress: 100,
      shouldComplete: true,
      shouldShowError: false,
    };
  }

  const extraElapsed = safeElapsed - safeMin;
  const extraWindow = Math.max(1000, safeTimeout - safeMin);
  const crawlProgress = Math.min(5, (extraElapsed / extraWindow) * 5);

  return {
    progress: 90 + crawlProgress,
    shouldComplete: false,
    shouldShowError: false,
  };
}

export function DailyLexSplashScreen({
  isDataReady,
  hasError = false,
  onRetry,
  onComplete,
  minDurationMs = SPLASH_MIN_DURATION_MS,
  timeoutMs = SPLASH_TIMEOUT_MS,
}: DailyLexSplashScreenProps) {
  const [progress, setProgress] = useState(0);
  const [isTimedOut, setIsTimedOut] = useState(false);
  const [isFadingOut, setIsFadingOut] = useState(false);
  const [retryAttempt, setRetryAttempt] = useState(0);

  const startTimeRef = useRef<number>(Date.now());
  const isDataReadyRef = useRef(isDataReady);
  const hasErrorRef = useRef(hasError);
  const onCompleteRef = useRef(onComplete);
  const completedTriggeredRef = useRef(false);

  isDataReadyRef.current = isDataReady;
  hasErrorRef.current = hasError;
  onCompleteRef.current = onComplete;

  // Main animation ticker: smoothly drives progress, checks minimum time, and restarts on retry
  useEffect(() => {
    let animId: number;
    let fadeTimeoutId: ReturnType<typeof setTimeout> | undefined;
    let active = true;

    const tick = () => {
      if (!active) return;
      const elapsedMs = Date.now() - startTimeRef.current;
      const snapshot = computeSplashProgress({
        elapsedMs,
        minDurationMs,
        timeoutMs,
        isDataReady: isDataReadyRef.current,
        hasError: hasErrorRef.current,
      });

      if (snapshot.shouldShowError) {
        setIsTimedOut(true);
        return;
      }

      setProgress(snapshot.progress);

      if (snapshot.shouldComplete) {
        if (!completedTriggeredRef.current) {
          completedTriggeredRef.current = true;
          setIsFadingOut(true);
          fadeTimeoutId = setTimeout(() => {
            onCompleteRef.current();
          }, SPLASH_FADE_OUT_MS);
        }
        return;
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);

    return () => {
      active = false;
      cancelAnimationFrame(animId);
      if (fadeTimeoutId) clearTimeout(fadeTimeoutId);
    };
  }, [minDurationMs, timeoutMs, retryAttempt]);

  const handleRetry = () => {
    startTimeRef.current = Date.now();
    completedTriggeredRef.current = false;
    hasErrorRef.current = false;
    setIsTimedOut(false);
    setIsFadingOut(false);
    setProgress(0);
    setRetryAttempt((prev) => prev + 1);
    onRetry();
  };

  const showErrorState = (isTimedOut || hasError) && !isDataReady;

  return (
    <div
      data-testid="dailylex-splash-screen"
      className={`fixed inset-0 z-[999] min-h-[var(--tg-viewport-stable-height,100dvh)] w-full bg-[#0B1326] bg-lex-grid text-[#EEF0FF] font-home-body antialiased flex flex-col items-center justify-between overflow-hidden px-6 pt-12 pb-10 select-none transition-opacity duration-300 ease-out ${
        isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Soft ambient radial glow behind center */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] h-[300px] rounded-full bg-[#10B981]/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[44%] left-[58%] -translate-x-1/2 -translate-y-1/2 w-[180px] h-[180px] rounded-full bg-[#F59E0B]/10 blur-3xl"
      />

      {/* Top spacer for calm vertical balance */}
      <div aria-hidden="true" className="h-6" />

      {/* Center Stack: Logo + Flipping LOADS Tiles + Progress Bar & Muted Copy */}
      <section
        aria-label="Loading DailyLex"
        className="relative z-10 w-full max-w-[390px] flex flex-col items-center"
      >
        {/* DailyLex Logo: 2x2 Rounded Square Tile Grid (D in green, L in amber) + Bold Wordmark */}
        <div className="flex items-center gap-3.5 mb-10">
          <div className="w-12 h-12 rounded-[16px] bg-[#131B2E]/95 border border-[#283044] p-1.5 grid grid-cols-2 gap-1 shadow-lg">
            <div className="rounded-[6px] bg-[#10B981] border border-[#4EDEA3]/50 flex items-center justify-center font-home-headline font-extrabold text-[11px] leading-none text-[#002113]">
              D
            </div>
            <div className="rounded-[6px] bg-[#2D3449] border border-[#6F778E]/30" />
            <div className="rounded-[6px] bg-[#2D3449] border border-[#6F778E]/30" />
            <div className="rounded-[6px] bg-[#F59E0B] border border-[#FFB95F]/50 flex items-center justify-center font-home-headline font-extrabold text-[11px] leading-none text-[#2A1700]">
              L
            </div>
          </div>
          <span className="font-home-headline font-extrabold text-[28px] leading-[34px] tracking-[-0.5px] text-[#EEF0FF]">
            DailyLex
          </span>
        </div>

        {/* Five Large Square Letter Tiles: L O A D S (flipping sequentially from slate to green/amber/slate) */}
        <div
          role="img"
          aria-label="L O A D S tiles flipping"
          className="w-full grid grid-cols-5 gap-2.5 px-1 mb-9"
        >
          {/* L: Emerald Green wave */}
          <div
            className="aspect-square rounded-[12px] bg-[#10B981] border border-[#4EDEA3]/60 tile-bevel animate-tile-wave-green flex items-center justify-center font-home-headline font-extrabold text-[26px] text-[#002113]"
            style={{ animationDelay: '0s' }}
          >
            L
          </div>

          {/* O: Amber wave */}
          <div
            className="aspect-square rounded-[12px] bg-[#F59E0B] border border-[#FFB95F]/60 tile-bevel animate-tile-wave-amber flex items-center justify-center font-home-headline font-extrabold text-[26px] text-[#2A1700]"
            style={{ animationDelay: '0.2s' }}
          >
            O
          </div>

          {/* A: Emerald Green wave */}
          <div
            className="aspect-square rounded-[12px] bg-[#10B981] border border-[#4EDEA3]/60 tile-bevel animate-tile-wave-green flex items-center justify-center font-home-headline font-extrabold text-[26px] text-[#002113]"
            style={{ animationDelay: '0.4s' }}
          >
            A
          </div>

          {/* D: Dark Slate wave */}
          <div
            className="aspect-square rounded-[12px] bg-[#2D3449] border border-[#6F778E]/40 tile-bevel animate-tile-wave-slate flex items-center justify-center font-home-headline font-extrabold text-[26px] text-[#EEF0FF]"
            style={{ animationDelay: '0.6s' }}
          >
            D
          </div>

          {/* S: Dark Slate wave */}
          <div
            className="aspect-square rounded-[12px] bg-[#222A3D] border border-[#283044] tile-bevel animate-tile-wave-slate flex items-center justify-center font-home-headline font-extrabold text-[26px] text-[#A3ABC4]"
            style={{ animationDelay: '0.8s' }}
          >
            S
          </div>
        </div>

        {/* Progress Bar & Status OR Friendly Error Retry */}
        {!showErrorState ? (
          <div className="w-56 flex flex-col items-center gap-3.5">
            <div
              role="progressbar"
              aria-valuenow={Math.round(progress)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Loading progress"
              className="relative w-full h-1.5 rounded-full bg-[#222A3D] border border-[#283044]/60 overflow-hidden"
            >
              <div
                className="relative h-full rounded-full bg-gradient-to-r from-[#10B981] to-[#4EDEA3] shadow-[0_0_12px_rgba(78,222,163,0.65)] overflow-hidden transition-[width] duration-150 ease-out"
                style={{ width: `${Math.max(4, Math.min(100, progress))}%` }}
              >
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/35 to-transparent animate-progress-shimmer"
                />
              </div>
            </div>
            <p className="font-home-body text-[12px] leading-[16px] text-[#A3ABC4] text-center">
              Getting today’s puzzle ready
            </p>
          </div>
        ) : (
          <div className="w-full max-w-[280px] flex flex-col items-center gap-3 p-4 rounded-[16px] bg-[#171F33]/90 border border-[#283044] shadow-lg animate-card-in">
            <p className="font-home-body text-[13px] leading-[18px] text-[#EEF0FF] text-center">
              Could not load game. Please check your connection.
            </p>
            <button
              type="button"
              data-testid="splash-retry-btn"
              onClick={handleRetry}
              className="px-5 py-2 min-h-[44px] rounded-[12px] bg-[#10B981] hover:bg-[#4EDEA3] text-[#002113] font-home-headline text-[13px] font-bold cursor-pointer active:scale-[0.98] transition-all flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Try again</span>
            </button>
          </div>
        )}
      </section>

      {/* Bottom Tagline */}
      <footer className="relative z-10 pb-2">
        <p className="font-home-body text-[12px] leading-[16px] text-[#A3ABC4] text-center">
          One word. One day.
        </p>
      </footer>
    </div>
  );
}
