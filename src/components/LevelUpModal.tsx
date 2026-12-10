import React, { useCallback, useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { LEVEL_UP_CONFIG } from '../game/levelUpConfig';

import { MAX_PLAYER_LEVEL } from '../game/coinEconomyConfig';
import { CoinIcon } from './CoinIcon';

export interface LevelUpModalProps {
  level: number;
  currentXp: number;
  nextLevelXp?: number;
  coinsEarned?: number;
  isTopModal?: boolean;
  onClose: () => void;
}

export function LevelUpModal({
  level,
  currentXp,
  nextLevelXp = LEVEL_UP_CONFIG.nextLevelXpTarget,
  coinsEarned = LEVEL_UP_CONFIG.levelUpCoinReward,
  isTopModal = true,
  onClose,
}: LevelUpModalProps) {
  const dismissedRef = useRef(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    dismissedRef.current = false;
  }, [level]);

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

  const isMaxLevel = level >= MAX_PLAYER_LEVEL || nextLevelXp <= 0;
  const safeTarget = Math.max(1, nextLevelXp);
  const safeCurrent = Math.max(0, currentXp);
  const rawPct = isMaxLevel
    ? 100
    : Math.min(100, Math.max(0, (safeCurrent / safeTarget) * 100));
  const fillWidthPct = isMaxLevel ? 100 : Math.max(8, Math.round(rawPct));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="level-up-title"
      data-testid="level-up-modal"
      onClick={onClose}
      className="fixed inset-0 z-[58] flex items-center justify-center p-4 bg-[#060E20]/70 backdrop-blur-md"
    >
      <section
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in relative z-10 w-full max-w-[398px] rounded-[24px] bg-[#171F33]/95 backdrop-blur-md border border-[#283044] shadow-2xl shadow-black/60 p-6 flex flex-col gap-5"
      >
        {/* Close Button */}
        <button
          type="button"
          data-testid="level-up-close"
          onClick={onClose}
          aria-label="Close Level Up"
          className="absolute top-3 right-3 z-20 inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#222A3D]/80 text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#2D3449] active:scale-95 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        {/* Confetti Burst SVG & Glowing Level Badge */}
        <div className="relative flex flex-col items-center text-center gap-2 pt-3">
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute -top-2 inset-x-0 mx-auto w-52 h-24 opacity-80"
            viewBox="0 0 200 90"
            fill="none"
          >
            <rect
              x="26"
              y="18"
              width="7"
              height="7"
              rx="2"
              fill="#4EDEA3"
              transform="rotate(18 26 18)"
            />
            <rect
              x="164"
              y="14"
              width="7"
              height="7"
              rx="2"
              fill="#FFB95F"
              transform="rotate(-22 164 14)"
            />
            <circle cx="48" cy="52" r="3.5" fill="#FFB95F" />
            <circle cx="152" cy="48" r="3.5" fill="#4EDEA3" />
            <rect
              x="74"
              y="8"
              width="6"
              height="6"
              rx="1.5"
              fill="#4EDEA3"
              transform="rotate(35 74 8)"
            />
            <rect
              x="122"
              y="10"
              width="6"
              height="6"
              rx="1.5"
              fill="#FFB95F"
              transform="rotate(-15 122 10)"
            />
          </svg>

          <div className="relative flex items-center justify-center w-20 h-20 rounded-full bg-[#10B981]/20 border-2 border-[#4EDEA3] shadow-xl shadow-[#10B981]/30">
            <span
              data-testid="level-up-number"
              className="font-home-mono text-[36px] leading-[40px] tracking-[-0.75px] font-extrabold text-[#4EDEA3] tabular-nums"
            >
              {level}
            </span>
          </div>

          <h1
            id="level-up-title"
            className="font-home-display text-[24px] leading-[30px] tracking-[-0.25px] font-bold text-[#EEF0FF] text-balance mt-2"
          >
            {isMaxLevel ? 'Max Level Reached!' : 'Level Up!'}
          </h1>
          <p className="font-home-body text-[14px] leading-[20px] font-medium text-[#A3ABC4] text-pretty">
            {isMaxLevel
              ? `You reached Level ${MAX_PLAYER_LEVEL}, the highest level in DailyLex!`
              : `You reached Level ${level}. Keep solving daily puzzles to climb higher.`}
          </p>
        </div>

        {/* XP Progress Bar */}
        <div
          data-testid="level-up-xp-box"
          className="flex flex-col gap-2 p-3.5 rounded-[12px] bg-[#131B2E]/90 border border-[#283044]"
        >
          <div className="flex items-center justify-between">
            <span className="font-home-body text-[13px] leading-[18px] tracking-[0.2px] font-semibold text-[#EEF0FF]">
              Level {level}
            </span>
            <span className="font-home-mono text-[12px] leading-[16px] font-semibold text-[#4EDEA3] tabular-nums">
              {isMaxLevel ? 'MAX' : `${safeCurrent} / ${safeTarget} XP`}
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-[#2D3449] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#10B981] transition-[width] duration-300 ease-out"
              style={{ width: `${fillWidthPct}%` }}
            />
          </div>
        </div>

        {/* Reward Line */}
        <div
          data-testid="level-up-coins-strip"
          className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-[12px] bg-[#F59E0B]/15 border border-[#FFB95F]/35"
        >
          <CoinIcon className="w-5 h-5 shrink-0" />
          <span className="font-home-mono text-[14px] leading-[18px] font-bold text-[#FFB95F] tabular-nums">
            +{coinsEarned} Coins earned
          </span>
        </div>

        {/* Primary CTA */}
        <button
          type="button"
          data-testid="level-up-awesome-btn"
          onClick={onClose}
          className="w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 rounded-[12px] bg-[#10B981] text-[#002113] font-home-display text-[16px] leading-[22px] font-bold shadow-lg shadow-[#10B981]/25 border border-[#4EDEA3]/40 hover:bg-[#4EDEA3] active:scale-95 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
        >
          <span>Awesome</span>
        </button>
      </section>
    </div>
  );
}
