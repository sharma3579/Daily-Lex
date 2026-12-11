import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveTilePalette } from '../services/settings/settingsPreferences';
import {
  SCORECARD_HEIGHT,
  SCORECARD_WIDTH,
  buildScorecardSpec,
  buildSpoilerFreeShareText,
} from './scorecardSpec';

test('buildScorecardSpec produces compact chat-safe aspect ratio and zero spoilers', () => {
  const spec = buildScorecardSpec({
    mode: 'daily',
    puzzleNumber: 343,
    guesses: ['TRACE', 'EARTH'],
    targetWord: 'EARTH',
    won: true,
    elapsedSeconds: 42,
    streak: 16,
    xp: 480,
    score: 886,
    playerName: 'Alex',
  });

  const ratio = spec.width / spec.height;
  assert.ok(ratio >= 1.45 && ratio <= 1.75, `Expected chat-safe aspect ratio, got ${ratio}`);
  assert.equal(spec.width, SCORECARD_WIDTH);
  assert.equal(spec.height, SCORECARD_HEIGHT);
  assert.ok(spec.safePadding >= 32);

  assert.equal(spec.grid.length, 6);
  assert.equal(spec.grid[0].length, 5);
  assert.deepEqual(spec.grid[1], ['correct', 'correct', 'correct', 'correct', 'correct']);
  assert.deepEqual(spec.grid[2], ['empty', 'empty', 'empty', 'empty', 'empty']);

  assert.equal(spec.scoreLabel, '2/6');
  assert.equal(spec.streakLabel, '16d Streak');
  assert.equal(spec.rankLabel, 'Lv.5 Newbie');
  assert.equal(spec.ctaLabel, 'Play Now');

  // Ensure target word and guessed words never appear anywhere in serialized spec
  const serialized = JSON.stringify(spec).toUpperCase();
  assert.equal(serialized.includes('EARTH'), false);
  assert.equal(serialized.includes('TRACE'), false);
});

test('buildSpoilerFreeShareText omits secret letters and includes score, streak, and Play Now CTA', () => {
  const text = buildSpoilerFreeShareText({
    mode: 'daily',
    puzzleNumber: 343,
    guesses: ['TRACE', 'EARTH'],
    targetWord: 'EARTH',
    won: true,
    elapsedSeconds: 42,
    streak: 16,
    xp: 480,
    score: 886,
  });

  assert.ok(text.includes('DailyLex #343 · 2/6 · 886 pts'));
  assert.ok(text.includes('16d Streak'));
  assert.ok(text.includes('Play Now'));
  assert.ok(text.includes('🟩🟩🟩🟩🟩'));
  assert.equal(text.toUpperCase().includes('EARTH'), false);
  assert.equal(text.toUpperCase().includes('TRACE'), false);
});

test('buildScorecardSpec and buildSpoilerFreeShareText use custom tilePalette colors', () => {
  const palette = resolveTilePalette({
    correct: 'blue',
    misplaced: 'violet',
    absent: 'navy',
  });

  const spec = buildScorecardSpec({
    mode: 'daily',
    puzzleNumber: 344,
    guesses: ['EARTH'],
    targetWord: 'EARTH',
    won: true,
    elapsedSeconds: 30,
    streak: 3,
    xp: 120,
    score: 900,
    tilePalette: palette,
  });

  assert.equal(spec.tileColors?.correct.bg, '#3B82F6');
  assert.equal(spec.tileColors?.misplaced.bg, '#A855F7');
  assert.equal(spec.tileColors?.absent.bg, '#172554');

  const text = buildSpoilerFreeShareText({
    mode: 'daily',
    puzzleNumber: 344,
    guesses: ['TRACE', 'EARTH'],
    targetWord: 'EARTH',
    won: true,
    elapsedSeconds: 30,
    streak: 3,
    xp: 120,
    score: 900,
    tilePalette: palette,
  });

  assert.ok(text.includes('🟦🟦🟦🟦🟦'));
  assert.ok(text.includes('🟪'));
});

test('buildScorecardSpec and buildSpoilerFreeShareText do not fabricate #1 when puzzleNumber is null', () => {
  const spec = buildScorecardSpec({
    mode: 'daily',
    puzzleNumber: null,
    guesses: ['EARTH'],
    targetWord: 'EARTH',
    won: true,
    elapsedSeconds: 30,
    streak: 1,
    xp: 40,
    score: 900,
  });
  assert.equal(spec.subtitle, 'Daily Puzzle');

  const text = buildSpoilerFreeShareText({
    mode: 'daily',
    puzzleNumber: null,
    guesses: ['EARTH'],
    targetWord: 'EARTH',
    won: true,
    elapsedSeconds: 30,
    streak: 1,
    xp: 40,
    score: 900,
  });
  assert.ok(text.startsWith('DailyLex · 1/6'));
});
