import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  DEFAULT_TELEGRAM_CHANNEL_URL,
  DEFAULT_TELEGRAM_CHANNEL_HANDLE,
  SETTINGS_LINKS_CONFIG,
} from '../services/settings/settingsPreferences';
import { openTelegramLinkOrWindow } from '../services/telegram/telegramApp';

test('SettingsScreen markup enforces clickable row, openTelegramLink routing and press animation', () => {
  const filePath = resolve(process.cwd(), 'src/components/SettingsScreen.tsx');
  const source = readFileSync(filePath, 'utf-8');

  // Verify test id is present
  assert.match(source, /data-testid="settings-telegram-channel-row"/);

  // Verify press animation classes: active:scale-[0.98] and transition-all
  assert.match(source, /active:scale-\[0\.98\]/);
  assert.match(source, /transition-all/);

  // Verify haptic tap and openTelegramLinkOrWindow are called
  assert.match(source, /telegramHaptics\.tap\(\)/);
  assert.match(source, /openTelegramLinkOrWindow\(targetUrl\)/);

  // Verify target channel text and subtitle
  assert.match(source, /Join our Telegram channel/);
  assert.match(source, /Daily answers posted here/);
});

test('Settings links config defaults channel URL to https://t.me/dailylexofficial', () => {
  assert.equal(DEFAULT_TELEGRAM_CHANNEL_URL, 'https://t.me/dailylexofficial');
  assert.equal(DEFAULT_TELEGRAM_CHANNEL_HANDLE, '@dailylexofficial');
  assert.equal(SETTINGS_LINKS_CONFIG.telegramChannelUrl, 'https://t.me/dailylexofficial');
});

test('openTelegramLinkOrWindow routes correctly between Telegram.WebApp and window.open', () => {
  let calledUrl = '';
  const win = {
    Telegram: {
      WebApp: {
        openTelegramLink: (url: string) => {
          calledUrl = url;
        },
      },
    },
  };

  const prevWin = globalThis.window;
  (globalThis as unknown as { window: unknown }).window = win;
  try {
    openTelegramLinkOrWindow('https://t.me/dailylexofficial');
    assert.equal(calledUrl, 'https://t.me/dailylexofficial');
  } finally {
    (globalThis as unknown as { window: unknown }).window = prevWin;
  }
});
