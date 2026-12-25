import React, { useCallback, useEffect, useRef } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { AvatarId } from '../game/lexEngine';
import { UnnotifiedStarOrder, getStarOrderDisplayTitle } from '../game/starPayments';
import { CoinIcon } from './CoinIcon';
import { PlayerAvatar } from './PlayerAvatar';

interface StarsSuccessModalProps {
  order: UnnotifiedStarOrder;
  isTopModal?: boolean;
  onClose: () => void;
}

export function StarsSuccessModal({
  order,
  isTopModal = true,
  onClose,
}: StarsSuccessModalProps) {
  const dismissedRef = useRef(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    dismissedRef.current = false;
  }, [order.orderId]);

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

  const isCoinPack = order.itemType === 'coin_pack';
  const title = isCoinPack
    ? `${order.coinsAmount.toLocaleString('en-US')} coins added`
    : `${getStarOrderDisplayTitle(order)} unlocked`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stars-success-title"
      data-testid="stars-success-modal"
      onClick={handleClose}
      className="fixed inset-0 z-[72] flex items-center justify-center p-4 bg-[#060E20]/80 backdrop-blur-md"
    >
      <section
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in relative z-10 w-full max-w-[380px] rounded-[24px] bg-[#171F33]/95 backdrop-blur-md border border-[#4EDEA3]/45 shadow-2xl shadow-black/70 p-6 flex flex-col gap-5"
      >
        <button
          type="button"
          data-testid="stars-success-close"
          onClick={handleClose}
          aria-label="Close purchase confirmation"
          className="absolute top-3 right-3 z-20 inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#222A3D]/80 text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#2D3449] active:scale-95 transition-transform duration-150 cursor-pointer"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        <div className="flex flex-col items-center text-center gap-2 pt-2">
          {isCoinPack ? (
            <div className="w-16 h-16 rounded-full bg-[#10B981]/15 border border-[#4EDEA3]/50 flex items-center justify-center text-[#4EDEA3] shadow-lg shadow-[#10B981]/15">
              <CheckCircle2 className="w-8 h-8" aria-hidden="true" />
            </div>
          ) : (
            <div className="w-20 h-20 rounded-full bg-[#10B981]/15 border-2 border-[#4EDEA3]/60 flex items-center justify-center p-1 shadow-lg shadow-[#10B981]/20">
              <PlayerAvatar
                avatarId={order.itemId as AvatarId}
                className="w-full h-full rounded-full object-cover"
              />
            </div>
          )}

          <h2
            id="stars-success-title"
            className="font-home-display text-[22px] leading-[28px] tracking-[-0.25px] font-bold text-[#EEF0FF] mt-1"
          >
            {title}
          </h2>

          <p className="font-home-body text-[14px] leading-[20px] font-medium text-[#A3ABC4]">
            {isCoinPack
              ? 'Your Telegram Stars purchase is complete and credited to your balance.'
              : 'You can now equip this avatar from Profile or Settings.'}
          </p>
        </div>

        <div className="flex items-center justify-center gap-2 py-3 px-4 rounded-[12px] bg-[#F59E0B]/15 border border-[#FFB95F]/35">
          {isCoinPack ? (
            <>
              <CoinIcon className="w-5 h-5 shrink-0" />
              <span className="font-home-mono text-[16px] leading-[20px] font-bold text-[#FFB95F] tabular-nums">
                +{order.coinsAmount.toLocaleString('en-US')} Coins
              </span>
            </>
          ) : (
            <span className="font-home-body text-[14px] leading-[20px] font-semibold text-[#4EDEA3]">
              Added to your collection
            </span>
          )}
        </div>

        <button
          type="button"
          data-testid="stars-success-done"
          onClick={handleClose}
          className="w-full inline-flex items-center justify-center gap-2 min-h-[50px] px-6 py-3 rounded-[12px] bg-[#10B981] text-[#002113] font-home-display text-[16px] font-bold shadow-lg shadow-[#10B981]/25 border border-[#4EDEA3]/40 hover:bg-[#4EDEA3] active:scale-95 transition-transform duration-150 cursor-pointer"
        >
          <span>Awesome</span>
        </button>
      </section>
    </div>
  );
}
