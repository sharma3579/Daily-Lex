import {
  insertLetterIntoSlots,
  removeLetterFromSlots,
} from './lexEngine';

export type BoardKeyAction = 'submit' | 'insert' | 'delete' | 'noop';

export interface BoardKeyTransition {
  action: BoardKeyAction;
  nextSlots: string[];
  changed: boolean;
}

/**
 * Pure synchronous transition for a single key press against the live slot array.
 * Reuses the existing lexEngine slot rules so locked hint columns are auto-skipped
 * with zero game-rule changes and zero dropped letters during fast bursts.
 */
export function applyBoardKeyToSlots(
  slots: readonly string[],
  hintedLetters: Readonly<Record<number, string>>,
  rawKey: string
): BoardKeyTransition {
  const upper = rawKey.toUpperCase();

  if (upper === 'ENTER') {
    return { action: 'submit', nextSlots: [...slots], changed: false };
  }

  if (upper === 'BACKSPACE' || upper === 'DELETE') {
    const nextSlots = removeLetterFromSlots(slots, hintedLetters);
    const changed = nextSlots.some((val, idx) => val !== slots[idx]);
    return {
      action: changed ? 'delete' : 'noop',
      nextSlots: changed ? nextSlots : (slots as string[]),
      changed,
    };
  }

  if (/^[A-Z]$/.test(upper)) {
    const nextSlots = insertLetterIntoSlots(slots, hintedLetters, upper);
    const changed = nextSlots.some((val, idx) => val !== slots[idx]);
    return {
      action: changed ? 'insert' : 'noop',
      nextSlots: changed ? nextSlots : (slots as string[]),
      changed,
    };
  }

  return { action: 'noop', nextSlots: slots as string[], changed: false };
}

/**
 * Applies a sequence of rapid key presses synchronously against a starting slot array,
 * simulating back-to-back keystrokes that arrive before React commits a frame.
 */
export function applyBoardKeyBurst(
  initialSlots: readonly string[],
  hintedLetters: Readonly<Record<number, string>>,
  keys: readonly string[]
): { finalSlots: string[]; actions: BoardKeyAction[] } {
  let current = [...initialSlots];
  const actions: BoardKeyAction[] = [];

  for (const key of keys) {
    const res = applyBoardKeyToSlots(current, hintedLetters, key);
    current = res.nextSlots;
    actions.push(res.action);
  }

  return { finalSlots: current, actions };
}
