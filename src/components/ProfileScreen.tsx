import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Flame,
  Grid3X3,
  History,
  Medal,
  Pencil,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { AvatarId, PlayerProfile, getLevelInfo } from '../game/lexEngine';
import {
  copyTextToClipboard,
  formatPublicUidDisplay,
  normalizePublicUid,
} from '../game/publicUid';
import { computeWinRate } from '../game/statsManager';
import type { GuessDistribution } from '../services/storage/types';
import { telegramHaptics } from '../services/telegram/telegramApp';
import { CoinIcon } from './CoinIcon';
import { ChooseAvatarSheet } from './ChooseAvatarSheet';
import { PlayerAvatar } from './PlayerAvatar';
import { RankBadge } from './RankBadge';

interface ProfileScreenProps {
  profile: PlayerProfile & { guessDistribution?: GuessDistribution };
  playerName?: string | null;
  onBack: () => void;
  onOpenLeaderboard: () => void;
  onOpenStore?: () => void;
  onOpenRanks?: () => void;
  onEquipAvatar?: (avatarId: AvatarId) => boolean;
}

function formatPuzzleDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function ProfileScreen({
  profile,
  playerName,
  onBack,
  onOpenLeaderboard,
  onOpenStore,
  onOpenRanks,
  onEquipAvatar,
}: ProfileScreenProps) {
  const levelInfo = getLevelInfo(profile.xp);
  const validUid = normalizePublicUid(profile.publicUid);
  const uidDisplayText = formatPublicUidDisplay(profile.publicUid);
  const [uidCopied, setUidCopied] = useState(false);
  const [showAvatarPicker, setShowAvatarPicker] = useState(false);
  const copyResetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyResetTimerRef.current !== null) {
        window.clearTimeout(copyResetTimerRef.current);
      }
    };
  }, []);

  const handleCopyUid = async () => {
    if (!validUid) return;
    const ok = await copyTextToClipboard(validUid);
    if (!ok) return;
    telegramHaptics.tap();
    setUidCopied(true);
    if (copyResetTimerRef.current !== null) {
      window.clearTimeout(copyResetTimerRef.current);
    }
    copyResetTimerRef.current = window.setTimeout(() => {
      setUidCopied(false);
      copyResetTimerRef.current = null;
    }, 1500);
  };

  // User display name from Telegram (@username if present, else firstName, else Player)
  const displayName = playerName?.trim() ? playerName.trim() : 'Player';

  // XP Progress Ring calculations (circumference for r=28 is 175.9)
  const ringCircumference = 175.9;
  const safeProgress = levelInfo.isMaxLevel
    ? 100
    : Math.max(0, Math.min(100, levelInfo.xpProgress));
  const strokeDashoffset = ringCircumference - (safeProgress / 100) * ringCircumference;

  // Real win rate calculated from Daily Challenge stats only
  const winRate = computeWinRate(profile.gamesPlayed, profile.gamesWon);

  // Guess distribution metrics (Daily wins only)
  const buckets: (1 | 2 | 3 | 4 | 5 | 6)[] = [1, 2, 3, 4, 5, 6];
  const maxBucketCount = Math.max(
    ...buckets.map((b) => profile.guessDistribution?.[b] ?? 0),
    0
  );
  // Highest count bucket that gets highlighted in green (first bucket matching maxBucketCount > 0)
  const mostFrequentBucket =
    maxBucketCount > 0
      ? buckets.find((b) => (profile.guessDistribution?.[b] ?? 0) === maxBucketCount)
      : null;

  // Recent daily challenges only (last 3, strictly hiding answer words)
  const recentDailyPuzzles = (profile.history || [])
    .filter((entry) => entry.mode === 'daily')
    .slice(0, 3);

  return (
    <div className="relative min-h-[var(--tg-viewport-stable-height,100dvh)] w-full bg-[#0B1326] bg-lex-grid text-[#EEF0FF] font-home-body antialiased selection:bg-[#10B981] selection:text-[#002113] flex justify-center overflow-x-hidden">
      <div className="relative min-h-[var(--tg-viewport-stable-height,100dvh)] w-full max-w-[430px] mx-auto flex flex-col gap-4 overflow-hidden px-4 pt-3 pb-8">

        {/* Top Contextual Header (Back Arrow + Title, No bottom nav) */}
        <header className="relative z-10 grid grid-cols-3 items-center">
          <div className="justify-self-start">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to Home"
              className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#171F33]/80 backdrop-blur-md text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#222A3D] active:scale-95 transition-transform duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <h1 className="justify-self-center font-home-headline text-[20px] leading-[26px] font-bold text-[#EEF0FF]">
            Profile
          </h1>

          <div className="justify-self-end w-11 h-11" aria-hidden="true" />
        </header>

        {/* Section 1: Player Card */}
        <section aria-label="Player profile summary" className="relative z-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-1 rounded-2xl bg-[#10B981]/15 blur-xl"
          />
          <article className="relative px-3.5 py-4 sm:px-4 rounded-xl bg-[#171F33]/85 backdrop-blur-md border border-[#283044] shadow-xl shadow-black/40 flex flex-col gap-4">
            <div className="flex items-center gap-2.5 sm:gap-3">
              {/* 1. Avatar with Circular XP Progress Ring + Level Badge */}
              <div className="relative flex items-center justify-center w-16 h-16 shrink-0">
                <div
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full bg-[#10B981]/25 blur-md"
                />
                <svg
                  className="relative w-16 h-16 -rotate-90 pointer-events-none"
                  viewBox="0 0 64 64"
                  aria-hidden="true"
                >
                  <circle
                    cx="32"
                    cy="32"
                    r="28"
                    fill="none"
                    stroke="#283044"
                    strokeWidth="3.5"
                  />
                  <circle
                    cx="32"
                    cy="32"
                    r="28"
                    fill="none"
                    stroke="#4EDEA3"
                    strokeWidth="3.5"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap="round"
                    className="transition-all duration-500 ease-out"
                  />
                </svg>
                <div className="absolute inset-2 flex items-center justify-center rounded-full overflow-hidden">
                  <PlayerAvatar
                    avatarId={profile.activeAvatar}
                    className="w-full h-full object-cover rounded-full"
                  />
                </div>
                {/* Level Pill Badge */}
                <span
                  aria-label={`Level ${levelInfo.level}`}
                  className="absolute -bottom-1 -right-1 px-1.5 py-0.2 rounded-full bg-[#10B981] font-home-mono text-[10px] font-bold text-[#002113] border-2 border-[#171F33] shadow-md tabular-nums"
                >
                  L{levelInfo.level}
                </span>
              </div>

              {/* 2. Username & Public UID (vertically centered with avatar) */}
              <div className="flex-1 min-w-0 flex flex-col justify-center gap-1">
                <h2 className="font-home-headline text-[18px] sm:text-[19px] leading-[22px] sm:leading-[24px] font-bold text-[#EEF0FF] truncate">
                  {displayName}
                </h2>
                <div
                  data-testid="profile-uid-row"
                  className="flex items-center gap-1.5 min-w-0"
                >
                  <span
                    data-testid="profile-uid-value"
                    className={`font-home-mono text-[10.5px] sm:text-[11px] leading-[16px] font-medium tracking-normal sm:tracking-wide tabular-nums select-all truncate ${
                      validUid ? 'text-[#A3ABC4]' : 'text-[#A3ABC4]/65'
                    }`}
                  >
                    {uidDisplayText}
                  </span>
                  {validUid && (
                    <button
                      type="button"
                      data-testid="profile-uid-copy-btn"
                      onClick={() => void handleCopyUid()}
                      aria-label={uidCopied ? 'UID copied' : `Copy UID ${validUid}`}
                      className={`shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border font-home-body text-[10.5px] sm:text-[11px] leading-[14px] font-semibold active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${
                        uidCopied
                          ? 'bg-[#10B981]/20 border-[#4EDEA3]/60 text-[#4EDEA3]'
                          : 'bg-[#222A3D] hover:bg-[#2D3449] border-[#283044] text-[#A3ABC4] hover:text-[#EEF0FF]'
                      }`}
                    >
                      {uidCopied ? (
                        <>
                          <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span data-testid="profile-uid-copied-badge">Copied</span>
                        </>
                      ) : (
                        <Copy className="w-3 h-3 shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>
                <div className="pt-0.5 flex items-center">
                  <button
                    type="button"
                    data-testid="profile-edit-avatar-btn"
                    onClick={() => {
                      telegramHaptics.tap();
                      setShowAvatarPicker(true);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#222A3D]/70 hover:bg-[#2D3449] border border-[#283044] hover:border-[#4EDEA3]/45 font-home-body text-[11px] leading-[14px] font-medium text-[#A3ABC4] hover:text-[#EEF0FF] active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] whitespace-nowrap"
                  >
                    <Pencil className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                    <span>Edit Avatar</span>
                  </button>
                </div>
              </div>

              {/* 3. Larger Stacked Animated Rank Badge Tile */}
              <button
                type="button"
                data-testid="profile-rank-badge"
                onClick={() => {
                  telegramHaptics.tap();
                  onOpenRanks?.();
                }}
                aria-label={`Rank ${levelInfo.tier}. View rank progress`}
                className="shrink-0 relative overflow-hidden flex flex-col items-center justify-center gap-0.5 min-h-[72px] min-w-[76px] max-w-[96px] px-2 py-1.5 rounded-xl bg-[#222A3D]/85 hover:bg-[#2D3449] border border-[#FFB95F]/35 hover:border-[#4EDEA3]/55 active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <RankBadge
                  level={levelInfo.level}
                  size="medium"
                  className={
                    levelInfo.tier === 'Lex Grandmaster' ? 'w-14 h-[42px]' : 'w-12 h-12'
                  }
                />
                <span className="font-home-body text-[11px] leading-[13px] font-semibold text-[#FFB95F] text-center max-w-full truncate">
                  {levelInfo.tier}
                </span>
              </button>
            </div>

            {/* Level XP Progress Bar */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-home-body text-[12px] font-semibold text-[#A3ABC4]">
                  Level Progress
                </span>
                <span
                  data-testid="profile-xp-label"
                  className="font-home-mono text-[12px] font-bold text-[#4EDEA3] tabular-nums"
                >
                  {levelInfo.isMaxLevel
                    ? 'MAX'
                    : `${levelInfo.xpIntoLevel} / ${levelInfo.xpForNextLevel} XP to Level ${
                        levelInfo.level + 1
                      }`}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#2D3449] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#10B981] transition-all duration-500 ease-out"
                  style={{ width: `${safeProgress}%` }}
                />
              </div>
            </div>

            {/* Coin Balance & Current Streak Chips */}
            <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#283044]/80">
              <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#222A3D]/80 border border-[#283044]">
                <div className="flex items-center gap-1.5">
                  <CoinIcon className="w-4 h-4 shrink-0" />
                  <span className="font-home-body text-[12px] font-semibold text-[#A3ABC4]">
                    Coins
                  </span>
                </div>
                <span className="font-home-mono text-[14px] font-bold text-[#EEF0FF] tabular-nums">
                  {profile.coins.toLocaleString()}
                </span>
              </div>

              <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#222A3D]/80 border border-[#283044]">
                <div className="flex items-center gap-1.5">
                  <Flame
                    className="w-4 h-4 text-[#FFB95F] animate-flame-hot fill-[#FFB95F]"
                    aria-hidden="true"
                  />
                  <span className="font-home-body text-[12px] font-semibold text-[#A3ABC4]">
                    Streak
                  </span>
                </div>
                <span className="font-home-mono text-[14px] font-bold text-[#EEF0FF] tabular-nums">
                  {profile.streak}d
                </span>
              </div>
            </div>
          </article>
        </section>

        {/* Section 2: Key Stats (4 Cards in 2x2 Grid with Total Wins replacing duplicate streak) */}
        <section aria-label="Key statistics" className="relative z-10 grid grid-cols-2 gap-2.5">
          {/* Card 1: Games Played */}
          <article className="p-3.5 rounded-xl bg-[#171F33]/85 backdrop-blur-md border border-[#283044] flex items-center justify-between gap-2 shadow-lg shadow-black/30">
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="font-home-mono text-[20px] leading-[26px] font-bold text-[#EEF0FF] tabular-nums">
                {profile.gamesPlayed}
              </span>
              <span className="font-home-body text-[12px] font-semibold text-[#A3ABC4] truncate">
                Games Played
              </span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#222A3D] border border-[#283044] flex items-center justify-center shrink-0">
              <Grid3X3 className="w-5 h-5 text-[#4EDEA3]" aria-hidden="true" />
            </div>
          </article>

          {/* Card 2: Win Rate */}
          <article className="p-3.5 rounded-xl bg-[#171F33]/85 backdrop-blur-md border border-[#283044] flex items-center justify-between gap-2 shadow-lg shadow-black/30">
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="font-home-mono text-[20px] leading-[26px] font-bold text-[#4EDEA3] tabular-nums">
                {winRate}%
              </span>
              <span className="font-home-body text-[12px] font-semibold text-[#A3ABC4] truncate">
                Win Rate
              </span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#222A3D] border border-[#283044] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5 text-[#4EDEA3]" aria-hidden="true" />
            </div>
          </article>

          {/* Card 3: Total Wins (New box replacing duplicate streak) */}
          <article className="p-3.5 rounded-xl bg-[#171F33]/85 backdrop-blur-md border border-[#283044] flex items-center justify-between gap-2 shadow-lg shadow-black/30">
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="font-home-mono text-[20px] leading-[26px] font-bold text-[#EEF0FF] tabular-nums">
                {profile.gamesWon}
              </span>
              <span className="font-home-body text-[12px] font-semibold text-[#A3ABC4] truncate">
                Total Wins
              </span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#222A3D] border border-[#283044] flex items-center justify-center shrink-0">
              <Trophy className="w-5 h-5 text-[#FFB95F]" aria-hidden="true" />
            </div>
          </article>

          {/* Card 4: Best Streak */}
          <article className="p-3.5 rounded-xl bg-[#171F33]/85 backdrop-blur-md border border-[#283044] flex items-center justify-between gap-2 shadow-lg shadow-black/30">
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="font-home-mono text-[20px] leading-[26px] font-bold text-[#FFB95F] tabular-nums">
                {profile.maxStreak}{' '}
                <span className="text-[14px] font-normal">
                  {profile.maxStreak === 1 ? 'day' : 'days'}
                </span>
              </span>
              <span className="font-home-body text-[12px] font-semibold text-[#A3ABC4] truncate">
                Best Streak
              </span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#222A3D] border border-[#283044] flex items-center justify-center shrink-0">
              <Medal className="w-5 h-5 text-[#FFB95F]" aria-hidden="true" />
            </div>
          </article>
        </section>

        {/* Section 3: Guess Distribution (Daily Challenge wins only, No test buttons) */}
        <section aria-labelledby="dist-heading" className="relative z-10">
          <article className="p-4 rounded-xl bg-[#171F33]/85 backdrop-blur-md border border-[#283044] shadow-xl shadow-black/40 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="dist-heading"
                className="font-home-headline text-[16px] leading-[22px] font-bold text-[#EEF0FF]"
              >
                Guess Distribution
              </h2>
            </div>

            {profile.gamesWon === 0 ? (
              /* Automatic empty state for new players with 0 daily wins */
              <div className="flex flex-col gap-2">
                {buckets.map((guessNum) => (
                  <div key={guessNum} className="flex items-center gap-2.5">
                    <span className="w-3 font-home-mono text-[12px] text-[#A3ABC4] tabular-nums">
                      {guessNum}
                    </span>
                    <div className="flex-1 h-6 rounded bg-[#2D3449]/40 overflow-hidden">
                      <div className="h-full w-7 rounded bg-[#2D3449] px-2 flex items-center justify-center font-home-mono text-[12px] text-[#A3ABC4] tabular-nums">
                        0
                      </div>
                    </div>
                  </div>
                ))}
                <p className="text-center font-home-body text-[12px] text-[#A3ABC4] pt-1">
                  Play your first Daily Challenge to see your stats
                </p>
              </div>
            ) : (
              /* Active guess distribution bars */
              <div className="flex flex-col gap-2">
                {buckets.map((guessNum) => {
                  const count = profile.guessDistribution?.[guessNum] ?? 0;
                  const isLongest = guessNum === mostFrequentBucket;
                  const widthPercent =
                    maxBucketCount > 0 ? Math.max(10, Math.round((count / maxBucketCount) * 100)) : 10;

                  return (
                    <div key={guessNum} className="flex items-center gap-2.5">
                      <span
                        className={`w-3 font-home-mono text-[12px] tabular-nums font-bold ${
                          isLongest ? 'text-[#10B981]' : 'text-[#A3ABC4]'
                        }`}
                      >
                        {guessNum}
                      </span>
                      <div className="flex-1 h-6 rounded bg-[#2D3449]/50 overflow-hidden">
                        <div
                          className={`h-full rounded px-2 flex items-center justify-end font-home-mono text-[12px] font-bold tabular-nums transition-all duration-300 ${
                            isLongest
                              ? 'bg-[#10B981] text-[#002113]'
                              : 'bg-[#2D3449] text-[#EEF0FF]'
                          }`}
                          style={{ width: `${widthPercent}%` }}
                        >
                          {count}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </article>
        </section>

        {/* Section 4: Best Daily Score and Total Points */}
        <section aria-label="Score highlights" className="relative z-10 grid grid-cols-2 gap-2.5">
          <article className="p-4 rounded-xl bg-[#171F33]/85 backdrop-blur-md border border-[#283044] flex flex-col gap-1.5 shadow-lg shadow-black/30">
            <div className="flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-[#FFB95F]" aria-hidden="true" />
              <span className="font-home-body text-[12px] font-semibold text-[#A3ABC4]">
                Best Daily Score
              </span>
            </div>
            <span className="font-home-mono text-[24px] leading-[30px] font-bold text-[#EEF0FF] tabular-nums">
              {profile.bestScore.toLocaleString()}
            </span>
          </article>

          <article className="p-4 rounded-xl bg-[#171F33]/85 backdrop-blur-md border border-[#283044] flex flex-col gap-1.5 shadow-lg shadow-black/30">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#4EDEA3]" aria-hidden="true" />
              <span className="font-home-body text-[12px] font-semibold text-[#A3ABC4]">
                Total Points
              </span>
            </div>
            <span className="font-home-mono text-[24px] leading-[30px] font-bold text-[#4EDEA3] tabular-nums">
              {(profile.totalPoints ?? 0).toLocaleString()}
            </span>
          </article>
        </section>

        {/* Section 5: Past Scores Shortcut + Last 3 Results (Strictly Hiding Target Words) */}
        <section aria-labelledby="past-heading" className="relative z-10 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2
              id="past-heading"
              className="font-home-headline text-[16px] leading-[22px] font-bold text-[#EEF0FF]"
            >
              Recent Puzzles
            </h2>
            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="min-h-[44px] px-2 inline-flex items-center font-home-body text-[13px] font-semibold text-[#4EDEA3] hover:underline cursor-pointer"
            >
              See all
            </button>
          </div>

          {/* Tappable Past Scores Shortcut Card */}
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="w-full min-h-[48px] p-3.5 rounded-xl bg-[#171F33]/85 backdrop-blur-md border border-[#283044] flex items-center justify-between hover:bg-[#222A3D] active:scale-95 transition-transform duration-150 cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <History className="w-5 h-5 text-[#4EDEA3]" aria-hidden="true" />
              <span className="font-home-headline text-[15px] font-bold text-[#EEF0FF]">
                Past Scores
              </span>
            </div>
            <ChevronRight className="w-5 h-5 text-[#A3ABC4]" aria-hidden="true" />
          </button>

          {/* Last 3 Daily Results (Spoiler-Free: NEVER show the answer word) */}
          {recentDailyPuzzles.length === 0 ? (
            <div className="p-4 rounded-xl bg-[#131B2E]/90 border border-[#283044] text-center font-home-body text-[13px] text-[#A3ABC4]">
              No puzzles played yet
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {recentDailyPuzzles.map((entry) => (
                <div
                  key={`${entry.puzzleNumber}-${entry.dateKey}`}
                  className="px-3.5 py-2.5 rounded-lg bg-[#131B2E]/90 border border-[#283044] flex items-center justify-between"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-home-mono text-[13px] font-bold text-[#EEF0FF] tabular-nums">
                      #{entry.puzzleNumber}
                    </span>
                    <span className="font-home-body text-[12px] text-[#A3ABC4]">
                      {formatPuzzleDate(entry.dateKey)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`font-home-mono text-[13px] font-bold tabular-nums ${
                        entry.won ? 'text-[#EEF0FF]' : 'text-[#FFB4AB]'
                      }`}
                    >
                      {entry.won ? `${entry.guessesUsed}/6` : 'X/6'}
                    </span>
                    {entry.won ? (
                      <CheckCircle2
                        className="w-4 h-4 text-[#10B981]"
                        aria-label="Solved"
                      />
                    ) : (
                      <XCircle
                        className="w-4 h-4 text-[#FFB4AB]"
                        aria-label="Failed"
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <ChooseAvatarSheet
        isOpen={showAvatarPicker}
        ownedAvatars={profile.ownedAvatars}
        activeAvatar={profile.activeAvatar}
        onSelectAvatar={(avatarId) => {
          const equipped = onEquipAvatar?.(avatarId) ?? false;
          if (equipped) {
            setShowAvatarPicker(false);
          }
          return equipped;
        }}
        onOpenStore={() => onOpenStore?.()}
        onClose={() => setShowAvatarPicker(false)}
      />
    </div>
  );
}
