import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { DailyRewardDay } from '../game/dailyRewardConfig';
import { CoinIcon } from './CoinIcon';

interface DailyRewardModalProps {
  activeDay?: DailyRewardDay;
  completedDays?: readonly DailyRewardDay[];
  dayCoins: number;
  doubleCoins: number;
  adDurationSeconds?: number;
  onClaim: (options: {
    day: DailyRewardDay;
    coinsAwarded: number;
    doubled: boolean;
  }) => Promise<boolean> | boolean;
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

function DailyRewardAdCountdown({
  doubleCoins,
  durationSeconds,
  onComplete,
  onCancel,
}: {
  doubleCoins: number;
  durationSeconds: number;
  onComplete: () => void;
  onCancel: () => void;
}) {
  const [secondsLeft, setSecondsLeft] = useState(durationSeconds);
  const completedRef = useRef(false);

  useEffect(() => {
    if (secondsLeft <= 0) {
      if (!completedRef.current) {
        completedRef.current = true;
        onComplete();
      }
      return;
    }
    const timer = window.setTimeout(() => {
      setSecondsLeft((prev) => prev - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft, onComplete]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  const elapsed = Math.max(0, durationSeconds - secondsLeft);
  const progressPct = Math.min(100, Math.round((elapsed / durationSeconds) * 100));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-reward-ad-title"
      data-testid="daily-reward-ad-modal"
      className="fixed inset-0 z-[56] flex items-center justify-center p-4 bg-[#060E20]/85 backdrop-blur-md"
    >
      <div className="animate-modal-in w-full max-w-[360px] rounded-[24px] bg-[#131B2E] border border-[#283044] p-5 shadow-2xl shadow-black/70 text-[#EEF0FF]">
        <div className="flex items-center justify-between gap-2">
          <span className="font-home-mono text-[11px] font-semibold uppercase tracking-wider text-[#A3ABC4]">
            Sponsored Preview
          </span>
          <span
            data-testid="daily-reward-ad-countdown"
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
            id="daily-reward-ad-title"
            className="font-home-display text-[17px] font-bold text-[#EEF0FF]"
          >
            DailyLex Ad Placeholder
          </h2>
          <p className="font-home-body text-[13px] leading-[18px] text-[#A3ABC4]">
            Your{' '}
            <span className="font-home-mono font-bold text-[#FFB95F] tabular-nums">
              +{doubleCoins}
            </span>{' '}
            coin bonus will unlock automatically in{' '}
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
          data-testid="daily-reward-ad-cancel"
          onClick={onCancel}
          className="mt-4 w-full min-h-[44px] rounded-[14px] bg-[#222A3D] hover:bg-[#2D3449] border border-[#283044] text-[#A3ABC4] hover:text-[#EEF0FF] font-home-body text-[13px] font-semibold cursor-pointer transition-colors"
        >
          Cancel (No Bonus)
        </button>
      </div>
    </div>
  );
}

export function DailyRewardModal({
  activeDay = 1,
  dayCoins,
  doubleCoins,
  adDurationSeconds = 3,
  onClaim,
  onCompleteClose,
  onDismiss,
}: DailyRewardModalProps) {
  const [isWatchingAd, setIsWatchingAd] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [justClaimed, setJustClaimed] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isWatchingAd) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting && !justClaimed) {
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isWatchingAd, isSubmitting, justClaimed, onDismiss]);

  const executeClaim = useCallback(
    async (doubled: boolean) => {
      if (isSubmitting || justClaimed) return;
      setIsSubmitting(true);
      try {
        const coinsAwarded = doubled ? doubleCoins : dayCoins;
        const ok = await onClaim({
          day: activeDay,
          coinsAwarded,
          doubled,
        });
        if (!ok) {
          setIsSubmitting(false);
          return;
        }
        setJustClaimed(true);
        closeTimerRef.current = window.setTimeout(() => {
          onCompleteClose();
        }, 550);
      } catch {
        setIsSubmitting(false);
      }
    },
    [isSubmitting, justClaimed, doubleCoins, dayCoins, onClaim, activeDay, onCompleteClose]
  );

  const handleAdComplete = useCallback(() => {
    setIsWatchingAd(false);
    void executeClaim(true);
  }, [executeClaim]);

  const handleAdCancel = useCallback(() => {
    setIsWatchingAd(false);
  }, []);

  if (isWatchingAd) {
    return (
      <DailyRewardAdCountdown
        doubleCoins={doubleCoins}
        durationSeconds={adDurationSeconds}
        onComplete={handleAdComplete}
        onCancel={handleAdCancel}
      />
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-reward-title"
      data-testid="daily-reward-modal"
      onClick={() => {
        if (!isSubmitting && !justClaimed) {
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
          disabled={isSubmitting || justClaimed}
          onClick={onDismiss}
          aria-label="Close Daily Reward"
          className="absolute top-3 right-3 z-20 inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#222A3D]/80 text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#2D3449] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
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
            Today&apos;s Reward
          </span>
          <div className="flex items-center gap-2 mt-1">
            <CoinIcon className="w-7 h-7 shrink-0" />
            <span className="font-home-mono text-[32px] leading-[38px] tracking-[-0.5px] font-extrabold text-[#FFB95F] tabular-nums">
              +{dayCoins}
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-2.5 pt-1">
          <button
            type="button"
            data-testid="daily-reward-claim-btn"
            disabled={isSubmitting || justClaimed}
            onClick={() => void executeClaim(false)}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 rounded-[12px] bg-[#10B981] text-[#002113] font-home-display text-[16px] leading-[22px] font-bold shadow-lg shadow-[#10B981]/25 border border-[#4EDEA3]/40 hover:bg-[#4EDEA3] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-80 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
          >
            {justClaimed ? (
              <>
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                <span>Claimed</span>
              </>
            ) : (
              <span>Claim</span>
            )}
          </button>

          <button
            type="button"
            data-testid="daily-reward-watch-ad-btn"
            disabled={isSubmitting || justClaimed}
            onClick={() => setIsWatchingAd(true)}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-[12px] bg-[#222A3D]/80 text-[#EEF0FF] font-home-body text-[15px] leading-[20px] font-semibold border border-[#283044] hover:bg-[#2D3449] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
          >
            <AmberPlayCircleIcon className="w-[18px] h-[18px] text-[#FFB95F]" />
            <span>Watch ad to double (+{doubleCoins})</span>
          </button>

          <p className="text-center font-home-body text-[12px] leading-[16px] font-medium text-[#A3ABC4]">
            Optional — you can claim without watching.
          </p>
        </div>
      </section>
    </div>
  );
}
