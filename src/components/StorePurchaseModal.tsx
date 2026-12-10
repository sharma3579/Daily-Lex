import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CoinIcon } from './CoinIcon';

export type StorePurchaseItemKind = 'theme' | 'avatar' | 'streak_freeze' | 'coin_pack';
export type StorePurchaseModalStep = 'confirm' | 'purchased';

export interface StorePurchaseModalProps {
  itemKind: StorePurchaseItemKind;
  itemName: string;
  description: string;
  price: number;
  priceLabel?: string;
  coinsToCredit?: number;
  currentCoins: number;
  step: StorePurchaseModalStep;
  isSubmitting?: boolean;
  canEquip?: boolean;
  onConfirm: () => Promise<void> | void;
  onEquip?: () => void;
  onClose: () => void;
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

function PaletteIcon({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 3a9 9 0 0 0-9 9c0 4.5 3.6 8 8 8 1.25 0 2-.75 2-1.75 0-.45-.18-.85-.45-1.15-.27-.3-.45-.68-.45-1.1 0-1 .8-1.75 1.85-1.75H16c2.76 0 5-2.05 5-4.75C21 5.95 17 3 12 3Z" />
      <circle cx="7.5" cy="11.5" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="9.8" cy="7.8" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="14.2" cy="7.8" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="16.5" cy="11.5" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

function AvatarBadgeIcon({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="9.5" r="3" />
      <path d="M6.8 18.6a6.2 6.2 0 0 1 10.4 0" />
    </svg>
  );
}

function SnowflakeIcon({ className = 'w-9 h-9' }: { className?: string }) {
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
      <path d="M12 2v20" />
      <path d="M3.34 7l17.32 10" />
      <path d="M20.66 7L3.34 17" />
      <path d="M9.5 4.5L12 7l2.5-2.5" />
      <path d="M9.5 19.5L12 17l2.5 2.5" />
      <path d="M4.2 10l2.8-.7-.7-2.8" />
      <path d="M19.8 14l-2.8.7.7 2.8" />
      <path d="M17.7 6.5l-.7 2.8 2.8.7" />
      <path d="M6.3 17.5l.7-2.8-2.8-.7" />
    </svg>
  );
}

function CheckCircleIcon({ className = 'w-9 h-9' }: { className?: string }) {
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
      <circle cx="12" cy="12" r="9.5" />
      <path d="M8.5 12.2l2.3 2.3 4.8-5" />
    </svg>
  );
}

/**
 * Store Purchase Confirm & Purchased Modal.
 * Uses inline SVG icons exclusively.
 * Tapping backdrop does NOT dismiss; only X, Cancel, Close, Equip now, or Done acts/closes.
 */
export function StorePurchaseModal({
  itemKind,
  itemName,
  description,
  price,
  priceLabel,
  coinsToCredit = 0,
  currentCoins,
  step,
  isSubmitting = false,
  canEquip = true,
  onConfirm,
  onEquip,
  onClose,
}: StorePurchaseModalProps) {
  const [isClosing, setIsClosing] = useState(false);
  const isClosingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const buyLockRef = useRef(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isSubmitting && step === 'confirm') {
      buyLockRef.current = false;
    }
  }, [isSubmitting, step, itemName]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const beginClose = useCallback(() => {
    if (isClosingRef.current || isSubmitting) return;
    isClosingRef.current = true;
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onCloseRef.current();
    }, 180);
  }, [isSubmitting]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        e.preventDefault();
        beginClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [beginClose, isSubmitting]);

  const isCoinPack = itemKind === 'coin_pack';
  const safePrice = Math.max(0, Math.floor(price));
  const safeCurrent = Math.max(0, Math.floor(currentCoins));
  const safeCredit = Math.max(0, Math.floor(coinsToCredit));
  const canAfford = isCoinPack ? true : safeCurrent >= safePrice;
  const balanceAfter = isCoinPack
    ? safeCurrent + safeCredit
    : Math.max(0, safeCurrent - safePrice);

  const handleBuyClick = async () => {
    if (buyLockRef.current || isSubmitting || isClosingRef.current || !canAfford) return;
    buyLockRef.current = true;
    try {
      await onConfirm();
    } finally {
      buyLockRef.current = false;
    }
  };

  const handleEquipClick = () => {
    if (isClosingRef.current || isSubmitting) return;
    if (onEquip) {
      onEquip();
    } else {
      beginClose();
    }
  };

  const renderConfirmIcon = () => {
    if (itemKind === 'avatar') {
      return <AvatarBadgeIcon className="w-9 h-9 text-[#4EDEA3]" />;
    }
    if (itemKind === 'streak_freeze') {
      return <SnowflakeIcon className="w-9 h-9 text-[#4EDEA3]" />;
    }
    if (itemKind === 'coin_pack') {
      return <CoinIcon className="w-9 h-9 shrink-0" />;
    }
    return <PaletteIcon className="w-9 h-9 text-[#4EDEA3]" />;
  };

  return (
    <div
      role="presentation"
      data-testid="store-purchase-modal-backdrop"
      className={`fixed inset-0 z-[56] flex flex-col items-center justify-center p-4 transition-opacity duration-150 ${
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

      {step === 'confirm' ? (
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="store-purchase-confirm-title"
          data-testid="store-purchase-confirm-modal"
          className={`relative z-10 w-full max-w-[398px] rounded-[24px] bg-[#171F33]/95 backdrop-blur-md border border-[#283044] shadow-2xl shadow-black/60 p-6 flex flex-col gap-5 ${
            isClosing ? 'animate-modal-out' : 'animate-modal-in'
          }`}
        >
          <button
            type="button"
            data-testid="store-purchase-x-btn"
            aria-label="Close Store Purchase"
            disabled={isClosing || isSubmitting}
            onClick={beginClose}
            className="absolute top-3 right-3 z-20 inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#222A3D]/80 text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#2D3449] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
          >
            <CloseIcon className="w-5 h-5" />
          </button>

          {/* Item Preview */}
          <div className="flex flex-col items-center text-center gap-2 pt-2">
            <div className="flex items-center justify-center w-16 h-16 rounded-[24px] bg-[#10B981]/15 border border-[#4EDEA3]/40">
              {renderConfirmIcon()}
            </div>
            <h1
              id="store-purchase-confirm-title"
              className="font-home-headline text-[24px] leading-[30px] tracking-[-0.25px] font-bold text-[#EEF0FF] text-balance mt-1"
            >
              {itemName}
            </h1>
            <p className="font-home-body text-[14px] leading-[20px] font-medium text-[#A3ABC4] text-pretty">
              {description}
            </p>
          </div>

          {/* Price & Balance After */}
          <div className="grid grid-cols-2 gap-2.5 p-3.5 rounded-[20px] bg-[#131B2E]/90 border border-[#283044]">
            <div className="flex flex-col items-center gap-0.5">
              <span className="font-home-body text-[12px] leading-[16px] tracking-[0.1px] font-medium text-[#A3ABC4]">
                Price
              </span>
              <div className="flex items-center gap-1">
                {!isCoinPack && <CoinIcon className="w-4 h-4 shrink-0" />}
                <span
                  data-testid="store-purchase-price"
                  className={`font-home-mono text-[14px] leading-[18px] font-bold tabular-nums ${
                    isCoinPack ? 'text-[#4EDEA3]' : 'text-[#FFB95F]'
                  }`}
                >
                  {isCoinPack && priceLabel ? priceLabel : safePrice.toLocaleString('en-US')}
                </span>
              </div>
            </div>
            <div className="flex flex-col items-center gap-0.5 border-l border-[#283044]">
              <span className="font-home-body text-[12px] leading-[16px] tracking-[0.1px] font-medium text-[#A3ABC4]">
                Balance after
              </span>
              <div className="flex items-center gap-1">
                <CoinIcon className="w-4 h-4 shrink-0" />
                <span
                  data-testid="store-purchase-balance-after"
                  className="font-home-mono text-[14px] leading-[18px] font-bold text-[#EEF0FF] tabular-nums"
                >
                  {balanceAfter.toLocaleString('en-US')}
                </span>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              data-testid="store-purchase-buy-btn"
              disabled={isClosing || isSubmitting || !canAfford}
              onClick={() => void handleBuyClick()}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 rounded-[16px] bg-[#10B981] text-[#002113] font-home-headline text-[16px] leading-[22px] font-bold shadow-lg shadow-[#10B981]/25 border border-[#4EDEA3]/40 hover:bg-[#4EDEA3] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-45 disabled:hover:bg-[#10B981] disabled:active:scale-100 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
            >
              <span>{isSubmitting ? 'Saving...' : 'Buy'}</span>
            </button>

            <button
              type="button"
              data-testid="store-purchase-cancel-btn"
              disabled={isClosing || isSubmitting}
              onClick={beginClose}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-[16px] bg-[#222A3D]/80 text-[#EEF0FF] font-home-body text-[15px] leading-[20px] tracking-[0.1px] font-semibold border border-[#283044] hover:bg-[#2D3449] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
            >
              <span>Cancel</span>
            </button>
          </div>
        </section>
      ) : (
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="store-purchase-success-title"
          data-testid="store-purchase-done-modal"
          className={`relative z-10 w-full max-w-[398px] rounded-[24px] bg-[#171F33]/95 backdrop-blur-md border border-[#283044] shadow-2xl shadow-black/60 p-6 flex flex-col gap-5 ${
            isClosing ? 'animate-modal-out' : 'animate-modal-in'
          }`}
        >
          <button
            type="button"
            data-testid="store-purchase-done-x-btn"
            aria-label="Close Purchased"
            disabled={isClosing}
            onClick={beginClose}
            className="absolute top-3 right-3 z-20 inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#222A3D]/80 text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#2D3449] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
          >
            <CloseIcon className="w-5 h-5" />
          </button>

          <div className="flex flex-col items-center text-center gap-2 pt-2">
            <div className="flex items-center justify-center w-16 h-16 rounded-full bg-[#10B981]/20 border-2 border-[#4EDEA3] shadow-lg shadow-[#10B981]/25">
              <CheckCircleIcon className="w-9 h-9 text-[#4EDEA3]" />
            </div>
            <h2
              id="store-purchase-success-title"
              className="font-home-headline text-[24px] leading-[30px] tracking-[-0.25px] font-bold text-[#EEF0FF] text-balance mt-1"
            >
              Purchased!
            </h2>
            <p className="font-home-body text-[14px] leading-[20px] font-medium text-[#A3ABC4] text-pretty">
              {isCoinPack
                ? `${itemName} have been added to your wallet.`
                : `${itemName} is now in your collection.`}
            </p>
          </div>

          <div className="flex flex-col gap-2.5">
            {canEquip && onEquip ? (
              <>
                <button
                  type="button"
                  data-testid="store-purchase-equip-btn"
                  disabled={isClosing}
                  onClick={handleEquipClick}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 rounded-[16px] bg-[#10B981] text-[#002113] font-home-headline text-[16px] leading-[22px] font-bold shadow-lg shadow-[#10B981]/25 border border-[#4EDEA3]/40 hover:bg-[#4EDEA3] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
                >
                  <span>Equip now</span>
                </button>

                <button
                  type="button"
                  data-testid="store-purchase-close-btn"
                  disabled={isClosing}
                  onClick={beginClose}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-[16px] bg-[#222A3D]/80 text-[#EEF0FF] font-home-body text-[15px] leading-[20px] tracking-[0.1px] font-semibold border border-[#283044] hover:bg-[#2D3449] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
                >
                  <span>Close</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                data-testid="store-purchase-done-btn"
                disabled={isClosing}
                onClick={beginClose}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 rounded-[16px] bg-[#10B981] text-[#002113] font-home-headline text-[16px] leading-[22px] font-bold shadow-lg shadow-[#10B981]/25 border border-[#4EDEA3]/40 hover:bg-[#4EDEA3] active:scale-95 transition-transform duration-150 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <span>Done</span>
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
