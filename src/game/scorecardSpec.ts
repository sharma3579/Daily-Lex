import {
  GameMode,
  MAX_GUESSES,
  TileState,
  evaluateGuess,
  formatTimer,
  getLevelInfo,
} from './lexEngine';
import type { ResolvedTilePalette } from '../services/settings/settingsPreferences';

export interface ScorecardInput {
  mode: GameMode;
  puzzleNumber: number | null;
  guesses: readonly string[];
  targetWord: string;
  rowEvaluations?: readonly (readonly TileState[])[];
  won: boolean;
  elapsedSeconds: number;
  streak: number;
  xp: number;
  score: number;
  playerName?: string | null;
  tilePalette?: ResolvedTilePalette;
}

export interface ScorecardTileColors {
  correct: { bg: string; border: string };
  misplaced: { bg: string; border: string };
  absent: { bg: string; border: string };
}

export interface ScorecardSpec {
  width: number;
  height: number;
  safePadding: number;
  title: string;
  subtitle: string;
  resultHeadline: string;
  scoreLabel: string;
  streakLabel: string;
  rankLabel: string;
  timeLabel: string;
  ctaLabel: string;
  ctaSublabel: string;
  won: boolean;
  /** 6 rows x 5 cols of pure TileState ('correct' | 'present' | 'absent' | 'empty') — strictly spoiler-free */
  grid: TileState[][];
  tileColors?: ScorecardTileColors;
}

// Compact 1.58:1 aspect ratio fits cleanly inside Telegram chat previews without horizontal or vertical cropping
export const SCORECARD_WIDTH = 760;
export const SCORECARD_HEIGHT = 480;
export const SCORECARD_SAFE_PADDING = 36;

/**
 * Builds a compact, strictly spoiler-free scorecard specification containing
 * zero letter characters from the target word or player guesses.
 */
export function buildScorecardSpec(input: ScorecardInput): ScorecardSpec {
  const levelInfo = getLevelInfo(input.xp);
  const grid: TileState[][] = Array.from({ length: MAX_GUESSES }, (_, rowIdx) => {
    if (rowIdx < input.guesses.length) {
      const preEvaluated = input.rowEvaluations?.[rowIdx];
      if (preEvaluated && preEvaluated.length === 5) {
        return [...preEvaluated];
      }
      return evaluateGuess(input.guesses[rowIdx], input.targetWord);
    }
    return ['empty', 'empty', 'empty', 'empty', 'empty'];
  });

  const scoreLabel = input.won ? `${input.guesses.length}/${MAX_GUESSES}` : `X/${MAX_GUESSES}`;
  const hasPuzzleNumber = typeof input.puzzleNumber === 'number' && input.puzzleNumber > 0;
  const modeTitle =
    input.mode === 'daily'
      ? hasPuzzleNumber
        ? `Daily #${input.puzzleNumber}`
        : 'Daily Puzzle'
      : 'Practice Puzzle';
  const subtitle = input.playerName ? `${modeTitle} · ${input.playerName}` : modeTitle;

  const tileColors: ScorecardTileColors | undefined = input.tilePalette
    ? {
        correct: {
          bg: input.tilePalette.correct.bgHex,
          border: input.tilePalette.correct.borderHex,
        },
        misplaced: {
          bg: input.tilePalette.misplaced.bgHex,
          border: input.tilePalette.misplaced.borderHex,
        },
        absent: {
          bg: input.tilePalette.absent.bgHex,
          border: input.tilePalette.absent.borderHex,
        },
      }
    : undefined;

  return {
    width: SCORECARD_WIDTH,
    height: SCORECARD_HEIGHT,
    safePadding: SCORECARD_SAFE_PADDING,
    title: 'DailyLex',
    subtitle,
    resultHeadline: input.won
      ? `${input.mode === 'daily' ? `${input.score} pts · ` : ''}Solved in ${input.guesses.length}`
      : 'Puzzle Missed',
    scoreLabel,
    streakLabel: `${input.streak}d Streak`,
    rankLabel: `Lv.${levelInfo.level} ${levelInfo.tier}`,
    timeLabel: formatTimer(input.elapsedSeconds),
    ctaLabel: 'Play Now',
    ctaSublabel: 'Tap link to beat this score',
    won: input.won,
    grid,
    tileColors,
  };
}

const BOLD_DAILYL_EX = '𝗗𝗮𝗶𝗹𝘆𝗟𝗲𝘅';
const BOLD_PRACTICE = '𝗣𝗿𝗮𝗰𝘁𝗶𝗰𝗲';

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Builds the 3 spoiler-free share body lines (placed directly below the launch link):
 * Line 2: bold unicode game/result
 * Line 3: streak and mm:ss time
 * Line 4: challenge line
 * Contains zero colored square grids and zero answer/guess letters.
 */
export function buildSpoilerFreeShareText(input: ScorecardInput): string {
  const tries = input.won ? `${input.guesses.length}/${MAX_GUESSES}` : `X/${MAX_GUESSES}`;
  const hasPuzzleNumber = typeof input.puzzleNumber === 'number' && input.puzzleNumber > 0;
  const header =
    input.mode === 'daily'
      ? hasPuzzleNumber
        ? `${BOLD_DAILYL_EX} #${input.puzzleNumber} · ${tries}`
        : `${BOLD_DAILYL_EX} · ${tries}`
      : `${BOLD_DAILYL_EX} ${BOLD_PRACTICE} · ${tries}`;

  const scorePart = input.mode === 'daily' && input.won ? ` · ⭐ ${input.score} pts` : '';

  return `${header}${scorePart}\n🔥 ${input.streak}d Streak · ⏱ ${formatTimer(
    input.elapsedSeconds
  )}\nCan you beat me? 👇`;
}

/**
 * Builds the exact 4-line HTML parse_mode share message with a clickable "Play DailyLex"
 * hyperlink on line 1 (for Bot API / inline-mode transports that support HTML parse_mode).
 */
export function buildHtmlShareMessage(input: ScorecardInput, launchUrl: string): string {
  const safeUrl = escapeHtmlAttr(launchUrl.trim());
  const firstLine = `<a href="${safeUrl}">Play DailyLex</a>`;
  return `${firstLine}\n${buildSpoilerFreeShareText(input)}`;
}
