import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildTelegramInviteLink } from '../services/telegram/telegramApp';
import { detectTelegramEnvironment } from '../services/telegram/telegramDetection';
import { resolveActiveNotificationPopup } from '../game/popupQueue';
import {
  buildPreviewInvitesOverview,
  isPreviewModeBlockedError,
  syncPreviewModeFromInitData,
} from '../services/preview/previewMode';
import {
  fetchMyInvites,
  markInviteNotificationsSeenRemote,
} from '../services/supabase/dailylexApi';

function readProjectFile(relPath: string): string {
  return readFileSync(resolve(process.cwd(), relPath), 'utf-8');
}

test('TitleScreen removes Past Scores & Achievements tiles and shows equal Daily Reward & Invite tiles', () => {
  const titleSource = readProjectFile('src/components/TitleScreen.tsx');
  const profileSource = readProjectFile('src/components/ProfileScreen.tsx');

  assert.doesNotMatch(titleSource, /Past Scores/);
  assert.doesNotMatch(titleSource, /home-achievements-coming-soon/);
  assert.match(titleSource, /grid-cols-2/);
  assert.match(titleSource, /data-testid="daily-reward-card"/);
  assert.match(titleSource, /data-testid="home-invite-card"/);
  assert.match(titleSource, /Invite a friend, get coins/);
  assert.match(titleSource, /border-\[#FFB95F\]\/50/);
  assert.match(titleSource, /<Users\b/);

  // Achievements Coming Soon has been removed from Profile screen as well
  assert.doesNotMatch(profileSource, /data-testid="profile-achievements-coming-soon"/);
});

test('buildTelegramInviteLink and getDailyLexLaunchUrl generate https://t.me/DailyLex_bot/dailylex?startapp=INVITE_CODE with safe fallback', () => {
  const link = buildTelegramInviteLink('ABCD2345');
  assert.equal(link, 'https://t.me/DailyLex_bot/dailylex?startapp=ABCD2345');
  assert.equal(buildTelegramInviteLink(''), 'https://t.me/DailyLex_bot/dailylex');
  assert.equal(buildTelegramInviteLink(null), 'https://t.me/DailyLex_bot/dailylex');

  const telegramAppSource = readProjectFile('src/services/telegram/telegramApp.ts');
  assert.match(telegramAppSource, /export function getDailyLexLaunchUrl\([\s\S]*?return buildTelegramInviteLink\(inviteCode\);/);
  assert.doesNotMatch(telegramAppSource, /sharma3579\.github\.io/);
  assert.doesNotMatch(readProjectFile('src/components/DailyResultScreen.tsx'), /getDailyLexLaunchUrl/);
  assert.doesNotMatch(readProjectFile('src/components/GameModals.tsx'), /getDailyLexLaunchUrl/);
});

test('detectTelegramEnvironment reads startParam from Telegram launch data and ignores page URL startapp', () => {
  const fromUrlOnly = detectTelegramEnvironment({
    webApp: { initData: '', initDataUnsafe: {} },
    locationSearch: '?startapp=FAKEURL1',
    locationHash: '#startapp=FAKEHASH',
  });
  assert.equal(fromUrlOnly.startParam, null);

  const fromTelegramLaunch = detectTelegramEnvironment({
    webApp: {
      initData: 'auth_date=1733800000&start_param=INVITE99&hash=abcdef123456',
      initDataUnsafe: { start_param: 'INVITE99' },
    },
    locationSearch: '?startapp=IGNOREME',
  });
  assert.equal(fromTelegramLaunch.startParam, 'INVITE99');
});

test('InviteScreen, InviteRewardModals, and App.tsx wire invite flow, copy/share, and popups', () => {
  const inviteScreenSource = readProjectFile('src/components/InviteScreen.tsx');
  const modalsSource = readProjectFile('src/components/InviteRewardModals.tsx');
  const appSource = readProjectFile('src/App.tsx');

  assert.match(inviteScreenSource, /data-testid="invite-back-btn"/);
  assert.match(inviteScreenSource, /data-testid="invite-share-btn"/);
  assert.match(inviteScreenSource, /data-testid="invite-copy-btn"/);
  assert.match(inviteScreenSource, /data-testid="invite-empty-state"/);
  assert.match(inviteScreenSource, /Rewarded/);
  assert.match(inviteScreenSource, /Pending/);
  assert.match(inviteScreenSource, /onPreviewBlocked\?\.\(\)/);

  assert.match(modalsSource, /Welcome bonus: \{coinsAwarded\} coins/);
  assert.match(modalsSource, /Your friend joined: \$\{coinsAwarded\} coins/);
  assert.match(modalsSource, /\$\{friendsCount\} friends joined: \$\{coinsAwarded\} coins/);
  assert.match(modalsSource, /data-testid="invite-welcome-close"/);
  assert.match(modalsSource, /data-testid="inviter-reward-close"/);

  assert.match(appSource, /gameStatus === 'invite'/);
  assert.match(appSource, /<InviteScreen/);
  assert.match(appSource, /<InviteWelcomeModal/);
  assert.match(appSource, /<InviterRewardModal/);
});

test('popupQueue schedules invite_welcome and invite_joined cleanly in priority order', () => {
  const base = {
    hasPendingStreak: false,
    hasActiveStreak: false,
    hasLevelUp: false,
    hasRankUp: false,
    hasInviteWelcome: false,
    hasInviterJoined: false,
    gameStatus: 'result',
    showOutcomeModal: false,
    showHelp: false,
    showDailyHintConfirm: false,
    showPracticeHintModal: false,
    hasInsufficientCoins: false,
    saveFailedModalOpen: false,
  };

  assert.equal(
    resolveActiveNotificationPopup({ ...base, hasInviteWelcome: true, hasInviterJoined: true }),
    'invite_welcome'
  );
  assert.equal(
    resolveActiveNotificationPopup({ ...base, hasInviterJoined: true }),
    'invite_joined'
  );
  assert.equal(
    resolveActiveNotificationPopup({ ...base, hasRankUp: true, hasInviteWelcome: true }),
    'rank_up'
  );
});

test('Preview mode returns local invite overview and blocks invite notification write RPC', async () => {
  syncPreviewModeFromInitData(null);

  const previewOverview = buildPreviewInvitesOverview();
  assert.equal(previewOverview.totalInvited, 2);
  assert.equal(previewOverview.totalCoinsEarned, 30);
  assert.equal(previewOverview.friends.length, 2);

  const fetched = await fetchMyInvites();
  assert.equal(fetched.inviteCode, previewOverview.inviteCode);
  assert.equal(fetched.friends.length, 2);

  await assert.rejects(
    () => markInviteNotificationsSeenRemote(),
    (err: unknown) => isPreviewModeBlockedError(err)
  );
});

test('supabase/invites_schema.sql honors zero DROP TABLE/DROP COLUMN/TRUNCATE rules and plain 30/25 reward constants', () => {
  const sql = readProjectFile('supabase/invites_schema.sql');
  const executableSql = sql
    .replace(/--.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');

  assert.doesNotMatch(executableSql, /\bDROP\s+TABLE\b/i);
  assert.doesNotMatch(executableSql, /\bDROP\s+COLUMN\b/i);
  assert.doesNotMatch(executableSql, /\bTRUNCATE\b/i);
  assert.match(executableSql, /CREATE TABLE IF NOT EXISTS public\.invites/i);
  assert.match(executableSql, /ALTER TABLE public\.players\s+ADD COLUMN IF NOT EXISTS invite_code text/is);
  assert.match(executableSql, /c_inviter_reward constant integer := 30;/);
  assert.match(executableSql, /c_friend_reward\s+constant integer := 25;/);
  assert.match(executableSql, /NOTIFY pgrst, 'reload schema';/);
});
