import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  FRIENDLY_MATCH_HISTORY_LIMIT,
  FRIENDLY_ROOM_EXPIRY_HOURS,
  FRIENDLY_ROOM_MAX_PLAYERS,
  FRIENDLY_ROOM_POLL_INTERVAL_MS,
  classifyFriendlyRoomError,
  computeRoomRemainingPercent,
  filterActiveValidRooms,
  formatFriendlyRankLabel,
  formatRoomCountdownHms,
  formatRoomCountdownPaddedHms,
  formatRoomExpiryRemaining,
  formatShortPlayerName,
  isFriendlyRoomFinished,
  isFriendlyRoomPrivacyLocked,
  resolveFriendlyMatchOutcome,
  resolveRoomPlayersWithHost,
  sortFriendlyLeaderboard,
} from './friendlyRoom';
import {
  normalizeFriendlyRoomPreview,
  normalizeFriendlyRoomState,
} from '../services/supabase/friendlyRoomApi';
import {
  buildTelegramRoomLink,
  parseRoomCodeFromStartParam,
} from '../services/telegram/telegramApp';
import { resolveActiveNotificationPopup } from './popupQueue';

test('Friendly room constants match product rules', () => {
  assert.equal(FRIENDLY_ROOM_MAX_PLAYERS, 10);
  assert.equal(FRIENDLY_ROOM_EXPIRY_HOURS, 5);
  assert.equal(FRIENDLY_MATCH_HISTORY_LIMIT, 20);
  assert.ok(FRIENDLY_ROOM_POLL_INTERVAL_MS >= 5000 && FRIENDLY_ROOM_POLL_INTERVAL_MS <= 7000);
});

test('room_CODE startapp parsing and link formatting avoid referral collision', () => {
  assert.equal(parseRoomCodeFromStartParam('room_abc234'), 'ABC234');
  assert.equal(parseRoomCodeFromStartParam('ROOM_XY98ZT'), 'XY98ZT');
  assert.equal(parseRoomCodeFromStartParam('INVITE77'), null);
  assert.equal(parseRoomCodeFromStartParam('practice'), null);
  assert.equal(parseRoomCodeFromStartParam(''), null);

  assert.equal(
    buildTelegramRoomLink('ab12cd'),
    'https://t.me/DailyLex_bot/dailylex?startapp=room_AB12CD'
  );
});

test('classifyFriendlyRoomError maps room_full, room_expired, and room_not_found cleanly', () => {
  const full = classifyFriendlyRoomError(new Error('room_full'));
  assert.equal(full.code, 'room_full');
  assert.equal(full.title, 'Room is full');

  const expired = classifyFriendlyRoomError(new Error('room_expired'));
  assert.equal(expired.code, 'room_expired');
  assert.equal(expired.title, 'Room has expired');

  const notFound = classifyFriendlyRoomError(new Error('room_not_found'));
  assert.equal(notFound.code, 'room_not_found');
  assert.equal(notFound.title, 'Room not found');
});

test('sortFriendlyLeaderboard ranks solved (guesses -> time), then playing, then missed', () => {
  const sorted = sortFriendlyLeaderboard([
    {
      isCurrentPlayer: false,
      displayName: 'MissedPlayer',
      avatarId: 'owl',
      guessCount: 6,
      solved: false,
      status: 'missed',
      timeTakenSeconds: 40,
      rank: null,
      joinedAt: '2026-01-01T10:00:00Z',
      finishedAt: '2026-01-01T10:00:40Z',
    },
    {
      isCurrentPlayer: false,
      displayName: 'PlayingPlayer',
      avatarId: 'headset_girl',
      guessCount: 3,
      solved: false,
      status: 'playing',
      timeTakenSeconds: 20,
      rank: null,
      joinedAt: '2026-01-01T10:00:05Z',
      finishedAt: null,
    },
    {
      isCurrentPlayer: false,
      displayName: 'ThreeSlow',
      avatarId: 'astronaut',
      guessCount: 3,
      solved: true,
      status: 'solved',
      timeTakenSeconds: 55,
      rank: null,
      joinedAt: '2026-01-01T10:00:00Z',
      finishedAt: '2026-01-01T10:00:55Z',
    },
    {
      isCurrentPlayer: true,
      displayName: 'ThreeFast',
      avatarId: 'headset_boy',
      guessCount: 3,
      solved: true,
      status: 'solved',
      timeTakenSeconds: 32,
      rank: null,
      joinedAt: '2026-01-01T10:00:00Z',
      finishedAt: '2026-01-01T10:00:32Z',
    },
    {
      isCurrentPlayer: false,
      displayName: 'TwoGuesses',
      avatarId: 'cyber_girl',
      guessCount: 2,
      solved: true,
      status: 'solved',
      timeTakenSeconds: 75,
      rank: null,
      joinedAt: '2026-01-01T10:00:00Z',
      finishedAt: '2026-01-01T10:01:15Z',
    },
  ]);

  assert.deepEqual(
    sorted.map((s) => ({ name: s.displayName, rank: s.rank, status: s.status })),
    [
      { name: 'TwoGuesses', rank: 1, status: 'solved' },
      { name: 'ThreeFast', rank: 2, status: 'solved' },
      { name: 'ThreeSlow', rank: 3, status: 'solved' },
      { name: 'PlayingPlayer', rank: null, status: 'playing' },
      { name: 'MissedPlayer', rank: null, status: 'missed' },
    ]
  );
});

test('privacy helpers and normalizeFriendlyRoomState strip answerWord until game finishes', () => {
  assert.equal(isFriendlyRoomPrivacyLocked('joined'), true);
  assert.equal(isFriendlyRoomPrivacyLocked('playing'), true);
  assert.equal(isFriendlyRoomPrivacyLocked('solved'), false);
  assert.equal(isFriendlyRoomPrivacyLocked('missed'), false);
  assert.equal(isFriendlyRoomFinished('playing'), false);
  assert.equal(isFriendlyRoomFinished('solved'), true);

  const inProgress = normalizeFriendlyRoomState({
    roomCode: 'abc234',
    playerState: {
      guesses: ['CRANE'],
      evaluations: [['absent', 'present', 'absent', 'absent', 'correct']],
      guessCount: 1,
      solved: false,
      status: 'playing',
      answerWord: 'STONE',
    },
    leaderboard: [],
  });
  assert.equal(inProgress.playerState.answerWord, null);

  const finished = normalizeFriendlyRoomState({
    roomCode: 'abc234',
    playerState: {
      guesses: ['STONE'],
      evaluations: [['correct', 'correct', 'correct', 'correct', 'correct']],
      guessCount: 1,
      solved: true,
      status: 'solved',
      answerWord: 'STONE',
    },
    leaderboard: [],
  });
  assert.equal(finished.playerState.answerWord, 'STONE');
});

test('formatting helpers render room expiry and history rank labels', () => {
  const now = Date.parse('2026-01-01T10:00:00Z');
  assert.equal(formatRoomExpiryRemaining('2026-01-01T14:30:00Z', now), '4h 30m left');
  assert.equal(formatRoomExpiryRemaining('2026-01-01T09:59:00Z', now), 'Expired');
  assert.equal(formatFriendlyRankLabel(3, 10), '#3 of 10');
  assert.equal(formatFriendlyRankLabel(null, 8), 'Missed · 8p');
});

test('notification popups defer while player is inside friendly_room', () => {
  const active = resolveActiveNotificationPopup({
    hasPendingStreak: false,
    hasActiveStreak: false,
    hasLevelUp: true,
    hasRankUp: false,
    gameStatus: 'friendly_room',
    showOutcomeModal: false,
    showHelp: false,
    showDailyHintConfirm: false,
    showPracticeHintModal: false,
    hasInsufficientCoins: false,
    saveFailedModalOpen: false,
  });
  assert.equal(active, null);
});

test('SQL seed parts contain ~3,000 unique verified 5-letter answer words and safe audit statements', () => {
  const stripCommentsAndCascade = (sql: string) =>
    sql
      .replace(/--.*$/gm, '')
      .replace(/ON\s+DELETE\s+CASCADE/gi, '');
  const p1 = stripCommentsAndCascade(
    fs.readFileSync('supabase/friendly_room_part1_schema.sql', 'utf8')
  );
  const p2a = fs.readFileSync('supabase/friendly_room_part2a_words.sql', 'utf8');
  const p2b = fs.readFileSync('supabase/friendly_room_part2b_words.sql', 'utf8');
  const words = [...(p2a.match(/'([A-Z]{5})'/g) || []), ...(p2b.match(/'([A-Z]{5})'/g) || [])];
  assert.equal(new Set(words).size, 3000);
  assert.equal(/\b(DROP|TRUNCATE|DELETE)\b/i.test(p1), false);
  assert.equal(/\b(DROP|TRUNCATE|DELETE)\b/i.test(stripCommentsAndCascade(p2a)), false);
  assert.equal(/\b(DROP|TRUNCATE|DELETE)\b/i.test(stripCommentsAndCascade(p2b)), false);
});

test('Match Room countdown, progress bar, short name, and host resolution helpers work', () => {
  const created = '2026-01-01T10:00:00Z';
  const expires = '2026-01-01T15:00:00Z';
  const nowMid = Date.parse('2026-01-01T12:30:00Z');
  assert.equal(formatRoomCountdownHms(expires, nowMid), '2:30:00');
  assert.equal(formatRoomCountdownHms(expires, Date.parse('2026-01-01T15:05:00Z')), '0:00:00');
  assert.equal(computeRoomRemainingPercent(expires, created, nowMid), 50);

  assert.equal(formatShortPlayerName('Aman Kumar'), 'Aman');
  assert.equal(formatShortPlayerName('VeryLongUsername', 8), 'VeryLon…');

  const resolved = resolveRoomPlayersWithHost(
    [
      {
        isCurrentPlayer: false,
        displayName: 'Riya',
        avatarId: 'headset_girl',
        guessCount: 0,
        solved: false,
        status: 'joined',
        timeTakenSeconds: 0,
        rank: null,
        joinedAt: '2026-01-01T10:02:00Z',
        finishedAt: null,
      },
      {
        isCurrentPlayer: true,
        displayName: 'Aman',
        avatarId: 'headset_boy',
        guessCount: 0,
        solved: false,
        status: 'joined',
        timeTakenSeconds: 0,
        rank: null,
        joinedAt: '2026-01-01T10:00:00Z',
        finishedAt: null,
      },
    ],
    true
  );
  assert.equal(resolved[0].displayName, 'Aman');
  assert.equal(resolved[0].isHost, true);
  assert.equal(resolved[1].isHost, false);
});

test('normalizeFriendlyRoomPreview maps preview payloads and respects room status', () => {
  const preview = normalizeFriendlyRoomPreview({
    roomCode: 'lex74k',
    roomStatus: 'open',
    hostDisplayName: 'Aman',
    hostAvatar: 'headset_boy',
    playerCount: 2,
    maxPlayers: 10,
    createdAt: '2026-01-01T10:00:00Z',
    expiresAt: '2026-01-01T15:00:00Z',
    alreadyJoined: false,
    myStatus: null,
    players: [
      { displayName: 'Aman', avatar: 'headset_boy', isHost: true },
      { displayName: 'Riya', avatar: 'headset_girl', isHost: false },
    ],
  });
  assert.equal(preview.roomCode, 'LEX74K');
  assert.equal(preview.roomStatus, 'open');
  assert.equal(preview.hostDisplayName, 'Aman');
  assert.equal(preview.players.length, 2);
  assert.equal(preview.players[0].isHost, true);
});

test('notification popups defer on friendly_join, friendly_full, and friendly_expired', () => {
  for (const status of ['friendly_join', 'friendly_full', 'friendly_expired'] as const) {
    const active = resolveActiveNotificationPopup({
      hasPendingStreak: false,
      hasActiveStreak: false,
      hasLevelUp: true,
      hasRankUp: false,
      gameStatus: status,
      showOutcomeModal: false,
      showHelp: false,
      showDailyHintConfirm: false,
      showPracticeHintModal: false,
      hasInsufficientCoins: false,
      saveFailedModalOpen: false,
    });
    assert.equal(active, null);
  }
});

test('friendly_room_part5_preview_rpc.sql is strictly additive with zero destructive statements', () => {
  const p5 = fs
    .readFileSync('supabase/friendly_room_part5_preview_rpc.sql', 'utf8')
    .replace(/--.*$/gm, '');
  assert.equal(/\b(DROP|TRUNCATE|DELETE)\b/i.test(p5), false);
  assert.match(p5, /preview_friendly_room/i);
  assert.match(p5, /get_friendly_room_state/i);
});

test('Friendly Matches hub helpers filter expired rooms, format HH:MM:SS, and resolve outcomes', () => {
  const now = Date.parse('2026-01-01T12:00:00Z');
  assert.equal(formatRoomCountdownPaddedHms('2026-01-01T13:42:10Z', now), '01:42:10');
  assert.equal(formatRoomCountdownPaddedHms('2026-01-01T11:59:59Z', now), '00:00:00');

  const rooms = filterActiveValidRooms(
    [
      {
        roomCode: 'LIVE01',
        createdAt: '2026-01-01T10:00:00Z',
        expiresAt: '2026-01-01T15:00:00Z',
        isCreator: true,
        status: 'playing',
        guessCount: 2,
        playerCount: 3,
        maxPlayers: 10,
      },
      {
        roomCode: 'DONE01',
        createdAt: '2026-01-01T06:00:00Z',
        expiresAt: '2026-01-01T12:00:00Z',
        isCreator: false,
        status: 'playing',
        guessCount: 4,
        playerCount: 4,
        maxPlayers: 10,
      },
    ],
    now
  );
  assert.deepEqual(
    rooms.map((r) => r.roomCode),
    ['LIVE01']
  );

  assert.equal(
    resolveFriendlyMatchOutcome({
      id: '1',
      roomCode: 'AAAAAA',
      playedAt: '2026-01-01T10:00:00Z',
      guessCount: 3,
      timeTakenSeconds: 40,
      solved: true,
      finalRank: 1,
      totalPlayers: 4,
      word: 'CRANE',
    }),
    'won'
  );
  assert.equal(
    resolveFriendlyMatchOutcome({
      id: '2',
      roomCode: 'BBBBBB',
      playedAt: '2026-01-01T09:00:00Z',
      guessCount: 6,
      timeTakenSeconds: 90,
      solved: false,
      finalRank: null,
      totalPlayers: 4,
      word: 'STONE',
    }),
    'lost'
  );
  assert.equal(
    resolveFriendlyMatchOutcome({
      id: '3',
      roomCode: 'CCCCCC',
      playedAt: '2026-01-01T08:00:00Z',
      guessCount: 4,
      timeTakenSeconds: 50,
      solved: true,
      finalRank: 1,
      totalPlayers: 2,
      word: 'PLANT',
      outcome: 'draw',
    }),
    'draw'
  );
});
