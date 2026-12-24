import React, { useCallback, useRef } from 'react';
import { Delete } from 'lucide-react';
import { TileState } from '../game/lexEngine';
import { BoardThemeDefinition } from '../game/storeCatalog';
import type { ResolvedTilePalette } from '../services/settings/settingsPreferences';

interface QwertyKeyboardProps {
  keyStates: Readonly<Record<string, TileState>>;
  canSubmit: boolean;
  disabled: boolean;
  lockedVisual?: boolean;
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

function clearPressedVisual(target: HTMLButtonElement) {
  delete target.dataset.pressed;
}

export const QwertyKeyboard = React.memo(function QwertyKeyboard({
  keyStates,
  canSubmit,
  disabled,
  lockedVisual = false,
  theme,
  tilePalette,
  onKeyPress,
}: QwertyKeyboardProps) {
  const isLocked = disabled && lockedVisual;
  const disabledClass = isLocked
    ? 'disabled:opacity-35 disabled:grayscale disabled:cursor-not-allowed disabled:pointer-events-none disabled:active:scale-100'
    : 'disabled:opacity-60';
  const enterDisabledClass = isLocked
    ? 'disabled:opacity-35 disabled:grayscale disabled:cursor-not-allowed disabled:pointer-events-none disabled:active:scale-100'
    : 'disabled:opacity-55';
  const effectiveCanSubmit = canSubmit && !isLocked;

  // Suppress delayed synthetic clicks per key after instant pointerdown taps so
  // rapid multi-thumb typing never double-types and pointercancel never gets stuck.
  const recentPointerDownRef = useRef<Map<string, number>>(new Map());

  const handlePointerDown = useCallback(
    (key: string, e: React.PointerEvent<HTMLButtonElement>) => {
      if (disabled) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      e.preventDefault();
      e.currentTarget.dataset.pressed = 'true';
      const now = Date.now();
      for (const [k, ts] of recentPointerDownRef.current) {
        if (now - ts >= 700) {
          recentPointerDownRef.current.delete(k);
        }
      }
      recentPointerDownRef.current.set(key, now);
      onKeyPress(key);
    },
    [disabled, onKeyPress]
  );

  const handlePointerRelease = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      clearPressedVisual(e.currentTarget);
    },
    []
  );

  const handleClick = useCallback(
    (key: string) => {
      const lastDown = recentPointerDownRef.current.get(key);
      if (lastDown !== undefined) {
        recentPointerDownRef.current.delete(key);
        if (Date.now() - lastDown < 700) {
          return;
        }
      }
      if (disabled) return;
      onKeyPress(key);
    },
    [disabled, onKeyPress]
  );

  const renderLetterKey = (key: string) => {
    const state = keyStates[key];
    const ariaLabel = `${key}${state && state !== 'empty' ? `, ${state}` : ''}`;
    return (
      <button
        key={key}
        type="button"
        data-key={key}
        disabled={disabled}
        onPointerDown={(e) => handlePointerDown(key, e)}
        onPointerUp={handlePointerRelease}
        onPointerCancel={handlePointerRelease}
        onPointerLeave={handlePointerRelease}
        onClick={() => handleClick(key)}
        aria-label={ariaLabel}
        style={getKeySwatchStyle(tilePalette, state)}
        className={`kb-key min-h-[44px] sm:min-h-[46px] rounded-[6px] font-home-display text-[13px] font-semibold flex items-center justify-center touch-manipulation ${disabledClass} cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${getLetterKeyClasses(
          theme,
          state
        )}`}
      >
        {key}
      </button>
    );
  };

  return (
    <section
      aria-label="On-screen QWERTY keyboard"
      aria-disabled={isLocked ? 'true' : undefined}
      data-testid="qwerty-keyboard"
      data-locked={isLocked ? 'true' : undefined}
      className={`w-full max-w-[430px] mx-auto select-none shrink-0 rounded-[16px] ${theme.keyboardShellClass}`}
    >
      <div className="flex flex-col gap-1.5">
        {/* Row 1: Q W E R T Y U I O P */}
        <div className="grid grid-cols-10 gap-1">
          {ROW_1.map(renderLetterKey)}
        </div>

        {/* Row 2: A S D F G H J K L */}
        <div className="grid grid-cols-9 gap-1 px-3">
          {ROW_2.map(renderLetterKey)}
        </div>

        {/* Row 3: ENTER (2 cols) + Z X C V B N M + BACKSPACE */}
        <div className="grid grid-cols-10 gap-1">
          <button
            type="button"
            data-key="ENTER"
            disabled={disabled}
            onPointerDown={(e) => handlePointerDown('ENTER', e)}
            onPointerUp={handlePointerRelease}
            onPointerCancel={handlePointerRelease}
            onPointerLeave={handlePointerRelease}
            onClick={() => handleClick('ENTER')}
            aria-label="Submit guess"
            className={`kb-key col-span-2 min-h-[44px] sm:min-h-[46px] rounded-[6px] font-home-body text-[12px] font-bold tracking-wide flex items-center justify-center touch-manipulation ${enterDisabledClass} cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${
              effectiveCanSubmit ? theme.enterReadyClass : theme.enterIdleClass
            }`}
          >
            ENTER
          </button>

          {ROW_3_LETTERS.map(renderLetterKey)}

          <button
            type="button"
            data-key="BACKSPACE"
            disabled={disabled}
            onPointerDown={(e) => handlePointerDown('BACKSPACE', e)}
            onPointerUp={handlePointerRelease}
            onPointerCancel={handlePointerRelease}
            onPointerLeave={handlePointerRelease}
            onClick={() => handleClick('BACKSPACE')}
            aria-label="Backspace"
            className={`kb-key min-h-[44px] sm:min-h-[46px] rounded-[6px] flex items-center justify-center touch-manipulation ${disabledClass} cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${theme.keyBackspaceClass}`}
          >
            <Delete className="w-[18px] h-[18px]" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
});
