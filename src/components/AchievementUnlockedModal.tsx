import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Award, Crown, Flame, Share2, Sparkles, Trophy, X, Zap } from 'lucide-react';
import {
  ACHIEVEMENT_TIMING_CONFIG,
  AchievementDefinition,
  AchievementIconId,
  buildAchievementShareText,
} from '../game/achievementsConfig';
import { soundEngine } from '../game/sound';
import {
  getDailyLexLaunchUrl,
  shareScorecardViaTelegram,
  telegramHaptics,
} from '../services/telegram/telegramApp';
import { CoinIcon } from './CoinIcon';

export interface AchievementUnlockedModalProps {
  achievement: AchievementDefinition;
  isTopModal?: boolean;
  onCloseComplete: () => void;
}

function renderAchievementGlyph(icon: AchievementIconId) {
  const baseClass = 'w-9 h-9 text-[#FFB95F]';
  switch (icon) {
    case 'trophy':
      return <Trophy className={`${baseClass} fill-[#FFB95F]/90`} aria-hidden="true" />;
    case 'bolt':
      return <Zap className={`${baseClass} fill-[#FFB95F]/90`} aria-hidden="true" />;
    case 'sparkles':
      return <Sparkles className={`${baseClass} fill-[#FFB95F]/90`} aria-hidden="true" />;
    case 'flame':
      return <Flame className={`${baseClass} fill-[#FFB95F]/90`} aria-hidden="true" />;
    case 'award':
      return <Award className={`${baseClass} fill-[#FFB95F]/25`} aria-hidden="true" />;
    case 'crown':
      return <Crown className={`${baseClass} fill-[#FFB95F]/90`} aria-hidden="true" />;
  }
}

export function AchievementUnlockedModal({
  achievement,
  isTopModal = true,
  onCloseComplete,
}: AchievementUnlockedModalProps) {
  const [isClosing, setIsClosing] = useState(false);
  const [shareState, setShareState] = useState<'idle' | 'copied' | 'shared'>('idle');
  const isClosingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const shareResetTimerRef = useRef<number | null>(null);
  const onCloseCompleteRef = useRef(onCloseComplete);

  useEffect(() => {
    onCloseCompleteRef.current = onCloseComplete;
  }, [onCloseComplete]);

  // Trigger soft chime (only if SFX unmuted) & short mobile vibration once when popup opens
  useEffect(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    isClosingRef.current = false;
    setIsClosing(false);
    setShareState('idle');
    soundEngine.playAchievement();
    telegramHaptics.success();
  }, [achievement.id]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      if (shareResetTimerRef.current !== null) window.clearTimeout(shareResetTimerRef.current);
    };
  }, []);

  const beginClose = useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onCloseCompleteRef.current();
    }, ACHIEVEMENT_TIMING_CONFIG.closeFadeMs);
  }, []);

  useEffect(() => {
    if (!isTopModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        beginClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [beginClose, isTopModal]);

  const handleShare = useCallback(async () => {
    const shareText = buildAchievementShareText(achievement);
    const launchUrl = getDailyLexLaunchUrl();
    const method = await shareScorecardViaTelegram({
      shareText,
      launchUrl,
      imageBlob: null,
      fileName: `dailylex-${achievement.id}.png`,
    });

    setShareState(method === 'clipboard' ? 'copied' : 'shared');
    if (shareResetTimerRef.current !== null) {
      window.clearTimeout(shareResetTimerRef.current);
    }
    shareResetTimerRef.current = window.setTimeout(() => {
      setShareState('idle');
    }, 2000);
  }, [achievement]);

  const rewardParts: string[] = [];
  if (achievement.rewardCoins > 0) {
    rewardParts.push(`+${achievement.rewardCoins} Coins`);
  }
  if (achievement.rewardXp > 0) {
    rewardParts.push(`+${achievement.rewardXp} XP`);
  }
  const rewardLabel = rewardParts.join(' · ') || '+0 Coins';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="achievement-title"
      data-testid="achievement-unlocked-modal"
      data-achievement-id={achievement.id}
      onClick={beginClose}
      className={`fixed inset-0 z-[56] flex items-center justify-center p-3 sm:p-4 bg-[#060E20]/70 backdrop-blur-md ${
        isClosing ? 'animate-backdrop-out pointer-events-none' : ''
      }`}
    >
      <section
        onClick={(e) => e.stopPropagation()}
        className={`relative z-10 w-full max-w-[398px] rounded-[24px] bg-[#171F33]/95 backdrop-blur-md border border-[#283044] shadow-2xl shadow-black/60 p-5 sm:p-6 flex flex-col gap-4 sm:gap-5 ${
          isClosing ? 'animate-modal-out' : 'animate-modal-in'
        }`}
      >
        {/* Close Button */}
        <button
          type="button"
          data-testid="achievement-close-btn"
          onClick={beginClose}
          aria-label="Close Achievement"
          className="absolute top-3 right-3 z-20 inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#222A3D]/80 text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#2D3449] active:scale-95 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        {/* Glowing Badge */}
        <div className="flex flex-col items-center text-center gap-2 pt-2">
          <span className="px-3 py-1 rounded-full bg-[#10B981]/15 border border-[#4EDEA3]/40 font-home-body text-[12px] leading-[16px] tracking-[0.3px] font-semibold text-[#4EDEA3]">
            Achievement Unlocked
          </span>

          <div
            key={achievement.id}
            className="relative overflow-hidden flex items-center justify-center w-20 h-20 rounded-[24px] bg-[#F59E0B]/20 border-2 border-[#FFB95F] shadow-xl shadow-[#F59E0B]/25 mt-2"
          >
            <span
              aria-hidden="true"
              className="animate-icon-shine-once pointer-events-none absolute inset-y-0 w-10 bg-gradient-to-r from-transparent via-white/35 to-transparent"
            />
            {renderAchievementGlyph(achievement.icon)}
          </div>

          <h1
            id="achievement-title"
            data-testid="achievement-modal-name"
            className="font-home-display text-[24px] leading-[30px] tracking-[-0.25px] font-bold text-[#EEF0FF] text-balance mt-2"
          >
            {achievement.name}
          </h1>
          <p
            data-testid="achievement-modal-description"
            className="font-home-body text-[14px] leading-[20px] font-medium text-[#A3ABC4] text-pretty"
          >
            {achievement.description}
          </p>
        </div>

        {/* Reward Coins / XP */}
        <div
          data-testid="achievement-modal-reward"
          className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-[20px] bg-[#131B2E]/90 border border-[#283044]"
        >
          <CoinIcon className="w-5 h-5 shrink-0" />
          <span className="font-home-mono text-[14px] leading-[18px] font-bold text-[#FFB95F] tabular-nums">
            {rewardLabel}
          </span>
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            data-testid="achievement-nice-btn"
            onClick={beginClose}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 rounded-[16px] bg-[#10B981] text-[#002113] font-home-display text-[16px] leading-[22px] font-bold shadow-lg shadow-[#10B981]/25 border border-[#4EDEA3]/40 hover:bg-[#4EDEA3] active:scale-95 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
          >
            <span>Nice</span>
          </button>

          <button
            type="button"
            data-testid="achievement-share-btn"
            onClick={() => void handleShare()}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-[16px] bg-[#222A3D]/80 text-[#EEF0FF] font-home-body text-[15px] leading-[20px] font-semibold border border-[#283044] hover:bg-[#2D3449] active:scale-95 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
          >
            <Share2 className="w-[18px] h-[18px] text-[#A3ABC4]" aria-hidden="true" />
            <span>
              {shareState === 'copied'
                ? 'Copied to Clipboard'
                : shareState === 'shared'
                ? 'Shared'
                : 'Share'}
            </span>
          </button>
        </div>
      </section>
    </div>
  );
}
