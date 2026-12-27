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
  PRIVACY_URL,
  PUBLIC_PAGES_BASE_URL,
  SETTINGS_LINKS_CONFIG,
  TERMS_URL,
} from '../services/settings/settingsPreferences';
import {
  openTelegramLinkOrWindow,
  openTelegramOrExternalLink,
} from '../services/telegram/telegramApp';
import { STARS_TERMS_OF_USE_URL } from '../game/starPayments';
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
  assert.doesNotMatch(source, /<MessageSquare\b/);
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

test('TERMS_URL and PRIVACY_URL use single GitHub Pages base without env overrides', () => {
  assert.equal(PUBLIC_PAGES_BASE_URL, 'https://sharma3579.github.io/Daily-Lex/');
  assert.equal(TERMS_URL, 'https://sharma3579.github.io/Daily-Lex/terms.html');
  assert.equal(PRIVACY_URL, 'https://sharma3579.github.io/Daily-Lex/privacy.html');
  assert.equal(SETTINGS_LINKS_CONFIG.termsUrl, TERMS_URL);
  assert.equal(SETTINGS_LINKS_CONFIG.privacyUrl, PRIVACY_URL);
  assert.equal(STARS_TERMS_OF_USE_URL, TERMS_URL);

  const prefsSource = readFileSync(
    resolve(process.cwd(), 'src/services/settings/settingsPreferences.ts'),
    'utf-8'
  );
  assert.doesNotMatch(prefsSource, /VITE_TERMS_URL/);
  assert.doesNotMatch(prefsSource, /VITE_PRIVACY_URL/);
});

test('SettingsScreen opens real Terms of Use and Privacy Policy pages and removes placeholder popups', () => {
  const source = readFileSync(resolve(process.cwd(), 'src/components/SettingsScreen.tsx'), 'utf-8');

  assert.match(source, /openTelegramOrExternalLink\(PRIVACY_URL\)/);
  assert.match(source, /openTelegramOrExternalLink\(TERMS_URL\)/);
  assert.match(source, />\s*Privacy Policy\s*</);
  assert.match(source, />\s*Terms of Use\s*</);
  assert.doesNotMatch(source, /https:\/\/sharma3579\.github\.io/);
  assert.doesNotMatch(source, /ABOUT_SHEET_CONTENT/);
  assert.doesNotMatch(source, /AboutSheetKind/);
  assert.doesNotMatch(source, /activeAboutSheet/);
  assert.doesNotMatch(source, /about-info-sheet/);
  assert.doesNotMatch(source, /locally on your device/);
});

test('openTelegramOrExternalLink uses WebApp.openLink in Telegram and window.open in browser', () => {
  const prevWin = globalThis.window;

  // Case 1: Inside Telegram with valid initData
  const openedInTelegram: string[] = [];
  (globalThis as unknown as { window: unknown }).window = {
    location: { hash: '', search: '' },
    Telegram: {
      WebApp: {
        initData: 'query_id=test&user=%7B%22id%22%3A123%7D&hash=abc',
        openLink: (url: string) => {
          openedInTelegram.push(url);
        },
        openTelegramLink: () => {
          throw new Error('openTelegramLink should not be used for non-t.me URLs');
        },
      },
    },
    open: () => {
      throw new Error('window.open should not be used when inside Telegram with openLink');
    },
  };
  try {
    openTelegramOrExternalLink(TERMS_URL);
    openTelegramOrExternalLink(PRIVACY_URL);
    assert.deepEqual(openedInTelegram, [TERMS_URL, PRIVACY_URL]);
  } finally {
    (globalThis as unknown as { window: unknown }).window = prevWin;
  }

  // Case 2: Preview / browser mode falls back to window.open in a new tab
  const openedInBrowser: Array<{ url: string; target?: string; features?: string }> = [];
  (globalThis as unknown as { window: unknown }).window = {
    location: { hash: '', search: '' },
    open: (url: string, target?: string, features?: string) => {
      openedInBrowser.push({ url, target, features });
      return null;
    },
  };
  try {
    openTelegramOrExternalLink(TERMS_URL);
    openTelegramOrExternalLink(PRIVACY_URL);
    assert.deepEqual(openedInBrowser, [
      { url: TERMS_URL, target: '_blank', features: 'noopener,noreferrer' },
      { url: PRIVACY_URL, target: '_blank', features: 'noopener,noreferrer' },
    ]);
  } finally {
    (globalThis as unknown as { window: unknown }).window = prevWin;
  }
});

test('public/terms.html and public/privacy.html are standalone, dark-themed, cross-linked legal pages', () => {
  const termsHtml = readFileSync(resolve(process.cwd(), 'public/terms.html'), 'utf-8');
  const privacyHtml = readFileSync(resolve(process.cwd(), 'public/privacy.html'), 'utf-8');

  for (const [html, expectedTitle, expectedOtherHref, expectedOtherLabel] of [
    [termsHtml, 'Terms of Use', './privacy.html', 'Privacy Policy'],
    [privacyHtml, 'Privacy Policy', './terms.html', 'Terms of Use'],
  ] as const) {
    assert.match(html, new RegExp(`<title>${expectedTitle}</title>`));
    assert.match(html, new RegExp(`<h1>${expectedTitle}</h1>`));
    assert.match(html, /Last updated: December 25, 2026/);
    assert.match(html, /DailyLex/);
    assert.match(
      html,
      new RegExp(`<a href="${expectedOtherHref.replace('.', '\\.')}">${expectedOtherLabel}</a>`)
    );
    assert.doesNotMatch(html, /<script\b/i);
    assert.doesNotMatch(html, /<link\b/i);
    assert.doesNotMatch(html, /https?:\/\//i);
  }

  assert.match(termsHtml, /1\. Eligibility/);
  assert.match(termsHtml, /16\. Contact/);
  assert.match(termsHtml, /\/paysupport to @DailyLex_bot/);
  assert.match(privacyHtml, /Information we collect/);
  assert.match(privacyHtml, /Service providers/);
  assert.match(privacyHtml, /Livegram/);
  assert.match(privacyHtml, /Monetag/);
});

test('SettingsScreen removes Notifications section and Share style row while keeping How to Play and section order', () => {
  const source = readFileSync(resolve(process.cwd(), 'src/components/SettingsScreen.tsx'), 'utf-8');

  // Notifications section completely gone
  assert.doesNotMatch(source, /id="notif-heading"/);
  assert.doesNotMatch(source, />\s*Notifications\s*</);
  assert.doesNotMatch(source, /Daily reminder/);
  assert.doesNotMatch(source, /Reminder time/);
  assert.doesNotMatch(source, /Streak warning/);
  assert.doesNotMatch(source, /toggle-daily-reminder/);
  assert.doesNotMatch(source, /reminder-time-row/);
  assert.doesNotMatch(source, /toggle-streak-warning/);

  // Share style row completely gone
  assert.doesNotMatch(source, /settings-share-style-row/);
  assert.doesNotMatch(source, /share-style-value/);
  assert.doesNotMatch(source, />\s*Share style\s*</);
  assert.doesNotMatch(source, /Emoji text only/);
  assert.doesNotMatch(source, /Image plus emoji text/);

  // How to Play stays inside Game section as a fully rounded single row
  assert.match(source, /data-testid="settings-how-to-play-row"[\s\S]*?rounded-\[12px\]/);

  // Remaining section order stays exact: Account -> Sound and Feedback -> Appearance -> Game -> About
  const accountIdx = source.indexOf('id="account-heading"');
  const soundIdx = source.indexOf('id="sound-heading"');
  const appearanceIdx = source.indexOf('id="appearance-heading"');
  const gameIdx = source.indexOf('id="game-heading"');
  const aboutIdx = source.indexOf('id="about-heading"');
  assert.ok(
    accountIdx !== -1 &&
      soundIdx > accountIdx &&
      appearanceIdx > soundIdx &&
      gameIdx > appearanceIdx &&
      aboutIdx > gameIdx
  );
});

test('Result sharing always uses Image plus emoji text with no shareStyle or emoji_only branches', () => {
  const dailyResultSource = readFileSync(
    resolve(process.cwd(), 'src/components/DailyResultScreen.tsx'),
    'utf-8'
  );
  const gameModalsSource = readFileSync(
    resolve(process.cwd(), 'src/components/GameModals.tsx'),
    'utf-8'
  );
  const appSource = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf-8');

  assert.doesNotMatch(dailyResultSource, /shareStyle/);
  assert.doesNotMatch(dailyResultSource, /emoji_only/);
  assert.match(dailyResultSource, /imageBlob:\s*rendered\.blob/);
  assert.match(dailyResultSource, /triggerPngDownload\(rendered\.dataUrl\)/);
  assert.match(dailyResultSource, /Emoji text copied & scorecard saved/);
  assert.match(dailyResultSource, /Shares scorecard image &amp; colored squares — no spoilers/);

  assert.doesNotMatch(gameModalsSource, /shareStyle/);
  assert.doesNotMatch(gameModalsSource, /emoji_only/);
  assert.match(gameModalsSource, /imageBlob:\s*scorecard\.blob/);

  assert.doesNotMatch(appSource, /shareStyle=\{/);
});

test('Store and Settings headers reuse compact DailyLexLogo while Home keeps default size and Leaderboard stays unchanged', () => {
  const logoSource = readFileSync(resolve(process.cwd(), 'src/components/DailyLexLogo.tsx'), 'utf-8');
  const storeSource = readFileSync(resolve(process.cwd(), 'src/components/StoreScreen.tsx'), 'utf-8');
  const settingsSource = readFileSync(resolve(process.cwd(), 'src/components/SettingsScreen.tsx'), 'utf-8');
  const titleSource = readFileSync(resolve(process.cwd(), 'src/components/TitleScreen.tsx'), 'utf-8');
  const leaderboardSource = readFileSync(resolve(process.cwd(), 'src/components/LeaderboardScreen.tsx'), 'utf-8');

  assert.match(logoSource, /size\?:\s*'default'\s*\|\s*'sm'/);
  assert.match(logoSource, /size\s*=\s*'default'/);
  assert.match(storeSource, /<DailyLexLogo size="sm" \/>/);
  assert.match(settingsSource, /<DailyLexLogo size="sm" \/>/);
  assert.doesNotMatch(storeSource, /bg-\[#10B981\]\/60/);
  assert.doesNotMatch(settingsSource, /bg-\[#10B981\]\/60/);
  assert.match(titleSource, /<DailyLexLogo \/>/);
  assert.doesNotMatch(leaderboardSource, /DailyLexLogo/);
});
