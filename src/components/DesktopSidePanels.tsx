import React from 'react';
import { GameMode, PlayerProfile, getLevelInfo } from '../game/lexEngine';
import { BoardThemeDefinition } from '../game/storeCatalog';
import { computeWinRate } from '../game/statsManager';
import type { ResolvedTilePalette } from '../services/settings/settingsPreferences';
import { StreakFlameIcon } from './LexIcons';
import { RankBadge } from './RankBadge';

interface DesktopLeftPanelProps {
  profile: PlayerProfile;
  theme: BoardThemeDefinition;
}

export function DesktopLeftPanel({ profile, theme }: DesktopLeftPanelProps) {
  const levelInfo = getLevelInfo(profile.xp);
  const winRate = computeWinRate(profile.gamesPlayed, profile.gamesWon);

  return (
    <aside
      aria-label="Player streak and rank overview"
      className="hidden lg:flex flex-col gap-4 w-full"
    >
      <div className={`rounded-[24px] p-5 ${theme.sideCardClass}`}>
        <div className="flex items-center gap-2.5 mb-4">
          <StreakFlameIcon className="w-6 h-6" />
          <div>
            <h2 className={`font-display text-base font-extrabold leading-tight ${theme.sideTitleClass}`}>
              Daily Momentum
            </h2>
            <p className={`text-xs ${theme.sideMutedClass}`}>Keep solving daily to grow streak</p>
          </div>
        </div>

        <div
          className={`grid grid-cols-2 divide-x py-2 mb-3 border-y ${theme.sideDividerClass}`}
        >
          <div className="pr-3">
            <div className={`font-mono-tabular text-2xl font-extrabold ${theme.headerHintTextClass}`}>
              {profile.streak}
            </div>
            <div className={`text-xs mt-0.5 ${theme.sideMutedClass}`}>Current Streak</div>
          </div>
          <div className={`pl-4 ${theme.sideDividerClass}`}>
            <div className={`font-mono-tabular text-2xl font-extrabold ${theme.sideTitleClass}`}>
              {profile.maxStreak}
            </div>
            <div className={`text-xs mt-0.5 ${theme.sideMutedClass}`}>Best Streak</div>
          </div>
        </div>

        <div className={`flex items-center justify-between text-xs mb-1.5 ${theme.sideMutedClass}`}>
          <span>Best Daily Score</span>
          <span className={`font-mono-tabular font-bold ${theme.sideTitleClass}`}>
            {profile.bestScore} pts
          </span>
        </div>
        <div className={`flex items-center justify-between text-xs mb-1.5 ${theme.sideMutedClass}`}>
          <span>Daily Played</span>
          <span className={`font-mono-tabular font-bold ${theme.sideTitleClass}`}>
            {profile.gamesPlayed}
          </span>
        </div>
        <div className={`flex items-center justify-between text-xs ${theme.sideMutedClass}`}>
          <span>Daily Win Rate</span>
          <span className={`font-mono-tabular font-bold ${theme.headerStreakTextClass}`}>
            {winRate}%
          </span>
        </div>
      </div>

      <div className={`rounded-[24px] p-5 ${theme.sideCardClass}`}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <RankBadge level={levelInfo.level} size="small" />
            <span className={`font-display text-base font-extrabold ${theme.sideTitleClass}`}>
              {levelInfo.tier}
            </span>
          </div>
          <span className={`font-mono-tabular text-xs font-bold ${theme.headerStreakTextClass}`}>
            Level {levelInfo.level}
          </span>
        </div>

        <div className="flex items-baseline justify-between mb-2">
          <span className={`text-xs ${theme.sideMutedClass}`}>Experience</span>
          <span className={`font-mono-tabular text-lg font-extrabold ${theme.sideTitleClass}`}>
            {profile.xp} XP
          </span>
        </div>

        <div className={`h-2.5 w-full rounded-full overflow-hidden border p-[1px] ${theme.headerMeterTrackClass}`}>
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#10B981] to-[#4EDEA3] transition-all duration-300"
            style={{ width: `${levelInfo.isMaxLevel ? 100 : Math.max(10, levelInfo.xpProgress)}%` }}
          />
        </div>
        <div
          className={`flex items-center justify-between mt-2 text-[11px] font-mono-tabular font-semibold ${theme.sideMutedClass}`}
        >
          {levelInfo.isMaxLevel ? (
            <>
              <span>Level {levelInfo.level}</span>
              <span>MAX</span>
            </>
          ) : (
            <>
              <span>
                {levelInfo.xpIntoLevel}/{levelInfo.xpForNextLevel} XP
              </span>
              <span>
                {levelInfo.xpProgress}% to Lv.{levelInfo.level + 1}
              </span>
            </>
          )}
        </div>
      </div>
    </aside>
  );
}

interface DesktopRightPanelProps {
  mode: GameMode;
  guessesCount: number;
  profile: PlayerProfile;
  theme: BoardThemeDefinition;
  tilePalette?: ResolvedTilePalette;
}

export function DesktopRightPanel({
  mode,
  guessesCount,
  profile,
  theme,
  tilePalette,
}: DesktopRightPanelProps) {
  return (
    <aside
      aria-label="Puzzle guide and recent runs"
      className="hidden lg:flex flex-col gap-4 w-full"
    >
      <div className={`rounded-[24px] p-5 ${theme.sideCardClass}`}>
        <div className="flex items-center justify-between mb-3">
          <h2 className={`font-display text-base font-extrabold ${theme.sideTitleClass}`}>
            Tile Guide
          </h2>
          <span className={`text-xs font-semibold capitalize ${theme.sideMutedClass}`}>{mode}</span>
        </div>

        <div className={`flex flex-col gap-2.5 text-xs font-medium ${theme.sideMutedClass}`}>
          <div className="flex items-center gap-2.5">
            <span
              style={
                tilePalette
                  ? {
                      backgroundColor: tilePalette.correct.bgHex,
                      borderColor: tilePalette.correct.borderHex,
                      color: tilePalette.correct.textHex,
                    }
                  : undefined
              }
              className={`w-7 h-7 rounded-lg border font-display font-bold text-sm flex items-center justify-center shrink-0 ${theme.tileCorrectClass}`}
            >
              A
            </span>
            <span>Exact letter &amp; spot</span>
          </div>
          <div className="flex items-center gap-2.5">
            <span
              style={
                tilePalette
                  ? {
                      backgroundColor: tilePalette.misplaced.bgHex,
                      borderColor: tilePalette.misplaced.borderHex,
                      color: tilePalette.misplaced.textHex,
                    }
                  : undefined
              }
              className={`w-7 h-7 rounded-lg border font-display font-bold text-sm flex items-center justify-center shrink-0 ${theme.tilePresentClass}`}
            >
              E
            </span>
            <span>In word, wrong spot</span>
          </div>
          <div className="flex items-center gap-2.5">
            <span
              style={
                tilePalette
                  ? {
                      backgroundColor: tilePalette.absent.bgHex,
                      borderColor: tilePalette.absent.borderHex,
                      color: tilePalette.absent.textHex,
                    }
                  : undefined
              }
              className={`w-7 h-7 rounded-lg border font-display font-bold text-sm flex items-center justify-center shrink-0 ${theme.tileAbsentClass}`}
            >
              Z
            </span>
            <span>Not in target word</span>
          </div>
        </div>

        <div
          className={`flex items-center justify-between text-xs mt-4 pt-3 border-t ${theme.sideDividerClass} ${theme.sideMutedClass}`}
        >
          <span>Attempts Used</span>
          <span className={`font-mono-tabular font-bold ${theme.sideTitleClass}`}>
            {guessesCount} / 6
          </span>
        </div>
      </div>

      <div className={`rounded-[24px] p-5 ${theme.sideCardClass}`}>
        <h2 className={`font-display text-base font-extrabold mb-3 ${theme.sideTitleClass}`}>
          Recent Solves
        </h2>
        {profile.history.length === 0 ? (
          <p className={`text-xs py-2 ${theme.sideMutedClass}`}>
            Complete a puzzle to record your score and earn coins.
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {profile.history.slice(0, 3).map((item, idx) => (
              <div
                key={`${item.dateKey}-${idx}`}
                className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs ${theme.sideSubCardClass}`}
              >
                <div className="flex items-center gap-2">
                  <span className={`font-mono-tabular ${theme.sideMutedClass}`}>
                    {item.mode === 'daily' ? `#${item.puzzleNumber}` : 'PRAC'}
                  </span>
                  <span className={`font-display font-bold tracking-wider ${theme.sideTitleClass}`}>
                    {item.word || (item.won ? 'Solved' : 'Missed')}
                  </span>
                </div>
                <div className="flex items-center gap-2 font-mono-tabular">
                  {item.mode === 'daily' && (
                    <span className={`font-semibold ${theme.sideMutedClass}`}>{item.score}p</span>
                  )}
                  <span
                    className={
                      item.won
                        ? `${theme.headerStreakTextClass} font-bold`
                        : 'text-rose-400 font-bold'
                    }
                  >
                    {item.won ? `${item.guessesUsed}/6` : 'X/6'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
