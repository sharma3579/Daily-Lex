import React from 'react';
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { TelegramRequiredModal } from './TelegramRequiredModal';

interface AuthGateScreenProps {
  status: 'loading' | 'auth_required' | 'error';
  errorMessage?: string | null;
  onRetry: () => void;
}

export function AuthGateScreen({
  status,
  errorMessage,
  onRetry,
}: AuthGateScreenProps) {
  if (status === 'auth_required') {
    return <TelegramRequiredModal failureReason={errorMessage} />;
  }

  return (
    <div
      data-testid="auth-gate-screen"
      data-auth-status={status}
      className="relative min-h-[var(--tg-viewport-stable-height,100dvh)] w-full bg-[#0B1326] bg-lex-grid text-[#EEF0FF] font-home-body antialiased flex items-center justify-center p-4 overflow-x-hidden"
    >
      <div className="w-full max-w-[390px] p-6 rounded-[24px] bg-[#171F33]/90 backdrop-blur-md border border-[#283044] shadow-2xl shadow-black/50 flex flex-col items-center text-center gap-4 animate-card-in">
        {/* DailyLex 2x2 Brand Tile Mark */}
        <div className="flex items-center gap-2.5">
          <div
            className="grid grid-cols-2 gap-1 p-1 rounded-[10px] bg-[#131B2E] border border-[#283044] shadow-sm"
            aria-hidden="true"
          >
            <span className="w-3.5 h-3.5 rounded-[4px] bg-[#10B981] text-[#002113] font-home-display text-[9px] font-bold flex items-center justify-center">
              D
            </span>
            <span className="w-3.5 h-3.5 rounded-[4px] bg-[#F59E0B] text-[#2A1700] font-home-display text-[9px] font-bold flex items-center justify-center">
              L
            </span>
            <span className="w-3.5 h-3.5 rounded-[4px] bg-[#2D3449]" />
            <span className="w-3.5 h-3.5 rounded-[4px] bg-[#10B981]/60" />
          </div>
          <span className="font-home-display text-[22px] font-extrabold tracking-[-0.4px] text-[#EEF0FF]">
            DailyLex
          </span>
        </div>

        {status === 'loading' ? (
          <>
            <div className="w-12 h-12 rounded-full bg-[#10B981]/15 border border-[#4EDEA3]/35 flex items-center justify-center">
              <Loader2
                className="w-6 h-6 text-[#4EDEA3] animate-spin"
                aria-hidden="true"
              />
            </div>
            <div className="flex flex-col gap-1">
              <h1 className="font-home-display text-[18px] font-bold text-[#EEF0FF]">
                Syncing your profile
              </h1>
              <p className="text-[13px] leading-[19px] text-[#A3ABC4]">
                Verifying your Telegram account and loading today&apos;s puzzle...
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="w-12 h-12 rounded-full border flex items-center justify-center bg-[#93000A]/30 border-[#FFB4AB]/35 text-[#FFB4AB]">
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            </div>

            <div className="flex flex-col gap-1.5">
              <h1 className="font-home-display text-[18px] font-bold text-[#EEF0FF]">
                Could not verify your session
              </h1>
              <p className="text-[13px] leading-[19px] text-[#A3ABC4]">
                {errorMessage ||
                  'Please launch DailyLex inside Telegram so your streak, coins, and leaderboard progress stay safely linked to your account.'}
              </p>
            </div>

            <div className="w-full flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                data-testid="auth-retry-btn"
                onClick={onRetry}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-[14px] bg-[#10B981] hover:bg-[#4EDEA3] text-[#002113] font-home-display text-[14px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Retry Verification</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
