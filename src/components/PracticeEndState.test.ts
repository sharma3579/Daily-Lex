import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function readProjectFile(relPath: string): string {
  return readFileSync(resolve(process.cwd(), relPath), 'utf-8');
}

test('OutcomeModal shows Next Puzzle, Share Scorecard, and Title Menu for Practice only while keeping Daily buttons intact', () => {
  const modalSource = readProjectFile('src/components/GameModals.tsx');
  const practiceBranchStart = modalSource.indexOf("{mode === 'practice' ? (");
  const dailyBranchStart = modalSource.indexOf(') : (', practiceBranchStart);
  assert.ok(practiceBranchStart !== -1, 'Expected mode === practice branch in OutcomeModal');
  assert.ok(dailyBranchStart !== -1, 'Expected Daily fallback branch in OutcomeModal');

  const practiceBranch = modalSource.slice(practiceBranchStart, dailyBranchStart);
  const dailyBranch = modalSource.slice(dailyBranchStart, modalSource.indexOf('export function HelpModal'));

  // Practice popup: has Next Puzzle, Share Scorecard, Title Menu; no Copy Text, Save PNG, Practice Word
  assert.match(practiceBranch, /data-testid="outcome-next-puzzle-btn"/);
  assert.match(practiceBranch, />Next Puzzle</);
  assert.match(practiceBranch, /Share Scorecard/);
  assert.match(practiceBranch, /Title Menu/);
  assert.doesNotMatch(practiceBranch, /Copy Text/);
  assert.doesNotMatch(practiceBranch, /Save PNG/);
  assert.doesNotMatch(practiceBranch, /Practice Word/);

  // Daily popup: untouched with all original actions
  assert.match(dailyBranch, /Share Scorecard/);
  assert.match(dailyBranch, /Copy Text/);
  assert.match(dailyBranch, /Save PNG/);
  assert.match(dailyBranch, /Practice Word/);
  assert.match(dailyBranch, /Title Menu/);

  // Target word shown on Practice win & loss, and Daily win only
  assert.match(modalSource, /targetWord && \(mode === 'practice' \|\| won\)/);

  // Practice stat grid: dark theme, exact order Attempts/Hints Used/Streak then Time/Coins/Level, no Score or countdown
  const practiceGridStart = modalSource.indexOf('data-testid="practice-stats-grid"');
  const practiceGridEnd = modalSource.indexOf(') : (', practiceGridStart);
  assert.ok(practiceGridStart !== -1 && practiceGridEnd > practiceGridStart);
  const practiceGrid = modalSource.slice(practiceGridStart, practiceGridEnd);

  const expectedLabels = ['Attempts', 'Hints Used', 'Streak', 'Time', 'Coins', 'Lv.'];
  let prevIdx = -1;
  for (const label of expectedLabels) {
    const idx = practiceGrid.indexOf(label);
    assert.ok(idx > prevIdx, `Expected ${label} after previous stat box in Practice grid`);
    prevIdx = idx;
  }
  assert.doesNotMatch(practiceGrid, />Score</);
  assert.doesNotMatch(practiceGrid, /countdownText/);
  assert.doesNotMatch(practiceGrid, /<Clock\b/);
  assert.match(modalSource, /bg-\[#171F33\] border border-\[#283044\] shadow-black\/60 text-\[#EEF0FF\]/);
});

test('PuzzleGrid keeps 6 rows and hides cursor/hint locks when locked', () => {
  const gridSource = readProjectFile('src/components/PuzzleGrid.tsx');
  assert.match(gridSource, /locked\?: boolean;/);
  assert.match(gridSource, /const activeRowIndex = locked \? -1 : guesses\.length;/);
  assert.match(
    gridSource,
    /const cursorColIndex = locked \? -1 : getActiveCursorIndex\(activeSlots, hintedLetters\);/
  );
  assert.match(gridSource, /Array\.from\(\{ length: MAX_GUESSES \}\)/);
});

test('QwertyKeyboard disables visually and functionally when lockedVisual is enabled', () => {
  const keyboardSource = readProjectFile('src/components/QwertyKeyboard.tsx');
  assert.match(keyboardSource, /lockedVisual\?: boolean;/);
  assert.match(keyboardSource, /const isLocked = disabled && lockedVisual;/);
  assert.match(keyboardSource, /disabled:grayscale/);
  assert.match(keyboardSource, /disabled:pointer-events-none/);
  assert.match(keyboardSource, /disabled:cursor-not-allowed/);
  assert.match(keyboardSource, /if \(disabled\) return;/);
  assert.match(keyboardSource, /const effectiveCanSubmit = canSubmit && !isLocked;/);
});

test('App.tsx locks Practice board/keyboard only, keeps View Result & Practice buttons, and shows full-width Next Puzzle below board', () => {
  const appSource = readProjectFile('src/App.tsx');
  assert.match(appSource, /locked=\{mode === 'practice' && roundWon !== null\}/);
  assert.match(appSource, /lockedVisual=\{mode === 'practice' && roundWon !== null\}/);
  assert.match(
    appSource,
    /mode === 'practice' && gameStatus === 'gameover' && roundWon !== null/
  );
  assert.match(appSource, /data-testid="board-next-puzzle-btn"/);
  assert.match(appSource, /View Result/);
  assert.match(appSource, /^\s*Practice\s*$/m);

  // Full-width Next Puzzle button appears right after <PuzzleGrid ... /> and before <QwertyKeyboard ... />
  const gridIdx = appSource.indexOf('<PuzzleGrid');
  const nextBtnIdx = appSource.indexOf('data-testid="board-next-puzzle-btn"');
  const keyboardIdx = appSource.indexOf('<QwertyKeyboard');
  assert.ok(gridIdx !== -1 && nextBtnIdx > gridIdx && nextBtnIdx < keyboardIdx);
});
