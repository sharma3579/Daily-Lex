import React, { useEffect, useState, useCallback, useRef } from 'react';

export interface StreakFreezeUsedModalProps {
  streakKept: number;
  freezesLeft: number;
  isTopModal?: boolean;
  onClose: () => void;
}

export interface FreshStartTodayModalProps {
  previousStreak: number;
  isTopModal?: boolean;
  onClose: () => void;
  onGetStreakFreeze: () => void;
}

function CloseIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M18 6L6 18" />
      <path d="M6 6L18 18" />
    </svg>
  );
}

function SnowflakeBranch() {
  return (
    <>
      <line x1="12" y1="2.2" x2="12" y2="21.8" />
      <path d="M9.3 4.8L12 7.4L14.7 4.8" />
      <path d="M9.3 19.2L12 16.6L14.7 19.2" />
    </>
  );
}

function SnowflakeIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <SnowflakeBranch />
      <g transform="rotate(60 12 12)">
        <SnowflakeBranch />
      </g>
      <g transform="rotate(120 12 12)">
        <SnowflakeBranch />
      </g>
    </svg>
  );
}

function FlameIcon({
  className = 'w-5 h-5',
  filled = false,
}: {
  className?: string;
  filled?: boolean;
}) {
  if (filled) {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M13.5 2.4C13.5 2.4 13.8 5.2 11.7 7.1C9.8 8.8 8.3 9.7 7.5 11.7C7.3 10.7 7.4 9.5 7.4 9.5C5.6 11 4.5 13.3 4.5 15.5C4.5 19.6 7.9 22 12 22C16.1 22 19.5 19.3 19.5 15C19.5 10.6 16.5 6.4 13.5 2.4ZM12 19.4C10.3 19.4 9.2 18.2 9.2 16.6C9.2 15.2 10.1 14 11.5 13.1C11.9 14.2 12.7 15 13.8 15.3C14.3 15.9 14.6 16.6 14.6 17.3C14.6 18.5 13.5 19.4 12 19.4Z"
          fill="currentColor"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12.8 2.6C13.2 5.4 11.8 7.1 10.2 8.5C8.6 9.9 7.8 11.2 7.5 12.6C7 11.6 7.1 10.3 7.1 10.3C5.4 11.8 4.6 13.7 4.6 15.7C4.6 19.5 7.9 22 12 22C16.1 22 19.4 19.2 19.4 15.1C19.4 10.7 16.3 6.5 12.8 2.6Z" />
      <path d="M12 19.2C10.4 19.2 9.3 18 9.3 16.5C9.3 15.1 10.2 14 11.5 13.2C12 14.3 12.8 15.1 14.1 15.4C14.4 15.9 14.6 16.5 14.6 17.1C14.6 18.3 13.5 19.2 12 19.2Z" />
    </svg>
  );
}

/**
 * "Streak Freeze Used" Modal
 */
export function StreakFreezeUsedModal({
  streakKept,
  freezesLeft,
  isTopModal = true,
  onClose,
}: StreakFreezeUsedModalProps) {
  const [isClosing, setIsClosing] = useState(false);
  const isClosingRef = useRef(false);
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

  const handleClose = useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onCloseRef.current();
    }, 180);
  }, []);

  useEffect(() => {
    if (!isTopModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleClose, isTopModal]);

  const streakFormatted = `${streakKept} ${streakKept === 1 ? 'day' : 'days'}`;

  return (
    <div
      role="presentation"
      data-testid="streak-freeze-used-backdrop"
      className={`fixed inset-0 z-[58] flex items-center justify-center p-4 transition-opacity duration-180 ${
        isClosing ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Dimmed & blurred backdrop */}
      <div
        aria-hidden="true"
        onClick={handleClose}
        className="absolute inset-0 bg-[#000000]/70 backdrop-blur-md cursor-pointer"
      />

      {/* Centered Modal Card */}
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="streak-freeze-title"
        data-testid="streak-freeze-used-modal"
        className={`relative z-10 w-full max-w-[390px] rounded-2xl bg-[#171F33]/95 backdrop-blur-md border border-[#283044] shadow-2xl shadow-black/60 p-6 flex flex-col gap-5 ${
          isClosing ? 'scale-95 opacity-0' : 'animate-modal-in'
        }`}
      >
        {/* Close Button */}
        <button
          type="button"
          data-testid="streak-freeze-close-btn"
          aria-label="Close Streak Freeze Used"
          disabled={isClosing}
          onClick={handleClose}
          className="absolute top-3 right-3 z-20 inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#222A3D]/80 text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#2D3449] active:scale-95 transition-transform duration-120 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
        >
          <CloseIcon className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex flex-col items-center text-center gap-2 pt-2">
          <div className="flex items-center justify-center w-16 h-16 rounded-2xl bg-[#10B981]/15 border border-[#4EDEA3]/40 shadow-lg shadow-[#10B981]/20">
            <SnowflakeIcon className="w-9 h-9 text-[#4EDEA3]" />
          </div>
          <h1
            id="streak-freeze-title"
            className="font-headline text-headline-lg font-bold text-[#EEF0FF] text-balance mt-1"
          >
            Streak Freeze Used
          </h1>
          <p className="font-body text-body-md text-[#A3ABC4] text-pretty">
            Nice save! Your Streak Freeze protected your streak for one missed day.
          </p>
        </div>

        {/* Streak Kept & Freezes Left */}
        <div className="grid grid-cols-2 gap-2.5 p-3.5 rounded-xl bg-[#131B2E]/90 border border-[#283044]">
          <div className="flex flex-col items-center gap-0.5">
            <span className="font-body text-body-sm text-[#A3ABC4]">Streak kept</span>
            <div className="flex items-center gap-1">
              <FlameIcon className="w-[18px] h-[18px] text-[#FFB95F]" filled />
              <span className="font-mono text-mono-lg font-bold text-[#EEF0FF] tabular-nums">
                {streakFormatted}
              </span>
            </div>
          </div>
          <div className="flex flex-col items-center gap-0.5 border-l border-[#283044]">
            <span className="font-body text-body-sm text-[#A3ABC4]">Freezes left</span>
            <div className="flex items-center gap-1">
              <SnowflakeIcon className="w-[18px] h-[18px] text-[#4EDEA3]" />
              <span className="font-mono text-mono-lg font-bold text-[#4EDEA3] tabular-nums">
                {freezesLeft}
              </span>
            </div>
          </div>
        </div>

        {/* Primary CTA */}
        <button
          data-component-id="button-primary"
          data-testid="streak-freeze-continue-btn"
          type="button"
          disabled={isClosing}
          onClick={handleClose}
          className="w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 rounded-lg bg-[#10B981] text-[#002113] font-headline text-title-md font-bold shadow-lg shadow-[#10B981]/25 border border-[#4EDEA3]/40 hover:bg-[#4EDEA3] active:scale-95 transition-transform duration-120 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
        >
          <span>Continue</span>
        </button>
      </section>
    </div>
  );
}

/**
 * "Fresh Start Today" Modal
 */
export function FreshStartTodayModal({
  previousStreak,
  isTopModal = true,
  onClose,
  onGetStreakFreeze,
}: FreshStartTodayModalProps) {
  const [isClosing, setIsClosing] = useState(false);
  const isClosingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);
  const onGetStreakFreezeRef = useRef(onGetStreakFreeze);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    onGetStreakFreezeRef.current = onGetStreakFreeze;
  }, [onGetStreakFreeze]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const handleClose = useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onCloseRef.current();
    }, 180);
  }, []);

  const handleGetStreakFreeze = useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onGetStreakFreezeRef.current();
    }, 180);
  }, []);

  useEffect(() => {
    if (!isTopModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleClose, isTopModal]);

  const prevStreakFormatted = `${previousStreak} ${previousStreak === 1 ? 'day' : 'days'}`;

  return (
    <div
      role="presentation"
      data-testid="fresh-start-backdrop"
      className={`fixed inset-0 z-[58] flex items-center justify-center p-4 transition-opacity duration-180 ${
        isClosing ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Dimmed & blurred backdrop */}
      <div
        aria-hidden="true"
        onClick={handleClose}
        className="absolute inset-0 bg-[#000000]/70 backdrop-blur-md cursor-pointer"
      />

      {/* Centered Modal Card */}
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="streak-lost-title"
        data-testid="fresh-start-modal"
        className={`relative z-10 w-full max-w-[390px] rounded-2xl bg-[#171F33]/95 backdrop-blur-md border border-[#283044] shadow-2xl shadow-black/60 p-6 flex flex-col gap-5 ${
          isClosing ? 'scale-95 opacity-0' : 'animate-modal-in'
        }`}
      >
        {/* Close Button */}
        <button
          type="button"
          data-testid="fresh-start-close-btn"
          aria-label="Close Streak Lost"
          disabled={isClosing}
          onClick={handleClose}
          className="absolute top-3 right-3 z-20 inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#222A3D]/80 text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#2D3449] active:scale-95 transition-transform duration-120 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
        >
          <CloseIcon className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex flex-col items-center text-center gap-2 pt-2">
          <div className="flex items-center justify-center w-16 h-16 rounded-2xl bg-[#222A3D] border border-[#283044]">
            <FlameIcon className="w-9 h-9 text-[#FFB95F]" />
          </div>
          <h1
            id="streak-lost-title"
            className="font-headline text-headline-lg font-bold text-[#EEF0FF] text-balance mt-1"
          >
            Fresh Start Today
          </h1>
          <p className="font-body text-body-md text-[#A3ABC4] text-pretty">
            No worries — every puzzle is a chance to build a new streak.
          </p>
        </div>

        {/* Previous Streak & Reset Info */}
        <div className="flex flex-col gap-2 p-3.5 rounded-xl bg-[#131B2E]/90 border border-[#283044]">
          <div className="flex items-center justify-between">
            <span className="font-body text-body-sm text-[#A3ABC4]">Previous streak</span>
            <span className="font-mono text-mono-md font-bold text-[#EEF0FF] tabular-nums">
              {prevStreakFormatted}
            </span>
          </div>
          <div className="flex items-center justify-between border-t border-[#283044] pt-2">
            <span className="font-body text-body-sm text-[#A3ABC4]">New streak</span>
            <span className="font-mono text-mono-md font-bold text-[#4EDEA3] tabular-nums">
              Starts today
            </span>
          </div>
        </div>

        <p className="text-center font-body text-body-sm text-[#A3ABC4] text-pretty">
          Tip: One Streak Freeze protects one missed day.
        </p>

        {/* Actions */}
        <div className="flex flex-col gap-2.5">
          <button
            data-component-id="button-primary"
            type="button"
            disabled={isClosing}
            onClick={handleClose}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 rounded-lg bg-[#10B981] text-[#002113] font-headline text-title-md font-bold shadow-lg shadow-[#10B981]/25 border border-[#4EDEA3]/40 hover:bg-[#4EDEA3] active:scale-95 transition-transform duration-120 cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
          >
            <span>Start again</span>
          </button>

          <button
            data-component-id="button-secondary"
            type="button"
            disabled={isClosing}
            onClick={handleGetStreakFreeze}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-lg bg-[#222A3D]/80 text-[#EEF0FF] font-body text-label-lg font-semibold border border-[#283044] hover:bg-[#2D3449] active:scale-95 transition-transform duration-120 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
          >
            <SnowflakeIcon className="w-[18px] h-[18px] text-[#4EDEA3]" />
            <span>Get Streak Freeze</span>
          </button>
        </div>
      </section>
    </div>
  );
}
