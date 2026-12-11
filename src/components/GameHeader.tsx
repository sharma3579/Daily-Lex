import React from 'react';
import { ArrowLeft, HelpCircle, Timer, Volume2, VolumeX } from 'lucide-react';
import {
  GameMode,
  MAX_GUESSES,
  PlayerProfile,
  formatTimer,
} from '../game/lexEngine';
import { BoardThemeDefinition } from '../game/storeCatalog';
import { CoinIcon } from './CoinIcon';

interface GameHeaderProps {
  mode: GameMode;
  puzzleNumber: number | null;
  guessesCount: number;
  elapsedSeconds: number;
  profile: PlayerProfile;
  theme: BoardThemeDefinition;
  muted: boolean;
  onToggleMute: () => void;
  onOpenHelp: () => void;
  onOpenLeaderboard: () => void;
  onReturnTitle: () => void;
}

export function GameHeader({
  mode,
  puzzleNumber,
  guessesCount,
  elapsedSeconds,
  profile,
  theme,
  muted,
  onToggleMute,
  onOpenHelp,
  onOpenLeaderboard,
  onReturnTitle,
}: GameHeaderProps) {
  const attemptsDisplay = `${Math.min(MAX_GUESSES, guessesCount)}/${MAX_GUESSES}`;

  return (
    <header className="relative z-10 w-full max-w-[430px] mx-auto flex items-center justify-between gap-1.5 pt-0.5 shrink-0">
      {/* Left: Back to Home */}
      <button
        type="button"
        onClick={onReturnTitle}
        data-testid="board-back-button"
        aria-label="Back to Home"
        className={`inline-flex items-center justify-center w-11 h-11 shrink-0 rounded-full backdrop-blur-md active:scale-95 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${theme.headerCircleBtnClass}`}
      >
        <ArrowLeft className="w-5 h-5" aria-hidden="true" />
      </button>

      {/* Center: 2x2 Logo + Wordmark, Puzzle # · Attempts & Live Timer */}
      <div className="flex flex-col items-center min-w-0 flex-1 px-1">
        <div className="flex items-center gap-1.5">
          <div
            className={`grid grid-cols-2 gap-0.5 p-0.5 rounded-[5px] border ${theme.headerMeterTrackClass}`}
            aria-hidden="true"
          >
            <span className="w-2 h-2 rounded-[2px] bg-[#10B981]" />
            <span className="w-2 h-2 rounded-[2px] bg-[#F59E0B]" />
            <span className="w-2 h-2 rounded-[2px] bg-[#2D3449]" />
            <span className="w-2 h-2 rounded-[2px] bg-[#10B981]/60" />
          </div>
          <h1
            className={`font-home-display text-[15px] sm:text-[16px] leading-[20px] font-bold tracking-tight whitespace-nowrap ${theme.headerWordmarkClass}`}
          >
            DailyLex
          </h1>
        </div>

        <div className="flex items-center justify-center gap-1.5 flex-wrap leading-tight mt-0.5">
          <span
            data-testid="board-puzzle-meta"
            className={`font-home-mono text-[11px] sm:text-[12px] leading-[15px] font-semibold tabular-nums whitespace-nowrap ${theme.headerSubtleTextClass}`}
          >
            {mode === 'daily'
              ? puzzleNumber !== null
                ? `Puzzle #${puzzleNumber} · ${attemptsDisplay}`
                : `Daily · ${attemptsDisplay}`
              : `Practice · ${attemptsDisplay}`}
          </span>
          <span
            data-testid="puzzle-timer"
            className={`inline-flex items-center gap-0.5 font-home-mono text-[11px] sm:text-[12px] leading-[15px] font-semibold tabular-nums whitespace-nowrap ${theme.headerStreakTextClass}`}
          >
            <Timer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{formatTimer(elapsedSeconds)}</span>
          </span>
        </div>
      </div>

      {/* Right: Live Coin Pill + Compact Mute + Help */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onOpenLeaderboard}
          data-testid="board-coins-pill"
          aria-label={`${profile.coins} coins. Open rankings and stats`}
          className={`inline-flex items-center gap-1 min-h-[44px] px-2.5 py-1 rounded-full backdrop-blur-md active:scale-95 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${theme.headerRightPillClass}`}
        >
          <CoinIcon className="w-4 h-4 shrink-0" />
          <span
            data-testid="board-coins-value"
            className={`font-home-mono text-[12px] sm:text-[13px] leading-[16px] font-bold tabular-nums ${theme.headerTextClass}`}
          >
            {profile.coins.toLocaleString('en-US')}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          data-testid="board-mute-button"
          aria-label={muted ? 'Unmute Sound' : 'Mute Sound'}
          title={muted ? 'Unmute (M)' : 'Mute (M)'}
          className={`inline-flex items-center justify-center w-11 h-11 rounded-full backdrop-blur-md active:scale-95 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${theme.headerCircleBtnClass}`}
        >
          {muted ? (
            <VolumeX className="w-[18px] h-[18px] opacity-70" aria-hidden="true" />
          ) : (
            <Volume2 className="w-[18px] h-[18px]" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenHelp}
          data-testid="board-help-button"
          aria-label="How to play"
          title="How to Play"
          className={`inline-flex items-center justify-center w-11 h-11 rounded-full backdrop-blur-md active:scale-95 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${theme.headerCircleBtnClass}`}
        >
          <HelpCircle className="w-[18px] h-[18px]" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
