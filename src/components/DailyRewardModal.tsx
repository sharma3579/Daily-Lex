import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, RotateCw, X } from 'lucide-react';
import { DailyRewardDay } from '../game/dailyRewardConfig';
import { CoinIcon } from './CoinIcon';
import { ADS_CONFIG } from '../config/ads';
import { showRewardedAd } from '../services/ads/rewardedAdService';

interface DailyRewardModalProps {
  activeDay?: DailyRewardDay;
  completedDays?: readonly DailyRewardDay[];
  dayCoins: number;
  doubleCoins: number;
  isPreviewMode?: boolean;
  onPreviewBlocked?: () => void;
  onClaim: (options: {
    day: DailyRewardDay;
    coinsAwarded: number;
    doubled: boolean;
  }) => Promise<{ claimed: boolean; coinsAwarded: number }> | { claimed: boolean; coinsAwarded: number };
  onCompleteClose: () => void;
  onDismiss: () => void;
}

function AmberRedeemIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M20 6h-2.18c.11-.31.18-.65.18-1 0-1.66-1.34-3-3-3-1.05 0-1.96.54-2.5 1.35l-.5.67-.5-.68C10.96 2.54 10.05 2 9 2 7.34 2 6 3.34 6 5c0 .35.07.69.18 1H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2Zm-5-2c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1ZM9 4c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1Zm11 15H4v-2h16v2Zm0-5H4V8h5.08L7 10.83 8.62 12 11 8.76l1-1.36 1 1.36L15.38 12 17 10.83 14.92 8H20v6Z"
        fill="currentColor"
      />
    </svg>
  );
}

function AmberPlayCircleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="currentColor" />
      <path d="M10 8.5v7l6-3.5-6-3.5Z" fill="#131B2E" />
    </svg>
  );
}

export function DailyRewardModal({
  activeDay = 1,
  dayCoins,
  doubleCoins,
  isPreviewMode = false,
  onPreviewBlocked,
  onClaim,
  onCompleteClose,
  onDismiss,
}: DailyRewardModalProps) {
  const [isLoadingAd, setIsLoadingAd] = useState(false);
  const [adNotice, setAdNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [justClaimed, setJustClaimed] = useState(false);
  const [creditedCoins, setCreditedCoins] = useState<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const adInFlightRef = useRef(false);

  const isBusy = isSubmitting || justClaimed || isLoadingAd;
  const displayedCoins = creditedCoins !== null ? creditedCoins : dayCoins;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBusy) {
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isBusy, onDismiss]);

  const executeClaim = useCallback(
    async (doubled: boolean) => {
      if (isSubmitting || justClaimed || isLoadingAd) return;
      setAdNotice(null);
      setIsSubmitting(true);
      try {
        const coinsAwarded = doubled ? doubleCoins : dayCoins;
        const result = await onClaim({
          day: activeDay,
          coinsAwarded,
          doubled,
        });
        if (!mountedRef.current) return;
        if (!result.claimed) {
          setIsSubmitting(false);
          return;
        }
        setCreditedCoins(result.coinsAwarded);
        setJustClaimed(true);
        closeTimerRef.current = window.setTimeout(() => {
          onCompleteClose();
        }, 1200);
      } catch {
        if (!mountedRef.current) return;
        setIsSubmitting(false);
      }
    },
    [isSubmitting, justClaimed, isLoadingAd, doubleCoins, dayCoins, onClaim, activeDay, onCompleteClose]
  );

  const handleWatchAdToDouble = useCallback(async () => {
    if (isPreviewMode) {
      onPreviewBlocked?.();
      onDismiss();
      return;
    }
    if (isBusy || adInFlightRef.current) return;
    adInFlightRef.current = true;
    setAdNotice(null);
    setIsLoadingAd(true);
    try {
      const result = await showRewardedAd(ADS_CONFIG.placements.dailyRewardDouble);
      if (!mountedRef.current) return;
      setIsLoadingAd(false);
      adInFlightRef.current = false;

      if (result.status === 'completed') {
        setIsSubmitting(true);
        try {
          const claimResult = await onClaim({
            day: activeDay,
            coinsAwarded: doubleCoins,
            doubled: true,
          });
          if (!mountedRef.current) return;
          if (!claimResult.claimed) {
            setIsSubmitting(false);
            return;
          }
          setCreditedCoins(claimResult.coinsAwarded);
          setJustClaimed(true);
          closeTimerRef.current = window.setTimeout(() => {
            onCompleteClose();
          }, 1200);
        } catch {
          if (!mountedRef.current) return;
          setIsSubmitting(false);
        }
      } else {
        setAdNotice(result.message);
      }
    } catch {
      if (!mountedRef.current) return;
      adInFlightRef.current = false;
      setIsLoadingAd(false);
      setAdNotice('Ad unavailable right now. Try again or claim 1x coins.');
    }
  }, [isPreviewMode, onPreviewBlocked, onDismiss, isBusy, onClaim, activeDay, doubleCoins, onCompleteClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-reward-title"
      data-testid="daily-reward-modal"
      onClick={() => {
        if (!isBusy) {
          onDismiss();
        }
      }}
      className="fixed inset-0 z-[56] flex items-center justify-center p-4 bg-[#060E20]/70 backdrop-blur-md"
    >
      <section
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in relative z-10 w-full max-w-[398px] rounded-[24px] bg-[#171F33]/95 backdrop-blur-md border border-[#283044] shadow-2xl shadow-black/60 p-6 flex flex-col gap-5"
      >
        {/* Close Button */}
        <button
          type="button"
          data-testid="daily-reward-close"
          disabled={isBusy}
          onClick={onDismiss}
          aria-label="Close Daily Reward"
          className="absolute top-3 right-3 z-20 inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#222A3D]/80 text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#2D3449] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        {/* Header */}
        <div className="flex flex-col items-center text-center gap-2 pt-2">
          <div className="relative flex items-center justify-center w-16 h-16 rounded-[16px] bg-[#F59E0B]/15 border border-[#FFB95F]/40 shadow-lg shadow-[#F59E0B]/20">
            <AmberRedeemIcon className="w-9 h-9 text-[#FFB95F]" />
          </div>
          <h1
            id="daily-reward-title"
            className="font-home-display text-[24px] leading-[30px] tracking-[-0.25px] font-bold text-[#EEF0FF] text-balance mt-1"
          >
            Daily Reward
          </h1>
          <p className="font-home-body text-[12px] leading-[16px] tracking-[0.1px] font-medium text-[#A3ABC4] text-pretty">
            Claim your daily coin reward — or double it with a quick ad.
          </p>
        </div>

        {/* Today's Coin Amount */}
        <div
          data-testid="daily-reward-bonus-box"
          className="flex flex-col items-center justify-center py-4 px-4 rounded-[14px] bg-[#131B2E]/90 border border-[#283044]"
        >
          <span className="font-home-body text-[12px] leading-[16px] tracking-[0.3px] font-semibold text-[#A3ABC4]">
            {justClaimed ? 'Credited' : "Today's Reward"}
          </span>
          <div className="flex items-center gap-2 mt-1">
            <CoinIcon className="w-7 h-7 shrink-0" />
            <span
              data-testid="daily-reward-amount"
              className="font-home-mono text-[32px] leading-[38px] tracking-[-0.5px] font-extrabold text-[#FFB95F] tabular-nums"
            >
              +{displayedCoins}
            </span>
          </div>
        </div>

        {adNotice && (
          <div
            role="status"
            data-testid="daily-reward-ad-notice"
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
              data-testid="daily-reward-retry-ad-btn"
              disabled={isBusy}
              onClick={() => void handleWatchAdToDouble()}
              className="self-end inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-[10px] bg-[#222A3D] hover:bg-[#2D3449] active:scale-95 text-[#FFB95F] border border-[#FFB95F]/30 font-home-body text-[12px] font-bold cursor-pointer transition-transform duration-150 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
            >
              <RotateCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Retry Ad</span>
            </button>
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-col gap-2.5 pt-1">
          <button
            type="button"
            data-testid="daily-reward-claim-btn"
            disabled={isBusy}
            onClick={() => void executeClaim(false)}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 rounded-[12px] bg-[#10B981] text-[#002113] font-home-display text-[16px] leading-[22px] font-bold shadow-lg shadow-[#10B981]/25 border border-[#4EDEA3]/40 hover:bg-[#4EDEA3] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
          >
            {justClaimed ? (
              <>
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                <span>Claimed +{displayedCoins}</span>
              </>
            ) : (
              <span>Claim</span>
            )}
          </button>

          <button
            type="button"
            data-testid="daily-reward-watch-ad-btn"
            disabled={isBusy}
            onClick={() => void handleWatchAdToDouble()}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-[12px] bg-[#222A3D]/80 text-[#EEF0FF] font-home-body text-[15px] leading-[20px] font-semibold border border-[#283044] hover:bg-[#2D3449] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
          >
            {isLoadingAd ? (
              <>
                <Loader2 className="w-[18px] h-[18px] text-[#FFB95F] animate-spin shrink-0" aria-hidden="true" />
                <span>Loading ad...</span>
              </>
            ) : (
              <>
                <AmberPlayCircleIcon className="w-[18px] h-[18px] text-[#FFB95F] shrink-0" />
                <span>Watch ad to double (+{doubleCoins})</span>
              </>
            )}
          </button>

          <p className="text-center font-home-body text-[12px] leading-[16px] font-medium text-[#A3ABC4]">
            Optional — you can claim without watching.
          </p>
        </div>
      </section>
    </div>
  );
}
