import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Eye,
  EyeOff,
  Flame,
  Home,
  Lightbulb,
  Settings,
  Share2,
  Sparkles,
  Store,
  Trophy,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  DAILY_MAX_HINTS,
  MAX_GUESSES,
  PlayerProfile,
  TileState,
  WORD_LENGTH,
  evaluateGuess,
  getLevelInfo,
} from '../game/lexEngine';
import { computeWinRate } from '../game/statsManager';
import { buildScorecardSpec, buildSpoilerFreeShareText } from '../game/scorecardSpec';
import { RenderedScorecard, renderScorecardImage } from '../game/scorecardRenderer';
import { getDailyLexLaunchUrl, shareScorecardViaTelegram } from '../services/telegram/telegramApp';
import type { GuessBucket, GuessDistribution } from '../services/storage/types';
import type { ResolvedTilePalette, ShareStyle } from '../services/settings/settingsPreferences';
import { CoinIcon } from './CoinIcon';
import { PlayerAvatar } from './PlayerAvatar';

interface DailyResultScreenProps {
  profile: PlayerProfile & { guessDistribution: GuessDistribution };
  puzzleNumber: number | null;
  formattedDate: string;
  targetWord: string;
  guesses: readonly string[];
  rowEvaluations?: readonly (readonly TileState[])[];
  won: boolean;
  elapsedSeconds: number;
  hintsUsed: number;
  score: number;
  coinsEarned: number;
  xpEarned: number;
  todayRankLabel: string;
  countdownText: string;
  playerName?: string | null;
  tilePalette?: ResolvedTilePalette;
  shareStyle?: ShareStyle;
  onBack: () => void;
  onOpenStore: () => void;
  onOpenLeaderboard: () => void;
  onOpenProfile?: () => void;
  onOpenSettings?: () => void;
  onPlayPractice: () => void;
}

const XP_RING_CIRCUMFERENCE = 119.4;

export function DailyResultScreen({
  profile,
  puzzleNumber,
  formattedDate,
  targetWord,
  guesses,
  rowEvaluations,
  won,
  elapsedSeconds,
  hintsUsed,
  score,
  coinsEarned,
  xpEarned,
  todayRankLabel,
  countdownText,
  playerName,
  tilePalette,
  shareStyle = 'emoji_only',
  onBack,
  onOpenStore,
  onOpenLeaderboard,
  onOpenProfile,
  onOpenSettings,
  onPlayPractice,
}: DailyResultScreenProps) {
  const [wordRevealed, setWordRevealed] = useState(false);
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied' | 'shared'>('idle');
  const [notice, setNotice] = useState<string | null>(null);
  const [scorecard, setScorecard] = useState<RenderedScorecard>({ dataUrl: '', blob: null });

  const noticeTimerRef = useRef<number | null>(null);
  const shareTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setWordRevealed(false);
  }, [puzzleNumber, won]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
      if (shareTimerRef.current !== null) window.clearTimeout(shareTimerRef.current);
    };
  }, []);

  const showToast = (msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
    }, 2400);
  };

  const levelInfo = getLevelInfo(profile.xp);
  const xpRingOffset = Number(
    (XP_RING_CIRCUMFERENCE * (1 - levelInfo.xpProgress / 100)).toFixed(1)
  );
  const winRate = computeWinRate(profile.gamesPlayed, profile.gamesWon);
  const cappedHintsUsed = Math.min(DAILY_MAX_HINTS, Math.max(0, hintsUsed));

  const scorecardInput = useMemo(
    () => ({
      mode: 'daily' as const,
      puzzleNumber,
      guesses,
      targetWord,
      rowEvaluations,
      won,
      elapsedSeconds,
      streak: profile.streak,
      xp: profile.xp,
      score,
      playerName,
      tilePalette,
    }),
    [
      puzzleNumber,
      guesses,
      targetWord,
      rowEvaluations,
      won,
      elapsedSeconds,
      profile.streak,
      profile.xp,
      score,
      playerName,
      tilePalette,
    ]
  );

  const scorecardSpec = useMemo(() => buildScorecardSpec(scorecardInput), [scorecardInput]);
  const shareText = useMemo(() => buildSpoilerFreeShareText(scorecardInput), [scorecardInput]);
  const launchUrl = useMemo(() => getDailyLexLaunchUrl(), []);
  const fileName = `dailylex-${puzzleNumber ?? 'daily'}-scorecard.png`;

  useEffect(() => {
    let active = true;
    void renderScorecardImage(scorecardSpec).then((rendered) => {
      if (active) setScorecard(rendered);
    });
    return () => {
      active = false;
    };
  }, [scorecardSpec]);

  const guessEvaluations = useMemo(
    () =>
      guesses.map((g, idx) => {
        const preEvaluated = rowEvaluations?.[idx];
        if (preEvaluated && preEvaluated.length === WORD_LENGTH) {
          return [...preEvaluated];
        }
        return evaluateGuess(g, targetWord);
      }),
    [guesses, rowEvaluations, targetWord]
  );

  const maxBucketCount = useMemo(
    () =>
      Math.max(
        0,
        ...([1, 2, 3, 4, 5, 6] as GuessBucket[]).map(
          (bucket) => profile.guessDistribution[bucket] ?? 0
        )
      ),
    [profile.guessDistribution]
  );

  const triggerPngDownload = (dataUrl: string) => {
    if (!dataUrl || typeof document === 'undefined') return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleShareResult = async () => {
    const includeImage = shareStyle === 'image_and_emoji';
    const rendered = includeImage
      ? scorecard.dataUrl
        ? scorecard
        : await renderScorecardImage(scorecardSpec)
      : { dataUrl: '', blob: null };
    if (includeImage && !scorecard.dataUrl && rendered.dataUrl) {
      setScorecard(rendered);
    }

    const method = await shareScorecardViaTelegram({
      shareText,
      launchUrl,
      imageBlob: includeImage ? rendered.blob : null,
      fileName,
    });

    if (method === 'clipboard') {
      if (includeImage) {
        triggerPngDownload(rendered.dataUrl);
      }
      setShareStatus('copied');
      showToast(includeImage ? 'Emoji text copied & scorecard saved' : 'Emoji text copied');
    } else if (method === 'native-image') {
      setShareStatus('shared');
    } else {
      if (includeImage) {
        triggerPngDownload(rendered.dataUrl);
      }
      setShareStatus('shared');
    }

    if (shareTimerRef.current !== null) window.clearTimeout(shareTimerRef.current);
    shareTimerRef.current = window.setTimeout(() => {
      setShareStatus('idle');
    }, 2200);
  };

  return (
    <div
      data-testid="daily-result-screen"
      className="relative min-h-[var(--tg-viewport-stable-height,100dvh)] w-full bg-[#0B1326] bg-lex-grid text-[#EEF0FF] font-home-body antialiased selection:bg-[#10B981] selection:text-[#002113] flex justify-center overflow-x-hidden"
    >
      <div className="relative min-h-[var(--tg-viewport-stable-height,100dvh)] w-full max-w-[430px] mx-auto flex flex-col justify-between overflow-hidden px-4 pt-3 pb-4">
        {/* Non-shifting floating feedback toast */}
        {notice && (
          <div
            role="status"
            aria-live="polite"
            data-testid="result-notice"
            className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-[#171F33]/95 backdrop-blur-md border border-[#4EDEA3]/45 text-[#EEF0FF] font-home-body text-[13px] font-semibold shadow-xl shadow-black/50 whitespace-nowrap"
          >
            {notice}
          </div>
        )}

        <div className="relative z-10 flex flex-col gap-3">
          {/* Header: Back | Today's Result + Puzzle # & Date | Avatar + XP Ring */}
          <header className="flex items-center justify-between gap-2 animate-card-in">
            <button
              type="button"
              data-testid="result-back-btn"
              onClick={onBack}
              aria-label="Back to Home"
              className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#171F33]/80 backdrop-blur-md text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#222A3D] active:scale-95 transition-transform duration-150 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            </button>

            <div className="text-center">
              <h1 className="font-home-display text-[16px] leading-[22px] font-bold text-[#EEF0FF]">
                Today&apos;s Result
              </h1>
              <p className="font-home-mono text-[12px] leading-[16px] font-semibold text-[#A3ABC4] tabular-nums">
                {puzzleNumber !== null ? `Puzzle #${puzzleNumber} · ` : ''}
                {formattedDate}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                if (onOpenProfile) onOpenProfile();
                else onOpenLeaderboard();
              }}
              aria-label={`${playerName ? `${playerName}, ` : ''}Level ${levelInfo.level} profile`}
              className="relative flex items-center justify-center w-11 h-11 shrink-0 rounded-full hover:scale-105 active:scale-95 transition-transform duration-150 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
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
                className="w-8 h-8 rounded-full object-cover border border-[#283044]"
              />
            </button>
          </header>

          {/* Hero Result Card */}
          <article className="animate-card-in p-4 rounded-[20px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] shadow-xl shadow-black/40 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0 ${
                    won
                      ? 'bg-[#10B981] text-[#002113] shadow-md shadow-[#10B981]/25'
                      : 'bg-[#93000A]/80 text-[#FFDAD6] border border-[#FFB4AB]/30'
                  }`}
                >
                  {won ? (
                    <BadgeCheck className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <XCircle className="w-5 h-5" aria-hidden="true" />
                  )}
                </div>

                <div className="min-w-0">
                  <h2
                    data-testid="result-headline"
                    className="font-home-display text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#EEF0FF]"
                  >
                    {won ? `Solved in ${guesses.length}/${MAX_GUESSES}` : `Missed · X/${MAX_GUESSES}`}
                  </h2>

                  {/* Answer word strictly restricted: only solved players can reveal it */}
                  {won ? (
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      {wordRevealed ? (
                        <p className="font-home-body text-[12px] leading-[16px] font-medium text-[#A3ABC4]">
                          Word:{' '}
                          <span
                            data-testid="revealed-answer-word"
                            className="font-home-display font-bold text-[#4EDEA3] tracking-wider"
                          >
                            {targetWord.toUpperCase()}
                          </span>
                        </p>
                      ) : null}
                      <button
                        type="button"
                        data-testid="reveal-word-btn"
                        aria-expanded={wordRevealed}
                        onClick={() => setWordRevealed((prev) => !prev)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[8px] bg-[#222A3D] hover:bg-[#2D3449] border border-[#283044] text-[11px] font-semibold text-[#A3ABC4] hover:text-[#EEF0FF] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
                      >
                        {wordRevealed ? (
                          <>
                            <EyeOff className="w-3 h-3" aria-hidden="true" />
                            <span>Hide word</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3 h-3" aria-hidden="true" />
                            <span>Reveal word</span>
                          </>
                        )}
                      </button>
                    </div>
                  ) : (
                    <p
                      data-testid="failed-no-word-note"
                      className="font-home-body text-[12px] leading-[16px] font-medium text-[#A3ABC4] mt-0.5"
                    >
                      Word shared later in Telegram
                    </p>
                  )}
                </div>
              </div>

              {/* Mini spoiler-free colored dot grid */}
              <div
                data-testid="result-dot-grid"
                className="flex flex-col gap-1 shrink-0"
                aria-label={`Guess pattern ${won ? guesses.length : 'X'} of ${MAX_GUESSES}`}
              >
                {guessEvaluations.map((rowStates, rIdx) => (
                  <div key={rIdx} className="grid grid-cols-5 gap-1">
                    {rowStates.map((state, cIdx) => {
                      const dotBg = tilePalette
                        ? state === 'correct'
                          ? tilePalette.correct.bgHex
                          : state === 'present'
                          ? tilePalette.misplaced.bgHex
                          : tilePalette.absent.bgHex
                        : undefined;
                      return (
                        <span
                          key={cIdx}
                          data-state={state}
                          style={dotBg ? { backgroundColor: dotBg } : undefined}
                          className={`w-2.5 h-2.5 rounded-full ${
                            dotBg
                              ? ''
                              : state === 'correct'
                              ? 'bg-[#10B981]'
                              : state === 'present'
                              ? 'bg-[#F59E0B]'
                              : 'bg-[#2D3449]'
                          }`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            {/* 2x2 Rewards & Score Row */}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#283044]/60">
              <div className="flex items-center gap-2 px-3 py-2 rounded-[12px] bg-[#222A3D]/80 border border-[#283044]">
                <CoinIcon className="w-[18px] h-[18px] shrink-0" />
                <span
                  data-testid="result-coins-earned"
                  className="font-home-mono text-[14px] leading-[18px] font-bold text-[#FFB95F] tabular-nums"
                >
                  +{coinsEarned}
                </span>
                <span className="font-home-body text-[12px] leading-[16px] font-semibold text-[#A3ABC4]">
                  Coins
                </span>
              </div>

              <div className="flex items-center gap-2 px-3 py-2 rounded-[12px] bg-[#222A3D]/80 border border-[#283044]">
                <Zap className="w-[18px] h-[18px] text-[#4EDEA3] fill-current shrink-0" aria-hidden="true" />
                <span
                  data-testid="result-xp-earned"
                  className="font-home-mono text-[14px] leading-[18px] font-bold text-[#4EDEA3] tabular-nums"
                >
                  +{xpEarned}
                </span>
                <span className="font-home-body text-[12px] leading-[16px] font-semibold text-[#A3ABC4]">
                  XP
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[12px] bg-[#222A3D]/80 border border-[#283044]">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Lightbulb className="w-4 h-4 text-[#FFB95F] shrink-0" aria-hidden="true" />
                  <span className="font-home-body text-[12px] leading-[16px] font-semibold text-[#A3ABC4] truncate">
                    Hints used
                  </span>
                </div>
                <span
                  data-testid="result-hints-used"
                  className="font-home-mono text-[14px] leading-[18px] font-bold text-[#EEF0FF] tabular-nums shrink-0"
                >
                  {cappedHintsUsed}/{DAILY_MAX_HINTS}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[12px] bg-[#222A3D]/80 border border-[#283044]">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Sparkles className="w-4 h-4 text-[#4EDEA3] shrink-0" aria-hidden="true" />
                  <span className="font-home-body text-[12px] leading-[16px] font-semibold text-[#A3ABC4] truncate">
                    Score
                  </span>
                </div>
                <span
                  data-testid="result-score"
                  className="font-home-mono text-[14px] leading-[18px] font-bold text-[#4EDEA3] tabular-nums shrink-0"
                >
                  {score}
                </span>
              </div>
            </div>
          </article>

          {/* 4-Up Stats Row */}
          <div className="grid grid-cols-4 gap-2 animate-card-in">
            <div className="p-2.5 rounded-[12px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] text-center flex flex-col items-center gap-0.5">
              <span
                data-testid="result-stat-played"
                className="font-home-mono text-[18px] leading-[24px] font-bold text-[#EEF0FF] tabular-nums"
              >
                {profile.gamesPlayed}
              </span>
              <span className="font-home-body text-[12px] leading-[16px] font-semibold text-[#A3ABC4]">
                Played
              </span>
            </div>

            <div className="p-2.5 rounded-[12px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] text-center flex flex-col items-center gap-0.5">
              <span
                data-testid="result-stat-winrate"
                className="font-home-mono text-[18px] leading-[24px] font-bold text-[#4EDEA3] tabular-nums"
              >
                {winRate}%
              </span>
              <span className="font-home-body text-[12px] leading-[16px] font-semibold text-[#A3ABC4]">
                Win %
              </span>
            </div>

            <div className="p-2.5 rounded-[12px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] text-center flex flex-col items-center gap-0.5">
              <div className="flex items-center gap-0.5">
                <Flame
                  className={`w-4 h-4 shrink-0 ${
                    profile.streak > 0
                      ? 'text-[#FFB95F] fill-[#F59E0B] animate-flame-hot'
                      : 'text-[#6F778E]'
                  }`}
                  aria-hidden="true"
                />
                <span
                  data-testid="result-stat-streak"
                  className="font-home-mono text-[18px] leading-[24px] font-bold text-[#EEF0FF] tabular-nums"
                >
                  {profile.streak}
                </span>
              </div>
              <span className="font-home-body text-[12px] leading-[16px] font-semibold text-[#A3ABC4]">
                Streak
              </span>
            </div>

            <div className="p-2.5 rounded-[12px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] text-center flex flex-col items-center gap-0.5">
              <span
                data-testid="result-stat-rank"
                className="font-home-mono text-[18px] leading-[24px] font-bold text-[#EEF0FF] tabular-nums truncate max-w-full"
              >
                {todayRankLabel}
              </span>
              <span className="font-home-body text-[12px] leading-[16px] font-semibold text-[#A3ABC4]">
                Rank
              </span>
            </div>
          </div>

          {/* Guess Distribution Card */}
          <article className="animate-card-in p-4 rounded-[20px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] shadow-xl shadow-black/40 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-home-display text-[16px] leading-[22px] font-bold text-[#EEF0FF]">
                Guess Distribution
              </h3>
              <span
                data-testid="result-next-countdown"
                className="font-home-mono text-[12px] leading-[16px] font-semibold text-[#A3ABC4] tabular-nums"
              >
                Next: {countdownText}
              </span>
            </div>

            <div className="flex flex-col gap-1.5 pt-1" data-testid="result-guess-distribution">
              {([1, 2, 3, 4, 5, 6] as GuessBucket[]).map((bucket) => {
                const count = profile.guessDistribution[bucket] ?? 0;
                const isTodayWinBucket = won && guesses.length === bucket;
                const widthStyle =
                  count > 0 && maxBucketCount > 0
                    ? `${Math.max(12, Math.round((count / maxBucketCount) * 100))}%`
                    : '28px';

                return (
                  <div
                    key={bucket}
                    className="flex items-center gap-2"
                    data-testid={`dist-row-${bucket}`}
                    data-highlighted={isTodayWinBucket ? 'true' : 'false'}
                  >
                    <span
                      className={`w-3 font-home-mono text-[12px] leading-[16px] font-semibold tabular-nums ${
                        isTodayWinBucket ? 'text-[#4EDEA3]' : 'text-[#A3ABC4]'
                      }`}
                    >
                      {bucket}
                    </span>
                    <div className="flex-1 h-5 rounded-[6px] bg-[#2D3449]/50 overflow-hidden">
                      <div
                        data-testid={`dist-bar-${bucket}`}
                        style={{ width: widthStyle }}
                        className={`h-full rounded-[6px] px-1.5 flex items-center justify-end font-home-mono text-[12px] leading-[16px] font-bold tabular-nums transition-all duration-300 ${
                          isTodayWinBucket
                            ? 'bg-[#10B981] text-[#002113]'
                            : 'bg-[#2D3449] text-[#EEF0FF]'
                        }`}
                      >
                        {count}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </article>

          {/* Primary Share Result CTA */}
          <div className="flex flex-col gap-1.5 animate-card-in">
            <div className="relative">
              <div
                aria-hidden="true"
                className="animate-cta-glow pointer-events-none absolute -inset-1 rounded-[20px] bg-[#10B981]/30 blur-lg"
              />
              <button
                type="button"
                data-testid="share-result-btn"
                onClick={handleShareResult}
                className="relative w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-[20px] bg-[#10B981] text-[#002113] font-home-display text-[16px] leading-[22px] font-bold shadow-lg shadow-[#10B981]/30 border border-[#4EDEA3]/50 hover:bg-[#4EDEA3] active:scale-[0.98] transition-all duration-150 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <Share2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>
                  {shareStatus === 'copied'
                    ? 'Copied to Clipboard'
                    : shareStatus === 'shared'
                    ? 'Shared Scorecard'
                    : 'Share Result'}
                </span>
              </button>
            </div>
            <p className="text-center font-home-body text-[12px] leading-[16px] font-medium text-[#A3ABC4]">
              {shareStyle === 'image_and_emoji'
                ? 'Shares scorecard image & colored squares — no spoilers'
                : 'Share text uses colored squares only — no spoilers'}
            </p>
          </div>

          {/* Secondary Row: Practice Mode & Rankings */}
          <div className="grid grid-cols-2 gap-2.5 animate-card-in">
            <button
              type="button"
              data-testid="result-practice-btn"
              onClick={onPlayPractice}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-3 py-2.5 rounded-[12px] bg-[#171F33]/80 backdrop-blur-md text-[#EEF0FF] font-home-body text-[13px] leading-[18px] font-semibold border border-[#283044] hover:bg-[#222A3D] active:scale-[0.98] transition-all duration-150 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
            >
              <Zap className="w-4 h-4 text-[#4EDEA3] shrink-0" aria-hidden="true" />
              <span>Practice Mode</span>
            </button>

            <button
              type="button"
              data-testid="result-rankings-btn"
              onClick={onOpenLeaderboard}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-3 py-2.5 rounded-[12px] bg-[#171F33]/80 backdrop-blur-md text-[#EEF0FF] font-home-body text-[13px] leading-[18px] font-semibold border border-[#283044] hover:bg-[#222A3D] active:scale-[0.98] transition-all duration-150 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
            >
              <Trophy className="w-4 h-4 text-[#FFB95F] shrink-0" aria-hidden="true" />
              <span>Rankings</span>
            </button>
          </div>
        </div>

        {/* Bottom Navigation Bar */}
        <footer className="relative z-10 pt-3">
          <nav aria-label="Primary navigation">
            <div
              role="tablist"
              aria-label="Bottom navigation"
              className="grid grid-cols-4 gap-1 p-1.5 rounded-[20px] bg-[#131B2E]/95 backdrop-blur-md border border-[#283044] shadow-lg shadow-black/40"
            >
              <button
                type="button"
                role="tab"
                data-testid="result-nav-home"
                aria-selected="false"
                tabIndex={-1}
                onClick={onBack}
                className="flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-[12px] text-[#A3ABC4] hover:text-[#EEF0FF] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <Home className="w-5 h-5" aria-hidden="true" />
                <span className="font-home-body text-[12px] leading-[16px] font-semibold">
                  Home
                </span>
              </button>

              <button
                type="button"
                role="tab"
                data-testid="result-nav-leaderboard"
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
                data-testid="result-nav-store"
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
                data-testid="result-nav-settings"
                aria-selected="false"
                tabIndex={-1}
                onClick={() => {
                  if (onOpenSettings) onOpenSettings();
                  else showToast('Settings — Coming soon');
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
        </footer>
      </div>
    </div>
  );
}
