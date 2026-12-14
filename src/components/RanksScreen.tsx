import React, { useEffect, useState } from 'react';
import { ArrowLeft, Crown, Home, Sparkles, Zap } from 'lucide-react';
import { getLevelInfo } from '../game/lexEngine';
import {
  formatRankLevelRange,
  getNextRankMilestone,
  getRankOverviewItems,
} from '../game/rankBadgeHelpers';
import { CoinIcon } from './CoinIcon';
import { RankBadge } from './RankBadge';

export type RanksSubView = 'overview' | 'all';

export interface RanksScreenProps {
  xp: number;
  origin?: 'title' | 'profile';
  subView?: RanksSubView;
  onChangeSubView?: (next: RanksSubView) => void;
  onBack: () => void;
  onBackToHome: () => void;
}

export function RanksScreen({
  xp,
  origin = 'title',
  subView,
  onChangeSubView,
  onBack,
  onBackToHome,
}: RanksScreenProps) {
  const [internalView, setInternalView] = useState<RanksSubView>('overview');
  const activeView = subView ?? internalView;

  useEffect(() => {
    if (subView === undefined) {
      setInternalView('overview');
    }
  }, [subView, origin]);

  const setView = (next: RanksSubView) => {
    if (onChangeSubView) {
      onChangeSubView(next);
    } else {
      setInternalView(next);
    }
  };

  const levelInfo = getLevelInfo(xp);
  const milestone = getNextRankMilestone(levelInfo.level);
  const items = getRankOverviewItems(levelInfo.level);
  const unlockedCount = items.filter((item) => item.status !== 'locked').length;

  const safeProgress = levelInfo.isMaxLevel
    ? 100
    : Math.max(0, Math.min(100, levelInfo.xpProgress));
  const originBackLabel = origin === 'profile' ? 'Back to Profile' : 'Back to Home';

  return (
    <div
      data-testid="ranks-screen"
      data-ranks-view={activeView}
      className="relative min-h-[var(--tg-viewport-stable-height,100dvh)] w-full bg-[#0B1326] bg-lex-grid text-[#EEF0FF] font-home-body antialiased selection:bg-[#10B981] selection:text-[#002113] flex justify-center overflow-x-hidden"
    >
      <div className="relative min-h-[var(--tg-viewport-stable-height,100dvh)] w-full max-w-[430px] mx-auto flex flex-col gap-4 overflow-hidden px-4 pt-3 pb-8">
        {activeView === 'overview' ? (
          <>
            {/* Top Contextual Header */}
            <header className="relative z-10 grid grid-cols-3 items-center gap-2">
              <div className="justify-self-start">
                <button
                  type="button"
                  data-testid="ranks-back-btn"
                  onClick={onBack}
                  aria-label={originBackLabel}
                  className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#171F33]/80 backdrop-blur-md text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#222A3D] active:scale-95 transition-transform duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-col items-center text-center min-w-0">
                <h1 className="font-home-headline text-[20px] leading-[26px] font-bold text-[#EEF0FF] truncate">
                  Your Rank
                </h1>
              </div>

              <div className="justify-self-end w-11 h-11" aria-hidden="true" />
            </header>

            {/* First View: Player's Current Rank Progress Only */}
            <main className="relative z-10 flex-1 flex flex-col justify-between gap-4">
              <div className="flex flex-col gap-4">
                {/* Large Center Current Rank Badge + Name + Level Range */}
                <section
                  aria-label="Current rank summary"
                  data-testid="ranks-current-hero"
                  className="relative rounded-[20px] bg-[#171F33]/85 backdrop-blur-md border border-[#283044] px-4 py-6 flex flex-col items-center text-center gap-3 shadow-xl shadow-black/40 overflow-hidden"
                >
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute top-4 w-44 h-44 rounded-full blur-3xl ${
                      milestone.isMaxRank ? 'bg-[#FFB95F]/20' : 'bg-[#10B981]/20'
                    }`}
                  />

                  <div className="relative z-10 flex items-center justify-center py-1">
                    <RankBadge rank={milestone.currentRank.id} size="large" />
                  </div>

                  <div className="relative z-10 flex flex-col items-center gap-1">
                    <h2
                      data-testid="ranks-current-name"
                      className="font-home-display text-[28px] leading-[34px] tracking-[-0.4px] font-extrabold text-[#EEF0FF] text-balance"
                    >
                      {milestone.currentRank.name}
                    </h2>
                    <p
                      data-testid="ranks-current-range"
                      className="font-home-mono text-[13px] leading-[18px] font-semibold text-[#4EDEA3] tabular-nums"
                    >
                      {formatRankLevelRange(milestone.currentRank)}
                    </p>
                  </div>
                </section>

                {/* Current Level & XP Progress Bar */}
                <section
                  aria-label="Level XP progress"
                  data-testid="ranks-xp-card"
                  className="p-4 rounded-[16px] bg-[#171F33]/85 backdrop-blur-md border border-[#283044] flex flex-col gap-2.5 shadow-lg shadow-black/30"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      data-testid="ranks-current-level"
                      className="font-home-headline text-[15px] leading-[20px] font-bold text-[#EEF0FF] tabular-nums"
                    >
                      Level {levelInfo.level}
                    </span>
                    <span
                      data-testid="ranks-xp-label"
                      className="font-home-mono text-[13px] leading-[18px] font-bold text-[#4EDEA3] tabular-nums"
                    >
                      {levelInfo.isMaxLevel
                        ? 'MAX'
                        : `${levelInfo.xpIntoLevel} / ${levelInfo.xpForNextLevel} XP`}
                    </span>
                  </div>

                  <div
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={safeProgress}
                    aria-label="Level XP progress"
                    className="w-full h-2.5 rounded-full bg-[#2D3449] overflow-hidden"
                  >
                    <div
                      data-testid="ranks-xp-bar"
                      className="h-full rounded-full bg-[#10B981] transition-all duration-500 ease-out"
                      style={{ width: `${safeProgress}%` }}
                    />
                  </div>

                  <p className="font-home-body text-[12px] leading-[16px] font-medium text-[#A3ABC4] tabular-nums">
                    {levelInfo.isMaxLevel
                      ? 'Maximum level reached'
                      : `${Math.max(0, levelInfo.xpForNextLevel - levelInfo.xpIntoLevel)} XP needed for Level ${
                          levelInfo.level + 1
                        }`}
                  </p>
                </section>

                {/* Next Rank Milestone Card (or MAX state on Lex Grandmaster) */}
                {!milestone.isMaxRank && milestone.nextRank ? (
                  <section
                    aria-label="Next rank milestone"
                    data-testid="ranks-next-milestone-card"
                    className="p-4 rounded-[16px] bg-[#171F33]/85 backdrop-blur-md border border-[#283044] flex flex-col gap-3 shadow-lg shadow-black/30"
                  >
                    <span className="font-home-body text-[12px] leading-[16px] font-semibold text-[#A3ABC4]">
                      Next Rank Milestone
                    </span>

                    <div className="flex items-center gap-3.5">
                      <div className="shrink-0 flex items-center justify-center">
                        <RankBadge
                          rank={milestone.nextRank.id}
                          size="medium"
                          className={
                            milestone.nextRank.id === 'lex_grandmaster'
                              ? 'w-20 h-[60px]'
                              : 'w-16 h-16'
                          }
                        />
                      </div>

                      <div className="flex flex-col gap-0.5 min-w-0">
                        <h3
                          data-testid="ranks-next-name"
                          className="font-home-display text-[17px] leading-[22px] font-bold text-[#EEF0FF] truncate"
                        >
                          {milestone.nextRank.name}
                        </h3>
                        <p
                          data-testid="ranks-next-unlock"
                          className="font-home-mono text-[12px] leading-[16px] font-semibold text-[#A3ABC4] tabular-nums"
                        >
                          Unlocks at Level {milestone.unlockLevel}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#283044]/70">
                      <div
                        data-testid="ranks-next-reward-xp"
                        className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-[12px] bg-[#10B981]/15 border border-[#4EDEA3]/35"
                      >
                        <Zap className="w-4 h-4 text-[#4EDEA3] fill-current shrink-0" aria-hidden="true" />
                        <span className="font-home-mono text-[13px] leading-[18px] font-bold text-[#4EDEA3] tabular-nums">
                          +{milestone.bonusXp} XP
                        </span>
                      </div>

                      <div
                        data-testid="ranks-next-reward-coins"
                        className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-[12px] bg-[#F59E0B]/15 border border-[#FFB95F]/35"
                      >
                        <CoinIcon className="w-4 h-4 shrink-0" />
                        <span className="font-home-mono text-[13px] leading-[18px] font-bold text-[#FFB95F] tabular-nums">
                          +{milestone.bonusCoins} Coins
                        </span>
                      </div>
                    </div>
                  </section>
                ) : (
                  <section
                    aria-label="Maximum rank achieved"
                    data-testid="ranks-milestone-max"
                    className="p-4 rounded-[16px] bg-gradient-to-b from-[#1A2238]/95 to-[#1E1B16]/90 border border-[#FFB95F]/55 flex items-center justify-between gap-3 shadow-lg shadow-black/40"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-[#3D2B14]/80 border border-[#FFB95F]/55 flex items-center justify-center shrink-0 text-[#FFB95F]">
                        <Crown className="w-6 h-6 fill-current" aria-hidden="true" />
                      </div>
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <span className="font-home-display text-[16px] leading-[22px] font-bold text-[#FFB95F] truncate">
                          Lex Grandmaster
                        </span>
                        <span className="font-home-body text-[12px] leading-[16px] text-[#A3ABC4]">
                          Highest rank achieved
                        </span>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F59E0B]/20 border border-[#FFB95F]/65 font-home-mono text-[12px] font-bold text-[#FFB95F] shrink-0">
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>MAX</span>
                    </span>
                  </section>
                )}
              </div>

              {/* Single Clear View All Button at Bottom */}
              <div className="pt-2">
                <button
                  type="button"
                  data-testid="ranks-view-all-btn"
                  onClick={() => setView('all')}
                  className="w-full inline-flex items-center justify-center min-h-[52px] px-6 py-3 rounded-[16px] bg-[#10B981] text-[#002113] font-home-display text-[16px] leading-[22px] font-bold shadow-lg shadow-[#10B981]/25 border border-[#4EDEA3]/50 hover:bg-[#4EDEA3] active:scale-[0.98] transition-all duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] cursor-pointer"
                >
                  View All
                </button>
              </div>
            </main>
          </>
        ) : (
          <>
            {/* View All Header: Back to First View + Back to Home */}
            <header className="relative z-10 flex items-center justify-between gap-2">
              <button
                type="button"
                data-testid="ranks-all-back-btn"
                onClick={() => setView('overview')}
                aria-label="Back to Your Rank"
                className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#171F33]/80 backdrop-blur-md text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#222A3D] active:scale-95 transition-transform duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              </button>

              <div className="flex flex-col items-center text-center min-w-0">
                <h1 className="font-home-headline text-[20px] leading-[26px] font-bold text-[#EEF0FF] truncate">
                  All Ranks
                </h1>
                <p className="font-home-body text-[11px] leading-[14px] font-medium text-[#A3ABC4] tabular-nums">
                  Level {levelInfo.level} · {unlockedCount} / 11
                </p>
              </div>

              <button
                type="button"
                data-testid="ranks-home-btn"
                onClick={onBackToHome}
                aria-label="Back to Home"
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-full bg-[#171F33]/80 backdrop-blur-md text-[#EEF0FF] border border-[#283044] hover:bg-[#222A3D] active:scale-95 transition-transform duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] cursor-pointer shrink-0"
              >
                <Home className="w-4 h-4 text-[#4EDEA3]" aria-hidden="true" />
                <span className="font-home-body text-[12px] font-semibold">Home</span>
              </button>
            </header>

            {/* 11 Ranks Grid in Ascending Order (Newbie -> Lex Grandmaster) */}
            <main
              aria-label="All 11 ranks"
              data-testid="ranks-all-grid"
              className="relative z-10 grid grid-cols-2 gap-3"
            >
              {items.map(({ rank, status, isNext, levelRangeLabel }) => {
                const isLocked = status === 'locked';
                const isCurrent = status === 'current';
                const isPassed = status === 'unlocked';
                const isGrandmaster = rank.id === 'lex_grandmaster';

                return (
                  <article
                    key={rank.id}
                    data-testid={`rank-card-${rank.id}`}
                    data-status={status}
                    data-is-next={isNext ? 'true' : 'false'}
                    className={`relative rounded-[18px] p-3.5 flex flex-col justify-between gap-2.5 backdrop-blur-md transition-colors overflow-hidden ${
                      isCurrent
                        ? isGrandmaster
                          ? 'col-span-2 bg-gradient-to-b from-[#1A2238]/95 to-[#1E1B16]/90 border-2 border-[#FFB95F] shadow-[0_0_30px_rgba(255,185,95,0.28)]'
                          : 'col-span-2 bg-[#171F33]/95 border-2 border-[#4EDEA3] shadow-[0_0_28px_rgba(78,222,163,0.24)]'
                        : isPassed
                        ? 'bg-[#171F33]/75 border border-[#283044] opacity-75'
                        : 'bg-[#131B2E]/80 border border-[#283044] opacity-75'
                    }`}
                  >
                    {isCurrent && (
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-0 ${
                          isGrandmaster
                            ? 'bg-radial from-[#FFB95F]/15 via-transparent to-transparent'
                            : 'bg-radial from-[#4EDEA3]/15 via-transparent to-transparent'
                        }`}
                      />
                    )}

                    {/* Card Top Meta Row */}
                    <div className="relative z-10 flex items-center justify-between gap-1.5">
                      <span
                        className={`font-home-mono text-[11px] leading-[14px] font-semibold tabular-nums ${
                          isCurrent && isGrandmaster ? 'text-[#FFB95F]' : 'text-[#A3ABC4]'
                        }`}
                      >
                        {levelRangeLabel}
                      </span>

                      {isCurrent ? (
                        <span
                          className={`px-2 py-0.5 rounded-full font-home-mono text-[10px] leading-[14px] font-bold ${
                            isGrandmaster
                              ? 'bg-[#F59E0B]/20 border border-[#FFB95F]/65 text-[#FFB95F]'
                              : 'bg-[#10B981]/20 border border-[#4EDEA3]/60 text-[#4EDEA3]'
                          }`}
                        >
                          Current
                        </span>
                      ) : isPassed ? (
                        <span className="font-home-mono text-[10px] leading-[14px] font-semibold text-[#4EDEA3]">
                          Done
                        </span>
                      ) : isNext ? (
                        <span className="font-home-mono text-[10px] leading-[14px] font-semibold text-[#FFB95F]">
                          Next
                        </span>
                      ) : null}
                    </div>

                    {/* Emblem Stage (Current is Large; Passed shows Done tick; Ahead shows Lock badge) */}
                    <div
                      className={`relative z-10 flex items-center justify-center py-1 ${
                        isCurrent ? 'min-h-[168px]' : 'min-h-[104px]'
                      }`}
                    >
                      <RankBadge
                        rank={rank.id}
                        size={isCurrent ? 'large' : 'medium'}
                        locked={isLocked}
                        done={isPassed}
                        showLockBadge={isLocked}
                        className={!isCurrent && isGrandmaster ? 'w-28 h-[84px]' : undefined}
                      />
                    </div>

                    {/* Rank Name Plate */}
                    <div
                      className={`relative z-10 w-full py-1.5 px-2.5 rounded-[10px] text-center border ${
                        isCurrent
                          ? isGrandmaster
                            ? 'bg-[#3D2B14]/85 border-[#FFB95F]/65 text-[#FFB95F]'
                            : 'bg-[#10B981]/15 border-[#4EDEA3]/55 text-[#4EDEA3]'
                          : isPassed
                          ? 'bg-[#222A3D]/85 border-[#283044] text-[#EEF0FF]'
                          : 'bg-[#1A2236]/80 border-[#283044]/70 text-[#A3ABC4]'
                      }`}
                    >
                      <span
                        className={`font-home-display block truncate font-bold ${
                          isCurrent ? 'text-[16px] leading-[22px]' : 'text-[13px] leading-[18px]'
                        }`}
                      >
                        {rank.name}
                      </span>
                    </div>

                    {/* Next Rank Only Rewards */}
                    {isNext && !milestone.isMaxRank && (
                      <div
                        data-testid={`rank-card-rewards-${rank.id}`}
                        className="relative z-10 flex items-center justify-center gap-2 pt-1 font-home-mono text-[11px] leading-[14px] font-bold tabular-nums"
                      >
                        <span className="inline-flex items-center gap-1 text-[#4EDEA3]">
                          <Zap className="w-3 h-3 fill-current shrink-0" aria-hidden="true" />
                          +{milestone.bonusXp} XP
                        </span>
                        <span className="text-[#6F778E]" aria-hidden="true">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#FFB95F]">
                          <CoinIcon className="w-3 h-3 shrink-0" />
                          +{milestone.bonusCoins}
                        </span>
                      </div>
                    )}
                  </article>
                );
              })}
            </main>
          </>
        )}
      </div>
    </div>
  );
}
