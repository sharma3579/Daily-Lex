import type { TelegramUserInfo } from '../telegram/telegramApp';

export type CorrectSwatchId = 'green' | 'teal' | 'blue' | 'lime' | 'mint';
export type MisplacedSwatchId = 'amber' | 'gold' | 'orange' | 'coral' | 'violet';
export type AbsentSwatchId = 'slate-dark' | 'slate-mid' | 'charcoal' | 'navy' | 'graphite';
export type TileSwatchId = CorrectSwatchId | MisplacedSwatchId | AbsentSwatchId;

export type TileColorCategory = 'correct' | 'misplaced' | 'absent';
export type ShareStyle = 'emoji_only' | 'image_and_emoji';

export interface TileSwatchOption<T extends TileSwatchId = TileSwatchId> {
  id: T;
  label: string;
  bgHex: string;
  borderHex: string;
  textHex: string;
  emojiSquare: string;
}

export interface TileColorsConfig {
  correct: TileSwatchId;
  misplaced: TileSwatchId;
  absent: TileSwatchId;
}

export interface ResolvedTilePalette {
  correct: TileSwatchOption;
  misplaced: TileSwatchOption;
  absent: TileSwatchOption;
}

export interface SettingsPreferences {
  soundEffects: boolean;
  music: boolean;
  vibration: boolean;
  tileColors: TileColorsConfig;
  dailyReminder: boolean;
  reminderTime: string;
  streakWarning: boolean;
  shareStyle: ShareStyle;
}

export const CORRECT_SWATCHES: readonly TileSwatchOption<CorrectSwatchId>[] = [
  { id: 'green', label: 'Green', bgHex: '#10B981', borderHex: '#4EDEA3', textHex: '#002113', emojiSquare: '🟩' },
  { id: 'teal', label: 'Teal', bgHex: '#14B8A6', borderHex: '#5EEAD4', textHex: '#022C22', emojiSquare: '🟩' },
  { id: 'blue', label: 'Blue', bgHex: '#3B82F6', borderHex: '#93C5FD', textHex: '#FFFFFF', emojiSquare: '🟦' },
  { id: 'lime', label: 'Lime', bgHex: '#84CC16', borderHex: '#BEF264', textHex: '#1A2E05', emojiSquare: '🟩' },
  { id: 'mint', label: 'Mint', bgHex: '#4EDEA3', borderHex: '#A7F3D0', textHex: '#002113', emojiSquare: '🟩' },
];

export const MISPLACED_SWATCHES: readonly TileSwatchOption<MisplacedSwatchId>[] = [
  { id: 'amber', label: 'Amber', bgHex: '#F59E0B', borderHex: '#FFB95F', textHex: '#2A1700', emojiSquare: '🟨' },
  { id: 'gold', label: 'Gold', bgHex: '#EAB308', borderHex: '#FDE047', textHex: '#2A1700', emojiSquare: '🟨' },
  { id: 'orange', label: 'Orange', bgHex: '#F97316', borderHex: '#FDBA74', textHex: '#2A1000', emojiSquare: '🟧' },
  { id: 'coral', label: 'Coral', bgHex: '#FB7185', borderHex: '#FDA4AF', textHex: '#2D0612', emojiSquare: '🟥' },
  { id: 'violet', label: 'Violet', bgHex: '#A855F7', borderHex: '#D8B4FE', textHex: '#FFFFFF', emojiSquare: '🟪' },
];

export const ABSENT_SWATCHES: readonly TileSwatchOption<AbsentSwatchId>[] = [
  { id: 'slate-dark', label: 'Dark gray', bgHex: '#2D3449', borderHex: '#475569', textHex: '#EEF0FF', emojiSquare: '⬛' },
  { id: 'slate-mid', label: 'Slate', bgHex: '#475569', borderHex: '#64748B', textHex: '#F8FAFC', emojiSquare: '⬛' },
  { id: 'charcoal', label: 'Charcoal', bgHex: '#1E293B', borderHex: '#334155', textHex: '#E2E8F0', emojiSquare: '⬛' },
  { id: 'navy', label: 'Navy', bgHex: '#172554', borderHex: '#1D4ED8', textHex: '#DBEAFE', emojiSquare: '⬛' },
  { id: 'graphite', label: 'Graphite', bgHex: '#374151', borderHex: '#4B5563', textHex: '#F3F4F6', emojiSquare: '⬛' },
];

export const ALL_TILE_SWATCHES: readonly TileSwatchOption[] = [
  ...CORRECT_SWATCHES,
  ...MISPLACED_SWATCHES,
  ...ABSENT_SWATCHES,
];

export const REMINDER_TIME_OPTIONS: readonly string[] = [
  '08:00 PM',
  '09:00 AM',
  '12:00 PM',
  '06:00 PM',
];

function readViteEnv(name: string): string {
  const viteEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const raw = viteEnv?.[name];
  return typeof raw === 'string' ? raw.trim() : '';
}

export const DEFAULT_TELEGRAM_ANSWERS_CHANNEL_URL = 'https://t.me/dailylexanswer';
export const DEFAULT_TELEGRAM_ANSWERS_CHANNEL_HANDLE = '@dailylexanswer';
export const DEFAULT_TELEGRAM_CHANNEL_URL = 'https://t.me/dailylexofficial';
export const DEFAULT_TELEGRAM_CHANNEL_HANDLE = '@dailylexofficial';
export const FEEDBACK_BOT_URL = 'https://t.me/DailyLexFeedbackbot';
export const PUBLIC_PAGES_BASE_URL = 'https://sharma3579.github.io/Daily-Lex/';
export const TERMS_URL = `${PUBLIC_PAGES_BASE_URL}terms.html`;
export const PRIVACY_URL = `${PUBLIC_PAGES_BASE_URL}privacy.html`;

const configuredAnswersChannelUrl =
  readViteEnv('VITE_TELEGRAM_ANSWERS_CHANNEL_URL') || DEFAULT_TELEGRAM_ANSWERS_CHANNEL_URL;
const rawAnswersChannelHandle = readViteEnv('VITE_TELEGRAM_ANSWERS_CHANNEL_HANDLE');
const configuredAnswersChannelHandle = rawAnswersChannelHandle
  ? rawAnswersChannelHandle.startsWith('@')
    ? rawAnswersChannelHandle
    : `@${rawAnswersChannelHandle}`
  : DEFAULT_TELEGRAM_ANSWERS_CHANNEL_HANDLE;

const configuredChannelUrl =
  readViteEnv('VITE_TELEGRAM_CHANNEL_URL') || DEFAULT_TELEGRAM_CHANNEL_URL;
const rawChannelHandle = readViteEnv('VITE_TELEGRAM_CHANNEL_HANDLE');
const configuredChannelHandle = rawChannelHandle
  ? rawChannelHandle.startsWith('@')
    ? rawChannelHandle
    : `@${rawChannelHandle}`
  : DEFAULT_TELEGRAM_CHANNEL_HANDLE;

export const SETTINGS_LINKS_CONFIG = {
  appVersion: 'DailyLex v1.0',
  telegramAnswersChannelUrl: configuredAnswersChannelUrl,
  telegramAnswersChannelHandle: configuredAnswersChannelHandle,
  telegramOfficialChannelUrl: configuredChannelUrl,
  telegramOfficialChannelHandle: configuredChannelHandle,
  telegramChannelUrl: configuredChannelUrl,
  telegramChannelHandle: configuredChannelHandle,
  privacyUrl: PRIVACY_URL,
  termsUrl: TERMS_URL,
} as const;

export const DEFAULT_SETTINGS_PREFERENCES: SettingsPreferences = {
  soundEffects: true,
  music: false,
  vibration: true,
  tileColors: {
    correct: 'green',
    misplaced: 'amber',
    absent: 'slate-dark',
  },
  dailyReminder: true,
  reminderTime: '08:00 PM',
  streakWarning: true,
  shareStyle: 'emoji_only',
};

export const SETTINGS_STORAGE_KEY = 'dailylex_settings_v1';

export function getSwatchOption(id: TileSwatchId): TileSwatchOption {
  return ALL_TILE_SWATCHES.find((s) => s.id === id) ?? CORRECT_SWATCHES[0];
}

export function resolveTilePalette(tileColors: TileColorsConfig): ResolvedTilePalette {
  return {
    correct: getSwatchOption(tileColors.correct),
    misplaced: getSwatchOption(tileColors.misplaced),
    absent: getSwatchOption(tileColors.absent),
  };
}

/**
 * Ensures the three tile categories (correct, misplaced, absent) never share the same color.
 * If another category already uses the requested color (by ID or hex), swaps them cleanly.
 */
export function applyTileColorSelection(
  current: TileColorsConfig,
  category: TileColorCategory,
  nextId: TileSwatchId
): TileColorsConfig {
  const prevId = current[category];
  if (prevId === nextId) return current;

  const targetHex = getSwatchOption(nextId).bgHex.toLowerCase();
  const next: TileColorsConfig = { ...current };

  const otherCategories = (['correct', 'misplaced', 'absent'] as const).filter(
    (cat) => cat !== category
  );

  for (const other of otherCategories) {
    const otherId = current[other];
    const otherHex = getSwatchOption(otherId).bgHex.toLowerCase();
    if (otherId === nextId || otherHex === targetHex) {
      next[other] = prevId;
    }
  }

  next[category] = nextId;
  return next;
}

export function isSwatchUsedByOtherCategory(
  current: TileColorsConfig,
  category: TileColorCategory,
  candidateId: TileSwatchId
): boolean {
  const candidateHex = getSwatchOption(candidateId).bgHex.toLowerCase();
  return (['correct', 'misplaced', 'absent'] as const).some((other) => {
    if (other === category) return false;
    const otherId = current[other];
    return otherId === candidateId || getSwatchOption(otherId).bgHex.toLowerCase() === candidateHex;
  });
}

function sanitizeSettingsPreferences(raw: unknown): SettingsPreferences {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_SETTINGS_PREFERENCES;
  }

  const obj = raw as Partial<SettingsPreferences> & {
    tileColors?: Partial<TileColorsConfig>;
  };

  const validCorrect = CORRECT_SWATCHES.some((s) => s.id === obj.tileColors?.correct)
    ? (obj.tileColors!.correct as CorrectSwatchId)
    : DEFAULT_SETTINGS_PREFERENCES.tileColors.correct;

  const validMisplaced = MISPLACED_SWATCHES.some((s) => s.id === obj.tileColors?.misplaced)
    ? (obj.tileColors!.misplaced as MisplacedSwatchId)
    : DEFAULT_SETTINGS_PREFERENCES.tileColors.misplaced;

  const validAbsent = ABSENT_SWATCHES.some((s) => s.id === obj.tileColors?.absent)
    ? (obj.tileColors!.absent as AbsentSwatchId)
    : DEFAULT_SETTINGS_PREFERENCES.tileColors.absent;

  let tileColors: TileColorsConfig = {
    correct: validCorrect,
    misplaced: validMisplaced,
    absent: validAbsent,
  };

  // Guarantee uniqueness even on tampered localStorage
  if (
    tileColors.correct === tileColors.misplaced ||
    tileColors.correct === tileColors.absent ||
    tileColors.misplaced === tileColors.absent
  ) {
    tileColors = { ...DEFAULT_SETTINGS_PREFERENCES.tileColors };
  }

  const reminderTime =
    typeof obj.reminderTime === 'string' && REMINDER_TIME_OPTIONS.includes(obj.reminderTime)
      ? obj.reminderTime
      : DEFAULT_SETTINGS_PREFERENCES.reminderTime;

  const shareStyle: ShareStyle =
    obj.shareStyle === 'image_and_emoji' ? 'image_and_emoji' : 'emoji_only';

  return {
    soundEffects:
      typeof obj.soundEffects === 'boolean'
        ? obj.soundEffects
        : DEFAULT_SETTINGS_PREFERENCES.soundEffects,
    music:
      typeof obj.music === 'boolean' ? obj.music : DEFAULT_SETTINGS_PREFERENCES.music,
    vibration:
      typeof obj.vibration === 'boolean'
        ? obj.vibration
        : DEFAULT_SETTINGS_PREFERENCES.vibration,
    tileColors,
    dailyReminder:
      typeof obj.dailyReminder === 'boolean'
        ? obj.dailyReminder
        : DEFAULT_SETTINGS_PREFERENCES.dailyReminder,
    reminderTime,
    streakWarning:
      typeof obj.streakWarning === 'boolean'
        ? obj.streakWarning
        : DEFAULT_SETTINGS_PREFERENCES.streakWarning,
    shareStyle,
  };
}

export function loadSettingsPreferences(): SettingsPreferences {
  try {
    if (typeof localStorage === 'undefined') {
      return DEFAULT_SETTINGS_PREFERENCES;
    }
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS_PREFERENCES;
    return sanitizeSettingsPreferences(JSON.parse(raw));
  } catch {
    return DEFAULT_SETTINGS_PREFERENCES;
  }
}

export function saveSettingsPreferences(prefs: SettingsPreferences): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

/**
 * Resolves the player's display name from Telegram:
 * uses Telegram @username when available, otherwise falls back to firstName,
 * otherwise "Player".
 */
export function resolveTelegramDisplayName(user: TelegramUserInfo | null | undefined): string {
  const username = user?.username?.trim();
  if (username) {
    return username.startsWith('@') ? username : `@${username}`;
  }
  const firstName = user?.firstName?.trim();
  if (firstName) {
    return firstName;
  }
  return 'Player';
}
