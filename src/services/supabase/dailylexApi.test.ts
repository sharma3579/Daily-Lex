import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractReadableSupabaseError,
  mapBootstrapPayload,
  RawBootstrapPayload,
} from './dailylexApi';

function createBasePayload(overrides?: Partial<RawBootstrapPayload>): RawBootstrapPayload {
  return {
    player: {
      telegram_id: 123456789,
      display_name: '@alex_lex',
      avatar: 'headset',
      level: 1,
      xp: 0,
      coins: 150,
      streak: 0,
      best_streak: 0,
      streak_freezes: 0,
      active_theme: 'midnight',
      best_score: 0,
      total_points: 0,
      games_played: 0,
      games_won: 0,
      guess_distribution: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0, '6': 0 },
      last_daily_completed_date: null,
      last_daily_win_date: null,
      last_daily_reward_date: null,
      last_streak_freeze_date: null,
    },
    inventory: [
      { item_type: 'theme', item_id: 'midnight', quantity: 1, owned: true },
      { item_type: 'avatar', item_id: 'headset_boy', quantity: 1, owned: true },
      { item_type: 'avatar', item_id: 'headset_girl', quantity: 1, owned: true },
    ],
    history: [],
    puzzleNumber: 344,
    dailyResult: null,
    dailyAttempt: null,
    solvedAnswerWord: null,
    ...overrides,
  };
}

test('mapBootstrapPayload builds clean new-player defaults with 150 coins, level 1, streak 0, Midnight theme, Headset Boy + Headset Girl', () => {
  const mapped = mapBootstrapPayload(
    createBasePayload({
      player: {
        ...createBasePayload().player,
        claimed_streak_milestones: [7],
        claimed_level_rewards: [2],
      },
      coinTransactions: [
        {
          id: 'tx_1',
          reason: 'daily_reward',
          amount: 25,
          balanceBefore: 150,
          balanceAfter: 175,
          idempotencyKey: 'daily_reward:2026-12-07',
          createdAt: '2026-12-07T08:00:00Z',
        },
      ],
    }),
    '2026-12-07'
  );

  assert.equal(mapped.telegramId, '123456789');
  assert.equal(mapped.displayName, '@alex_lex');
  assert.equal(mapped.profile.coins, 150);
  assert.equal(mapped.profile.level, 1);
  assert.equal(mapped.profile.xp, 0);
  assert.equal(mapped.profile.streak, 0);
  assert.equal(mapped.profile.activeTheme, 'midnight');
  assert.deepEqual(mapped.profile.ownedThemes, ['midnight']);
  assert.equal(mapped.profile.activeAvatar, 'headset_boy');
  assert.deepEqual(mapped.profile.ownedAvatars, ['headset_boy', 'headset_girl']);
  assert.deepEqual(mapped.profile.claimedStreakMilestones, [7]);
  assert.deepEqual(mapped.profile.claimedLevelRewards, [2]);
  assert.equal(mapped.profile.coinHistory.length, 1);
  assert.equal(mapped.profile.coinHistory[0].reason, 'daily_reward');
  assert.equal(mapped.dailySession.won, null);
  assert.equal(mapped.dailySession.solvedAnswerWord, '');
});

test('mapBootstrapPayload restores mid-game Daily attempt without exposing answer word', () => {
  const mapped = mapBootstrapPayload(
    createBasePayload({
      dailyAttempt: {
        player: 123456789,
        puzzle_date: '2026-12-07',
        guesses: ['CRANE'],
        evaluations: [['present', 'absent', 'correct', 'absent', 'absent']],
        hinted_positions: { '2': 'A' },
        hints_used: 1,
        elapsed_seconds: 27,
      },
      solvedAnswerWord: 'PLANT',
    }),
    '2026-12-07'
  );

  assert.deepEqual(mapped.dailySession.guesses, ['CRANE']);
  assert.deepEqual(mapped.dailySession.evaluations, [
    ['present', 'absent', 'correct', 'absent', 'absent'],
  ]);
  assert.deepEqual(mapped.dailySession.hintedLetters, { 2: 'A' });
  assert.equal(mapped.dailySession.hintsUsed, 1);
  assert.equal(mapped.dailySession.elapsedSeconds, 27);
  assert.equal(mapped.dailySession.won, null);
  assert.equal(mapped.dailySession.solvedAnswerWord, '');
});

test('mapBootstrapPayload reveals solvedAnswerWord ONLY when dailyResult.solved is true', () => {
  const failed = mapBootstrapPayload(
    createBasePayload({
      dailyResult: {
        id: 'r1',
        player: 123456789,
        puzzle_date: '2026-12-07',
        puzzle_number: 344,
        solved: false,
        guesses_used: 6,
        hints_used: 0,
        time_taken_seconds: 95,
        score: 0,
        xp_earned: 0,
        coins_earned: 5,
        guesses: ['CRANE', 'SLATE', 'BRICK', 'STONE', 'GLIDE', 'SPARK'],
        evaluations: [],
        finished_at: '2026-12-07T10:00:00Z',
      },
      solvedAnswerWord: 'PLANT',
    }),
    '2026-12-07'
  );

  assert.equal(failed.dailySession.won, false);
  assert.equal(failed.dailySession.solvedAnswerWord, '');

  const solved = mapBootstrapPayload(
    createBasePayload({
      dailyResult: {
        id: 'r2',
        player: 123456789,
        puzzle_date: '2026-12-07',
        puzzle_number: 344,
        solved: true,
        guesses_used: 3,
        hints_used: 0,
        time_taken_seconds: 44,
        score: 750,
        xp_earned: 35,
        coins_earned: 80,
        guesses: ['CRANE', 'SLATE', 'PLANT'],
        evaluations: [],
        finished_at: '2026-12-07T10:00:00Z',
      },
      solvedAnswerWord: 'plant',
    }),
    '2026-12-07'
  );

  assert.equal(solved.dailySession.won, true);
  assert.equal(solved.dailySession.solvedAnswerWord, 'PLANT');
});

test('extractReadableSupabaseError surfaces clear messages for missing Edge Function, missing SQL functions, and disabled anonymous auth', async () => {
  const fetchErr = await extractReadableSupabaseError(
    { name: 'FunctionsFetchError', message: 'Failed to send a request to the Edge Function' },
    'Fallback'
  );
  assert.ok(fetchErr.message.includes('not deployed'));

  const sqlFnErr = await extractReadableSupabaseError(
    { code: 'PGRST202', message: 'Could not find the function public.dev_register_test_player' },
    'Fallback'
  );
  assert.ok(sqlFnErr.message.includes('SQL setup script'));

  const anonErr = await extractReadableSupabaseError(
    { message: 'Anonymous sign-ins are disabled' },
    'Fallback'
  );
  assert.ok(anonErr.message.includes('Anonymous sign-ins are disabled'));
});

test('mapBootstrapPayload strictly rejects missing or invalid server puzzleNumber instead of falling back to 1', () => {
  assert.throws(
    () =>
      mapBootstrapPayload(
        createBasePayload({
          puzzleNumber: 0,
        }),
        '2026-12-11'
      ),
    /valid daily puzzle number/i
  );

  assert.throws(
    () =>
      mapBootstrapPayload(
        createBasePayload({
          puzzleNumber: Number.NaN,
        }),
        '2026-12-11'
      ),
    /valid daily puzzle number/i
  );

  const withHistory = mapBootstrapPayload(
    createBasePayload({
      puzzleNumber: 1,
      history: [
        {
          puzzleNumber: 1,
          dateKey: '2026-12-11',
          guessesUsed: 3,
          won: true,
          elapsedSeconds: 42,
          score: 720,
          hintsUsed: 0,
          coinsEarned: 55,
        },
        {
          puzzleNumber: 0,
          dateKey: '2026-12-10',
          guessesUsed: 4,
          won: true,
          elapsedSeconds: 50,
          score: 600,
          hintsUsed: 0,
          coinsEarned: 45,
        },
      ],
    }),
    '2026-12-11'
  );

  assert.equal(withHistory.puzzleNumber, 1);
  assert.equal(withHistory.dailySession.puzzleNumber, 1);
  assert.equal(withHistory.profile.history.length, 1);
  assert.equal(withHistory.profile.history[0].puzzleNumber, 1);
});

test('mapBootstrapPayload maps last_streak_activity_date and server streakEvent notifications safely', () => {
  const freezePayload = mapBootstrapPayload(
    createBasePayload({
      player: {
        ...createBasePayload().player,
        streak: 6,
        best_streak: 8,
        streak_freezes: 0,
        last_streak_activity_date: '2026-12-15',
        last_streak_freeze_date: '2026-12-16',
      },
      streakEvent: {
        type: 'freeze_used',
        streakKept: 6,
        freezesLeft: 0,
      },
    }),
    '2026-12-17'
  );
  assert.equal(freezePayload.profile.lastStreakActivityDateKey, '2026-12-15');
  assert.equal(freezePayload.profile.lastStreakFreezeDateKey, '2026-12-16');
  assert.deepEqual(freezePayload.streakEvent, {
    type: 'freeze_used',
    streakKept: 6,
    freezesLeft: 0,
  });

  const lostPayload = mapBootstrapPayload(
    createBasePayload({
      streakEvent: {
        type: 'streak_lost',
        previousStreak: 5,
      },
    }),
    '2026-12-17'
  );
  assert.deepEqual(lostPayload.streakEvent, {
    type: 'streak_lost',
    previousStreak: 5,
  });

  const defaultPayload = mapBootstrapPayload(createBasePayload(), '2026-12-17');
  assert.deepEqual(defaultPayload.streakEvent, { type: 'none' });

  const legacyMappedPayload = mapBootstrapPayload(
    createBasePayload({
      player: {
        ...createBasePayload().player,
        avatar: 'cyber',
      },
      inventory: [
        { item_type: 'theme', item_id: 'midnight', quantity: 1, owned: true },
        { item_type: 'avatar', item_id: 'headset', quantity: 1, owned: true },
        { item_type: 'avatar', item_id: 'gamer', quantity: 1, owned: true },
        { item_type: 'avatar', item_id: 'cyber', quantity: 1, owned: true },
        { item_type: 'avatar', item_id: 'owl', quantity: 1, owned: true },
      ],
    }),
    '2026-12-17'
  );
  assert.equal(legacyMappedPayload.profile.activeAvatar, 'cyber_boy');
  assert.deepEqual(legacyMappedPayload.profile.ownedAvatars, ['headset_boy', 'headset_girl', 'cyber_boy']);

  const unknownAvatarPayload = mapBootstrapPayload(
    createBasePayload({
      player: {
        ...createBasePayload().player,
        avatar: 'unknown_old_id',
      },
    }),
    '2026-12-17'
  );
  assert.equal(unknownAvatarPayload.profile.activeAvatar, 'headset_boy');
});

