import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface SaveFailedModalProps {
  isRetrying: boolean;
  showSavingPill?: boolean;
  onRetry: () => void;
  onClose: () => void;
}

function SpinnerIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeOpacity="0.2"
        strokeWidth="2.6"
      />
      <path
        d="M12 3a9 9 0 0 1 9 9"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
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

function CloudOffIcon({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M2 2l20 20" />
      <path d="M5.78 5.78A6.5 6.5 0 0 0 6.5 19h11.5a4.5 4.5 0 0 0 1.38-8.78A5.5 5.5 0 0 0 14 5a5.47 5.47 0 0 0-4.37 2.15" />
      <path d="M20.53 16.53A4.48 4.48 0 0 0 22 13.5a4.5 4.5 0 0 0-4.5-4.5c-.21 0-.42.01-.62.04" />
    </svg>
  );
}

function RefreshIcon({ className = 'w-5 h-5' }: { className?: string }) {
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
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <path d="M21 3v6h-6" />
    </svg>
  );
}

/**
 * "Could not save" Modal + floating "Saving..." status pill.
 * Uses inline SVG icons exclusively.
 * Tapping backdrop does NOT dismiss; only Retry, Close, or X dismisses.
 */
export function SaveFailedModal({
  isRetrying,
  showSavingPill = false,
  onRetry,
  onClose,
}: SaveFailedModalProps) {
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

  const beginClose = useCallback(() => {
    if (isClosingRef.current || isRetrying) return;
    isClosingRef.current = true;
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onCloseRef.current();
    }, 180);
  }, [isRetrying]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isRetrying) {
        e.preventDefault();
        beginClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [beginClose, isRetrying]);

  const pillVisible = isRetrying || showSavingPill;

  return (
    <div
      role="presentation"
      data-testid="save-failed-modal-backdrop"
      className={`fixed inset-0 z-[60] flex flex-col items-center justify-center p-4 transition-opacity duration-150 ${
        isClosing ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Dimmed & blurred backdrop — non-dismissible on outside click */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 bg-[#000000]/70 backdrop-blur-md ${
          isClosing ? 'animate-backdrop-out' : ''
        }`}
      />

      {/* Small Floating Status Pill ("Saving...") */}
      {pillVisible && (
        <div
          role="status"
          aria-live="polite"
          data-testid="saving-status-pill"
          className="relative z-10 mb-6 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#171F33]/95 border border-[#283044] shadow-lg shadow-black/40 animate-modal-in"
        >
          <SpinnerIcon className="w-4 h-4 text-[#4EDEA3] animate-spin" />
          <span className="font-home-body text-[13px] leading-[18px] tracking-[0.2px] font-semibold text-[#EEF0FF]">
            Saving...
          </span>
        </div>
      )}

      {/* Centered Modal Card */}
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="save-failed-title"
        data-testid="save-failed-modal"
        className={`relative z-10 w-full max-w-[390px] rounded-[24px] bg-[#171F33]/95 backdrop-blur-md border border-[#283044] shadow-2xl shadow-black/60 p-6 flex flex-col gap-5 ${
          isClosing ? 'animate-modal-out' : 'animate-modal-in'
        }`}
      >
        {/* Close Button */}
        <button
          type="button"
          data-testid="save-failed-x-btn"
          aria-label="Close Could Not Save"
          disabled={isClosing || isRetrying}
          onClick={beginClose}
          className="absolute top-3 right-3 z-20 inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#222A3D]/80 text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#2D3449] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
        >
          <CloseIcon className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex flex-col items-center text-center gap-2 pt-2">
          <div className="flex items-center justify-center w-14 h-14 rounded-[24px] bg-[#222A3D] border border-[#283044]">
            <CloudOffIcon className="w-7 h-7 text-[#FFB95F]" />
          </div>
          <h1
            id="save-failed-title"
            className="font-home-headline text-[24px] leading-[30px] tracking-[-0.25px] font-bold text-[#EEF0FF] text-balance mt-1"
          >
            Could not save
          </h1>
          <p className="font-home-body text-[14px] leading-[20px] font-medium text-[#A3ABC4] text-pretty">
            Your progress is safe on this device. We&apos;ll retry as soon as you&apos;re back
            online.
          </p>
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            data-testid="save-failed-retry-btn"
            disabled={isClosing || isRetrying}
            onClick={onRetry}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 rounded-[16px] bg-[#10B981] text-[#002113] font-home-headline text-[16px] leading-[22px] font-bold shadow-lg shadow-[#10B981]/25 border border-[#4EDEA3]/40 hover:bg-[#4EDEA3] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
          >
            <RefreshIcon className={`w-5 h-5 ${isRetrying ? 'animate-spin' : ''}`} />
            <span>Retry</span>
          </button>

          <button
            type="button"
            data-testid="save-failed-close-btn"
            disabled={isClosing || isRetrying}
            onClick={beginClose}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-[16px] bg-[#222A3D]/80 text-[#EEF0FF] font-home-body text-[15px] leading-[20px] tracking-[0.1px] font-semibold border border-[#283044] hover:bg-[#2D3449] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
          >
            <span>Close</span>
          </button>
        </div>
      </section>
    </div>
  );
}
