import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS_PREFERENCES,
  DEFAULT_TELEGRAM_ANSWERS_CHANNEL_HANDLE,
  DEFAULT_TELEGRAM_ANSWERS_CHANNEL_URL,
  DEFAULT_TELEGRAM_CHANNEL_HANDLE,
  DEFAULT_TELEGRAM_CHANNEL_URL,
  SETTINGS_LINKS_CONFIG,
  applyTileColorSelection,
  loadSettingsPreferences,
  resolveTelegramDisplayName,
  resolveTilePalette,
  saveSettingsPreferences,
} from './settingsPreferences';

test('settingsPreferences uses green, amber, dark gray defaults', () => {
  assert.equal(DEFAULT_SETTINGS_PREFERENCES.tileColors.correct, 'green');
  assert.equal(DEFAULT_SETTINGS_PREFERENCES.tileColors.misplaced, 'amber');
  assert.equal(DEFAULT_SETTINGS_PREFERENCES.tileColors.absent, 'slate-dark');

  const palette = resolveTilePalette(DEFAULT_SETTINGS_PREFERENCES.tileColors);
  assert.equal(palette.correct.bgHex, '#10B981');
  assert.equal(palette.misplaced.bgHex, '#F59E0B');
  assert.equal(palette.absent.bgHex, '#2D3449');
});

test('applyTileColorSelection guarantees three distinct tile colors', () => {
  const initial = { ...DEFAULT_SETTINGS_PREFERENCES.tileColors };
  const updated = applyTileColorSelection(initial, 'correct', 'blue');
  assert.equal(updated.correct, 'blue');
  assert.equal(updated.misplaced, 'amber');
  assert.equal(updated.absent, 'slate-dark');

  // If a hypothetical duplicate state is passed, selecting a conflicting color swaps cleanly
  const swapped = applyTileColorSelection(
    { correct: 'blue', misplaced: 'amber', absent: 'slate-dark' },
    'misplaced',
    'blue' as typeof initial.misplaced
  );
  assert.equal(swapped.misplaced, 'blue');
  assert.equal(swapped.correct, 'amber');
  assert.notEqual(swapped.correct, swapped.misplaced);
});

test('saveSettingsPreferences and loadSettingsPreferences persist across localStorage', () => {
  const mem = new Map<string, string>();
  const globalWithStorage = globalThis as unknown as {
    localStorage?: {
      getItem: (k: string) => string | null;
      setItem: (k: string, v: string) => void;
    };
  };
  const prevStorage = globalWithStorage.localStorage;
  globalWithStorage.localStorage = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => {
      mem.set(k, v);
    },
  };

  try {
    const custom = {
      ...DEFAULT_SETTINGS_PREFERENCES,
      soundEffects: false,
      music: true,
      vibration: false,
      tileColors: {
        correct: 'blue' as const,
        misplaced: 'violet' as const,
        absent: 'navy' as const,
      },
    };

    saveSettingsPreferences(custom);
    const loaded = loadSettingsPreferences();
    assert.deepEqual(loaded, custom);

    // Legacy saved settings containing removed Notifications / Share style keys must load safely
    mem.set(
      'dailylex_settings_v1',
      JSON.stringify({
        soundEffects: false,
        music: true,
        vibration: true,
        tileColors: { correct: 'teal', misplaced: 'gold', absent: 'graphite' },
        dailyReminder: false,
        reminderTime: '09:00 AM',
        streakWarning: false,
        shareStyle: 'emoji_only',
      })
    );
    const migrated = loadSettingsPreferences();
    assert.deepEqual(migrated, {
      soundEffects: false,
      music: true,
      vibration: true,
      tileColors: { correct: 'teal', misplaced: 'gold', absent: 'graphite' },
    });
    assert.equal('dailyReminder' in migrated, false);
    assert.equal('reminderTime' in migrated, false);
    assert.equal('streakWarning' in migrated, false);
    assert.equal('shareStyle' in migrated, false);
  } finally {
    globalWithStorage.localStorage = prevStorage;
  }
});

test('resolveTelegramDisplayName prefers username, then firstName, then Player', () => {
  assert.equal(
    resolveTelegramDisplayName({ id: 1, firstName: 'Alex', username: 'alex_lex' }),
    '@alex_lex'
  );
  assert.equal(
    resolveTelegramDisplayName({ id: 2, firstName: 'Sumit', username: '' }),
    'Sumit'
  );
  assert.equal(resolveTelegramDisplayName({ id: 3, firstName: 'Maya' }), 'Maya');
  assert.equal(resolveTelegramDisplayName(null), 'Player');
});

test('SETTINGS_LINKS_CONFIG provides distinct Answers and Official telegram channel defaults', () => {
  assert.equal(DEFAULT_TELEGRAM_ANSWERS_CHANNEL_URL, 'https://t.me/dailylexanswer');
  assert.equal(DEFAULT_TELEGRAM_ANSWERS_CHANNEL_HANDLE, '@dailylexanswer');
  assert.equal(SETTINGS_LINKS_CONFIG.telegramAnswersChannelUrl, 'https://t.me/dailylexanswer');
  assert.equal(SETTINGS_LINKS_CONFIG.telegramAnswersChannelHandle, '@dailylexanswer');

  assert.equal(DEFAULT_TELEGRAM_CHANNEL_URL, 'https://t.me/dailylexofficial');
  assert.equal(DEFAULT_TELEGRAM_CHANNEL_HANDLE, '@dailylexofficial');
  assert.equal(SETTINGS_LINKS_CONFIG.telegramOfficialChannelUrl, 'https://t.me/dailylexofficial');
  assert.equal(SETTINGS_LINKS_CONFIG.telegramOfficialChannelHandle, '@dailylexofficial');
  assert.equal(SETTINGS_LINKS_CONFIG.telegramChannelUrl, 'https://t.me/dailylexofficial');
  assert.equal(SETTINGS_LINKS_CONFIG.telegramChannelHandle, '@dailylexofficial');
});
