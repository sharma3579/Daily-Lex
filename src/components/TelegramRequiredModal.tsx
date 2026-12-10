import React, { useEffect, useState } from 'react';
import {
  getTelegramBotLaunchUrl,
  openTelegramOrExternalLink,
} from '../services/telegram/telegramApp';

function SendIcon({ className = 'w-5 h-5' }: { className?: string }) {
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
      <path d="M3 4.5L21 12L3 19.5V13.8L13.5 12L3 10.2V4.5Z" />
    </svg>
  );
}

export interface TelegramRequiredModalProps {
  failureReason?: string | null;
}

const TEMPORARY_REASON_DURATION_MS = 10000;

/**
 * "Open in Telegram" (Telegram Required) Gate:
 * - Inline SVG icons exclusively
 * - Non-dismissible: no close button, outside taps do nothing
 * - Displays a small temporary diagnostic message if the Telegram WebApp check fails
 */
export function TelegramRequiredModal({ failureReason }: TelegramRequiredModalProps) {
  const botLaunchUrl = getTelegramBotLaunchUrl();
  const [showReason, setShowReason] = useState(Boolean(failureReason));

  useEffect(() => {
    if (!failureReason) {
      setShowReason(false);
      return;
    }
    setShowReason(true);
    const timer = window.setTimeout(() => {
      setShowReason(false);
    }, TEMPORARY_REASON_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [failureReason]);

  const handleOpenTelegram = () => {
    if (!botLaunchUrl) return;
    openTelegramOrExternalLink(botLaunchUrl);
  };

  return (
    <main
      data-testid="telegram-required-screen"
      className="fixed inset-0 z-[65] min-h-[var(--tg-viewport-stable-height,100dvh)] w-full bg-[#0B1326] bg-lex-grid text-[#EEF0FF] font-home-body antialiased flex items-center justify-center p-4 overflow-hidden"
    >
      {/* Full-screen gate card (not dismissible) */}
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="telegram-required-title"
        data-testid="telegram-required-card"
        className="animate-modal-in relative z-10 w-full max-w-[398px] rounded-[24px] bg-[#171F33]/95 backdrop-blur-md border border-[#283044] shadow-2xl shadow-black/60 p-6 flex flex-col items-center text-center gap-5"
      >
        {/* DailyLex 2x2 Tile Logo + Wordmark */}
        <div className="flex flex-col items-center gap-3 pt-2">
          <div
            className="grid grid-cols-2 gap-1.5 p-2 rounded-[20px] bg-[#131B2E] border border-[#283044] shadow-lg shadow-black/40"
            aria-hidden="true"
          >
            <span className="w-6 h-6 rounded-[6px] bg-[#10B981] text-[#002113] font-home-headline text-[13px] leading-[18px] tracking-[0.2px] font-bold flex items-center justify-center">
              D
            </span>
            <span className="w-6 h-6 rounded-[6px] bg-[#F59E0B] text-[#2A1700] font-home-headline text-[13px] leading-[18px] tracking-[0.2px] font-bold flex items-center justify-center">
              L
            </span>
            <span className="w-6 h-6 rounded-[6px] bg-[#2D3449] text-[#A3ABC4] font-home-headline text-[13px] leading-[18px] tracking-[0.2px] font-bold flex items-center justify-center">
              E
            </span>
            <span className="w-6 h-6 rounded-[6px] bg-[#10B981] text-[#002113] font-home-headline text-[13px] leading-[18px] tracking-[0.2px] font-bold flex items-center justify-center">
              X
            </span>
          </div>
          <span className="font-home-headline text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#EEF0FF]">
            DailyLex
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <h1
            id="telegram-required-title"
            className="font-home-headline text-[24px] leading-[30px] tracking-[-0.25px] font-bold text-[#EEF0FF] text-balance"
          >
            Open in Telegram
          </h1>
          <p className="font-home-body text-[14px] leading-[20px] font-medium text-[#A3ABC4] text-pretty">
            DailyLex runs inside Telegram so your daily streak, coins, and leaderboard rank stay
            synced.
          </p>
        </div>

        {/* Primary CTA */}
        <button
          type="button"
          data-testid="telegram-required-open-btn"
          disabled={!botLaunchUrl}
          onClick={handleOpenTelegram}
          className="w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 rounded-[16px] bg-[#10B981] text-[#002113] font-home-headline text-[16px] leading-[22px] font-bold shadow-lg shadow-[#10B981]/25 border border-[#4EDEA3]/40 hover:bg-[#4EDEA3] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
        >
          <SendIcon className="w-5 h-5 shrink-0" />
          <span>Open in Telegram</span>
        </button>

        {!botLaunchUrl && (
          <p className="font-home-body text-[12px] leading-[16px] text-[#A3ABC4]">
            Launch DailyLex from your Telegram bot menu.
          </p>
        )}

        {showReason && failureReason && (
          <div
            role="status"
            aria-live="polite"
            data-testid="telegram-check-reason"
            className="w-full px-3 py-2 rounded-[12px] bg-[#131B2E]/90 border border-[#FFB95F]/30 text-[#FFB95F] font-home-body text-[12px] leading-[16px] text-pretty"
          >
            {failureReason}
          </div>
        )}
      </section>
    </main>
  );
}
