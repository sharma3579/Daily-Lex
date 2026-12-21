import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LeaderboardEntry,
  mapRemoteLeaderboardRows,
  sortLeaderboardEntries,
} from './leaderboardService';

test('sortLeaderboardEntries follows strict 4-tier ranking rules and places failed players at bottom', () => {
  const entries: LeaderboardEntry[] = [
    {
      id: '1',
      userId: 'user-slow',
      username: 'slow_player',
      avatarId: 'headset_boy',
      dateKey: '2026-12-06',
      puzzleNumber: 343,
      won: true,
      elapsedSeconds: 95,
      guessesUsed: 3,
      hintsUsed: 0,
      finishedAt: '2026-12-06T10:00:00Z',
    },
    {
      id: '2',
      userId: 'user-fast',
      username: 'fast_player',
      avatarId: 'owl',
      dateKey: '2026-12-06',
      puzzleNumber: 343,
      won: true,
      elapsedSeconds: 42,
      guessesUsed: 4,
      hintsUsed: 0,
      finishedAt: '2026-12-06T10:05:00Z',
    },
    {
      id: '3',
      userId: 'user-equal-time-hint',
      username: 'hint_user',
      avatarId: 'headset_girl',
      dateKey: '2026-12-06',
      puzzleNumber: 343,
      won: true,
      elapsedSeconds: 50,
      guessesUsed: 3,
      hintsUsed: 1,
      finishedAt: '2026-12-06T10:01:00Z',
    },
    {
      id: '4',
      userId: 'user-equal-time-nohint',
      username: 'nohint_user',
      avatarId: 'astronaut',
      dateKey: '2026-12-06',
      puzzleNumber: 343,
      won: true,
      elapsedSeconds: 50,
      guessesUsed: 4,
      hintsUsed: 0,
      finishedAt: '2026-12-06T10:02:00Z',
    },
    {
      id: '5',
      userId: 'user-equal-time-hints-more-guesses',
      username: 'more_guesses',
      avatarId: 'owl',
      dateKey: '2026-12-06',
      puzzleNumber: 343,
      won: true,
      elapsedSeconds: 60,
      guessesUsed: 5,
      hintsUsed: 0,
      finishedAt: '2026-12-06T10:00:00Z',
    },
    {
      id: '6',
      userId: 'user-equal-time-hints-fewer-guesses',
      username: 'fewer_guesses',
      avatarId: 'cyber_boy',
      dateKey: '2026-12-06',
      puzzleNumber: 343,
      won: true,
      elapsedSeconds: 60,
      guessesUsed: 2,
      hintsUsed: 0,
      finishedAt: '2026-12-06T10:01:00Z',
    },
    {
      id: '7',
      userId: 'user-failed-early',
      username: 'failed_early',
      avatarId: 'headset_boy',
      dateKey: '2026-12-06',
      puzzleNumber: 343,
      won: false,
      elapsedSeconds: 30,
      guessesUsed: 6,
      hintsUsed: 1,
      finishedAt: '2026-12-06T09:00:00Z',
    },
    {
      id: '8',
      userId: 'user-failed-late',
      username: 'failed_late',
      avatarId: 'astronaut',
      dateKey: '2026-12-06',
      puzzleNumber: 343,
      won: false,
      elapsedSeconds: 40,
      guessesUsed: 6,
      hintsUsed: 0,
      finishedAt: '2026-12-06T11:00:00Z',
    },
  ];

  const sorted = sortLeaderboardEntries(entries);

  assert.equal(sorted[0]?.username, 'fast_player');
  assert.equal(sorted[0]?.rank, 1);

  assert.equal(sorted[1]?.username, 'nohint_user');
  assert.equal(sorted[1]?.rank, 2);
  assert.equal(sorted[2]?.username, 'hint_user');
  assert.equal(sorted[2]?.rank, 3);

  assert.equal(sorted[3]?.username, 'fewer_guesses');
  assert.equal(sorted[3]?.rank, 4);
  assert.equal(sorted[4]?.username, 'more_guesses');
  assert.equal(sorted[4]?.rank, 5);

  assert.equal(sorted[5]?.username, 'slow_player');
  assert.equal(sorted[5]?.rank, 6);

  assert.equal(sorted[6]?.username, 'failed_early');
  assert.equal(sorted[6]?.rank, null);
  assert.equal(sorted[7]?.username, 'failed_late');
  assert.equal(sorted[7]?.rank, null);
});

test('mapRemoteLeaderboardRows maps Supabase leaderboard rows without exposing telegram IDs', () => {
  const ranked = mapRemoteLeaderboardRows(
    [
      {
        is_current_player: true,
        display_name: '@alex_lex',
        avatar: 'owl',
        rank: 1,
        time_taken_seconds: 38,
        hints_used: 0,
        guesses_used: 3,
        solved: true,
        finished_at: '2026-12-07T09:10:00Z',
      },
      {
        is_current_player: false,
        display_name: 'Sam',
        avatar: 'invalid_avatar',
        rank: null,
        time_taken_seconds: 120,
        hints_used: 1,
        guesses_used: 6,
        solved: false,
        finished_at: '2026-12-07T09:15:00Z',
      },
      {
        is_current_player: false,
        display_name: 'LegacyPlayer',
        avatar: 'cyber',
        rank: 2,
        time_taken_seconds: 55,
        hints_used: 0,
        guesses_used: 4,
        solved: true,
        finished_at: '2026-12-07T09:20:00Z',
      },
    ],
    '2026-12-07',
    344
  );

  assert.equal(ranked.length, 3);
  assert.equal(ranked[0].isCurrentPlayer, true);
  assert.equal(ranked[0].username, '@alex_lex');
  assert.equal(ranked[0].avatarId, 'owl');
  assert.equal(ranked[0].rank, 1);

  assert.equal(ranked[1].isCurrentPlayer, false);
  assert.equal(ranked[1].avatarId, 'headset_boy');
  assert.equal(ranked[1].rank, null);
  assert.equal(ranked[1].won, false);

  assert.equal(ranked[2].username, 'LegacyPlayer');
  assert.equal(ranked[2].avatarId, 'cyber_boy');
});
