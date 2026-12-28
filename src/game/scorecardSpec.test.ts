import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveTilePalette } from '../services/settings/settingsPreferences';
import {
  SCORECARD_HEIGHT,
  SCORECARD_WIDTH,
  buildHtmlShareMessage,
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

test('buildSpoilerFreeShareText and buildHtmlShareMessage format exact 4 lines without colored squares for win, loss, and practice', () => {
  const inviteUrl = 'https://t.me/DailyLex_bot/dailylex?startapp=ABCD2345';

  // Daily win
  const winHtml = buildHtmlShareMessage(
    {
      mode: 'daily',
      puzzleNumber: 18,
      guesses: ['EARTH'],
      targetWord: 'EARTH',
      won: true,
      elapsedSeconds: 12,
      streak: 4,
      xp: 120,
      score: 900,
    },
    inviteUrl
  );
  assert.deepEqual(winHtml.split('\n'), [
    '<a href="https://t.me/DailyLex_bot/dailylex?startapp=ABCD2345">Play DailyLex</a>',
    '𝗗𝗮𝗶𝗹𝘆𝗟𝗲𝘅 #18 · 1/6 · ⭐ 900 pts',
    '🔥 4d Streak · ⏱ 00:12',
    'Can you beat me? 👇',
  ]);
  assert.equal(winHtml.toUpperCase().includes('EARTH'), false);
  assert.equal(/[🟩🟨⬛🟦🟪⬜]/u.test(winHtml), false);

  // Daily loss
  const lossBody = buildSpoilerFreeShareText({
    mode: 'daily',
    puzzleNumber: 18,
    guesses: ['TRACE', 'STARE', 'CRATE', 'PLANE', 'SLATE', 'BLEAT'],
    targetWord: 'EARTH',
    won: false,
    elapsedSeconds: 65,
    streak: 4,
    xp: 120,
    score: 0,
  });
  assert.deepEqual(lossBody.split('\n'), [
    '𝗗𝗮𝗶𝗹𝘆𝗟𝗲𝘅 #18 · X/6',
    '🔥 4d Streak · ⏱ 01:05',
    'Can you beat me? 👇',
  ]);
  assert.equal(lossBody.toUpperCase().includes('EARTH'), false);
  assert.equal(/[🟩🟨⬛🟦🟪⬜]/u.test(lossBody), false);

  // Practice win
  const practiceWinBody = buildSpoilerFreeShareText({
    mode: 'practice',
    puzzleNumber: 18,
    guesses: ['TRACE', 'CRATE', 'EARTH'],
    targetWord: 'EARTH',
    won: true,
    elapsedSeconds: 28,
    streak: 4,
    xp: 120,
    score: 0,
  });
  assert.deepEqual(practiceWinBody.split('\n'), [
    '𝗗𝗮𝗶𝗹𝘆𝗟𝗲𝘅 𝗣𝗿𝗮𝗰𝘁𝗶𝗰𝗲 · 3/6',
    '🔥 4d Streak · ⏱ 00:28',
    'Can you beat me? 👇',
  ]);

  // Practice loss
  const practiceLossBody = buildSpoilerFreeShareText({
    mode: 'practice',
    puzzleNumber: 18,
    guesses: ['TRACE', 'STARE', 'CRATE', 'PLANE', 'SLATE', 'BLEAT'],
    targetWord: 'EARTH',
    won: false,
    elapsedSeconds: 95,
    streak: 4,
    xp: 120,
    score: 0,
  });
  assert.deepEqual(practiceLossBody.split('\n'), [
    '𝗗𝗮𝗶𝗹𝘆𝗟𝗲𝘅 𝗣𝗿𝗮𝗰𝘁𝗶𝗰𝗲 · X/6',
    '🔥 4d Streak · ⏱ 01:35',
    'Can you beat me? 👇',
  ]);
});

test('buildScorecardSpec uses custom tilePalette colors while share text excludes colored boxes', () => {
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

  assert.equal(/[🟩🟨⬛🟦🟪⬜]/u.test(text), false);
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
  assert.ok(text.startsWith('𝗗𝗮𝗶𝗹𝘆𝗟𝗲𝘅 · 1/6'));
});
