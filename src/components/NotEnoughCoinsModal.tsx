import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Wallet, X } from 'lucide-react';
import { CoinIcon } from './CoinIcon';

export type InsufficientCoinsSource = 'daily' | 'practice' | 'store';

export interface NotEnoughCoinsModalProps {
  neededCoins: number;
  currentCoins: number;
  source?: InsufficientCoinsSource;
  isTopModal?: boolean;
  onGetCoins: () => void;
  onClose: () => void;
}

function PlayCircleFilledIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="currentColor" />
      <path d="M10 8.5L16 12L10 15.5V8.5Z" fill="#131B2E" />
    </svg>
  );
}

export function NotEnoughCoinsModal({
  neededCoins,
  currentCoins,
  source = 'store',
  isTopModal = true,
  onGetCoins,
  onClose,
}: NotEnoughCoinsModalProps) {
  const [isClosing, setIsClosing] = useState(false);
  const isClosingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);
  const onGetCoinsRef = useRef(onGetCoins);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    onGetCoinsRef.current = onGetCoins;
  }, [onGetCoins]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const beginClose = useCallback((afterClose?: () => void) => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onCloseRef.current();
      afterClose?.();
    }, 180);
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

  const handleGetCoinsClick = useCallback(() => {
    beginClose(() => {
      onGetCoinsRef.current();
    });
  }, [beginClose]);

  const safeNeeded = Math.max(0, Math.floor(neededCoins));
  const safeCurrent = Math.max(0, Math.floor(currentCoins));
  const showPracticeAdRow = source === 'practice';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="not-enough-coins-title"
      data-testid="not-enough-coins-modal"
      data-source={source}
      onClick={() => beginClose()}
      className={`fixed inset-0 z-[58] flex items-center justify-center p-3 sm:p-4 bg-[#060E20]/70 backdrop-blur-md ${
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
          data-testid="not-enough-coins-close-btn"
          disabled={isClosing}
          onClick={() => beginClose()}
          aria-label="Close Not Enough Coins"
          className="absolute top-3 right-3 z-20 inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#222A3D]/80 text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#2D3449] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        {/* Header */}
        <div className="flex flex-col items-center text-center gap-2 pt-2">
          <div className="flex items-center justify-center w-14 h-14 rounded-[20px] bg-[#F59E0B]/15 border border-[#FFB95F]/40">
            <Wallet className="w-7 h-7 text-[#FFB95F] fill-[#FFB95F]" aria-hidden="true" />
          </div>
          <h1
            id="not-enough-coins-title"
            className="font-home-display text-[24px] leading-[30px] tracking-[-0.25px] font-bold text-[#EEF0FF] text-balance mt-1"
          >
            Not enough coins
          </h1>
          <p className="font-home-body text-[14px] leading-[20px] font-medium text-[#A3ABC4] text-pretty">
            You need a few more coins for this item.
          </p>
        </div>

        {/* Needed vs Current */}
        <div className="grid grid-cols-2 gap-2.5 p-3.5 rounded-[20px] bg-[#131B2E]/90 border border-[#283044]">
          <div className="flex flex-col items-center gap-0.5">
            <span className="font-home-body text-[12px] leading-[16px] tracking-[0.1px] font-medium text-[#A3ABC4]">
              Needed
            </span>
            <div className="flex items-center gap-1.5">
              <CoinIcon className="w-4 h-4 shrink-0" />
              <span
                data-testid="not-enough-coins-needed"
                className="font-home-mono text-[14px] leading-[18px] font-bold text-[#FFB95F] tabular-nums"
              >
                {safeNeeded.toLocaleString('en-US')}
              </span>
            </div>
          </div>
          <div className="flex flex-col items-center gap-0.5 border-l border-[#283044]">
            <span className="font-home-body text-[12px] leading-[16px] tracking-[0.1px] font-medium text-[#A3ABC4]">
              Current
            </span>
            <div className="flex items-center gap-1.5">
              <CoinIcon className="w-4 h-4 shrink-0" />
              <span
                data-testid="not-enough-coins-current"
                className="font-home-mono text-[14px] leading-[18px] font-bold text-[#EEF0FF] tabular-nums"
              >
                {safeCurrent.toLocaleString('en-US')}
              </span>
            </div>
          </div>
        </div>

        {/* Practice Mode Ad Option Callout (Practice Mode ONLY) */}
        {showPracticeAdRow && (
          <div
            data-testid="not-enough-coins-practice-ad-row"
            className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[16px] bg-[#222A3D]/60 border border-[#283044]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <PlayCircleFilledIcon className="w-5 h-5 text-[#FFB95F] shrink-0" />
              <span className="font-home-body text-[12px] leading-[16px] text-[#A3ABC4] text-pretty">
                In Practice Mode: Watch ad (free)
              </span>
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            data-testid="not-enough-coins-get-coins-btn"
            disabled={isClosing}
            onClick={handleGetCoinsClick}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 rounded-[16px] bg-[#10B981] text-[#002113] font-home-display text-[16px] leading-[22px] font-bold shadow-lg shadow-[#10B981]/25 border border-[#4EDEA3]/40 hover:bg-[#4EDEA3] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
          >
            <span>Get coins</span>
          </button>

          <button
            type="button"
            data-testid="not-enough-coins-close-action-btn"
            disabled={isClosing}
            onClick={() => beginClose()}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-[16px] bg-[#222A3D]/80 text-[#EEF0FF] font-home-body text-[15px] leading-[20px] font-semibold border border-[#283044] hover:bg-[#2D3449] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
          >
            <span>Close</span>
          </button>
        </div>
      </section>
    </div>
  );
}
