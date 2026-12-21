import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  DEFAULT_TELEGRAM_ANSWERS_CHANNEL_URL,
  DEFAULT_TELEGRAM_ANSWERS_CHANNEL_HANDLE,
  DEFAULT_TELEGRAM_CHANNEL_URL,
  DEFAULT_TELEGRAM_CHANNEL_HANDLE,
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

test('SettingsScreen keeps avatar equipping exclusively via ChooseAvatarSheet; ProfileScreen removes picker', () => {
  const settingsSource = readFileSync(resolve(process.cwd(), 'src/components/SettingsScreen.tsx'), 'utf-8');
  const profileSource = readFileSync(resolve(process.cwd(), 'src/components/ProfileScreen.tsx'), 'utf-8');

  assert.match(settingsSource, /<ChooseAvatarSheet/);
  assert.doesNotMatch(profileSource, /ChooseAvatarSheet/);
  assert.doesNotMatch(profileSource, /profile-edit-avatar-btn/);

  // Only owned non-Star-locked avatars appear in the picker
  const starterOnly = getOwnedAvatarCatalog(['headset_boy', 'headset_girl']);
  assert.deepEqual(
    starterOnly.map((a) => a.id),
    ['headset_boy', 'headset_girl']
  );

  const withBoughtAndLegacyOwl = getOwnedAvatarCatalog([
    'headset_boy',
    'headset_girl',
    'cyber_girl',
    'owl',
    'dragon_knight',
  ]);
  assert.deepEqual(
    withBoughtAndLegacyOwl.map((a) => a.id),
    ['headset_boy', 'headset_girl', 'cyber_girl']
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
