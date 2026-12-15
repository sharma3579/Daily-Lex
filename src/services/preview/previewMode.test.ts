import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { getLevelInfo } from '../../game/lexEngine';
import { getTodayLeaderboard } from '../leaderboard/leaderboardService';
import {
  authenticateWithTelegram,
  claimDailyRewardRemote,
  claimProgressionRewardsRemote,
  creditCoinPackRemote,
  equipCosmeticRemote,
  fetchPlayerBootstrap,
  purchaseStoreItemRemote,
  recordPracticeActionRemote,
  submitDailyGuessRemote,
  useDailyHintRemote,
} from '../supabase/dailylexApi';
import {
  PREVIEW_BLOCKED_MESSAGE,
  PREVIEW_USER_ID,
  PREVIEW_USER_NAME,
  PreviewModeBlockedError,
  assertWritableTelegramSession,
  buildPreviewBootstrapState,
  buildPreviewLeaderboardEntries,
  isPreviewModeActive,
  isPreviewModeBlockedError,
  syncPreviewModeFromInitData,
} from './previewMode';

const SAMPLE_TELEGRAM_INIT_DATA =
  'query_id=AAHdF6IQ&user=%7B%22id%22%3A123456%2C%22first_name%22%3A%22Alex%22%7D&auth_date=1733800000&hash=abcdef123456';

test('syncPreviewModeFromInitData enables preview mode outside Telegram and locks it OFF when initData is non-empty', () => {
  assert.equal(syncPreviewModeFromInitData(null), true);
  assert.equal(isPreviewModeActive(), true);

  assert.equal(syncPreviewModeFromInitData('   '), true);
  assert.equal(isPreviewModeActive(), true);

  // Inside real Telegram (non-empty initData), preview mode stays strictly OFF
  assert.equal(syncPreviewModeFromInitData(SAMPLE_TELEGRAM_INIT_DATA), false);
  assert.equal(isPreviewModeActive(), false);
});

test('isPreviewModeActive always stays OFF in browser if window.Telegram.WebApp.initData is non-empty', () => {
  syncPreviewModeFromInitData(null);
  assert.equal(isPreviewModeActive(), true);

  const originalWindow = globalThis.window;
  (globalThis as unknown as { window: unknown }).window = {
    Telegram: {
      WebApp: {
        initData: SAMPLE_TELEGRAM_INIT_DATA,
      },
    },
    location: { hash: '', search: '' },
  };

  try {
    assert.equal(isPreviewModeActive(), false);
    assert.doesNotThrow(() => assertWritableTelegramSession());
  } finally {
    (globalThis as unknown as { window: unknown }).window = originalWindow;
    syncPreviewModeFromInitData(null);
  }
});

test('assertWritableTelegramSession and all Supabase write wrappers block mutations in preview mode', async () => {
  syncPreviewModeFromInitData(null);
  assert.equal(isPreviewModeActive(), true);

  assert.throws(
    () => assertWritableTelegramSession(),
    (err: unknown) =>
      err instanceof PreviewModeBlockedError &&
      isPreviewModeBlockedError(err) &&
      err.message === PREVIEW_BLOCKED_MESSAGE
  );

  const blockedCalls: Array<Promise<unknown>> = [
    authenticateWithTelegram({ initData: null }),
    claimDailyRewardRemote('2026-12-14'),
    useDailyHintRemote('2026-12-14', 12),
    submitDailyGuessRemote('2026-12-14', 'CRANE', 24),
    purchaseStoreItemRemote('theme', 'sunset', 'test_idemp_1'),
    creditCoinPackRemote('pack_small', 'test_idemp_2'),
    claimProgressionRewardsRemote({ levels: [2] }),
    equipCosmeticRemote('avatar', 'owl'),
    recordPracticeActionRemote('practice_finish', true, 'test_idemp_3', 4),
  ];

  for (const call of blockedCalls) {
    await assert.rejects(call, (err: unknown) => isPreviewModeBlockedError(err));
  }

  // User-bound bootstrap read returns local sample data cleanly without hitting Supabase
  const bootstrap = await fetchPlayerBootstrap('2026-12-14');
  assert.equal(bootstrap.telegramId, PREVIEW_USER_ID);
  assert.equal(bootstrap.displayName, PREVIEW_USER_NAME);

  // Restore clean module state
  syncPreviewModeFromInitData(SAMPLE_TELEGRAM_INIT_DATA);
});

test('buildPreviewBootstrapState and buildPreviewLeaderboardEntries return valid sample data for all screens', () => {
  const dateKey = '2026-12-14';
  const bootstrap = buildPreviewBootstrapState(dateKey);

  assert.equal(bootstrap.telegramId, PREVIEW_USER_ID);
  assert.equal(bootstrap.displayName, 'Preview User');
  assert.equal(bootstrap.profile.userId, PREVIEW_USER_ID);
  assert.ok(bootstrap.profile.level >= 2);
  assert.ok(bootstrap.profile.xp > 0);
  assert.ok(bootstrap.profile.coins > 0);
  assert.equal(getLevelInfo(bootstrap.profile.xp).level, bootstrap.profile.level);
  assert.ok(getLevelInfo(bootstrap.profile.xp).tier.length > 0);
  assert.ok(bootstrap.profile.ownedThemes.length >= 2);
  assert.ok(bootstrap.profile.ownedAvatars.length >= 3);
  assert.ok(bootstrap.profile.history.length >= 3);
  assert.equal(bootstrap.dailySession.dateKey, dateKey);
  assert.equal(bootstrap.dailySession.won, null);
  assert.equal(bootstrap.dailySession.solvedAnswerWord, '');

  const leaderboard = buildPreviewLeaderboardEntries(dateKey, bootstrap.puzzleNumber);
  assert.ok(leaderboard.length >= 5);
  assert.equal(leaderboard[0].rank, 1);
  assert.equal(leaderboard[0].won, true);
  assert.equal(leaderboard[leaderboard.length - 1].won, false);
  assert.equal(leaderboard[leaderboard.length - 1].rank, null);
});

test('getTodayLeaderboard falls back to local sample leaderboard in preview mode', async () => {
  syncPreviewModeFromInitData(null);
  try {
    const entries = await getTodayLeaderboard('2026-12-14', 350);
    assert.ok(entries.length >= 5);
    assert.equal(entries[0].puzzleNumber, 350);
  } finally {
    syncPreviewModeFromInitData(SAMPLE_TELEGRAM_INIT_DATA);
  }
});

test('App.tsx and useDailyLexState.ts wire strict preview mode badge, toast, and mutation guards', () => {
  const hookSource = readFileSync(resolve(process.cwd(), 'src/hooks/useDailyLexState.ts'), 'utf-8');
  const appSource = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
  const apiSource = readFileSync(resolve(process.cwd(), 'src/services/supabase/dailylexApi.ts'), 'utf-8');

  // Strict initData gate with no query/storage override to force preview mode inside Telegram
  assert.match(hookSource, /syncPreviewModeFromInitData\(initData\)/);
  assert.doesNotMatch(hookSource, /preview=1|forcePreview/i);
  assert.doesNotMatch(appSource, /preview=1|forcePreview/i);

  // Corner PREVIEW badge and blocked toast in App.tsx gated strictly by isPreviewMode
  assert.match(appSource, /data-testid="preview-mode-badge"/);
  assert.match(appSource, />\s*PREVIEW\s*<\/div>/);
  assert.match(appSource, /data-testid="preview-blocked-toast"/);
  assert.match(appSource, /isPreviewMode && isSplashDismissed/);

  // Every remote write helper checks assertWritableTelegramSession()
  const writeGuards = apiSource.match(/assertWritableTelegramSession\(\)/g) ?? [];
  assert.ok(writeGuards.length >= 9, `Expected >= 9 write guards in dailylexApi.ts, found ${writeGuards.length}`);
});
