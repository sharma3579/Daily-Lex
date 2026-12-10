import React from 'react';
import { ArrowLeft, CheckCircle2, Lock } from 'lucide-react';
import { getRankOverviewItems } from '../game/rankBadgeHelpers';
import { RankBadge } from './RankBadge';

export interface RanksScreenProps {
  currentLevel: number;
  onBack: () => void;
}

export function RanksScreen({ currentLevel, onBack }: RanksScreenProps) {
  const items = getRankOverviewItems(currentLevel);
  const unlockedCount = items.filter((item) => item.status !== 'locked').length;
  const standardRanks = items.slice(0, 10);
  const grandmasterItem = items[10];

  return (
    <div
      data-testid="ranks-screen"
      className="relative min-h-[var(--tg-viewport-stable-height,100dvh)] w-full bg-[#0B1326] bg-lex-grid text-[#EEF0FF] font-home-body antialiased selection:bg-[#10B981] selection:text-[#002113] flex justify-center overflow-x-hidden"
    >
      <div className="relative min-h-[var(--tg-viewport-stable-height,100dvh)] w-full max-w-[430px] mx-auto flex flex-col gap-4 overflow-hidden px-4 pt-3 pb-8">
        {/* Top Contextual Header */}
        <header className="relative z-10 flex items-center justify-between gap-2">
          <button
            type="button"
            data-testid="ranks-back-btn"
            onClick={onBack}
            aria-label="Back to Profile"
            className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#171F33]/80 backdrop-blur-md text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#222A3D] active:scale-95 transition-transform duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>

          <div className="flex flex-col items-center text-center min-w-0">
            <h1 className="font-home-headline text-[20px] leading-[26px] font-bold text-[#EEF0FF] truncate">
              Rank Emblems
            </h1>
            <p className="font-home-body text-[11px] leading-[14px] font-medium text-[#A3ABC4]">
              Level {currentLevel} · 11 Prestige Tiers
            </p>
          </div>

          <span
            data-testid="ranks-unlocked-count"
            className="inline-flex items-center justify-center min-h-[34px] px-2.5 py-1 rounded-full bg-[#10B981]/15 border border-[#4EDEA3]/45 font-home-mono text-[12px] font-bold text-[#4EDEA3] tabular-nums shrink-0"
          >
            {unlockedCount} / 11
          </span>
        </header>

        {/* 11 Ranks Overview Grid */}
        <main
          aria-label="All 11 rank badges"
          className="relative z-10 grid grid-cols-2 gap-3"
        >
          {standardRanks.map(({ rank, status, levelRangeLabel }) => {
            const isLocked = status === 'locked';
            const isCurrent = status === 'current';
            const isUnlocked = status === 'unlocked';

            return (
              <article
                key={rank.id}
                data-testid={`rank-card-${rank.id}`}
                data-status={status}
                className={`relative rounded-[16px] p-3 flex flex-col justify-between gap-2.5 backdrop-blur-md transition-colors ${
                  isCurrent
                    ? 'bg-[#171F33]/95 border-2 border-[#4EDEA3] shadow-[0_0_24px_rgba(78,222,163,0.16)]'
                    : isUnlocked
                    ? 'bg-[#171F33]/85 border border-[#4EDEA3]/35 shadow-lg shadow-black/30'
                    : 'bg-[#131B2E]/80 border border-[#283044] opacity-70'
                }`}
              >
                {/* Card Top Meta Row */}
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-home-mono text-[11px] leading-[14px] font-semibold text-[#A3ABC4] tabular-nums">
                    {levelRangeLabel}
                  </span>

                  {isCurrent ? (
                    <span className="px-2 py-0.5 rounded-full bg-[#10B981]/20 border border-[#4EDEA3]/60 font-home-mono text-[10px] leading-[14px] font-bold text-[#4EDEA3]">
                      Current
                    </span>
                  ) : isUnlocked ? (
                    <CheckCircle2
                      className="w-4 h-4 text-[#4EDEA3] shrink-0"
                      aria-label="Unlocked"
                    />
                  ) : (
                    <Lock
                      className="w-3.5 h-3.5 text-[#6F778E] shrink-0"
                      aria-label="Locked"
                    />
                  )}
                </div>

                {/* Emblem Stage */}
                <div className="flex items-center justify-center py-1 min-h-[86px]">
                  <RankBadge
                    rank={rank.id}
                    size="medium"
                    locked={isLocked}
                    showLockBadge={false}
                  />
                </div>

                {/* Rank Name Plate */}
                <div
                  className={`w-full py-1.5 px-2 rounded-[10px] text-center border ${
                    isCurrent
                      ? 'bg-[#10B981]/15 border-[#4EDEA3]/55 text-[#4EDEA3]'
                      : isUnlocked
                      ? 'bg-[#222A3D]/90 border-[#283044] text-[#EEF0FF]'
                      : 'bg-[#1A2236]/80 border-[#283044]/70 text-[#A3ABC4]'
                  }`}
                >
                  <span className="font-home-display text-[13px] leading-[18px] font-bold block truncate">
                    {rank.name}
                  </span>
                </div>
              </article>
            );
          })}

          {/* Ultimate Rank 11: Lex Grandmaster spanning full width */}
          {grandmasterItem && (
            <article
              key={grandmasterItem.rank.id}
              data-testid={`rank-card-${grandmasterItem.rank.id}`}
              data-status={grandmasterItem.status}
              className={`col-span-2 relative rounded-[18px] p-3.5 flex flex-col justify-between gap-2.5 backdrop-blur-md ${
                grandmasterItem.status === 'current'
                  ? 'bg-gradient-to-b from-[#1A2238]/95 to-[#1E1B16]/90 border-2 border-[#FFB95F] shadow-[0_0_28px_rgba(255,185,95,0.22)]'
                  : grandmasterItem.status === 'unlocked'
                  ? 'bg-gradient-to-b from-[#171F33]/95 to-[#1D1B1A]/90 border border-[#FFB95F]/65 shadow-lg shadow-black/40'
                  : 'bg-[#131B2E]/85 border border-[#FFB95F]/25 opacity-75'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-home-mono text-[11px] leading-[14px] font-semibold text-[#FFB95F] tabular-nums">
                  {grandmasterItem.levelRangeLabel} · Ultimate Rank
                </span>

                {grandmasterItem.status === 'current' ? (
                  <span className="px-2 py-0.5 rounded-full bg-[#F59E0B]/20 border border-[#FFB95F]/65 font-home-mono text-[10px] leading-[14px] font-bold text-[#FFB95F]">
                    Current
                  </span>
                ) : grandmasterItem.status === 'unlocked' ? (
                  <CheckCircle2
                    className="w-4 h-4 text-[#FFB95F] shrink-0"
                    aria-label="Unlocked"
                  />
                ) : (
                  <Lock
                    className="w-3.5 h-3.5 text-[#A3ABC4] shrink-0"
                    aria-label="Locked"
                  />
                )}
              </div>

              <div className="flex items-center justify-center py-1 min-h-[104px]">
                <RankBadge
                  rank={grandmasterItem.rank.id}
                  size="medium"
                  locked={grandmasterItem.status === 'locked'}
                  showLockBadge={false}
                />
              </div>

              <div
                className={`w-full py-2 px-3 rounded-[10px] text-center border ${
                  grandmasterItem.status === 'locked'
                    ? 'bg-[#251E15]/60 border-[#FFB95F]/25 text-[#FFB95F]/75'
                    : 'bg-[#3D2B14]/80 border-[#FFB95F]/60 text-[#FFB95F]'
                }`}
              >
                <span className="font-home-display text-[14px] leading-[18px] font-bold">
                  {grandmasterItem.rank.name}
                </span>
              </div>
            </article>
          )}
        </main>
      </div>
    </div>
  );
}
