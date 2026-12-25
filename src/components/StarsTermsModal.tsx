import React, { useEffect } from 'react';
import { ExternalLink, ShieldCheck, X } from 'lucide-react';
import { STARS_TERMS_OF_USE_URL } from '../game/starPayments';
import { openTelegramOrExternalLink } from '../services/telegram/telegramApp';

interface StarsTermsModalProps {
  itemName: string;
  starsAmount: number;
  isSubmitting?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function StarsTermsModal({
  itemName,
  starsAmount,
  isSubmitting = false,
  onConfirm,
  onClose,
}: StarsTermsModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSubmitting, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stars-terms-title"
      data-testid="stars-terms-modal"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#060E20]/80 backdrop-blur-md"
    >
      <section
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in relative w-full max-w-[380px] rounded-[24px] bg-[#171F33]/95 backdrop-blur-md border border-[#283044] shadow-2xl shadow-black/70 p-6 flex flex-col gap-4"
      >
        <button
          type="button"
          data-testid="stars-terms-close"
          disabled={isSubmitting}
          onClick={onClose}
          aria-label="Close Terms confirmation"
          className="absolute top-3 right-3 inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#222A3D]/80 text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#2D3449] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-50"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        <div className="flex flex-col items-center text-center gap-2 pt-1">
          <div className="w-12 h-12 rounded-full bg-[#F59E0B]/15 border border-[#FFB95F]/45 flex items-center justify-center text-[#FFB95F]">
            <ShieldCheck className="w-6 h-6" aria-hidden="true" />
          </div>
          <h2
            id="stars-terms-title"
            className="font-home-display text-[20px] leading-[26px] font-bold text-[#EEF0FF]"
          >
            Confirm Purchase
          </h2>
          <p className="font-home-body text-[14px] leading-[20px] text-[#A3ABC4]">
            You are buying <span className="font-semibold text-[#EEF0FF]">{itemName}</span> for{' '}
            <span className="font-home-mono font-bold text-[#FFB95F] tabular-nums">
              {starsAmount} Stars
            </span>
            .
          </p>
        </div>

        <div className="rounded-[14px] bg-[#131B2E]/90 border border-[#283044] p-3.5 text-center flex flex-col gap-2">
          <p className="font-home-body text-[13px] leading-[19px] text-[#EEF0FF]/90">
            By buying, you agree to the Terms of Use.
          </p>
          <button
            type="button"
            data-testid="stars-terms-link"
            onClick={() => openTelegramOrExternalLink(STARS_TERMS_OF_USE_URL)}
            className="mx-auto inline-flex items-center gap-1.5 font-home-body text-[13px] font-semibold text-[#4EDEA3] hover:text-[#6EE7B7] underline underline-offset-2 cursor-pointer"
          >
            <span>Read Terms of Use</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            data-testid="stars-terms-confirm"
            disabled={isSubmitting}
            onClick={onConfirm}
            className="w-full min-h-[48px] px-5 py-2.5 rounded-[12px] bg-[#10B981] text-[#002113] font-home-display text-[15px] font-bold border border-[#4EDEA3]/40 hover:bg-[#4EDEA3] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSubmitting ? 'Saving...' : 'Agree & Continue'}
          </button>
          <button
            type="button"
            data-testid="stars-terms-cancel"
            disabled={isSubmitting}
            onClick={onClose}
            className="w-full min-h-[44px] px-4 py-2 rounded-[12px] bg-[#222A3D] text-[#A3ABC4] font-home-body text-[14px] font-semibold border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#2D3449] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
          >
            Cancel
          </button>
        </div>
      </section>
    </div>
  );
}
