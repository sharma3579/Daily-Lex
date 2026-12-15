import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectTelegramEnvironment,
  hasNonEmptyTelegramInitData,
  shouldEnablePreviewMode,
} from './telegramDetection';
import { openTelegramLinkOrWindow } from './telegramApp';

const SAMPLE_USER_JSON = JSON.stringify({
  id: 123456789,
  first_name: 'Alex',
  username: 'alexlex',
});

const SAMPLE_INIT_DATA = `query_id=AAHdF6IQ&user=${encodeURIComponent(
  SAMPLE_USER_JSON
)}&auth_date=1733800000&hash=abcdef123456`;

test('detectTelegramEnvironment succeeds from window.Telegram.WebApp.initData even when platform is unknown', () => {
  const result = detectTelegramEnvironment({
    webApp: {
      initData: SAMPLE_INIT_DATA,
      initDataUnsafe: {
        user: { id: 123456789, first_name: 'Alex', username: 'alexlex' },
      },
      platform: 'unknown',
    },
  });

  assert.equal(result.isTelegram, true);
  assert.equal(result.canAuthenticate, true);
  assert.equal(result.initData, SAMPLE_INIT_DATA);
  assert.equal(result.initDataSource, 'webapp');
  assert.equal(result.user?.id, 123456789);
  assert.equal(result.user?.username, 'alexlex');
  assert.equal(result.failureReason, null);
});

test('detectTelegramEnvironment recovers initData from location.hash tgWebAppData when WebApp.initData is empty', () => {
  const hash = `#tgWebAppData=${encodeURIComponent(
    SAMPLE_INIT_DATA
  )}&tgWebAppVersion=8.0&tgWebAppPlatform=android`;

  const result = detectTelegramEnvironment({
    webApp: { initData: '', initDataUnsafe: {}, platform: 'unknown' },
    locationHash: hash,
  });

  assert.equal(result.isTelegram, true);
  assert.equal(result.canAuthenticate, true);
  assert.equal(result.initDataSource, 'hash');
  assert.equal(result.initData, SAMPLE_INIT_DATA);
  assert.equal(result.user?.id, 123456789);
  assert.equal(result.platform, 'unknown');
  assert.equal(result.failureReason, null);
});

test('detectTelegramEnvironment recovers initData from sessionStorage __telegram__initParams', () => {
  const stored = JSON.stringify({
    tgWebAppData: SAMPLE_INIT_DATA,
    tgWebAppPlatform: 'ios',
  });

  const result = detectTelegramEnvironment({
    webApp: null,
    storedInitParamsRaw: stored,
    scriptTagPresent: true,
  });

  assert.equal(result.isTelegram, true);
  assert.equal(result.canAuthenticate, true);
  assert.equal(result.initDataSource, 'session_storage');
  assert.equal(result.user?.firstName, 'Alex');
  assert.equal(result.platform, 'ios');
});

test('detectTelegramEnvironment flags initDataUnsafe.user present with empty initData and explains reason', () => {
  const result = detectTelegramEnvironment({
    webApp: {
      initData: '',
      initDataUnsafe: {
        user: { id: 987654321, first_name: 'Sam' },
      },
      platform: 'tdesktop',
    },
  });

  assert.equal(result.isTelegram, true);
  assert.equal(result.canAuthenticate, false);
  assert.equal(result.user?.id, 987654321);
  assert.match(result.failureReason ?? '', /987654321/);
  assert.match(result.failureReason ?? '', /signed initData is empty/i);
});

test('detectTelegramEnvironment reports clear diagnostic reason when script failed to load or WebApp lacks initData', () => {
  const scriptFailed = detectTelegramEnvironment({
    webApp: null,
    scriptTagPresent: true,
    scriptLoadFailed: true,
  });
  assert.equal(scriptFailed.isTelegram, false);
  assert.equal(scriptFailed.canAuthenticate, false);
  assert.match(scriptFailed.failureReason ?? '', /failed to load/i);

  const regularLink = detectTelegramEnvironment({
    webApp: { initData: '', initDataUnsafe: {}, platform: 'android' },
  });
  assert.equal(regularLink.isTelegram, false);
  assert.equal(regularLink.canAuthenticate, false);
  assert.match(regularLink.failureReason ?? '', /initData and initDataUnsafe\.user are empty/i);
});

test('openTelegramLinkOrWindow invokes Telegram.WebApp.openTelegramLink when available', () => {
  let openedUrl: string | null = null;
  const originalWindow = globalThis.window;
  (globalThis as unknown as { window: unknown }).window = {
    Telegram: {
      WebApp: {
        openTelegramLink: (url: string) => {
          openedUrl = url;
        },
      },
    },
  };

  try {
    openTelegramLinkOrWindow('https://t.me/dailylexofficial');
    assert.equal(openedUrl, 'https://t.me/dailylexofficial');
  } finally {
    (globalThis as unknown as { window: unknown }).window = originalWindow;
  }
});

test('openTelegramLinkOrWindow falls back to window.open when Telegram.WebApp is not present', () => {
  let openedUrl: string | null = null;
  let openedTarget: string | null = null;
  let openedFeatures: string | null = null;

  const originalWindow = globalThis.window;
  (globalThis as unknown as { window: unknown }).window = {
    open: (url: string, target?: string, features?: string) => {
      openedUrl = url;
      openedTarget = target ?? null;
      openedFeatures = features ?? null;
      return null;
    },
  };

  try {
    openTelegramLinkOrWindow('https://t.me/dailylexofficial');
    assert.equal(openedUrl, 'https://t.me/dailylexofficial');
    assert.equal(openedTarget, '_blank');
    assert.equal(openedFeatures, 'noopener,noreferrer');
  } finally {
    (globalThis as unknown as { window: unknown }).window = originalWindow;
  }
});

test('hasNonEmptyTelegramInitData and shouldEnablePreviewMode strictly distinguish Telegram from browser preview', () => {
  assert.equal(hasNonEmptyTelegramInitData(null), false);
  assert.equal(hasNonEmptyTelegramInitData(undefined), false);
  assert.equal(hasNonEmptyTelegramInitData(''), false);
  assert.equal(hasNonEmptyTelegramInitData('   '), false);
  assert.equal(hasNonEmptyTelegramInitData(SAMPLE_INIT_DATA), true);

  assert.equal(shouldEnablePreviewMode(null), true);
  assert.equal(shouldEnablePreviewMode(''), true);
  assert.equal(shouldEnablePreviewMode('   '), true);
  assert.equal(shouldEnablePreviewMode(SAMPLE_INIT_DATA), false);
});
