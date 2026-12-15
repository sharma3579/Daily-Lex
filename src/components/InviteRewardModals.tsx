import React, { useCallback, useEffect, useRef } from 'react';
import { Gift, Users, X } from 'lucide-react';
import { CoinIcon } from './CoinIcon';

export interface InviteWelcomeModalProps {
  coinsAwarded: number;
  isTopModal?: boolean;
  onClose: () => void;
}

export function InviteWelcomeModal({
  coinsAwarded,
  isTopModal = true,
  onClose,
}: InviteWelcomeModalProps) {
  const dismissedRef = useRef(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    dismissedRef.current = false;
  }, [coinsAwarded]);

  const handleClose = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    onCloseRef.current();
  }, []);

  useEffect(() => {
    if (!isTopModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleClose, isTopModal]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-welcome-title"
      data-testid="invite-welcome-modal"
      onClick={handleClose}
      className="fixed inset-0 z-[58] flex items-center justify-center p-4 bg-[#060E20]/80 backdrop-blur-md"
    >
      <section
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in relative z-10 w-full max-w-[398px] rounded-[24px] bg-[#171F33]/95 backdrop-blur-md border border-[#FFB95F]/45 shadow-2xl shadow-black/70 p-6 flex flex-col gap-5"
      >
        <button
          type="button"
          data-testid="invite-welcome-close"
          onClick={handleClose}
          aria-label="Close Welcome Bonus"
          className="absolute top-3 right-3 z-20 inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#222A3D]/80 text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#2D3449] active:scale-95 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        <div className="relative flex flex-col items-center text-center gap-2 pt-2">
          <div className="w-16 h-16 rounded-full bg-[#F59E0B]/15 border border-[#FFB95F]/50 flex items-center justify-center text-[#FFB95F] shadow-lg shadow-[#F59E0B]/15">
            <Gift className="w-8 h-8" aria-hidden="true" />
          </div>

          <h1
            id="invite-welcome-title"
            className="font-home-display text-[22px] leading-[28px] tracking-[-0.25px] font-bold text-[#EEF0FF] text-balance mt-1"
          >
            Welcome bonus: {coinsAwarded} coins
          </h1>

          <p className="font-home-body text-[14px] leading-[20px] font-medium text-[#A3ABC4] text-pretty">
            You finished your first Daily Challenge from a friend&apos;s invite!
          </p>
        </div>

        <div className="flex items-center justify-center gap-2 py-3 px-4 rounded-[12px] bg-[#F59E0B]/15 border border-[#FFB95F]/35">
          <CoinIcon className="w-5 h-5 shrink-0" />
          <span className="font-home-mono text-[16px] leading-[20px] font-bold text-[#FFB95F] tabular-nums">
            +{coinsAwarded} Coins
          </span>
        </div>

        <button
          type="button"
          data-testid="invite-welcome-awesome-btn"
          onClick={handleClose}
          className="w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 rounded-[12px] bg-[#10B981] text-[#002113] font-home-display text-[16px] leading-[22px] font-bold shadow-lg shadow-[#10B981]/25 border border-[#4EDEA3]/40 hover:bg-[#4EDEA3] active:scale-95 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
        >
          <span>Awesome</span>
        </button>
      </section>
    </div>
  );
}

export interface InviterRewardModalProps {
  coinsAwarded: number;
  friendsCount: number;
  isTopModal?: boolean;
  onClose: () => void;
}

export function InviterRewardModal({
  coinsAwarded,
  friendsCount,
  isTopModal = true,
  onClose,
}: InviterRewardModalProps) {
  const dismissedRef = useRef(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    dismissedRef.current = false;
  }, [coinsAwarded, friendsCount]);

  const handleClose = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    onCloseRef.current();
  }, []);

  useEffect(() => {
    if (!isTopModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleClose, isTopModal]);

  const isMultiple = friendsCount > 1;
  const titleText = isMultiple
    ? `${friendsCount} friends joined: ${coinsAwarded} coins`
    : `Your friend joined: ${coinsAwarded} coins`;
  const subtitleText = isMultiple
    ? `${friendsCount} invited friends completed their first Daily Challenge!`
    : 'Your invited friend completed their first Daily Challenge!';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="inviter-reward-title"
      data-testid="inviter-reward-modal"
      onClick={handleClose}
      className="fixed inset-0 z-[58] flex items-center justify-center p-4 bg-[#060E20]/80 backdrop-blur-md"
    >
      <section
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in relative z-10 w-full max-w-[398px] rounded-[24px] bg-[#171F33]/95 backdrop-blur-md border border-[#FFB95F]/45 shadow-2xl shadow-black/70 p-6 flex flex-col gap-5"
      >
        <button
          type="button"
          data-testid="inviter-reward-close"
          onClick={handleClose}
          aria-label="Close Invite Reward"
          className="absolute top-3 right-3 z-20 inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#222A3D]/80 text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#2D3449] active:scale-95 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        <div className="relative flex flex-col items-center text-center gap-2 pt-2">
          <div className="w-16 h-16 rounded-full bg-[#10B981]/15 border border-[#4EDEA3]/50 flex items-center justify-center text-[#4EDEA3] shadow-lg shadow-[#10B981]/15">
            <Users className="w-8 h-8" aria-hidden="true" />
          </div>

          <h1
            id="inviter-reward-title"
            className="font-home-display text-[22px] leading-[28px] tracking-[-0.25px] font-bold text-[#EEF0FF] text-balance mt-1"
          >
            {titleText}
          </h1>

          <p className="font-home-body text-[14px] leading-[20px] font-medium text-[#A3ABC4] text-pretty">
            {subtitleText}
          </p>
        </div>

        <div className="flex items-center justify-center gap-2 py-3 px-4 rounded-[12px] bg-[#F59E0B]/15 border border-[#FFB95F]/35">
          <CoinIcon className="w-5 h-5 shrink-0" />
          <span className="font-home-mono text-[16px] leading-[20px] font-bold text-[#FFB95F] tabular-nums">
            +{coinsAwarded} Coins
          </span>
        </div>

        <button
          type="button"
          data-testid="inviter-reward-awesome-btn"
          onClick={handleClose}
          className="w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 rounded-[12px] bg-[#10B981] text-[#002113] font-home-display text-[16px] leading-[22px] font-bold shadow-lg shadow-[#10B981]/25 border border-[#4EDEA3]/40 hover:bg-[#4EDEA3] active:scale-95 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
        >
          <span>Awesome</span>
        </button>
      </section>
    </div>
  );
}
