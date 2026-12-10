import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Lightbulb, X } from 'lucide-react';
import { HINT_COST, PRACTICE_MAX_HINTS } from '../game/lexEngine';
import {
  PRACTICE_HINT_MODAL_TIMING,
  getPracticeHintSummary,
} from '../game/practiceHintConfig';
import { REWARDED_AD_CONFIG } from '../services/ads/rewardedAdService';

function PlayCircleFilledIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="currentColor" />
      <path d="M10 8.5L16 12L10 15.5V8.5Z" fill="#222A3D" />
    </svg>
  );
}

interface PracticeHintChoiceModalProps {
  coins: number;
  hintsUsed: number;
  cost?: number;
  maxHints?: number;
  isTopModal?: boolean;
  onSpendCoins: () => Promise<boolean> | boolean;
  onWatchAd: () => void;
  onClose: () => void;
  onInsufficientCoins?: () => void;
}

export function PracticeHintChoiceModal({
  coins,
  hintsUsed,
  cost = HINT_COST,
  maxHints = PRACTICE_MAX_HINTS,
  isTopModal = true,
  onSpendCoins,
  onWatchAd,
  onClose,
  onInsufficientCoins,
}: PracticeHintChoiceModalProps) {
  const [isClosing, setIsClosing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isClosingRef = useRef(false);
  const inFlightRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const summary = getPracticeHintSummary(coins, hintsUsed, cost, maxHints);

  const beginClose = useCallback((afterClose?: () => void) => {
    if (isClosingRef.current || inFlightRef.current) return;
    isClosingRef.current = true;
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onCloseRef.current();
      afterClose?.();
    }, PRACTICE_HINT_MODAL_TIMING.closeFadeMs);
  }, []);

  useEffect(() => {
    if (!isTopModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        beginClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [beginClose, isTopModal]);

  const handleUseCoinsClick = useCallback(async () => {
    if (isClosingRef.current || isSubmitting || inFlightRef.current) {
      return;
    }
    if (!summary.canAfford) {
      if (onInsufficientCoins) {
        onInsufficientCoins();
      }
      return;
    }
    inFlightRef.current = true;
    setIsSubmitting(true);
    try {
      const ok = await onSpendCoins();
      if (ok) {
        isClosingRef.current = true;
        setIsClosing(true);
        closeTimerRef.current = window.setTimeout(() => {
          closeTimerRef.current = null;
          onCloseRef.current();
        }, PRACTICE_HINT_MODAL_TIMING.closeFadeMs);
      } else {
        inFlightRef.current = false;
        setIsSubmitting(false);
      }
    } catch {
      inFlightRef.current = false;
      setIsSubmitting(false);
    }
  }, [summary.canAfford, isSubmitting, onSpendCoins, onInsufficientCoins]);

  const handleWatchAdClick = useCallback(() => {
    if (isClosingRef.current || isSubmitting || inFlightRef.current) {
      return;
    }
    inFlightRef.current = true;
    isClosingRef.current = true;
    setIsSubmitting(true);
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onWatchAd();
    }, PRACTICE_HINT_MODAL_TIMING.closeFadeMs);
  }, [isSubmitting, onWatchAd]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="hint-practice-title"
      data-testid="practice-hint-modal"
      onClick={() => beginClose()}
      className={`fixed inset-0 z-[56] flex items-center justify-center p-3 sm:p-4 bg-[#060E20]/70 backdrop-blur-md ${
        isClosing ? 'animate-backdrop-out pointer-events-none' : ''
      }`}
    >
      <section
        onClick={(e) => e.stopPropagation()}
        className={`relative z-10 w-full max-w-[398px] rounded-[24px] bg-[#171F33]/95 backdrop-blur-md border border-[#283044] shadow-2xl shadow-black/60 p-5 sm:p-6 flex flex-col gap-4 sm:gap-5 ${
          isClosing ? 'animate-modal-out' : 'animate-modal-in'
        }`}
      >
        {/* Close Button */}
        <button
          type="button"
          data-testid="practice-hint-close-btn"
          disabled={isSubmitting || isClosing}
          onClick={() => beginClose()}
          aria-label="Close Hint Confirm"
          className="absolute top-3 right-3 z-20 inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#222A3D]/80 text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#2D3449] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        {/* Header */}
        <div className="flex flex-col items-center text-center gap-2 pt-2">
          <div className="flex items-center justify-center w-14 h-14 rounded-[20px] bg-[#F59E0B]/15 border border-[#FFB95F]/40">
            <Lightbulb className="w-7 h-7 text-[#FFB95F] fill-[#FFB95F]" aria-hidden="true" />
          </div>
          <h1
            id="hint-practice-title"
            className="font-home-display text-[24px] leading-[30px] tracking-[-0.25px] font-bold text-[#EEF0FF] text-balance mt-1"
          >
            Use a hint?
          </h1>
          <p className="font-home-body text-[14px] leading-[20px] font-medium text-[#A3ABC4] text-pretty">
            Reveal one random letter in this Practice puzzle.
          </p>
        </div>

        {/* Hints left this set */}
        <div className="flex items-center justify-between px-4 py-3 rounded-[20px] bg-[#131B2E]/90 border border-[#283044]">
          <span className="font-home-body text-[13px] leading-[18px] tracking-[0.2px] font-semibold text-[#A3ABC4]">
            Hints left this set
          </span>
          <span
            data-testid="practice-hints-left"
            className="font-home-mono text-[14px] leading-[18px] font-bold text-[#4EDEA3] tabular-nums"
          >
            {summary.hintsLeftLabel}
          </span>
        </div>

        {/* Actions: Primary (Use 75 coins) + Secondary (Watch ad free) + Cancel text */}
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              data-testid="practice-hint-coins"
              disabled={isSubmitting || isClosing}
              onClick={() => void handleUseCoinsClick()}
              className={
                summary.canAfford
                  ? 'w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 rounded-[16px] bg-[#10B981] text-[#002113] font-home-display text-[16px] leading-[22px] font-bold shadow-lg shadow-[#10B981]/25 border border-[#4EDEA3]/40 hover:bg-[#4EDEA3] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]'
                  : 'w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 rounded-[16px] bg-[#2D3449]/70 text-[#6F778E] font-home-display text-[16px] leading-[22px] font-bold border border-[#283044] hover:bg-[#2D3449] active:scale-95 cursor-pointer transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]'
              }
            >
              <span>
                {isSubmitting ? 'Applying hint...' : `Use ${summary.cost} coins`}
              </span>
            </button>

            {!summary.canAfford && (
              <p
                data-testid="practice-hint-insufficient-msg"
                className="text-center font-home-body text-[12px] leading-[16px] font-semibold text-[#FFB4AB]"
              >
                Not enough coins
              </p>
            )}
          </div>

          <button
            type="button"
            data-testid="practice-hint-ad"
            disabled={isSubmitting || isClosing}
            onClick={handleWatchAdClick}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-[16px] bg-[#222A3D]/80 text-[#EEF0FF] font-home-body text-[15px] leading-[20px] font-semibold border border-[#283044] hover:bg-[#2D3449] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
          >
            <PlayCircleFilledIcon className="w-[18px] h-[18px] text-[#FFB95F] shrink-0" />
            <span>Watch ad (free)</span>
          </button>

          <button
            type="button"
            data-testid="practice-hint-cancel-btn"
            disabled={isSubmitting || isClosing}
            onClick={() => beginClose()}
            className="w-full inline-flex items-center justify-center min-h-[44px] font-home-body text-[13px] leading-[18px] font-semibold text-[#A3ABC4] hover:text-[#EEF0FF] cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] rounded-[12px]"
          >
            <span>Cancel</span>
          </button>
        </div>
      </section>
    </div>
  );
}

interface PracticeAdModalProps {
  durationSeconds?: number;
  onComplete: () => void;
  onCancel: () => void;
}

/**
 * Isolated 3-second placeholder rewarded-ad countdown overlay.
 * Swap this overlay or wire `REWARDED_AD_CONFIG` when integrating a live ad network.
 */
export function PracticeAdModal({
  durationSeconds = REWARDED_AD_CONFIG.placeholderDurationSeconds,
  onComplete,
  onCancel,
}: PracticeAdModalProps) {
  const [secondsLeft, setSecondsLeft] = useState(durationSeconds);
  const completedOnceRef = useRef(false);
  const cancelledRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  const onCancelRef = useRef(onCancel);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    onCancelRef.current = onCancel;
  }, [onCancel]);

  useEffect(() => {
    if (cancelledRef.current || completedOnceRef.current) return;
    if (secondsLeft <= 0) {
      completedOnceRef.current = true;
      onCompleteRef.current();
      return;
    }
    const timer = window.setTimeout(() => {
      setSecondsLeft((prev) => prev - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft]);

  const handleSafeCancel = useCallback(() => {
    if (completedOnceRef.current || cancelledRef.current) return;
    cancelledRef.current = true;
    onCancelRef.current();
  }, []);

  const elapsed = Math.max(0, durationSeconds - secondsLeft);
  const progressPct = Math.min(100, Math.round((elapsed / durationSeconds) * 100));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="practice-ad-title"
      data-testid="practice-ad-modal"
      className="fixed inset-0 z-[58] flex items-center justify-center p-4 bg-[#060E20]/90 backdrop-blur-md"
    >
      <div className="w-full max-w-[360px] rounded-[24px] bg-[#131B2E] border border-[#283044] p-5 shadow-2xl shadow-black/70 text-[#EEF0FF]">
        <div className="flex items-center justify-between gap-2">
          <span className="font-home-mono text-[11px] font-semibold uppercase tracking-wider text-[#A3ABC4]">
            Sponsored Preview
          </span>
          <span
            data-testid="practice-ad-countdown"
            className="px-2.5 py-1 rounded-full bg-[#222A3D] border border-[#283044] font-home-mono text-[12px] font-bold text-[#4EDEA3] tabular-nums"
          >
            {secondsLeft}s
          </span>
        </div>

        <div className="mt-4 p-5 rounded-[18px] bg-[#171F33] border border-[#283044] flex flex-col items-center text-center gap-2.5">
          <div className="grid grid-cols-2 gap-1 p-1.5 rounded-[12px] bg-[#222A3D] border border-[#283044]">
            <span className="w-3.5 h-3.5 rounded-[4px] bg-[#10B981]" />
            <span className="w-3.5 h-3.5 rounded-[4px] bg-[#F59E0B]" />
            <span className="w-3.5 h-3.5 rounded-[4px] bg-[#2D3449]" />
            <span className="w-3.5 h-3.5 rounded-[4px] bg-[#4EDEA3]" />
          </div>
          <h2
            id="practice-ad-title"
            className="font-home-display text-[17px] font-bold text-[#EEF0FF]"
          >
            DailyLex Ad Placeholder
          </h2>
          <p className="font-home-body text-[13px] leading-[18px] text-[#A3ABC4]">
            Your free Practice Mode hint will unlock automatically in{' '}
            <span className="font-home-mono font-bold text-[#4EDEA3] tabular-nums">
              {secondsLeft}s
            </span>
            .
          </p>
        </div>

        <div className="mt-4 w-full h-2 rounded-full bg-[#222A3D] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#10B981] transition-[width] duration-700 ease-out"
            style={{ width: `${Math.max(10, progressPct)}%` }}
          />
        </div>

        <button
          type="button"
          data-testid="practice-ad-cancel"
          onClick={handleSafeCancel}
          className="mt-4 w-full min-h-[44px] rounded-[14px] bg-[#222A3D] hover:bg-[#2D3449] border border-[#283044] text-[#A3ABC4] hover:text-[#EEF0FF] font-home-body text-[13px] font-semibold cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
        >
          Cancel (No Hint)
        </button>
      </div>
    </div>
  );
}
