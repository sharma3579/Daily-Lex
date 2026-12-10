import React, { useCallback, useEffect, useRef } from 'react';
import { X, Zap } from 'lucide-react';
import type { RankId } from '../game/coinEconomyConfig';
import { formatRankLevelRange, getRankById } from '../game/rankBadgeHelpers';
import { CoinIcon } from './CoinIcon';
import { RankBadge } from './RankBadge';

export interface RankUpModalProps {
  completedRankId: RankId;
  completedRankName: string;
  newRankId: RankId;
  newRankName: string;
  bonusXp: number;
  bonusCoins: number;
  isTopModal?: boolean;
  onClose: () => void;
}

export function RankUpModal({
  completedRankId,
  completedRankName,
  newRankId,
  newRankName,
  bonusXp,
  bonusCoins,
  isTopModal = true,
  onClose,
}: RankUpModalProps) {
  const dismissedRef = useRef(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    dismissedRef.current = false;
  }, [newRankId, completedRankId]);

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

  const isGrandmasterMastery = completedRankId === 'lex_grandmaster';
  const rankConfig = getRankById(newRankId);
  const levelRange = formatRankLevelRange(rankConfig);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rank-up-title"
      data-testid="rank-up-modal"
      onClick={onClose}
      className="fixed inset-0 z-[58] flex items-center justify-center p-4 bg-[#060E20]/80 backdrop-blur-md"
    >
      <section
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in relative z-10 w-full max-w-[398px] rounded-[24px] bg-[#171F33]/95 backdrop-blur-md border border-[#FFB95F]/45 shadow-2xl shadow-black/70 p-6 flex flex-col gap-5"
      >
        <button
          type="button"
          data-testid="rank-up-close"
          onClick={onClose}
          aria-label="Close Rank Up"
          className="absolute top-3 right-3 z-20 inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#222A3D]/80 text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#2D3449] active:scale-95 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        <div className="relative flex flex-col items-center text-center gap-2 pt-2">
          <div className="flex items-center justify-center py-1">
            <RankBadge rank={newRankId} size="large" />
          </div>

          <div className="flex items-center justify-center gap-1.5 mt-1">
            <span className="px-2.5 py-0.5 rounded-full bg-[#222A3D] border border-[#FFB95F]/40 font-home-mono text-[11px] font-bold uppercase tracking-wider text-[#FFB95F]">
              Rank Up
            </span>
            <span
              data-testid="rank-up-level-range"
              className="px-2.5 py-0.5 rounded-full bg-[#131B2E] border border-[#283044] font-home-mono text-[11px] font-bold text-[#4EDEA3] tabular-nums"
            >
              {levelRange}
            </span>
          </div>

          <h1
            id="rank-up-title"
            data-testid="rank-up-name"
            className="font-home-display text-[24px] leading-[30px] tracking-[-0.25px] font-bold text-[#EEF0FF] text-balance mt-0.5"
          >
            {newRankName}
          </h1>

          <p className="font-home-body text-[14px] leading-[20px] font-medium text-[#A3ABC4] text-pretty">
            {isGrandmasterMastery
              ? 'You mastered Lex Grandmaster at Level 100 and earned the ultimate completion bonus.'
              : `You completed ${completedRankName} and ascended to ${newRankName}!`}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div
            data-testid="rank-up-xp-strip"
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-[12px] bg-[#10B981]/15 border border-[#4EDEA3]/35"
          >
            <Zap className="w-4 h-4 text-[#4EDEA3] fill-current shrink-0" aria-hidden="true" />
            <span className="font-home-mono text-[14px] leading-[18px] font-bold text-[#4EDEA3] tabular-nums">
              +{bonusXp} XP
            </span>
          </div>

          <div
            data-testid="rank-up-coins-strip"
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-[12px] bg-[#F59E0B]/15 border border-[#FFB95F]/35"
          >
            <CoinIcon className="w-4 h-4 shrink-0" />
            <span className="font-home-mono text-[14px] leading-[18px] font-bold text-[#FFB95F] tabular-nums">
              +{bonusCoins} Coins
            </span>
          </div>
        </div>

        <button
          type="button"
          data-testid="rank-up-awesome-btn"
          onClick={onClose}
          className="w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 rounded-[12px] bg-[#10B981] text-[#002113] font-home-display text-[16px] leading-[22px] font-bold shadow-lg shadow-[#10B981]/25 border border-[#4EDEA3]/40 hover:bg-[#4EDEA3] active:scale-95 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
        >
          <span>Awesome</span>
        </button>
      </section>
    </div>
  );
}
