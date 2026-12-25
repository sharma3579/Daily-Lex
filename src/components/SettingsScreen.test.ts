import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  DEFAULT_TELEGRAM_ANSWERS_CHANNEL_URL,
  DEFAULT_TELEGRAM_ANSWERS_CHANNEL_HANDLE,
  DEFAULT_TELEGRAM_CHANNEL_URL,
  DEFAULT_TELEGRAM_CHANNEL_HANDLE,
  FEEDBACK_BOT_URL,
  SETTINGS_LINKS_CONFIG,
} from '../services/settings/settingsPreferences';
import { openTelegramLinkOrWindow } from '../services/telegram/telegramApp';
import { getOwnedAvatarCatalog } from '../game/storeCatalog';

test('SettingsScreen markup renders both Answers and Official Telegram channel rows with openTelegramLink routing', () => {
  const filePath = resolve(process.cwd(), 'src/components/SettingsScreen.tsx');
  const source = readFileSync(filePath, 'utf-8');

  assert.match(source, /data-testid="settings-telegram-answers-channel-row"/);
  assert.match(source, /Join Answers channel/);
  assert.match(source, /Daily Lex Answer/);
  assert.match(source, /https:\/\/t\.me\/dailylexanswer/);

  assert.match(source, /data-testid="settings-telegram-official-channel-row"/);
  assert.match(source, /Join Official channel/);
  assert.match(source, /Daily Lex Official/);
  assert.match(source, /https:\/\/t\.me\/dailylexofficial/);

  // Verify old ambiguous single-channel text is gone
  assert.doesNotMatch(source, /Daily answers posted here/);

  // Verify press animation, haptic tap, and Telegram routing
  assert.match(source, /active:scale-\[0\.98\]/);
  assert.match(source, /transition-all/);
  assert.match(source, /telegramHaptics\.tap\(\)/);
  assert.match(source, /openTelegramLinkOrWindow\(targetUrl\)/);
});

test('SettingsScreen and ProfileScreen share ChooseAvatarSheet with active avatar first and Profile Edit Avatar pill', () => {
  const settingsSource = readFileSync(resolve(process.cwd(), 'src/components/SettingsScreen.tsx'), 'utf-8');
  const profileSource = readFileSync(resolve(process.cwd(), 'src/components/ProfileScreen.tsx'), 'utf-8');
  const sheetSource = readFileSync(resolve(process.cwd(), 'src/components/ChooseAvatarSheet.tsx'), 'utf-8');

  assert.match(settingsSource, /<ChooseAvatarSheet/);
  assert.match(profileSource, /<ChooseAvatarSheet/);
  assert.match(profileSource, /data-testid="profile-edit-avatar-btn"/);
  assert.match(profileSource, /Edit Avatar/);
  assert.match(profileSource, /<Pencil\b/);
  assert.match(profileSource, /onEquipAvatar\?\.\(avatarId\)/);
  assert.match(profileSource, /if \(equipped\)\s*\{\s*setShowAvatarPicker\(false\);\s*\}/);

  // Placement: directly under UID row inside middle column, before rank badge & Level Progress
  const uidIdx = profileSource.indexOf('data-testid="profile-uid-row"');
  const editIdx = profileSource.indexOf('data-testid="profile-edit-avatar-btn"');
  const rankIdx = profileSource.indexOf('data-testid="profile-rank-badge"');
  const progressIdx = profileSource.indexOf('{/* Level XP Progress Bar */}');
  assert.ok(uidIdx !== -1 && editIdx > uidIdx && editIdx < rankIdx && editIdx < progressIdx);

  // ChooseAvatarSheet sorts the active owned avatar first
  assert.match(sheetSource, /sort\(\(a, b\) => \{[\s\S]*a\.id === activeAvatar[\s\S]*b\.id === activeAvatar/);

  // Owned avatars (including Stars avatars once owned) appear in the picker; unowned ones stay excluded
  const starterOnly = getOwnedAvatarCatalog(['headset_boy', 'headset_girl']);
  assert.deepEqual(
    starterOnly.map((a) => a.id),
    ['headset_boy', 'headset_girl']
  );

  const withBoughtAndOwnedStars = getOwnedAvatarCatalog([
    'headset_boy',
    'headset_girl',
    'cyber_girl',
    'owl',
    'dragon_knight',
  ]);
  assert.deepEqual(
    withBoughtAndOwnedStars.map((a) => a.id),
    ['headset_boy', 'headset_girl', 'cyber_girl', 'owl', 'dragon_knight']
  );
});

test('Settings links config defines distinct Answers and Official Telegram channels', () => {
  assert.equal(DEFAULT_TELEGRAM_ANSWERS_CHANNEL_URL, 'https://t.me/dailylexanswer');
  assert.equal(DEFAULT_TELEGRAM_ANSWERS_CHANNEL_HANDLE, '@dailylexanswer');
  assert.equal(SETTINGS_LINKS_CONFIG.telegramAnswersChannelUrl, 'https://t.me/dailylexanswer');

  assert.equal(DEFAULT_TELEGRAM_CHANNEL_URL, 'https://t.me/dailylexofficial');
  assert.equal(DEFAULT_TELEGRAM_CHANNEL_HANDLE, '@dailylexofficial');
  assert.equal(SETTINGS_LINKS_CONFIG.telegramOfficialChannelUrl, 'https://t.me/dailylexofficial');
  assert.equal(SETTINGS_LINKS_CONFIG.telegramChannelUrl, 'https://t.me/dailylexofficial');
});

test('openTelegramLinkOrWindow routes both Answers and Official channels through Telegram.WebApp', () => {
  const calledUrls: string[] = [];
  const win = {
    Telegram: {
      WebApp: {
        openTelegramLink: (url: string) => {
          calledUrls.push(url);
        },
      },
    },
  };

  const prevWin = globalThis.window;
  (globalThis as unknown as { window: unknown }).window = win;
  try {
    openTelegramLinkOrWindow('https://t.me/dailylexanswer');
    openTelegramLinkOrWindow('https://t.me/dailylexofficial');
    assert.deepEqual(calledUrls, [
      'https://t.me/dailylexanswer',
      'https://t.me/dailylexofficial',
    ]);
  } finally {
    (globalThis as unknown as { window: unknown }).window = prevWin;
  }
});

test('SettingsScreen renders Feedback / Report row wired to the single FEEDBACK_BOT_URL constant', () => {
  assert.equal(FEEDBACK_BOT_URL, 'https://t.me/DailyLexFeedbackbot');

  const source = readFileSync(resolve(process.cwd(), 'src/components/SettingsScreen.tsx'), 'utf-8');
  assert.match(source, /data-testid="settings-feedback-report-row"/);
  assert.match(source, />\s*Feedback \/ Report\s*</);
  assert.match(source, /<MessageSquare\b/);
  assert.match(source, /openTelegramLinkOrWindow\(FEEDBACK_BOT_URL\)/);
  assert.doesNotMatch(source, /https:\/\/t\.me\/DailyLexFeedbackbot/);

  // Verify Feedback / Report sits inside the About section right near How to Play
  const howToPlayIdx = source.indexOf('data-testid="settings-how-to-play-row"');
  const aboutIdx = source.indexOf('id="about-heading"');
  const feedbackReportIdx = source.indexOf('data-testid="settings-feedback-report-row"');
  assert.ok(howToPlayIdx !== -1 && aboutIdx > howToPlayIdx && feedbackReportIdx > aboutIdx);

  // Verify old Send Feedback row and its popup content/config are removed
  assert.doesNotMatch(source, /Send Feedback/);
  assert.doesNotMatch(source, /settings-feedback-row/);
  assert.doesNotMatch(source, /Message on Telegram/);
  assert.doesNotMatch(source, /feedbackUrl/);
  assert.match(source, /data-testid="settings-privacy-row"/);
  assert.match(source, /data-testid="settings-terms-row"[\s\S]*?rounded-b-\[12px\]/);
});

test('openTelegramLinkOrWindow routes Feedback / Report via openTelegramLink and falls back to window.open', () => {
  const prevWin = globalThis.window;

  // Case 1: Inside Telegram with openTelegramLink
  const tgUrls: string[] = [];
  (globalThis as unknown as { window: unknown }).window = {
    Telegram: {
      WebApp: {
        openTelegramLink: (url: string) => {
          tgUrls.push(url);
        },
      },
    },
    open: () => {
      throw new Error('window.open should not be called when openTelegramLink exists');
    },
  };
  try {
    openTelegramLinkOrWindow(FEEDBACK_BOT_URL);
    assert.deepEqual(tgUrls, ['https://t.me/DailyLexFeedbackbot']);
  } finally {
    (globalThis as unknown as { window: unknown }).window = prevWin;
  }

  // Case 2: Preview / browser mode without openTelegramLink falls back to window.open
  const opened: Array<{ url: string; target?: string; features?: string }> = [];
  (globalThis as unknown as { window: unknown }).window = {
    open: (url: string, target?: string, features?: string) => {
      opened.push({ url, target, features });
      return null;
    },
  };
  try {
    openTelegramLinkOrWindow(FEEDBACK_BOT_URL);
    assert.deepEqual(opened, [
      {
        url: 'https://t.me/DailyLexFeedbackbot',
        target: '_blank',
        features: 'noopener,noreferrer',
      },
    ]);
  } finally {
    (globalThis as unknown as { window: unknown }).window = prevWin;
  }
});
