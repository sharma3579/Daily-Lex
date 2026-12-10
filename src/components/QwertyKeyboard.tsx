import React from 'react';
import { Delete } from 'lucide-react';
import { TileState } from '../game/lexEngine';
import { BoardThemeDefinition } from '../game/storeCatalog';
import type { ResolvedTilePalette } from '../services/settings/settingsPreferences';

interface QwertyKeyboardProps {
  keyStates: Readonly<Record<string, TileState>>;
  canSubmit: boolean;
  disabled: boolean;
  theme: BoardThemeDefinition;
  tilePalette?: ResolvedTilePalette;
  onKeyPress: (key: string) => void;
}

const ROW_1 = ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'] as const;
const ROW_2 = ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'] as const;
const ROW_3_LETTERS = ['Z', 'X', 'C', 'V', 'B', 'N', 'M'] as const;

function getLetterKeyClasses(
  theme: BoardThemeDefinition,
  state: TileState | undefined
): string {
  switch (state) {
    case 'correct':
      return theme.keyCorrectClass;
    case 'present':
      return theme.keyPresentClass;
    case 'absent':
      return theme.keyAbsentClass;
    default:
      return theme.keyDefaultClass;
  }
}

function getKeySwatchStyle(
  tilePalette: ResolvedTilePalette | undefined,
  state: TileState | undefined
): React.CSSProperties | undefined {
  if (!tilePalette || !state) return undefined;
  const swatch =
    state === 'correct'
      ? tilePalette.correct
      : state === 'present'
      ? tilePalette.misplaced
      : state === 'absent'
      ? tilePalette.absent
      : null;
  if (!swatch) return undefined;
  return {
    backgroundColor: swatch.bgHex,
    borderColor: swatch.borderHex,
    color: swatch.textHex,
    borderWidth: '1px',
    borderStyle: 'solid',
  };
}

export function QwertyKeyboard({
  keyStates,
  canSubmit,
  disabled,
  theme,
  tilePalette,
  onKeyPress,
}: QwertyKeyboardProps) {
  return (
    <section
      aria-label="On-screen QWERTY keyboard"
      data-testid="qwerty-keyboard"
      className={`w-full max-w-[430px] mx-auto select-none shrink-0 rounded-[16px] ${theme.keyboardShellClass}`}
    >
      <div className="flex flex-col gap-1.5">
        {/* Row 1: Q W E R T Y U I O P */}
        <div className="grid grid-cols-10 gap-1">
          {ROW_1.map((key) => {
            const state = keyStates[key];
            const ariaLabel = `${key}${state && state !== 'empty' ? `, ${state}` : ''}`;
            return (
              <button
                key={key}
                type="button"
                data-key={key}
                disabled={disabled}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onKeyPress(key);
                }}
                aria-label={ariaLabel}
                style={getKeySwatchStyle(tilePalette, state)}
                className={`min-h-[44px] sm:min-h-[46px] rounded-[6px] font-home-display text-[13px] font-semibold flex items-center justify-center active:scale-95 transition-transform duration-100 disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${getLetterKeyClasses(
                  theme,
                  state
                )}`}
              >
                {key}
              </button>
            );
          })}
        </div>

        {/* Row 2: A S D F G H J K L */}
        <div className="grid grid-cols-9 gap-1 px-3">
          {ROW_2.map((key) => {
            const state = keyStates[key];
            const ariaLabel = `${key}${state && state !== 'empty' ? `, ${state}` : ''}`;
            return (
              <button
                key={key}
                type="button"
                data-key={key}
                disabled={disabled}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onKeyPress(key);
                }}
                aria-label={ariaLabel}
                style={getKeySwatchStyle(tilePalette, state)}
                className={`min-h-[44px] sm:min-h-[46px] rounded-[6px] font-home-display text-[13px] font-semibold flex items-center justify-center active:scale-95 transition-transform duration-100 disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${getLetterKeyClasses(
                  theme,
                  state
                )}`}
              >
                {key}
              </button>
            );
          })}
        </div>

        {/* Row 3: ENTER (2 cols) + Z X C V B N M + BACKSPACE */}
        <div className="grid grid-cols-10 gap-1">
          <button
            type="button"
            data-key="ENTER"
            disabled={disabled}
            onClick={(e) => {
              e.currentTarget.blur();
              onKeyPress('ENTER');
            }}
            aria-label="Submit guess"
            className={`col-span-2 min-h-[44px] sm:min-h-[46px] rounded-[6px] font-home-body text-[12px] font-bold tracking-wide flex items-center justify-center active:scale-95 transition-transform duration-100 disabled:opacity-55 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${
              canSubmit ? theme.enterReadyClass : theme.enterIdleClass
            }`}
          >
            ENTER
          </button>

          {ROW_3_LETTERS.map((key) => {
            const state = keyStates[key];
            const ariaLabel = `${key}${state && state !== 'empty' ? `, ${state}` : ''}`;
            return (
              <button
                key={key}
                type="button"
                data-key={key}
                disabled={disabled}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onKeyPress(key);
                }}
                aria-label={ariaLabel}
                style={getKeySwatchStyle(tilePalette, state)}
                className={`min-h-[44px] sm:min-h-[46px] rounded-[6px] font-home-display text-[13px] font-semibold flex items-center justify-center active:scale-95 transition-transform duration-100 disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${getLetterKeyClasses(
                  theme,
                  state
                )}`}
              >
                {key}
              </button>
            );
          })}

          <button
            type="button"
            data-key="BACKSPACE"
            disabled={disabled}
            onClick={(e) => {
              e.currentTarget.blur();
              onKeyPress('BACKSPACE');
            }}
            aria-label="Backspace"
            className={`min-h-[44px] sm:min-h-[46px] rounded-[6px] flex items-center justify-center active:scale-95 transition-transform duration-100 disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${theme.keyBackspaceClass}`}
          >
            <Delete className="w-[18px] h-[18px]" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
