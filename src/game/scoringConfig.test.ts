import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAILY_POINTS_CONFIG,
  REWARDS_CONFIG,
  calculateDailyPoints,
} from './scoringConfig';
import { createDefaultStatsRecord } from '../services/storage/localStorageRepository';
import { applyRoundOutcome } from './statsManager';

test('calculateDailyPoints follows exact user formula', () => {
  // Loss yields 0
  assert.equal(
    calculateDailyPoints({ won: false, guessesUsed: 6, hintsUsed: 0, elapsedSeconds: 30 }),
    0
  );

  // Maximum possible score = 900 (guess 1, no hints, within 3 minutes)
  const maxScore = calculateDailyPoints({
    won: true,
    guessesUsed: 1,
    hintsUsed: 0,
    elapsedSeconds: 60,
  });
  assert.equal(maxScore, 900); // 500 base + 300 guess 1 + 100 time

  // Guess 2, no hints, under 3 min: 500 + 220 + 100 = 820
  assert.equal(
    calculateDailyPoints({ won: true, guessesUsed: 2, hintsUsed: 0, elapsedSeconds: 120 }),
    820
  );

  // Guess 4, 1 hint used (-50), exactly 4 minutes (240s, half of 120s decay window -> +50)
  // 500 + 90 - 50 + 50 = 590
  assert.equal(
    calculateDailyPoints({ won: true, guessesUsed: 4, hintsUsed: 1, elapsedSeconds: 240 }),
    590
  );

  // Guess 6, 1 hint used (-50), 6 minutes (> 5 min, time bonus = 0)
  // 500 + 0 - 50 + 0 = 450
  assert.equal(
    calculateDailyPoints({ won: true, guessesUsed: 6, hintsUsed: 1, elapsedSeconds: 360 }),
    450
  );
});

test('Total Points accumulates across multiple daily wins and never decreases', () => {
  const profile = createDefaultStatsRecord();
  assert.equal(profile.totalPoints, 0);

  // Day 1: win with 750 points
  const day1 = applyRoundOutcome(profile, {
    mode: 'daily',
    puzzleNumber: 341,
    dateKey: '2026-12-01',
    targetWord: 'PLANT',
    guessesUsed: 3,
    won: true,
    elapsedSeconds: 60,
    hintsUsed: 0,
  });
  assert.equal(day1.score, 750);
  assert.equal(day1.nextProfile.totalPoints, 750);

  // Day 2: loss yields 0 points, totalPoints stays 750
  const day2 = applyRoundOutcome(day1.nextProfile, {
    mode: 'daily',
    puzzleNumber: 342,
    dateKey: '2026-12-02',
    targetWord: 'CLOUD',
    guessesUsed: 6,
    won: false,
    elapsedSeconds: 120,
    hintsUsed: 0,
  });
  assert.equal(day2.score, 0);
  assert.equal(day2.nextProfile.totalPoints, 750);

  // Day 3: win with 820 points, totalPoints becomes 1570
  const day3 = applyRoundOutcome(day2.nextProfile, {
    mode: 'daily',
    puzzleNumber: 343,
    dateKey: '2026-12-03',
    targetWord: 'EARTH',
    guessesUsed: 2,
    won: true,
    elapsedSeconds: 90,
    hintsUsed: 0,
  });
  assert.equal(day3.score, 820);
  assert.equal(day3.nextProfile.totalPoints, 1570);

  // Practice win gives 0 score, does not touch totalPoints
  const practice = applyRoundOutcome(day3.nextProfile, {
    mode: 'practice',
    puzzleNumber: 999,
    dateKey: '2026-12-03',
    targetWord: 'SMART',
    guessesUsed: 1,
    won: true,
    elapsedSeconds: 20,
    hintsUsed: 0,
  });
  assert.equal(practice.score, 0);
  assert.equal(practice.nextProfile.totalPoints, 1570);
});
