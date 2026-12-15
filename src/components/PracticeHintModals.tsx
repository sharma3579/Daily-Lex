import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Lightbulb, Loader2, RotateCw, X } from 'lucide-react';
import { HINT_COST, PRACTICE_MAX_HINTS } from '../game/lexEngine';
import {
  PRACTICE_HINT_MODAL_TIMING,
  getPracticeHintSummary,
} from '../game/practiceHintConfig';
import { ADS_CONFIG } from '../config/ads';
import { showRewardedAd } from '../services/ads/rewardedAdService';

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
  isPreviewMode?: boolean;
  onPreviewBlocked?: () => void;
  onSpendCoins: () => Promise<boolean> | boolean;
  onGrantAdHint: () => Promise<boolean> | boolean;
  onClose: () => void;
  onInsufficientCoins?: () => void;
}

export function PracticeHintChoiceModal({
  coins,
  hintsUsed,
  cost = HINT_COST,
  maxHints = PRACTICE_MAX_HINTS,
  isTopModal = true,
  isPreviewMode = false,
  onPreviewBlocked,
  onSpendCoins,
  onGrantAdHint,
  onClose,
  onInsufficientCoins,
}: PracticeHintChoiceModalProps) {
  const [isClosing, setIsClosing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingAd, setIsLoadingAd] = useState(false);
  const [adNotice, setAdNotice] = useState<string | null>(null);

  const isClosingRef = useRef(false);
  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);
  const closeTimerRef = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);

  const isBusy = isSubmitting || isLoadingAd || isClosing;

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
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
    if (isClosingRef.current || isBusy || inFlightRef.current) {
      return;
    }
    setAdNotice(null);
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
      if (!mountedRef.current) return;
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
      if (!mountedRef.current) return;
      inFlightRef.current = false;
      setIsSubmitting(false);
    }
  }, [summary.canAfford, isBusy, onSpendCoins, onInsufficientCoins]);

  const handleWatchAdClick = useCallback(async () => {
    if (isPreviewMode) {
      onPreviewBlocked?.();
      onCloseRef.current();
      return;
    }
    if (isClosingRef.current || isBusy || inFlightRef.current) {
      return;
    }
    inFlightRef.current = true;
    setAdNotice(null);
    setIsLoadingAd(true);
    try {
      const result = await showRewardedAd(ADS_CONFIG.placements.practiceFreeHint);
      if (!mountedRef.current) return;

      if (result.status === 'completed') {
        const revealed = await onGrantAdHint();
        if (!mountedRef.current) return;
        setIsLoadingAd(false);
        if (revealed) {
          isClosingRef.current = true;
          setIsClosing(true);
          closeTimerRef.current = window.setTimeout(() => {
            closeTimerRef.current = null;
            onCloseRef.current();
          }, PRACTICE_HINT_MODAL_TIMING.closeFadeMs);
        } else {
          inFlightRef.current = false;
        }
      } else {
        inFlightRef.current = false;
        setIsLoadingAd(false);
        setAdNotice(result.message);
      }
    } catch {
      if (!mountedRef.current) return;
      inFlightRef.current = false;
      setIsLoadingAd(false);
      setAdNotice('Ad unavailable right now. Try again or use 75 coins.');
    }
  }, [isPreviewMode, onPreviewBlocked, isBusy, onGrantAdHint]);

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
          disabled={isBusy}
          onClick={() => beginClose()}
          aria-label="Close Hint Confirm"
          className="absolute top-3 right-3 z-20 inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#222A3D]/80 text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#2D3449] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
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

        {adNotice && (
          <div
            role="status"
            data-testid="practice-hint-ad-notice"
            className="flex flex-col gap-2.5 p-3.5 rounded-[14px] bg-[#F87171]/10 border border-[#F87171]/35 text-[#FFB4AB]"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#FFB4AB]" aria-hidden="true" />
              <p className="font-home-body text-[12px] leading-[17px] font-medium text-pretty">
                {adNotice}
              </p>
            </div>
            <button
              type="button"
              data-testid="practice-hint-retry-ad-btn"
              disabled={isBusy}
              onClick={() => void handleWatchAdClick()}
              className="self-end inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-[10px] bg-[#222A3D] hover:bg-[#2D3449] active:scale-95 text-[#FFB95F] border border-[#FFB95F]/30 font-home-body text-[12px] font-bold cursor-pointer transition-transform duration-150 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
            >
              <RotateCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Retry Ad</span>
            </button>
          </div>
        )}

        {/* Actions: Primary (Use 75 coins) + Secondary (Watch ad free) + Cancel text */}
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              data-testid="practice-hint-coins"
              disabled={isBusy}
              onClick={() => void handleUseCoinsClick()}
              className={
                summary.canAfford
                  ? 'w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 rounded-[16px] bg-[#10B981] text-[#002113] font-home-display text-[16px] leading-[22px] font-bold shadow-lg shadow-[#10B981]/25 border border-[#4EDEA3]/40 hover:bg-[#4EDEA3] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]'
                  : 'w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 rounded-[16px] bg-[#2D3449]/70 text-[#6F778E] font-home-display text-[16px] leading-[22px] font-bold border border-[#283044] hover:bg-[#2D3449] active:scale-95 cursor-pointer transition-transform duration-150 disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]'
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
            disabled={isBusy}
            onClick={() => void handleWatchAdClick()}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-[16px] bg-[#222A3D]/80 text-[#EEF0FF] font-home-body text-[15px] leading-[20px] font-semibold border border-[#283044] hover:bg-[#2D3449] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
          >
            {isLoadingAd ? (
              <>
                <Loader2 className="w-[18px] h-[18px] text-[#FFB95F] animate-spin shrink-0" aria-hidden="true" />
                <span>Loading ad...</span>
              </>
            ) : (
              <>
                <PlayCircleFilledIcon className="w-[18px] h-[18px] text-[#FFB95F] shrink-0" />
                <span>Watch ad (free)</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="practice-hint-cancel-btn"
            disabled={isBusy}
            onClick={() => beginClose()}
            className="w-full inline-flex items-center justify-center min-h-[44px] font-home-body text-[13px] leading-[18px] font-semibold text-[#A3ABC4] hover:text-[#EEF0FF] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] rounded-[12px]"
          >
            <span>Cancel</span>
          </button>
        </div>
      </section>
    </div>
  );
}
