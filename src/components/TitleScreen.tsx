import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  BarChart3,
  Clock,
  Flame,
  Gift,
  History,
  Home,
  Play,
  Settings,
  Store,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  GameMode,
  PlayerProfile,
  getDailyPuzzleInfo,
  getLevelInfo,
} from '../game/lexEngine';
import { ACHIEVEMENTS_ENABLED } from '../game/achievementsConfig';
import { getStreakMilestoneRewardForDay } from '../game/coinEconomyConfig';
import {
  DailyRewardCycleRecord,
  DailyRewardDay,
  loadDailyRewardCycleRecord,
  resolveDailyRewardCycle,
  saveDailyRewardCycleRecord,
} from '../game/dailyRewardConfig';
import { CoinIcon } from './CoinIcon';
import { DailyRewardModal } from './DailyRewardModal';
import { PlayerAvatar } from './PlayerAvatar';
import { RankBadge } from './RankBadge';

interface TitleScreenProps {
  profile: PlayerProfile;
  puzzleNumber: number | null;
  dateKey?: string;
  formattedDate: string;
  secondsUntilMidnight: number;
  countdownText: string;
  dailyCompleted: boolean;
  todayRankLabel: string;
  dailyRewardClaimedToday: boolean;
  playerName?: string | null;
  playerId?: string | null;
  onStartGame: (mode: GameMode) => void;
  onOpenProfile: () => void;
  onOpenRanks?: () => void;
  onOpenLeaderboard: () => void;
  onOpenStore: () => void;
  onOpenSettings?: () => void;
  onClaimDailyReward: (
    coinsAwarded?: number,
    doubled?: boolean
  ) =>
    | Promise<{ claimed: boolean; coinsAwarded: number }>
    | { claimed: boolean; coinsAwarded: number };
}

type TeaserTileState = 'correct' | 'present' | 'absent';

interface TeaserTile {
  letter: string;
  state: TeaserTileState;
  delayMs: number;
}

const TEASER_ROWS: readonly (readonly TeaserTile[])[] = [
  [
    { letter: 'D', state: 'correct', delayMs: 40 },
    { letter: 'A', state: 'absent', delayMs: 110 },
    { letter: 'I', state: 'present', delayMs: 180 },
    { letter: 'L', state: 'correct', delayMs: 250 },
    { letter: 'Y', state: 'absent', delayMs: 320 },
  ],
  [
    { letter: 'L', state: 'present', delayMs: 390 },
    { letter: 'E', state: 'correct', delayMs: 460 },
    { letter: 'X', state: 'absent', delayMs: 530 },
    { letter: 'I', state: 'absent', delayMs: 600 },
    { letter: 'S', state: 'correct', delayMs: 670 },
  ],
];

const SECONDS_PER_DAY = 86_400;
const XP_RING_CIRCUMFERENCE = 119.4;

export function TitleScreen({
  profile,
  puzzleNumber,
  dateKey,
  formattedDate,
  secondsUntilMidnight,
  countdownText,
  dailyCompleted,
  todayRankLabel: _todayRankLabel,
  dailyRewardClaimedToday,
  playerName,
  playerId,
  onStartGame,
  onOpenProfile,
  onOpenRanks,
  onOpenLeaderboard,
  onOpenStore,
  onOpenSettings,
  onClaimDailyReward,
}: TitleScreenProps) {
  const levelInfo = getLevelInfo(profile.xp);
  const activeDateKey = dateKey ?? getDailyPuzzleInfo().dateKey;
  const [flippedIndices, setFlippedIndices] = useState<Set<string>>(() => new Set());
  const [notice, setNotice] = useState<string | null>(null);
  const [showDailyRewardModal, setShowDailyRewardModal] = useState(false);
  const [cycleRecord, setCycleRecord] = useState<DailyRewardCycleRecord>(() =>
    loadDailyRewardCycleRecord(playerId)
  );
  const [pendingNoticeAfterClose, setPendingNoticeAfterClose] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setCycleRecord(loadDailyRewardCycleRecord(playerId));
  }, [playerId]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const showHomeNotice = (msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
    }, 2200);
  };

  const togglePreviewTile = (key: string) => {
    setFlippedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const rewardCycle = resolveDailyRewardCycle(
    cycleRecord,
    activeDateKey,
    dailyRewardClaimedToday
  );
  const effectiveDailyRewardClaimed = dailyRewardClaimedToday || rewardCycle.claimedToday;

  const handleDailyRewardClick = () => {
    if (effectiveDailyRewardClaimed) {
      showHomeNotice('Daily reward already claimed today');
      return;
    }
    setPendingNoticeAfterClose(null);
    setShowDailyRewardModal(true);
  };

  const handleDailyRewardClaim = async (options: {
    day: DailyRewardDay;
    coinsAwarded: number;
    doubled: boolean;
  }): Promise<boolean> => {
    const result = await onClaimDailyReward(options.coinsAwarded, options.doubled);
    if (!result.claimed) {
      showHomeNotice('Daily reward already claimed today');
      setShowDailyRewardModal(false);
      return false;
    }
    const nextRecord: DailyRewardCycleRecord = {
      lastClaimDateKey: activeDateKey,
      lastClaimedDay: options.day,
    };
    saveDailyRewardCycleRecord(nextRecord, playerId);
    setCycleRecord(nextRecord);
    setPendingNoticeAfterClose(
      options.doubled
        ? `+${result.coinsAwarded} coins claimed (2x bonus)!`
        : `+${result.coinsAwarded} coins claimed!`
    );
    return true;
  };

  const handleDailyRewardCompleteClose = () => {
    setShowDailyRewardModal(false);
    if (pendingNoticeAfterClose) {
      showHomeNotice(pendingNoticeAfterClose);
      setPendingNoticeAfterClose(null);
    }
  };

  // Dynamic XP progress ring offset (119.4 circumference, r=19)
  const xpRingProgress = levelInfo.isMaxLevel ? 100 : levelInfo.xpProgress;
  const xpRingOffset = Number(
    (XP_RING_CIRCUMFERENCE * (1 - xpRingProgress / 100)).toFixed(1)
  );

  // Elapsed fraction of current local calendar day for progress bar
  const clampedRemaining = Math.max(0, Math.min(SECONDS_PER_DAY, secondsUntilMidnight));
  const dayProgressPercent = Math.max(
    4,
    Math.min(100, Math.round(((SECONDS_PER_DAY - clampedRemaining) / SECONDS_PER_DAY) * 100))
  );

  // Next upcoming streak milestone (7, 14, 30, then every 15 days: 45, 60, 75...)
  const claimedSet = new Set(profile.claimedStreakMilestones ?? []);
  const nextMilestoneDay = (() => {
    for (const fixedDay of [7, 14, 30]) {
      if (profile.streak < fixedDay || !claimedSet.has(fixedDay)) {
        return fixedDay;
      }
    }
    let recurringDay = 45;
    while (profile.streak >= recurringDay && claimedSet.has(recurringDay)) {
      recurringDay += 15;
    }
    return recurringDay;
  })();
  const nextMilestoneReward = getStreakMilestoneRewardForDay(nextMilestoneDay) ?? {
    xp: 30,
    coins: 100,
  };
  const prevMilestoneDay =
    nextMilestoneDay <= 7
      ? 0
      : nextMilestoneDay <= 14
      ? 7
      : nextMilestoneDay <= 30
      ? 14
      : nextMilestoneDay - 15;
  const milestoneSpan = Math.max(1, nextMilestoneDay - prevMilestoneDay);
  const milestonePct = Math.max(
    0,
    Math.min(100, Math.round(((profile.streak - prevMilestoneDay) / milestoneSpan) * 100))
  );

  return (
    <div className="relative min-h-[var(--tg-viewport-stable-height,100dvh)] w-full bg-[#0B1326] bg-lex-grid text-[#EEF0FF] font-home-body antialiased selection:bg-[#10B981] selection:text-[#002113] flex justify-center overflow-x-hidden">
      <div className="relative min-h-[var(--tg-viewport-stable-height,100dvh)] w-full max-w-[430px] mx-auto flex flex-col justify-between overflow-hidden px-4 pt-3 pb-4">
        {/* Faint floating background letters pattern */}
        <svg
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 w-full h-full opacity-[0.04]"
          viewBox="0 0 390 844"
          fill="none"
        >
          <text
            x="24"
            y="100"
            fill="#EEF0FF"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="800"
            fontSize="42"
            transform="rotate(-12 24 100)"
          >
            D
          </text>
          <text
            x="330"
            y="160"
            fill="#EEF0FF"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="800"
            fontSize="36"
            transform="rotate(12 330 160)"
          >
            L
          </text>
          <text
            x="18"
            y="340"
            fill="#EEF0FF"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="800"
            fontSize="32"
            transform="rotate(6 18 340)"
          >
            X
          </text>
          <text
            x="338"
            y="640"
            fill="#EEF0FF"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="800"
            fontSize="44"
            transform="rotate(-8 338 640)"
          >
            E
          </text>
          <text
            x="34"
            y="750"
            fill="#EEF0FF"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="800"
            fontSize="30"
            transform="rotate(14 34 750)"
          >
            S
          </text>
        </svg>

        {/* Non-shifting floating Home notice toast */}
        {notice && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-[#171F33]/95 backdrop-blur-md border border-[#4EDEA3]/45 text-[#EEF0FF] font-home-body text-[13px] font-semibold shadow-xl shadow-black/50 whitespace-nowrap"
          >
            {notice}
          </div>
        )}

        {/* Main vertical flow */}
        <div className="relative z-10 flex flex-col gap-3.5">
          {/* 1. Top Stats Bar (Avatar+XP+Level, Streak, Rank, Coins — NO Settings button at top) */}
          <header className="flex items-center justify-between gap-2 animate-card-in">
            <button
              type="button"
              onClick={onOpenProfile}
              aria-label={`${playerName ? `${playerName}, ` : ''}Player profile, Level ${levelInfo.level}`}
              className="relative flex items-center justify-center w-11 h-11 shrink-0 rounded-full hover:scale-105 active:scale-95 transition-transform duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] cursor-pointer"
            >
              <svg
                className="absolute inset-0 w-11 h-11 -rotate-90"
                viewBox="0 0 44 44"
                aria-hidden="true"
              >
                <circle
                  cx="22"
                  cy="22"
                  r="19"
                  fill="none"
                  stroke="#283044"
                  strokeWidth="2.5"
                />
                <circle
                  cx="22"
                  cy="22"
                  r="19"
                  fill="none"
                  stroke="#4EDEA3"
                  strokeWidth="2.5"
                  strokeDasharray={XP_RING_CIRCUMFERENCE}
                  strokeDashoffset={xpRingOffset}
                  strokeLinecap="round"
                />
              </svg>
              <PlayerAvatar
                avatarId={profile.activeAvatar}
                className="w-9 h-9 rounded-full object-cover"
              />
              <span
                role="status"
                aria-label="Online"
                className="absolute top-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-[#4EDEA3] ring-2 ring-[#0B1326]"
              />
              <span
                data-testid="title-level"
                className="absolute -bottom-1 px-1.5 py-0 rounded-full bg-[#2D3449] border border-[#4EDEA3]/50 font-home-mono text-[11px] font-semibold leading-tight text-[#4EDEA3]"
              >
                L{levelInfo.level}
              </span>
            </button>

            <div className="flex items-center gap-1.5 min-w-0">
              {/* Streak Pill with flickering animated fire icon */}
              <span
                data-testid="title-streak"
                role="status"
                aria-label={`${profile.streak} day streak`}
                className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded-full bg-[#171F33]/80 backdrop-blur-md border border-[#283044] shadow-sm"
              >
                <Flame
                  className="w-4 h-4 text-[#FFB95F] fill-[#F59E0B] animate-flame-hot shrink-0"
                  aria-hidden="true"
                />
                <span className="font-home-mono text-[14px] font-bold leading-[18px] text-[#EEF0FF] tabular-nums">
                  {profile.streak}
                </span>
              </span>

              {/* Rank Badge Button -> Opens Rank Screen */}
              <button
                type="button"
                data-testid="title-rank"
                onClick={() => onOpenRanks?.()}
                aria-label={`Rank ${levelInfo.tier}. View rank progress`}
                className="inline-flex items-center gap-1 min-h-[44px] px-2.5 py-1 rounded-full bg-[#171F33]/80 backdrop-blur-md border border-[#283044] hover:bg-[#222A3D] hover:border-[#4EDEA3]/55 active:scale-95 transition-all duration-150 shadow-sm min-w-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <RankBadge level={levelInfo.level} size="small" />
                <span className="font-home-mono text-[12px] font-bold leading-[18px] text-[#EEF0FF] truncate max-w-[96px]">
                  {levelInfo.tier}
                </span>
              </button>

              {/* Coins Pill with animated shine sweep */}
              <span
                data-testid="title-coins"
                role="status"
                aria-label={`${profile.coins} coins`}
                className="relative overflow-hidden inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded-full bg-[#171F33]/80 backdrop-blur-md border border-[#283044] shadow-sm shrink-0"
              >
                <span className="relative inline-flex items-center justify-center overflow-hidden rounded-full shrink-0">
                  <CoinIcon className="w-4 h-4" />
                  <span
                    aria-hidden="true"
                    className="coin-shine-sweep pointer-events-none absolute inset-0 w-2 bg-[#EEF0FF]/70 blur-sm"
                  />
                </span>
                <span className="font-home-mono text-[14px] font-bold leading-[18px] text-[#EEF0FF] tabular-nums">
                  {profile.coins.toLocaleString('en-US')}
                </span>
              </span>
            </div>
          </header>

          {/* 2. Hero Area: 2x2 Tile Mark + Wordmark + Puzzle Number & Date */}
          <section className="flex flex-col items-center text-center pt-1 animate-card-in">
            <div className="flex items-center gap-3 mb-1.5">
              <div
                className="grid grid-cols-2 gap-1 p-1 rounded-[12px] bg-[#171F33] border border-[#283044] shadow-md"
                aria-hidden="true"
              >
                <span className="w-4 h-4 rounded-[6px] bg-[#10B981] text-[#002113] font-home-display text-[11px] font-bold flex items-center justify-center">
                  D
                </span>
                <span className="w-4 h-4 rounded-[6px] bg-[#F59E0B] text-[#2A1700] font-home-display text-[11px] font-bold flex items-center justify-center">
                  L
                </span>
                <span className="w-4 h-4 rounded-[6px] bg-[#2D3449] border border-[#283044]" />
                <span className="w-4 h-4 rounded-[6px] bg-[#10B981]/60 border border-[#4EDEA3]/40" />
              </div>
              <h1 className="font-home-display text-[28px] leading-[34px] tracking-[-0.5px] font-extrabold text-[#EEF0FF]">
                DailyLex
              </h1>
            </div>
            <p className="font-home-mono text-[12px] leading-[16px] font-semibold text-[#A3ABC4] tabular-nums">
              {puzzleNumber !== null ? `Puzzle #${puzzleNumber} · ` : ''}
              {formattedDate}
            </p>
          </section>

          {/* 3. Teaser Letter Tiles: DAILY / LEXIS with staggered flip animation */}
          <section aria-label="Daily teaser tiles" className="flex flex-col items-center gap-2 py-1">
            {TEASER_ROWS.map((row, rIdx) => (
              <div key={rIdx} className="grid grid-cols-5 gap-2">
                {row.map((tile, cIdx) => {
                  const key = `${rIdx}-${cIdx}`;
                  const isToggled = flippedIndices.has(key);
                  const stateClass = isToggled
                    ? 'bg-[#2D3449] border-[#4EDEA3]/40 text-[#EEF0FF] shadow-sm'
                    : tile.state === 'correct'
                    ? 'bg-[#10B981] border-[#4EDEA3]/50 text-[#002113] shadow-md shadow-[#10B981]/20'
                    : tile.state === 'present'
                    ? 'bg-[#F59E0B] border-[#FFB95F]/50 text-[#2A1700] shadow-md shadow-[#F59E0B]/20'
                    : 'bg-[#222A3D] border-[#283044] text-[#EEF0FF] shadow-sm';

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => togglePreviewTile(key)}
                      aria-label={`Preview tile ${tile.letter}`}
                      style={{ animationDelay: `${tile.delayMs}ms` }}
                      className={`animate-tile-flip w-12 h-12 rounded-[12px] border font-home-display text-[20px] leading-[26px] font-bold flex items-center justify-center transition-transform duration-150 hover:scale-105 active:scale-95 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${stateClass}`}
                    >
                      {tile.letter}
                    </button>
                  );
                })}
              </div>
            ))}
          </section>

          {/* 4. Status Card: Countdown + Streak Milestone + XP Progress Bar above Play Daily CTA */}
          <article className="animate-card-in p-3.5 rounded-[20px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] shadow-xl shadow-black/40 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-[18px] h-[18px] text-[#4EDEA3] shrink-0" aria-hidden="true" />
                <span className="font-home-body text-[13px] leading-[18px] font-semibold text-[#A3ABC4]">
                  Next puzzle in
                </span>
              </div>
              <span
                data-testid="home-countdown"
                className="font-home-mono text-[14px] leading-[18px] font-bold text-[#EEF0FF] tabular-nums"
              >
                {countdownText}
              </span>
            </div>

            <div className="w-full h-1.5 rounded-full bg-[#2D3449] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#10B981] transition-[width] duration-700 ease-out"
                style={{ width: `${dayProgressPercent}%` }}
              />
            </div>

            {/* Streak Milestone Progress Row */}
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#283044]/60">
              <span className="font-home-body text-[12px] leading-[16px] font-semibold text-[#A3ABC4] shrink-0">
                {nextMilestoneDay}-Day Milestone
              </span>
              <div
                className="flex-1 max-w-[116px] h-1.5 rounded-full bg-[#2D3449] overflow-hidden"
                aria-label={`${profile.streak} of ${nextMilestoneDay} days toward streak milestone`}
              >
                <div
                  className="h-full rounded-full bg-[#FFB95F] transition-[width] duration-500 ease-out"
                  style={{ width: `${Math.max(profile.streak > 0 ? 8 : 0, milestonePct)}%` }}
                />
              </div>
              <span
                data-testid="home-milestone-reward"
                title={`Reach a ${nextMilestoneDay}-day streak for +${nextMilestoneReward.coins} coins & +${nextMilestoneReward.xp} XP`}
                className="font-home-mono text-[12px] leading-[16px] font-semibold text-[#FFB95F] tabular-nums shrink-0"
              >
                +{nextMilestoneReward.coins}c · +{nextMilestoneReward.xp} XP
              </span>
            </div>

            {/* Level & XP Progress Bar inside main status card */}
            <div
              data-testid="home-xp-section"
              className="flex flex-col gap-1.5 pt-2 border-t border-[#283044]/60"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <RankBadge level={levelInfo.level} size="small" />
                  <span
                    data-testid="home-rank-name"
                    className="font-home-body text-[12px] leading-[16px] font-semibold text-[#EEF0FF] truncate"
                  >
                    {levelInfo.tier} · Lv.{levelInfo.level}
                  </span>
                </div>
                <span
                  data-testid="home-xp-label"
                  className="font-home-mono text-[12px] leading-[16px] font-bold text-[#4EDEA3] tabular-nums shrink-0"
                >
                  {levelInfo.isMaxLevel
                    ? 'MAX'
                    : `${levelInfo.xpIntoLevel} / ${levelInfo.xpForNextLevel} XP`}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#2D3449] overflow-hidden">
                <div
                  data-testid="home-xp-bar"
                  className="h-full rounded-full bg-[#4EDEA3] transition-[width] duration-500 ease-out"
                  style={{ width: `${levelInfo.isMaxLevel ? 100 : levelInfo.xpProgress}%` }}
                />
              </div>
            </div>
          </article>

          {/* 5. Primary CTA with Soft Breathing Glow */}
          <div className="relative animate-card-in">
            <div
              aria-hidden="true"
              className="animate-cta-glow pointer-events-none absolute -inset-1 rounded-[20px] bg-[#10B981]/30 blur-lg"
            />
            <button
              type="button"
              data-start="true"
              onClick={() => onStartGame('daily')}
              className="relative w-full inline-flex items-center justify-center gap-2.5 min-h-[56px] px-6 py-3.5 rounded-[20px] bg-[#10B981] text-[#002113] font-home-display text-[16px] leading-[22px] font-bold shadow-lg shadow-[#10B981]/30 border border-[#4EDEA3]/50 hover:bg-[#4EDEA3] active:scale-[0.98] transition-all duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] cursor-pointer"
            >
              {dailyCompleted ? (
                <Trophy className="w-5 h-5 shrink-0" aria-hidden="true" />
              ) : (
                <Play className="w-5 h-5 fill-current shrink-0" aria-hidden="true" />
              )}
              <span>{dailyCompleted ? "View Today's Result" : 'Play Daily Challenge'}</span>
            </button>
          </div>

          {/* 6. Secondary Row: Practice Mode & Rankings */}
          <div className="grid grid-cols-2 gap-2.5 animate-card-in">
            <button
              type="button"
              onClick={() => onStartGame('practice')}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-3 py-3 rounded-[16px] bg-[#171F33]/80 backdrop-blur-md text-[#EEF0FF] font-home-body text-[13px] leading-[18px] font-semibold border border-[#283044] hover:bg-[#222A3D] active:scale-[0.98] transition-all duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] cursor-pointer"
            >
              <Zap className="w-4 h-4 text-[#4EDEA3] shrink-0" aria-hidden="true" />
              <span>Practice Mode</span>
            </button>

            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-3 py-3 rounded-[16px] bg-[#171F33]/80 backdrop-blur-md text-[#EEF0FF] font-home-body text-[13px] leading-[18px] font-semibold border border-[#283044] hover:bg-[#222A3D] active:scale-[0.98] transition-all duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] cursor-pointer"
            >
              <BarChart3 className="w-4 h-4 text-[#FFB95F] shrink-0" aria-hidden="true" />
              <span>Rankings</span>
            </button>
          </div>

          {/* 7. Row of Small Cards: Past Scores, Achievements, Daily Reward */}
          <div className="grid grid-cols-3 gap-2.5 animate-card-in">
            <button
              type="button"
              onClick={onOpenProfile}
              className="flex flex-col items-center justify-center gap-1.5 min-h-[80px] px-2 py-3 rounded-[16px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] hover:bg-[#222A3D] active:scale-[0.98] transition-all duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] cursor-pointer"
            >
              <History className="w-5 h-5 text-[#4EDEA3]" aria-hidden="true" />
              <span className="font-home-body text-[12px] leading-[16px] font-semibold text-[#EEF0FF]">
                Past Scores
              </span>
            </button>

            {ACHIEVEMENTS_ENABLED ? (
              <button
                type="button"
                onClick={() => showHomeNotice('Achievements — Coming soon')}
                className="flex flex-col items-center justify-center gap-1.5 min-h-[80px] px-2 py-3 rounded-[16px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] hover:bg-[#222A3D] active:scale-[0.98] transition-all duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] cursor-pointer"
              >
                <Award className="w-5 h-5 text-[#FFB95F]" aria-hidden="true" />
                <span className="font-home-body text-[12px] leading-[16px] font-semibold text-[#EEF0FF]">
                  Achievements
                </span>
              </button>
            ) : (
              <div
                data-testid="home-achievements-coming-soon"
                aria-label="Achievements, Coming soon"
                className="flex flex-col items-center justify-center gap-1 min-h-[80px] px-2 py-2.5 rounded-[16px] bg-[#131B2E]/75 border border-[#283044]/80 opacity-85 select-none"
              >
                <Award className="w-5 h-5 text-[#A3ABC4]" aria-hidden="true" />
                <span className="font-home-body text-[12px] leading-[16px] font-semibold text-[#EEF0FF]">
                  Achievements
                </span>
                <span className="font-home-body text-[11px] leading-[15px] font-medium text-[#A3ABC4]">
                  Coming Soon
                </span>
              </div>
            )}

            <button
              type="button"
              data-testid="daily-reward-card"
              onClick={handleDailyRewardClick}
              className={`relative flex flex-col items-center justify-center gap-1 min-h-[80px] px-2 py-2.5 rounded-[16px] bg-[#171F33]/80 backdrop-blur-md border hover:bg-[#222A3D] active:scale-[0.98] transition-all duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] cursor-pointer ${
                effectiveDailyRewardClaimed ? 'border-[#283044]' : 'border-[#FFB95F]/50'
              }`}
            >
              {!effectiveDailyRewardClaimed && (
                <span
                  aria-label="Reward ready to claim"
                  className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-[#FFB4AB] ring-2 ring-[#0B1326]"
                />
              )}
              <Gift
                className={`w-5 h-5 ${
                  effectiveDailyRewardClaimed ? 'text-[#A3ABC4]' : 'text-[#FFB95F]'
                }`}
                aria-hidden="true"
              />
              <span className="font-home-body text-[12px] leading-[16px] font-semibold text-[#EEF0FF]">
                Daily Reward
              </span>
              {effectiveDailyRewardClaimed ? (
                <span className="px-2 py-0.5 rounded-full bg-[#222A3D] text-[#A3ABC4] font-home-body text-[11px] leading-[15px] font-semibold border border-[#283044]">
                  Claimed
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-[#F59E0B] text-[#2A1700] font-home-body text-[11px] leading-[15px] font-bold shadow-sm shadow-[#F59E0B]/40">
                  Claim
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Bottom Shell: Navigation + Footer Hint */}
        <footer className="relative z-10 flex flex-col gap-2.5 pt-3">
          <nav aria-label="Primary navigation">
            <div
              role="tablist"
              aria-label="Bottom navigation"
              className="grid grid-cols-4 gap-1 p-1.5 rounded-[20px] bg-[#131B2E]/95 backdrop-blur-md border border-[#283044] shadow-lg shadow-black/40"
            >
              <button
                type="button"
                role="tab"
                aria-selected="true"
                tabIndex={0}
                onClick={() => setNotice(null)}
                className="flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-[12px] bg-[#10B981]/15 text-[#4EDEA3] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <Home className="w-5 h-5" aria-hidden="true" />
                <span className="font-home-body text-[12px] leading-[16px] font-semibold">
                  Home
                </span>
              </button>

              <button
                type="button"
                role="tab"
                data-testid="nav-leaderboard-tab"
                aria-selected="false"
                tabIndex={-1}
                onClick={onOpenLeaderboard}
                className="flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-[12px] text-[#A3ABC4] hover:text-[#EEF0FF] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <Trophy className="w-5 h-5" aria-hidden="true" />
                <span className="font-home-body text-[12px] leading-[16px] font-semibold">
                  Leaderboard
                </span>
              </button>

              <button
                type="button"
                role="tab"
                data-testid="nav-store-tab"
                aria-selected="false"
                tabIndex={-1}
                onClick={onOpenStore}
                className="flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-[12px] text-[#A3ABC4] hover:text-[#EEF0FF] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <Store className="w-5 h-5" aria-hidden="true" />
                <span className="font-home-body text-[12px] leading-[16px] font-semibold">
                  Store
                </span>
              </button>

              <button
                type="button"
                role="tab"
                data-testid="nav-settings-tab"
                aria-selected="false"
                tabIndex={-1}
                onClick={() => {
                  if (onOpenSettings) onOpenSettings();
                  else showHomeNotice('Settings — Coming soon');
                }}
                className="flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-[12px] text-[#A3ABC4] hover:text-[#EEF0FF] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <Settings className="w-5 h-5" aria-hidden="true" />
                <span className="font-home-body text-[12px] leading-[16px] font-semibold">
                  Settings
                </span>
              </button>
            </div>
          </nav>

          <p className="text-center font-home-body text-[12px] leading-[16px] font-medium text-[#A3ABC4]">
            Type or tap letters · Enter to submit · Backspace to delete
          </p>
        </footer>
      </div>

      {showDailyRewardModal && (
        <DailyRewardModal
          activeDay={rewardCycle.activeDay}
          completedDays={rewardCycle.completedDays}
          dayCoins={rewardCycle.dayCoins}
          doubleCoins={rewardCycle.doubleCoins}
          onClaim={handleDailyRewardClaim}
          onCompleteClose={handleDailyRewardCompleteClose}
          onDismiss={() => setShowDailyRewardModal(false)}
        />
      )}
    </div>
  );
}
