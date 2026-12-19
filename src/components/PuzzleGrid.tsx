import React from 'react';
import { Lock } from 'lucide-react';
import {
  MAX_GUESSES,
  WORD_LENGTH,
  evaluateGuess,
  getActiveCursorIndex,
  TileState,
} from '../game/lexEngine';
import { BoardThemeDefinition } from '../game/storeCatalog';
import type { ResolvedTilePalette } from '../services/settings/settingsPreferences';

interface PuzzleGridProps {
  guesses: readonly string[];
  activeSlots: readonly string[];
  targetWord: string;
  rowEvaluations?: readonly (readonly TileState[])[];
  invalidRowShake: boolean;
  lastRevealedRow: number | null;
  wonRow: number | null;
  hintedLetters: Readonly<Record<number, string>>;
  locked?: boolean;
  theme: BoardThemeDefinition;
  tilePalette?: ResolvedTilePalette;
}

function getTileClasses(
  theme: BoardThemeDefinition,
  state: TileState,
  isCursor: boolean,
  isHintLocked: boolean
): string {
  if (isHintLocked) {
    return theme.tileCorrectClass;
  }
  switch (state) {
    case 'correct':
      return theme.tileCorrectClass;
    case 'present':
      return theme.tilePresentClass;
    case 'absent':
      return theme.tileAbsentClass;
    case 'tbd':
      return theme.tileTbdClass;
    case 'empty':
    default:
      if (isCursor) {
        return theme.tileCursorClass;
      }
      return theme.tileEmptyClass;
  }
}

export function PuzzleGrid({
  guesses,
  activeSlots,
  targetWord,
  rowEvaluations,
  invalidRowShake,
  lastRevealedRow,
  wonRow,
  hintedLetters,
  locked = false,
  theme,
  tilePalette,
}: PuzzleGridProps) {
  const activeRowIndex = locked ? -1 : guesses.length;
  const cursorColIndex = locked ? -1 : getActiveCursorIndex(activeSlots, hintedLetters);

  return (
    <div
      role="grid"
      aria-label="5 by 6 word puzzle grid"
      data-testid="puzzle-grid"
      data-locked={locked ? 'true' : undefined}
      data-theme={theme.id}
      className={`p-2.5 sm:p-3 rounded-[16px] ${theme.gridShellClass}`}
    >
      <div className="grid grid-rows-6 gap-1.5 sm:gap-2">
        {Array.from({ length: MAX_GUESSES }).map((_, rowIndex) => {
          const isSubmitted = rowIndex < guesses.length;
          const isActiveRow = rowIndex === activeRowIndex;
          const rowWord = isSubmitted ? guesses[rowIndex] : '';

          const preEvaluated = rowEvaluations?.[rowIndex];
          const rowEval: readonly TileState[] = isSubmitted
            ? preEvaluated && preEvaluated.length === WORD_LENGTH
              ? preEvaluated
              : evaluateGuess(rowWord, targetWord)
            : Array(WORD_LENGTH).fill('empty');

          const shouldShake = isActiveRow && invalidRowShake;
          const shouldReveal = rowIndex === lastRevealedRow;
          const shouldBounce = rowIndex === wonRow;

          return (
            <div
              key={rowIndex}
              role="row"
              className={`grid grid-cols-5 gap-1.5 sm:gap-2 ${shouldShake ? 'animate-row-shake' : ''}`}
            >
              {Array.from({ length: WORD_LENGTH }).map((__, colIndex) => {
                const hintedChar = isActiveRow ? hintedLetters[colIndex] : undefined;
                const typedChar = isSubmitted
                  ? rowWord[colIndex] ?? ''
                  : isActiveRow
                  ? activeSlots[colIndex] ?? ''
                  : '';
                const isHintLocked = Boolean(isActiveRow && hintedChar);
                const displayChar = isHintLocked ? hintedChar! : typedChar;

                const state: TileState = isSubmitted
                  ? rowEval[colIndex]
                  : isHintLocked
                  ? 'correct'
                  : typedChar
                  ? 'tbd'
                  : 'empty';

                const isCursor = isActiveRow && !isHintLocked && colIndex === cursorColIndex;

                const animClass = shouldBounce
                  ? 'animate-tile-bounce'
                  : shouldReveal
                  ? 'animate-tile-reveal'
                  : typedChar && isActiveRow
                  ? 'animate-tile-pop'
                  : '';

                const animDelay = shouldBounce
                  ? `${colIndex * 65}ms`
                  : shouldReveal
                  ? `${colIndex * 85}ms`
                  : undefined;

                const stateLabel = isHintLocked
                  ? 'hint locked green'
                  : state === 'correct'
                  ? 'correct position'
                  : state === 'present'
                  ? 'in word, wrong position'
                  : state === 'absent'
                  ? 'not in word'
                  : typedChar
                  ? 'entered'
                  : 'empty';

                const customSwatch = tilePalette
                  ? isHintLocked || state === 'correct'
                    ? tilePalette.correct
                    : state === 'present'
                    ? tilePalette.misplaced
                    : state === 'absent'
                    ? tilePalette.absent
                    : null
                  : null;

                const tileStyle: React.CSSProperties | undefined =
                  animDelay || customSwatch
                    ? {
                        ...(animDelay ? { animationDelay: animDelay } : {}),
                        ...(customSwatch
                          ? {
                              backgroundColor: customSwatch.bgHex,
                              borderColor: customSwatch.borderHex,
                              color: customSwatch.textHex,
                            }
                          : {}),
                      }
                    : undefined;

                return (
                  <div
                    key={colIndex}
                    role="gridcell"
                    aria-label={`Row ${rowIndex + 1} Column ${colIndex + 1}: ${displayChar || 'blank'}, ${stateLabel}`}
                    data-state={state}
                    data-hint={isHintLocked ? 'true' : undefined}
                    style={tileStyle}
                    className={`relative w-12 h-12 sm:w-14 sm:h-14 rounded-[12px] border font-home-display font-bold text-[20px] sm:text-[22px] leading-none flex items-center justify-center select-none transition-colors duration-150 ${getTileClasses(
                      theme,
                      state,
                      isCursor,
                      isHintLocked
                    )} ${animClass}`}
                  >
                    {displayChar ? (
                      <span>{displayChar}</span>
                    ) : isCursor ? (
                      <span
                        className={`w-[2px] h-5 rounded-full ${theme.cursorBarClass}`}
                        aria-hidden="true"
                      />
                    ) : null}

                    {/* Top-right Lock badge on hinted column matching Stitch design */}
                    {isHintLocked && (
                      <Lock
                        className={`w-3 h-3 absolute top-1 right-1 opacity-85 ${
                          customSwatch ? '' : theme.hintBadgeClass
                        }`}
                        style={customSwatch ? { color: customSwatch.textHex } : undefined}
                        aria-label="Locked hint"
                      />
                    )}

                    {/* Accessible non-hue-only micro-marker for colorblind clarity */}
                    {state === 'correct' && !isHintLocked && (
                      <span
                        className="absolute bottom-1 right-1 w-1.5 h-1.5 rounded-full bg-current opacity-55"
                        aria-hidden="true"
                      />
                    )}
                    {state === 'present' && (
                      <span
                        className="absolute bottom-1 right-1 w-1.5 h-1.5 rotate-45 bg-current opacity-55"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
