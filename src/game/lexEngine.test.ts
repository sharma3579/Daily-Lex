import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAILY_MAX_HINTS,
  LEVEL_100_TOTAL_XP,
  MAX_HINTS,
  MAX_PLAYER_LEVEL,
  PRACTICE_MAX_HINTS,
  RANKS_CONFIG,
  applyHintToSlots,
  areAllSlotsFilled,
  buildMergedGuess,
  calculateOutcomeRewards,
  calculateRoundScore,
  createEmptySlots,
  evaluateGuess,
  formatCountdown,
  formatTimer,
  getActiveCursorIndex,
  getDailyPuzzleInfo,
  getEffectiveStreak,
  getKeyboardStates,
  getLevelInfo,
  getMaxHintsForMode,
  getPreviousLocalDateKey,
  getSecondsUntilLocalMidnight,
  getXpForLevelStep,
  insertLetterIntoSlots,
  isConsecutiveDay,
  isValidGuessWord,
  pickHintPosition,
  removeLetterFromSlots,
  resolveRoundState,
} from './lexEngine';

test('evaluateGuess handles exact, present, and absent letters accurately', () => {
  assert.deepEqual(evaluateGuess('TRACE', 'PLANT'), [
    'present',
    'absent',
    'correct',
    'absent',
    'absent',
  ]);
  assert.deepEqual(evaluateGuess('PLANT', 'PLANT'), [
    'correct',
    'correct',
    'correct',
    'correct',
    'correct',
  ]);
});

test('evaluateGuess handles duplicate letters without double-counting (two-pass)', () => {
  assert.deepEqual(evaluateGuess('LLAMA', 'PLANT'), [
    'absent',
    'correct',
    'correct',
    'absent',
    'absent',
  ]);

  assert.deepEqual(evaluateGuess('CIVIC', 'FAITH'), [
    'absent',
    'present',
    'absent',
    'absent',
    'absent',
  ]);

  assert.deepEqual(evaluateGuess('PAPER', 'APPLE'), [
    'present',
    'present',
    'correct',
    'present',
    'absent',
  ]);

  // Extra repeated letters in guess are gray once answer pool is exhausted
  assert.deepEqual(evaluateGuess('SPEED', 'ABIDE'), [
    'absent',
    'absent',
    'present',
    'absent',
    'present',
  ]);

  assert.deepEqual(evaluateGuess('EERIE', 'CREEP'), [
    'present',
    'present',
    'present',
    'absent',
    'absent',
  ]);

  // Exact green match consumes letter from pool before second-pass yellow checks
  assert.deepEqual(evaluateGuess('BANAL', 'PLANT'), [
    'absent',
    'present',
    'present',
    'absent',
    'present',
  ]);
  assert.deepEqual(evaluateGuess('FLOOR', 'COLOR'), [
    'absent',
    'present',
    'present',
    'correct',
    'correct',
  ]);
});

test('getKeyboardStates preserves highest priority and marks hinted letters green', () => {
  const states = getKeyboardStates(['TRACE', 'PLANT'], 'PLANT');
  assert.equal(states['P'], 'correct');
  assert.equal(states['T'], 'correct');
  assert.equal(states['R'], 'absent');
  assert.equal(states['C'], 'absent');

  // Duplicate letter in same guess (E yellow + E gray) keeps yellow, then upgrades to green
  const dupYellow = getKeyboardStates(['SPEED'], 'ABIDE');
  assert.equal(dupYellow['E'], 'present');
  const dupUpgraded = getKeyboardStates(['SPEED', 'ABIDE'], 'ABIDE');
  assert.equal(dupUpgraded['E'], 'correct');
  // Subsequent guess with yellow/gray E never downgrades green E
  const neverDowngrade = getKeyboardStates(['ABIDE', 'SPEED'], 'ABIDE');
  assert.equal(neverDowngrade['E'], 'correct');

  const hintedStates = getKeyboardStates(['TRACE'], 'FAITH', { 2: 'I' });
  assert.equal(hintedStates['I'], 'correct');
  assert.equal(hintedStates['T'], 'present');
});

test('resolveRoundState detects active play, win, and loss after 6 guesses', () => {
  const active = resolveRoundState(['TRACE', 'CLOUD'], 'PLANT');
  assert.equal(active.outcome, 'playing');
  assert.equal(active.remainingGuesses, 4);
  assert.equal(active.rowEvaluations.length, 2);

  const won = resolveRoundState(['TRACE', 'PLANT'], 'PLANT');
  assert.equal(won.outcome, 'won');
  assert.equal(won.keyboardStates['P'], 'correct');
  assert.equal(won.keyboardStates['A'], 'correct');

  const lost = resolveRoundState(
    ['TRACE', 'CLOUD', 'BRICK', 'STONE', 'SHARD', 'MAGIC'],
    'PLANT'
  );
  assert.equal(lost.outcome, 'lost');
  assert.equal(lost.remainingGuesses, 0);
});

test('isValidGuessWord validates 5-letter dictionary entries', () => {
  assert.equal(isValidGuessWord('trace'), true);
  assert.equal(isValidGuessWord('PLANT'), true);
  assert.equal(isValidGuessWord('ZZZZZ'), false);
  assert.equal(isValidGuessWord('CAT'), false);
  assert.equal(isValidGuessWord('ABC12'), false);
});

test('getDailyPuzzleInfo, IST midnight countdown, and calendar streak helpers work deterministically', () => {
  const launchDay = new Date('2026-12-11T00:00:00+05:30');
  const launchDayLate = new Date('2026-12-11T23:59:59+05:30');
  const dayTwo = new Date('2026-12-12T00:00:00+05:30');
  // 2026-12-11 23:30 UTC is already 2026-12-12 05:00 IST
  const utcEveningDec11 = new Date('2026-12-11T23:30:00Z');

  const infoLaunch = getDailyPuzzleInfo(launchDay);
  const infoDayTwo = getDailyPuzzleInfo(dayTwo);

  assert.equal('puzzleNumber' in infoLaunch, false);
  assert.equal('targetWord' in infoLaunch, false);
  assert.equal(infoLaunch.dateKey, '2026-12-11');
  assert.equal(infoLaunch.formattedDate, 'Dec 11, 2026');

  assert.deepEqual(getDailyPuzzleInfo(launchDayLate), infoLaunch);

  assert.equal(infoDayTwo.dateKey, '2026-12-12');
  assert.equal(infoDayTwo.formattedDate, 'Dec 12, 2026');
  assert.deepEqual(getDailyPuzzleInfo(utcEveningDec11), infoDayTwo);

  assert.equal(getPreviousLocalDateKey('2026-12-12'), '2026-12-11');
  assert.equal(isConsecutiveDay('2026-12-11', '2026-12-12'), true);
  assert.equal(isConsecutiveDay('2026-12-10', '2026-12-12'), false);

  assert.equal(getEffectiveStreak({ streak: 5, lastDailyWinDateKey: '2026-12-11' }, '2026-12-12'), 5);
  assert.equal(getEffectiveStreak({ streak: 5, lastDailyWinDateKey: '2026-12-10' }, '2026-12-12'), 0);
  assert.equal(
    getEffectiveStreak(
      {
        streak: 5,
        lastDailyWinDateKey: null,
        lastStreakActivityDateKey: '2026-12-11',
      },
      '2026-12-12'
    ),
    5
  );

  const lateNightIst = new Date('2026-12-11T23:59:45+05:30');
  assert.equal(getSecondsUntilLocalMidnight(lateNightIst), 15);
  assert.equal(formatCountdown(3665), '01:01:05');
});

test('100-level exponential XP curve and 11 ranks compute exact thresholds', () => {
  assert.equal(MAX_PLAYER_LEVEL, 100);
  assert.equal(RANKS_CONFIG.length, 11);
  assert.equal(getXpForLevelStep(1), 100);
  assert.equal(getXpForLevelStep(10), 140);
  assert.equal(getXpForLevelStep(25), 245);
  assert.equal(getXpForLevelStep(50), 622);
  assert.equal(getXpForLevelStep(75), 1580);
  assert.equal(getXpForLevelStep(99), 3867);
  assert.equal(getXpForLevelStep(100), 0);

  const lv1 = getLevelInfo(0);
  assert.equal(lv1.level, 1);
  assert.equal(lv1.isMaxLevel, false);
  assert.equal(lv1.xpForNextLevel, 100);
  assert.equal(lv1.tier, 'Newbie');

  // 100 (Lv 1->2) + 104 (Lv 2->3) = 204; at 250 XP -> Level 3, 46/108 into Level 3
  const lv3 = getLevelInfo(250);
  assert.equal(lv3.level, 3);
  assert.equal(lv3.xpIntoLevel, 46);
  assert.equal(lv3.xpForNextLevel, 108);
  assert.equal(lv3.tier, 'Newbie');

  const maxLv = getLevelInfo(LEVEL_100_TOTAL_XP + 999);
  assert.equal(maxLv.level, 100);
  assert.equal(maxLv.isMaxLevel, true);
  assert.equal(maxLv.xpProgress, 100);
  assert.equal(maxLv.xpForNextLevel, 0);
  assert.equal(maxLv.tier, 'Lex Grandmaster');
});

test('pickHintPosition enforces Daily (1) and Practice (2) limits and never reveals the full word', () => {
  assert.equal(DAILY_MAX_HINTS, 1);
  assert.equal(PRACTICE_MAX_HINTS, 2);
  assert.equal(getMaxHintsForMode('daily'), 1);
  assert.equal(getMaxHintsForMode('practice'), 2);

  const hintFirst = pickHintPosition(['PRISM'], 'PLANT', [], () => 0, DAILY_MAX_HINTS);
  assert.deepEqual(hintFirst, { index: 1, letter: 'L' });

  assert.equal(pickHintPosition(['PRISM'], 'PLANT', [1], () => 0, DAILY_MAX_HINTS), null);

  const hintLast = pickHintPosition(['PRISM'], 'PLANT', [], () => 0.99, PRACTICE_MAX_HINTS);
  assert.deepEqual(hintLast, { index: 4, letter: 'T' });

  const hintSecond = pickHintPosition(['PRISM'], 'PLANT', [1], () => 0, PRACTICE_MAX_HINTS);
  assert.deepEqual(hintSecond, { index: 2, letter: 'A' });

  assert.equal(MAX_HINTS, 2);
  assert.equal(pickHintPosition(['PRISM'], 'PLANT', [1, 2], () => 0), null);
  assert.equal(pickHintPosition(['PLANS'], 'PLANT', [], () => 0, PRACTICE_MAX_HINTS), null);

  // Prefers positions where player has NOT yet found the letter over yellow-known positions
  // For PLANT after TRACE: A(2) is green, T(4) is already yellow; only P(0), L(1), N(3) are unfound
  const preferUnfound = pickHintPosition(['TRACE'], 'PLANT', [], () => 0.99, PRACTICE_MAX_HINTS);
  assert.deepEqual(preferUnfound, { index: 3, letter: 'N' });

  // For BOOKS after ROBOT: O(1) is green, B(0) and O(2) are yellow-known; prefer K(3) or S(4)
  const preferUnfoundDup = pickHintPosition(['ROBOT'], 'BOOKS', [], () => 0, PRACTICE_MAX_HINTS);
  assert.deepEqual(preferUnfoundDup, { index: 3, letter: 'K' });

  // For ALLEY after CLOUD + STARE: only one L(1) is green, A is yellow-known, E(3) is hinted;
  // second L(2) and Y(4) are still unfound and preferred over yellow A(0)
  const unfoundSecondCopy = pickHintPosition(
    ['CLOUD', 'STARE'],
    'ALLEY',
    [3],
    () => 0,
    PRACTICE_MAX_HINTS
  );
  assert.deepEqual(unfoundSecondCopy, { index: 2, letter: 'L' });

  // Falls back cleanly to yellow-known positions if no unfound letters remain (>1 candidate left)
  const fallbackKnown = pickHintPosition(['TRIAL', 'SPADE'], 'PLANT', [0, 3], () => 0.99, 3);
  assert.deepEqual(fallbackKnown, { index: 4, letter: 'T' });
});

test('slot-aware active row helpers auto-skip locked green hint columns', () => {
  const hinted = { 2: 'I' };
  let slots = createEmptySlots();
  assert.equal(getActiveCursorIndex(slots, hinted), 0);

  slots = insertLetterIntoSlots(slots, hinted, 'F');
  slots = insertLetterIntoSlots(slots, hinted, 'A');
  assert.equal(getActiveCursorIndex(slots, hinted), 3);
  slots = insertLetterIntoSlots(slots, hinted, 'T');
  slots = insertLetterIntoSlots(slots, hinted, 'H');

  assert.equal(areAllSlotsFilled(slots, hinted), true);
  assert.equal(buildMergedGuess(slots, hinted), 'FAITH');

  slots = removeLetterFromSlots(slots, hinted);
  assert.equal(buildMergedGuess(slots, hinted), 'FAIT');
  slots = removeLetterFromSlots(slots, hinted);
  assert.equal(buildMergedGuess(slots, hinted), 'FAI');
  slots = removeLetterFromSlots(slots, hinted);
  assert.equal(buildMergedGuess(slots, hinted), 'FI');

  const typed = ['F', 'A', 'X', '', ''];
  const shifted = applyHintToSlots(typed, { 2: 'I' }, 2);
  assert.deepEqual(shifted, ['F', 'A', '', 'X', '']);
});

test('calculateRoundScore and calculateOutcomeRewards follow exact guess-based XP & coin formulas', () => {
  // Leaderboard points still use guesses + hints + time
  const score = calculateRoundScore({
    guessesUsed: 3,
    won: true,
    elapsedSeconds: 45,
    hintsUsed: 1,
  });
  assert.equal(score, 700);
  assert.equal(
    calculateRoundScore({ guessesUsed: 6, won: true, elapsedSeconds: 900, hintsUsed: 0 }),
    500
  );
  assert.equal(
    calculateRoundScore({ guessesUsed: 6, won: false, elapsedSeconds: 30, hintsUsed: 0 }),
    0
  );

  // Daily win guess 3 = 55c / 50 XP; Day 7 milestone adds +100c / +30 XP => 155c / 80 XP
  const day7 = calculateOutcomeRewards({
    mode: 'daily',
    guessesUsed: 3,
    won: true,
    nextStreak: 7,
    elapsedSeconds: 45,
    hintsUsed: 1,
  });
  assert.equal(day7.score, 700);
  assert.equal(day7.coinsEarned, 155);
  assert.equal(day7.xpEarned, 80);
  assert.equal(day7.streakMilestoneBonus, 100);
  assert.equal(day7.streakMilestoneXpBonus, 30);

  // Hints and time do not alter Daily coins or XP
  const day7NoHintSlow = calculateOutcomeRewards({
    mode: 'daily',
    guessesUsed: 3,
    won: true,
    nextStreak: 7,
    elapsedSeconds: 900,
    hintsUsed: 0,
  });
  assert.equal(day7NoHintSlow.coinsEarned, 155);
  assert.equal(day7NoHintSlow.xpEarned, 80);

  // Daily loss awards 10 coins and 20 XP, 0 score (plus milestone if reached)
  const loss = calculateOutcomeRewards({
    mode: 'daily',
    guessesUsed: 6,
    won: false,
    nextStreak: 1,
    elapsedSeconds: 120,
    hintsUsed: 0,
  });
  assert.equal(loss.score, 0);
  assert.equal(loss.coinsEarned, 10);
  assert.equal(loss.xpEarned, 20);

  const lossDay7 = calculateOutcomeRewards({
    mode: 'daily',
    guessesUsed: 6,
    won: false,
    nextStreak: 7,
    elapsedSeconds: 120,
    hintsUsed: 0,
  });
  assert.equal(lossDay7.milestoneDay, 7);
  assert.equal(lossDay7.streakMilestoneBonus, 100);
  assert.equal(lossDay7.streakMilestoneXpBonus, 30);
  assert.equal(lossDay7.coinsEarned, 110);
  assert.equal(lossDay7.xpEarned, 50);

  // Practice rewards scale strictly by guesses (guess 2 win -> 34c / 26 XP; loss -> 5c / 5 XP)
  const practiceWin2 = calculateOutcomeRewards({
    mode: 'practice',
    guessesUsed: 2,
    won: true,
    nextStreak: 9,
    elapsedSeconds: 20,
    hintsUsed: 0,
  });
  assert.equal(practiceWin2.coinsEarned, 34);
  assert.equal(practiceWin2.score, 0);
  assert.equal(practiceWin2.xpEarned, 26);

  const practiceLoss = calculateOutcomeRewards({
    mode: 'practice',
    guessesUsed: 6,
    won: false,
    nextStreak: 9,
    elapsedSeconds: 120,
    hintsUsed: 1,
  });
  assert.equal(practiceLoss.coinsEarned, 5);
  assert.equal(practiceLoss.xpEarned, 5);

  assert.equal(formatTimer(327), '05:27');
  assert.equal(formatTimer(5), '00:05');
});
