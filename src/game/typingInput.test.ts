import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  buildMergedGuess,
  createEmptySlots,
  getActiveCursorIndex,
} from './lexEngine';
import { applyBoardKeyBurst, applyBoardKeyToSlots } from './typingInput';

function readProjectFile(relPath: string): string {
  return readFileSync(resolve(process.cwd(), relPath), 'utf-8');
}

test('fast typing burst inserts all 5 letters synchronously without dropping any', () => {
  const { finalSlots, actions } = applyBoardKeyBurst(createEmptySlots(), {}, [
    'C',
    'R',
    'A',
    'N',
    'E',
    'X',
  ]);
  assert.deepEqual(finalSlots, ['C', 'R', 'A', 'N', 'E']);
  assert.deepEqual(actions, ['insert', 'insert', 'insert', 'insert', 'insert', 'noop']);
  assert.equal(getActiveCursorIndex(finalSlots, {}), -1);
});

test('fast delete burst clears letters smoothly in reverse order without dropping any', () => {
  const typed = applyBoardKeyBurst(createEmptySlots(), {}, ['S', 'L', 'A', 'T', 'E']).finalSlots;
  const { finalSlots, actions } = applyBoardKeyBurst(typed, {}, [
    'BACKSPACE',
    'BACKSPACE',
    'DELETE',
    'BACKSPACE',
    'BACKSPACE',
    'BACKSPACE',
  ]);
  assert.deepEqual(finalSlots, ['', '', '', '', '']);
  assert.deepEqual(actions, ['delete', 'delete', 'delete', 'delete', 'delete', 'noop']);
  assert.equal(getActiveCursorIndex(finalSlots, {}), 0);
});

test('typing and deleting across locked hint columns auto-skips cleanly in both directions', () => {
  // Simulate locked hint at index 2 ('A') like Daily or Practice mode
  const hints: Record<number, string> = { 2: 'A' };
  const slots = ['', '', 'A', '', ''];

  assert.equal(getActiveCursorIndex(slots, hints), 0);

  const afterTwo = applyBoardKeyBurst(slots, hints, ['P', 'L']);
  assert.deepEqual(afterTwo.finalSlots, ['P', 'L', 'A', '', '']);
  // Cursor skips straight over locked column 2 to column 3
  assert.equal(getActiveCursorIndex(afterTwo.finalSlots, hints), 3);

  const afterFour = applyBoardKeyBurst(afterTwo.finalSlots, hints, ['N', 'E']);
  assert.deepEqual(afterFour.finalSlots, ['P', 'L', 'A', 'N', 'E']);
  assert.equal(buildMergedGuess(afterFour.finalSlots, hints), 'PLANE');

  // Backspace skips over locked column 2 without erasing it
  const afterDeletes = applyBoardKeyBurst(afterFour.finalSlots, hints, [
    'BACKSPACE',
    'BACKSPACE',
    'BACKSPACE',
  ]);
  assert.deepEqual(afterDeletes.finalSlots, ['P', '', 'A', '', '']);
  assert.equal(getActiveCursorIndex(afterDeletes.finalSlots, hints), 1);

  // Enter reports submit without mutating slots
  const enterRes = applyBoardKeyToSlots(afterFour.finalSlots, hints, 'ENTER');
  assert.equal(enterRes.action, 'submit');
  assert.equal(enterRes.changed, false);
  assert.deepEqual(enterRes.nextSlots, ['P', 'L', 'A', 'N', 'E']);
});

test('multiple locked hint columns at edges and center auto-skip cleanly on fast input', () => {
  const hints: Record<number, string> = { 0: 'S', 2: 'A', 4: 'T' };
  const start = ['S', '', 'A', '', 'T'];

  assert.equal(getActiveCursorIndex(start, hints), 1);
  const res = applyBoardKeyBurst(start, hints, ['L', 'R', 'BACKSPACE', 'N']);
  assert.deepEqual(res.finalSlots, ['S', 'L', 'A', 'N', 'T']);
  assert.equal(buildMergedGuess(res.finalSlots, hints), 'SLANT');
});

test('App.tsx uses stable ref-backed handleKeyInput and commitActiveSlots to avoid dropped keys and timer rebinds', () => {
  const appSource = readProjectFile('src/App.tsx');
  assert.match(appSource, /const activeSlotsRef = useRef<string\[\]>\(activeSlots\);/);
  assert.match(appSource, /const hintedLettersRef = useRef<Record<number, string>>\(hintedLetters\);/);
  assert.match(appSource, /const handleSubmitGuessRef = useRef/);
  assert.match(appSource, /const commitActiveSlots = useCallback\(/);
  assert.match(appSource, /applyBoardKeyToSlots\(\s*activeSlotsRef\.current,\s*hintedLettersRef\.current,\s*key\s*\)/);
  // Ensure submit reads live refs instead of stale closure slots
  assert.match(appSource, /const liveSlots = activeSlotsRef\.current;/);
  assert.match(appSource, /const liveHints = hintedLettersRef\.current;/);
  // Ensure handleKeyInput does not re-create on activeSlots, elapsedSeconds, or handleSubmitGuess
  const keyInputIdx = appSource.indexOf('const handleKeyInput = useCallback(');
  const keyInputEnd = appSource.indexOf('const handleDailyHintPurchase', keyInputIdx);
  const keyInputBlock = appSource.slice(keyInputIdx, keyInputEnd);
  assert.match(keyInputBlock, /\[commitActiveSlots\]/);
  assert.doesNotMatch(keyInputBlock, /elapsedSeconds/);
});

test('PuzzleGrid and QwertyKeyboard are memoized with sliding cursor overlay and instant pointerdown dispatch', () => {
  const gridSource = readProjectFile('src/components/PuzzleGrid.tsx');
  assert.match(gridSource, /export const PuzzleGrid = React\.memo\(/);
  assert.match(gridSource, /const cachedRowEvals = useMemo\(/);
  assert.match(gridSource, /data-testid="puzzle-cursor-frame"/);
  assert.match(gridSource, /puzzle-cursor-frame/);
  assert.match(gridSource, /'--cursor-row'/);
  assert.match(gridSource, /'--cursor-col'/);

  const keyboardSource = readProjectFile('src/components/QwertyKeyboard.tsx');
  assert.match(keyboardSource, /export const QwertyKeyboard = React\.memo\(/);
  assert.match(keyboardSource, /onPointerDown=/);
  assert.match(keyboardSource, /recentPointerDownRef/);
  assert.match(keyboardSource, /kb-key/);
  assert.doesNotMatch(keyboardSource, /target\.blur\(\)/);
});

test('index.css defines 100ms subtle settle, 120ms GPU sliding cursor, instant 70ms key press, and reduced-motion transition disable', () => {
  const cssSource = readProjectFile('src/index.css');
  assert.match(cssSource, /\.animate-tile-pop\s*\{\s*animation:\s*tile-pop 100ms/);
  assert.match(cssSource, /\.puzzle-cursor-frame[\s\S]*translate3d\(/);
  assert.match(cssSource, /\.puzzle-cursor-frame[\s\S]*transition:\s*transform 120ms/);
  assert.match(cssSource, /\.kb-key[\s\S]*transition:\s*transform 70ms/);
  assert.match(cssSource, /prefers-reduced-motion:\s*reduce[\s\S]*\.puzzle-cursor-frame/);
  assert.match(cssSource, /prefers-reduced-motion:\s*reduce[\s\S]*\.kb-key/);
  assert.match(cssSource, /prefers-reduced-motion:\s*reduce[\s\S]*transition:\s*none\s*!important;/);
  // Tile flip reveal after submit remains untouched
  assert.match(cssSource, /\.animate-tile-reveal\s*\{\s*animation:\s*tile-reveal 440ms/);
});
