import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  PREVIEW_PUBLIC_UID,
  PUBLIC_UID_PLACEHOLDER,
  formatPublicUidDisplay,
  isValidPublicUid,
  normalizePublicUid,
} from './publicUid';
import { buildPreviewBootstrapState } from '../services/preview/previewMode';
import { mapBootstrapPayload, type RawBootstrapPayload } from '../services/supabase/dailylexApi';

function readProjectFile(relPath: string): string {
  return readFileSync(resolve(process.cwd(), relPath), 'utf-8');
}

function createSampleBootstrap(overrides?: Partial<RawBootstrapPayload>): RawBootstrapPayload {
  return {
    player: {
      telegram_id: 123456789,
      display_name: 'Alex',
      avatar: 'headset_boy',
      level: 2,
      xp: 120,
      coins: 200,
      streak: 3,
      best_streak: 5,
      streak_freezes: 0,
      active_theme: 'midnight',
      best_score: 500,
      total_points: 1000,
      games_played: 4,
      games_won: 3,
      guess_distribution: { '1': 0, '2': 1, '3': 1, '4': 1, '5': 0, '6': 0 },
      last_daily_completed_date: null,
      last_daily_win_date: null,
      last_daily_reward_date: null,
      last_streak_freeze_date: null,
    },
    inventory: [],
    history: [],
    puzzleNumber: 12,
    dailyResult: null,
    dailyAttempt: null,
    solvedAnswerWord: null,
    ...overrides,
  };
}

test('UID format validator accepts strictly 8 digits starting with 1-9', () => {
  assert.equal(isValidPublicUid('48213907'), true);
  assert.equal(isValidPublicUid('10000000'), true);
  assert.equal(isValidPublicUid('99999999'), true);
  assert.equal(isValidPublicUid(PREVIEW_PUBLIC_UID), true);

  // Leading zero rejected
  assert.equal(isValidPublicUid('08213907'), false);
  assert.equal(isValidPublicUid('00000000'), false);

  // Wrong length rejected
  assert.equal(isValidPublicUid('4821390'), false);
  assert.equal(isValidPublicUid('482139071'), false);
  assert.equal(isValidPublicUid(''), false);

  // Non-digits & non-strings rejected
  assert.equal(isValidPublicUid('4821390A'), false);
  assert.equal(isValidPublicUid('4821-3907'), false);
  assert.equal(isValidPublicUid('4821 3907'), false);
  assert.equal(isValidPublicUid(48213907), false);
  assert.equal(isValidPublicUid(null), false);
  assert.equal(isValidPublicUid(undefined), false);
});

test('normalizePublicUid and formatPublicUidDisplay return formatted UID or quiet placeholder', () => {
  assert.equal(normalizePublicUid(' 48213907 '), '48213907');
  assert.equal(normalizePublicUid('01234567'), null);
  assert.equal(normalizePublicUid(null), null);
  assert.equal(normalizePublicUid(undefined), null);

  assert.equal(formatPublicUidDisplay('48213907'), 'UID 48213907');
  assert.equal(formatPublicUidDisplay(null), `UID ${PUBLIC_UID_PLACEHOLDER}`);
  assert.equal(formatPublicUidDisplay(undefined), 'UID ••••••••');
  assert.equal(formatPublicUidDisplay('01234567'), 'UID ••••••••');
});

test('mapBootstrapPayload maps valid public_uid/publicUid and returns null when missing or invalid', () => {
  const fromPlayerRow = mapBootstrapPayload(
    createSampleBootstrap({
      player: { ...createSampleBootstrap().player, public_uid: '51928374' },
    }),
    '2026-12-21'
  );
  assert.equal(fromPlayerRow.profile.publicUid, '51928374');

  const fromTopLevel = mapBootstrapPayload(
    createSampleBootstrap({ publicUid: '73491826' }),
    '2026-12-21'
  );
  assert.equal(fromTopLevel.profile.publicUid, '73491826');

  const missing = mapBootstrapPayload(createSampleBootstrap(), '2026-12-21');
  assert.equal(missing.profile.publicUid, null);

  const invalid = mapBootstrapPayload(
    createSampleBootstrap({
      publicUid: '00123456',
      player: { ...createSampleBootstrap().player, public_uid: 'bad-uid' },
    }),
    '2026-12-21'
  );
  assert.equal(invalid.profile.publicUid, null);
});

test('buildPreviewBootstrapState provides a valid sample 8-digit UID with zero backend calls', () => {
  const preview = buildPreviewBootstrapState('2026-12-21');
  assert.equal(preview.profile.publicUid, PREVIEW_PUBLIC_UID);
  assert.equal(isValidPublicUid(preview.profile.publicUid), true);
  assert.equal(formatPublicUidDisplay(preview.profile.publicUid), 'UID 48213907');
});

test('useDailyLexState preserves existing publicUid across partial RPC profile merges', () => {
  const source = readProjectFile('src/hooks/useDailyLexState.ts');
  assert.match(source, /publicUid:\s*normalizePublicUid\(base\.publicUid\)/);
  assert.match(
    source,
    /publicUid:\s*normalizePublicUid\(merged\.publicUid\)\s*\?\?\s*normalizePublicUid\(base\.publicUid\)/
  );
});

test('ProfileScreen shows UID near name/avatar with copy button, inline Copied badge, and quiet placeholder when missing', () => {
  const profileSource = readProjectFile('src/components/ProfileScreen.tsx');
  assert.match(profileSource, /const validUid = normalizePublicUid\(profile\.publicUid\);/);
  assert.match(profileSource, /const uidDisplayText = formatPublicUidDisplay\(profile\.publicUid\);/);
  assert.match(profileSource, /data-testid="profile-uid-row"/);
  assert.match(profileSource, /data-testid="profile-uid-value"/);
  assert.match(profileSource, /\{validUid && \(\s*<button/);
  assert.match(profileSource, /data-testid="profile-uid-copy-btn"/);
  assert.match(profileSource, /copyTextToClipboard\(validUid\)/);
  assert.match(profileSource, /data-testid="profile-uid-copied-badge">Copied</);
  assert.match(profileSource, /1500\);/);

  // Ensure UID appears right after displayName and before the rank badge
  const nameIdx = profileSource.indexOf('{displayName}');
  const uidIdx = profileSource.indexOf('data-testid="profile-uid-row"');
  const rankIdx = profileSource.indexOf('data-testid="profile-rank-badge"');
  assert.ok(nameIdx !== -1 && uidIdx > nameIdx && uidIdx < rankIdx);
});

test('supabase/public_uid_schema.sql contains zero destructive statements and enforces immutable unique 8-digit UIDs', () => {
  const sql = readProjectFile('supabase/public_uid_schema.sql');
  // Strip SQL single-line comments before scanning for forbidden statements
  const sqlNoComments = sql
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n');

  assert.doesNotMatch(sqlNoComments, /\bDROP\s+TABLE\b/i);
  assert.doesNotMatch(sqlNoComments, /\bDROP\s+COLUMN\b/i);
  assert.doesNotMatch(sqlNoComments, /\bDELETE\b/i);
  assert.doesNotMatch(sqlNoComments, /\bTRUNCATE\b/i);

  assert.match(sqlNoComments, /ALTER TABLE public\.players\s+ADD COLUMN IF NOT EXISTS public_uid text;/);
  assert.match(sqlNoComments, /CHECK \(public_uid IS NULL OR public_uid ~ '\^\[1-9\]\[0-9\]\{7\}\$'\)/);
  assert.match(sqlNoComments, /CREATE UNIQUE INDEX IF NOT EXISTS idx_players_public_uid/);
  assert.match(sqlNoComments, /CREATE OR REPLACE FUNCTION public\.lex_generate_public_uid\(\)/);
  assert.match(sqlNoComments, /CREATE TRIGGER trg_players_assign_public_uid/);
  assert.match(sqlNoComments, /BEFORE INSERT ON public\.players/);
  assert.match(sqlNoComments, /CREATE TRIGGER trg_players_lock_public_uid/);
  assert.match(sqlNoComments, /BEFORE UPDATE OF public_uid ON public\.players/);
  assert.match(sqlNoComments, /CREATE OR REPLACE FUNCTION public\.get_player_bootstrap\(p_puzzle_date date\)/);
  assert.match(sqlNoComments, /'publicUid',\s*v_player\.public_uid/);
  assert.match(sqlNoComments, /REVOKE UPDATE \(public_uid\) ON public\.players FROM PUBLIC, anon, authenticated;/);
  assert.match(sqlNoComments, /NOTIFY pgrst, 'reload schema';/);
});
