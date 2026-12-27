import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Share2,
  Check,
  Play,
  RotateCcw,
  Home,
  Sparkles,
  Download,
  Send,
  Clock,
} from 'lucide-react';
import {
  GameMode,
  HINT_COST,
  MAX_GUESSES,
  PlayerProfile,
  formatTimer,
  getLevelInfo,
  getMaxHintsForMode,
} from '../game/lexEngine';
import { buildScorecardSpec, buildSpoilerFreeShareText } from '../game/scorecardSpec';
import { RenderedScorecard, renderScorecardImage } from '../game/scorecardRenderer';
import {
  buildTelegramInviteLink,
  shareScorecardViaTelegram,
} from '../services/telegram/telegramApp';
import { HOW_TO_PLAY_TILE_MEANINGS } from '../game/howToPlayContent';
import type { ResolvedTilePalette } from '../services/settings/settingsPreferences';
import { StreakFlameIcon } from './LexIcons';
import { CoinIcon } from './CoinIcon';
import { RankBadge } from './RankBadge';

interface PauseModalProps {
  mode: GameMode;
  onResume: () => void;
  onNewPractice: () => void;
  onReturnTitle: () => void;
}

export function PauseModal({
  mode,
  onResume,
  onNewPractice,
  onReturnTitle,
}: PauseModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-modal-title"
      data-testid="pause-modal"
      onClick={onResume}
      className="fixed inset-0 z-[56] flex items-center justify-center p-4 bg-[#0D1E2E]/60 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-[24px] bg-[#F7FBFE] border-2 border-white p-6 shadow-2xl text-[#132238]"
      >
        <div className="flex items-center justify-between mb-5">
          <h2 id="pause-modal-title" className="font-display text-2xl font-extrabold text-[#132238]">
            Game Paused
          </h2>
          <button
            type="button"
            onClick={onResume}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-[#E3EFF7] text-[#35516B] hover:text-[#132238] cursor-pointer"
            aria-label="Resume game"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={onResume}
            className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#17B96B] hover:bg-[#19CC76] text-white font-display font-bold text-base flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Resume Puzzle</span>
          </button>

          <button
            type="button"
            onClick={onNewPractice}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#E7F1F8] hover:bg-[#DCEAF4] border border-[#C6DAEA] text-[#132238] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 text-[#0F766E]" />
            <span>{mode === 'practice' ? 'New Practice Word' : 'Switch to Practice Mode'}</span>
          </button>

          <button
            type="button"
            onClick={onReturnTitle}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-transparent hover:bg-[#E7F1F8] border border-[#D4E4F0] text-[#47607A] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Back to Title</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface OutcomeModalProps {
  won: boolean;
  mode: GameMode;
  targetWord: string;
  guesses: readonly string[];
  puzzleNumber: number | null;
  elapsedSeconds: number;
  hintsUsed: number;
  score: number;
  coinsEarned: number;
  xpEarned: number;
  practiceRewardCapReached?: boolean;
  countdownText: string;
  profile: PlayerProfile;
  playerName?: string | null;
  inviteCode?: string | null;
  tilePalette?: ResolvedTilePalette;
  onPlayPractice: () => void;
  onReturnTitle: () => void;
  onInspectBoard: () => void;
}

export function OutcomeModal({
  won,
  mode,
  targetWord,
  guesses,
  puzzleNumber,
  elapsedSeconds,
  hintsUsed,
  score,
  coinsEarned,
  xpEarned,
  practiceRewardCapReached = false,
  countdownText,
  profile,
  playerName,
  inviteCode,
  tilePalette,
  onPlayPractice,
  onReturnTitle,
  onInspectBoard,
}: OutcomeModalProps) {
  const [shareFeedback, setShareFeedback] = useState<'idle' | 'shared' | 'copied'>('idle');
  const [scorecard, setScorecard] = useState<RenderedScorecard>({ dataUrl: '', blob: null });
  const levelInfo = getLevelInfo(profile.xp);
  const isPractice = mode === 'practice';

  const scorecardInput = useMemo(
    () => ({
      mode,
      puzzleNumber,
      guesses,
      targetWord,
      won,
      elapsedSeconds,
      streak: profile.streak,
      xp: profile.xp,
      score,
      playerName,
      tilePalette,
    }),
    [
      mode,
      puzzleNumber,
      guesses,
      targetWord,
      won,
      elapsedSeconds,
      profile.streak,
      profile.xp,
      score,
      playerName,
      tilePalette,
    ]
  );

  useEffect(() => {
    let active = true;
    const spec = buildScorecardSpec(scorecardInput);
    void renderScorecardImage(spec).then((rendered) => {
      if (active) setScorecard(rendered);
    });
    return () => {
      active = false;
    };
  }, [scorecardInput]);

  const fileName = `dailylex-${mode === 'daily' ? puzzleNumber ?? 'daily' : 'practice'}-scorecard.png`;
  const shareText = useMemo(() => buildSpoilerFreeShareText(scorecardInput), [scorecardInput]);
  const launchUrl = useMemo(() => buildTelegramInviteLink(inviteCode), [inviteCode]);

  const handleTelegramShare = async () => {
    const method = await shareScorecardViaTelegram({
      shareText,
      launchUrl,
      imageBlob: scorecard.blob,
      fileName,
    });
    setShareFeedback(method === 'clipboard' ? 'copied' : 'shared');
    setTimeout(() => setShareFeedback('idle'), 2200);
  };

  const handleCopyTextOrImage = async () => {
    try {
      await navigator.clipboard.writeText(`${shareText}\n${launchUrl}`);
      setShareFeedback('copied');
      setTimeout(() => setShareFeedback('idle'), 2200);
    } catch {
      if (
        scorecard.blob &&
        typeof ClipboardItem !== 'undefined' &&
        navigator.clipboard &&
        typeof navigator.clipboard.write === 'function'
      ) {
        try {
          await navigator.clipboard.write([
            new ClipboardItem({ 'image/png': scorecard.blob }),
          ]);
          setShareFeedback('copied');
          setTimeout(() => setShareFeedback('idle'), 2200);
          return;
        } catch {
          // Ignore clipboard denial in restricted environments
        }
      }
      setShareFeedback('idle');
    }
  };

  const handleDownloadPng = () => {
    if (!scorecard.dataUrl) return;
    const link = document.createElement('a');
    link.href = scorecard.dataUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="outcome-modal-title"
      data-testid="outcome-modal"
      onClick={onInspectBoard}
      className={`fixed inset-0 z-[56] flex items-center justify-center p-4 backdrop-blur-sm ${
        isPractice ? 'bg-[#0B1326]/75' : 'bg-[#0D1E2E]/65'
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-[24px] p-5 sm:p-6 shadow-2xl ${
          isPractice
            ? 'bg-[#171F33] border border-[#283044] shadow-black/60 text-[#EEF0FF]'
            : 'bg-[#F7FBFE] border-2 border-white text-[#132238]'
        }`}
      >
        <button
          type="button"
          onClick={onInspectBoard}
          className={`absolute top-4 right-4 z-20 min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl cursor-pointer transition-colors ${
            isPractice
              ? 'bg-[#222A3D] hover:bg-[#2D3449] border border-[#283044] text-[#A3ABC4] hover:text-[#EEF0FF]'
              : 'bg-[#E3EFF7] text-[#35516B] hover:text-[#132238]'
          }`}
          aria-label="Inspect completed board"
          title="View Board"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center mb-3.5">
          <div
            className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider mb-1 ${
              isPractice ? 'text-[#A3ABC4]' : 'text-[#47607A]'
            }`}
          >
            <span>{isPractice ? 'Practice Run' : `Daily Puzzle #${puzzleNumber}`}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{formatTimer(elapsedSeconds)}</span>
          </div>
          <h2
            id="outcome-modal-title"
            className={`font-display text-2xl sm:text-3xl font-extrabold tracking-tight ${
              isPractice
                ? won
                  ? 'text-[#4EDEA3]'
                  : 'text-[#FB7185]'
                : won
                ? 'text-[#0E8F50]'
                : 'text-rose-600'
            }`}
          >
            {won ? 'Puzzle Solved' : 'Out of Guesses'}
          </h2>
          {targetWord && (mode === 'practice' || won) ? (
            <p
              className={`text-sm mt-1 font-medium ${
                isPractice ? 'text-[#A3ABC4]' : 'text-[#334D66]'
              }`}
            >
              Target word:{' '}
              <span
                className={`font-display font-extrabold tracking-widest px-2 py-0.5 rounded-md border ${
                  isPractice
                    ? 'text-[#EEF0FF] bg-[#222A3D] border-[#283044]'
                    : 'text-[#132238] bg-[#E1EFF8] border-[#C6DAEA]'
                }`}
              >
                {targetWord}
              </span>
            </p>
          ) : null}
        </div>

        {/* Compact Spoiler-Free Scorecard Preview */}
        {scorecard.dataUrl && (
          <div className="mb-3.5">
            <img
              src={scorecard.dataUrl}
              alt="Compact spoiler-free DailyLex scorecard preview"
              data-testid="scorecard-preview-img"
              className={`w-full h-auto rounded-xl border shadow-md ${
                isPractice ? 'border-[#283044]' : 'border-[#C6DAEA]'
              }`}
            />
          </div>
        )}

        {/* Result Metrics Grid */}
        {isPractice ? (
          <div className="grid grid-cols-3 gap-2 mb-3.5" data-testid="practice-stats-grid">
            <div className="rounded-[12px] bg-[#222A3D]/80 border border-[#283044] p-2.5 text-center">
              <div className="font-mono-tabular text-base sm:text-lg font-extrabold text-[#EEF0FF]">
                {won ? `${guesses.length}/${MAX_GUESSES}` : `X/${MAX_GUESSES}`}
              </div>
              <div className="text-[11px] font-semibold text-[#A3ABC4]">Attempts</div>
            </div>

            <div className="rounded-[12px] bg-[#222A3D]/80 border border-[#283044] p-2.5 text-center">
              <div className="font-mono-tabular text-base sm:text-lg font-extrabold text-[#EEF0FF]">
                {hintsUsed} / {getMaxHintsForMode(mode)}
              </div>
              <div className="text-[11px] font-semibold text-[#A3ABC4]">Hints Used</div>
            </div>

            <div className="rounded-[12px] bg-[#222A3D]/80 border border-[#283044] p-2.5 text-center">
              <div className="flex items-center justify-center gap-1 font-mono-tabular text-base sm:text-lg font-extrabold text-[#FFB95F]">
                <StreakFlameIcon className="w-4 h-4" />
                <span>{profile.streak}</span>
              </div>
              <div className="text-[11px] font-semibold text-[#A3ABC4]">Streak</div>
            </div>

            <div className="rounded-[12px] bg-[#222A3D]/80 border border-[#283044] p-2.5 text-center">
              <div className="font-mono-tabular text-sm font-extrabold text-[#EEF0FF]">
                {formatTimer(elapsedSeconds)}
              </div>
              <div className="text-[11px] font-semibold text-[#A3ABC4]">Time</div>
            </div>

            <div className="rounded-[12px] bg-[#222A3D]/80 border border-[#283044] p-2.5 text-center">
              <div className="flex items-center justify-center gap-1 font-mono-tabular text-sm font-extrabold text-[#FFB95F]">
                <CoinIcon className="w-4 h-4 shrink-0" />
                <span>+{coinsEarned}</span>
              </div>
              <div className="text-[11px] font-semibold text-[#A3ABC4]">Coins</div>
            </div>

            <div className="rounded-[12px] bg-[#222A3D]/80 border border-[#283044] p-2.5 text-center">
              <div className="flex items-center justify-center gap-1 font-mono-tabular text-sm font-extrabold text-[#4EDEA3]">
                <RankBadge level={levelInfo.level} size="small" />
                <span>Lv.{levelInfo.level}</span>
              </div>
              <div className="text-[11px] font-semibold text-[#A3ABC4]">
                {xpEarned > 0 ? `+${xpEarned} XP` : levelInfo.tier}
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2 mb-3">
              <div className="rounded-xl bg-[#EDF5FA] border border-[#D4E4F0] p-2 text-center">
                <div className="font-mono-tabular text-base sm:text-lg font-extrabold text-[#132238]">
                  {won ? `${guesses.length}/${MAX_GUESSES}` : `X/${MAX_GUESSES}`}
                </div>
                <div className="text-[11px] font-semibold text-[#536D88]">Attempts</div>
              </div>

              <div className="rounded-xl bg-[#EDF5FA] border border-[#D4E4F0] p-2 text-center">
                <div className="font-mono-tabular text-base sm:text-lg font-extrabold text-[#0E8F50]">
                  {score}
                </div>
                <div className="text-[11px] font-semibold text-[#536D88]">Score</div>
              </div>

              <div className="rounded-xl bg-[#EDF5FA] border border-[#D4E4F0] p-2 text-center">
                <div className="flex items-center justify-center gap-1 font-mono-tabular text-base sm:text-lg font-extrabold text-[#B45309]">
                  <StreakFlameIcon className="w-4 h-4" />
                  <span>{profile.streak}</span>
                </div>
                <div className="text-[11px] font-semibold text-[#536D88]">Streak</div>
              </div>

              <div className="rounded-xl bg-[#EDF5FA] border border-[#D4E4F0] p-2 text-center">
                <div className="font-mono-tabular text-sm font-extrabold text-[#132238]">
                  {formatTimer(elapsedSeconds)}
                </div>
                <div className="text-[11px] font-semibold text-[#536D88]">Time</div>
              </div>

              <div className="rounded-xl bg-[#EDF5FA] border border-[#D4E4F0] p-2 text-center">
                <div className="font-mono-tabular text-sm font-extrabold text-[#132238]">
                  {hintsUsed} / {getMaxHintsForMode(mode)}
                </div>
                <div className="text-[11px] font-semibold text-[#536D88]">Hints Used</div>
              </div>

              <div className="rounded-xl bg-[#EDF5FA] border border-[#D4E4F0] p-2 text-center">
                <div className="flex items-center justify-center gap-1 font-mono-tabular text-sm font-extrabold text-[#0F766E]">
                  <RankBadge level={levelInfo.level} size="small" />
                  <span>Lv.{levelInfo.level}</span>
                </div>
                <div className="text-[11px] font-semibold text-[#536D88]">
                  {xpEarned > 0 ? `+${xpEarned} XP` : levelInfo.tier}
                </div>
              </div>
            </div>

            {/* Coin Reward & Next Daily Countdown Strip (Daily only) */}
            <div className="flex items-center justify-between px-4 py-2 rounded-xl bg-[#EDF5FA] border border-[#D4E4F0] mb-3.5 text-sm">
              <div className="flex items-center gap-2 text-[#334D66] font-semibold">
                <CoinIcon className="w-5 h-5" />
                <span>+{coinsEarned} Coins</span>
              </div>
              <div className="flex items-center gap-1.5 text-xs font-mono-tabular font-bold text-[#35516B]">
                <Clock className="w-3.5 h-3.5 text-[#0F766E]" />
                <span>Next {countdownText}</span>
              </div>
            </div>
          </>
        )}

        {mode === 'practice' && practiceRewardCapReached && (
          <p
            data-testid="practice-reward-cap-message"
            className="text-center text-xs font-semibold text-[#A3ABC4] bg-[#222A3D]/80 border border-[#283044] rounded-[12px] px-3 py-2 mb-3.5"
          >
            Keep practicing, rewards return tomorrow
          </p>
        )}

        {/* Sharing & Next Actions */}
        {mode === 'practice' ? (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              data-start="true"
              data-testid="outcome-next-puzzle-btn"
              onClick={onPlayPractice}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#10B981] hover:bg-[#4EDEA3] text-[#002113] border border-[#4EDEA3]/50 font-display font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-[#10B981]/25 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Next Puzzle</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleTelegramShare}
                className="min-h-[46px] px-3 py-2.5 rounded-xl bg-[#222A3D] hover:bg-[#2D3449] border border-[#4EDEA3]/45 text-[#EEF0FF] font-display font-bold text-sm flex items-center justify-center gap-1.5 shadow-md transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4 text-[#7DD3FC]" />
                <span>{shareFeedback === 'shared' ? 'Ready to Share' : 'Share Scorecard'}</span>
              </button>

              <button
                type="button"
                onClick={onReturnTitle}
                className="min-h-[46px] px-3 py-2.5 rounded-xl bg-transparent hover:bg-[#222A3D] border border-[#283044] text-[#A3ABC4] hover:text-[#EEF0FF] font-semibold text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>Title Menu</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={handleTelegramShare}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#1F2D42] hover:bg-[#293B56] text-white font-display font-bold text-base flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4 text-[#7DD3FC]" />
              <span>{shareFeedback === 'shared' ? 'Ready to Share' : 'Share Scorecard'}</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCopyTextOrImage}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#E7F1F8] hover:bg-[#DCEAF4] border border-[#C6DAEA] text-[#132238] font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                {shareFeedback === 'copied' ? (
                  <Check className="w-4 h-4 text-[#0E8F50]" />
                ) : (
                  <Share2 className="w-4 h-4" />
                )}
                <span>{shareFeedback === 'copied' ? 'Copied' : 'Copy Text'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadPng}
                disabled={!scorecard.dataUrl}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#E7F1F8] hover:bg-[#DCEAF4] disabled:opacity-50 border border-[#C6DAEA] text-[#132238] font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Save PNG</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                data-start="true"
                onClick={onPlayPractice}
                className="min-h-[46px] px-3 py-2.5 rounded-xl bg-[#17B96B] hover:bg-[#19CC76] text-white font-display font-bold text-sm flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Practice Word</span>
              </button>

              <button
                type="button"
                onClick={onReturnTitle}
                className="min-h-[46px] px-3 py-2.5 rounded-xl bg-transparent hover:bg-[#E7F1F8] border border-[#D4E4F0] text-[#35516B] font-semibold text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>Title Menu</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function HelpModal({
  tilePalette,
  onOpenFullGuide,
  onClose,
}: {
  tilePalette: ResolvedTilePalette;
  onOpenFullGuide: () => void;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
      data-testid="help-modal"
      onClick={onClose}
      className="fixed inset-0 z-[56] flex items-center justify-center p-4 bg-[#0D1E2E]/65 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-[24px] bg-[#F7FBFE] border-2 border-white p-6 shadow-2xl text-[#132238]"
      >
        <div className="flex items-center justify-between mb-3.5">
          <h2 id="help-modal-title" className="font-display text-2xl font-extrabold text-[#132238]">
            How to Play DailyLex
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-[#E3EFF7] text-[#35516B] hover:text-[#132238] cursor-pointer"
            aria-label="Close instructions"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-[#334D66] leading-relaxed mb-2.5">
          Guess the secret 5-letter word in 6 tries. Each guess must be a valid 5-letter English word.
          Daily Challenge allows 1 hint ({HINT_COST} coins); Practice Mode allows 2 hints per set
          ({HINT_COST} coins or watch an ad).
        </p>

        <p className="text-sm font-medium text-[#132238] leading-snug mb-4">
          Practice rewards are for the first 30 games every day.
        </p>

        <div className="flex flex-col gap-3 mb-5">
          {HOW_TO_PLAY_TILE_MEANINGS.map((item) => {
            const swatch = tilePalette[item.state];
            return (
              <div
                key={item.state}
                data-testid={`help-modal-tile-${item.state}`}
                className="flex items-center gap-3"
              >
                <div
                  style={{
                    backgroundColor: swatch.bgHex,
                    borderColor: swatch.borderHex,
                    color: swatch.textHex,
                  }}
                  className="w-10 h-10 rounded-lg border font-display font-bold text-lg flex items-center justify-center shrink-0"
                >
                  {item.letter}
                </div>
                <div className="text-sm text-[#334D66]">
                  <strong className="text-[#132238]">{item.label}:</strong> {item.description}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[46px] rounded-xl bg-[#17B96B] hover:bg-[#19CC76] text-white font-display font-bold text-base shadow-sm transition-colors cursor-pointer"
          >
            Got It
          </button>
          <button
            type="button"
            data-testid="help-modal-see-full-guide"
            onClick={onOpenFullGuide}
            className="w-full min-h-[40px] rounded-xl text-[#136F52] hover:bg-[#E3EFF7] font-display font-semibold text-sm transition-colors cursor-pointer"
          >
            See full guide
          </button>
        </div>
      </div>
    </div>
  );
}
