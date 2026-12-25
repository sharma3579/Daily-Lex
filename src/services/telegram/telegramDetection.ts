export interface TelegramUserInfo {
  id: number;
  firstName: string;
  lastName?: string;
  username?: string;
  photoUrl?: string;
}

export interface RawTelegramUser {
  id?: number | string;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
}

export interface TelegramWebAppLike {
  initData?: string;
  initDataUnsafe?: {
    user?: RawTelegramUser;
    start_param?: string;
    auth_date?: number | string;
    hash?: string;
  };
  version?: string;
  platform?: string;
  colorScheme?: string;
  viewportHeight?: number;
  viewportStableHeight?: number;
  ready?: () => void;
  expand?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  setBottomBarColor?: (color: string) => void;
  disableVerticalSwipes?: () => void;
  enableClosingConfirmation?: () => void;
  disableClosingConfirmation?: () => void;
  onEvent?: (eventType: string, callback: () => void) => void;
  openTelegramLink?: (url: string) => void;
  openLink?: (url: string) => void;
  openInvoice?: (
    url: string,
    callback?: (status: 'paid' | 'cancelled' | 'failed' | 'pending') => void
  ) => void;
  BackButton?: {
    show?: () => void;
    hide?: () => void;
    onClick?: (cb: () => void) => void;
    offClick?: (cb: () => void) => void;
  };
  HapticFeedback?: {
    impactOccurred?: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred?: (type: 'error' | 'success' | 'warning') => void;
  };
}

export interface TelegramDetectionInput {
  webApp: TelegramWebAppLike | null | undefined;
  locationHash?: string;
  locationSearch?: string;
  storedInitParamsRaw?: string | null;
  scriptTagPresent?: boolean;
  scriptLoadFailed?: boolean;
}

export type InitDataSource = 'webapp' | 'hash' | 'search' | 'session_storage' | null;

export interface TelegramDetectionResult {
  hasWebAppObject: boolean;
  isTelegram: boolean;
  canAuthenticate: boolean;
  initData: string | null;
  initDataSource: InitDataSource;
  user: TelegramUserInfo | null;
  platform: string;
  startParam: string | null;
  failureReason: string | null;
}

function parseQueryString(raw: string | undefined | null): URLSearchParams {
  if (!raw) return new URLSearchParams();
  let trimmed = raw.trim();
  if (!trimmed) return new URLSearchParams();
  if (trimmed.startsWith('#')) {
    trimmed = trimmed.slice(1);
  }
  if (trimmed.startsWith('/')) {
    const qIdx = trimmed.indexOf('?');
    if (qIdx === -1) return new URLSearchParams();
    trimmed = trimmed.slice(qIdx + 1);
  } else if (trimmed.startsWith('?')) {
    trimmed = trimmed.slice(1);
  }
  return new URLSearchParams(trimmed);
}

function parseStoredInitParams(raw: string | null | undefined): Record<string, string> {
  if (!raw || typeof raw !== 'string') return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'string') {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function normalizeTelegramUser(
  rawUser: RawTelegramUser | null | undefined
): TelegramUserInfo | null {
  if (!rawUser || rawUser.id === undefined || rawUser.id === null) {
    return null;
  }
  const numericId = Number(rawUser.id);
  if (!Number.isFinite(numericId) || numericId <= 0) {
    return null;
  }
  const firstName =
    typeof rawUser.first_name === 'string' && rawUser.first_name.trim().length > 0
      ? rawUser.first_name.trim()
      : 'Player';
  return {
    id: numericId,
    firstName,
    lastName: rawUser.last_name,
    username: rawUser.username,
    photoUrl: rawUser.photo_url,
  };
}

function parseUserFromInitData(initData: string | null): TelegramUserInfo | null {
  if (!initData) return null;
  try {
    const params = new URLSearchParams(initData);
    const rawUserStr = params.get('user');
    if (!rawUserStr) return null;
    const parsed = JSON.parse(rawUserStr) as RawTelegramUser;
    return normalizeTelegramUser(parsed);
  } catch {
    return null;
  }
}

function parseStartParamFromInitData(initData: string | null): string | null {
  if (!initData) return null;
  try {
    const params = new URLSearchParams(initData);
    const val = params.get('start_param');
    return val && val.trim().length > 0 ? val.trim() : null;
  } catch {
    return null;
  }
}

export function detectTelegramEnvironment(
  input: TelegramDetectionInput
): TelegramDetectionResult {
  const webApp = input.webApp ?? null;
  const hasWebAppObject = Boolean(webApp);
  const hashParams = parseQueryString(input.locationHash);
  const searchParams = parseQueryString(input.locationSearch);
  const storedParams = parseStoredInitParams(input.storedInitParamsRaw);

  const webAppInitData =
    typeof webApp?.initData === 'string' && webApp.initData.trim().length > 0
      ? webApp.initData.trim()
      : null;
  const hashInitData = hashParams.get('tgWebAppData')?.trim() || null;
  const searchInitData = searchParams.get('tgWebAppData')?.trim() || null;
  const storedInitData = storedParams.tgWebAppData?.trim() || null;

  let initData: string | null = null;
  let initDataSource: InitDataSource = null;

  if (webAppInitData) {
    initData = webAppInitData;
    initDataSource = 'webapp';
  } else if (hashInitData) {
    initData = hashInitData;
    initDataSource = 'hash';
  } else if (searchInitData) {
    initData = searchInitData;
    initDataSource = 'search';
  } else if (storedInitData) {
    initData = storedInitData;
    initDataSource = 'session_storage';
  }

  const user =
    normalizeTelegramUser(webApp?.initDataUnsafe?.user) ?? parseUserFromInitData(initData);

  const platform =
    (typeof webApp?.platform === 'string' && webApp.platform.trim().length > 0
      ? webApp.platform.trim()
      : '') ||
    hashParams.get('tgWebAppPlatform')?.trim() ||
    searchParams.get('tgWebAppPlatform')?.trim() ||
    storedParams.tgWebAppPlatform?.trim() ||
    'unknown';

  const startParam =
    (typeof webApp?.initDataUnsafe?.start_param === 'string' &&
    webApp.initDataUnsafe.start_param.trim().length > 0
      ? webApp.initDataUnsafe.start_param.trim()
      : null) ??
    parseStartParamFromInitData(initData) ??
    (storedParams.tgWebAppStartParam?.trim() || null);

  const hasInitData = Boolean(initData);
  const hasUser = Boolean(user);
  const isTelegram = hasInitData || hasUser;
  const canAuthenticate = hasInitData;

  let failureReason: string | null = null;
  if (!canAuthenticate) {
    if (!hasWebAppObject) {
      if (input.scriptLoadFailed) {
        failureReason = 'telegram-web-app.js failed to load in this browser.';
      } else if (input.scriptTagPresent === false) {
        failureReason =
          'telegram-web-app.js script did not load and window.Telegram.WebApp is missing.';
      } else {
        failureReason =
          'window.Telegram.WebApp is missing. Open DailyLex from Telegram as a Mini App.';
      }
    } else if (hasUser && user) {
      failureReason = `Telegram user (${user.id}) detected on ${platform}, but signed initData is empty.`;
    } else {
      failureReason = `Telegram script loaded (${platform}), but initData and initDataUnsafe.user are empty. Launch via the bot Mini App button, not a regular link.`;
    }
  }

  return {
    hasWebAppObject,
    isTelegram,
    canAuthenticate,
    initData,
    initDataSource,
    user,
    platform,
    startParam,
    failureReason,
  };
}

export function hasNonEmptyTelegramInitData(
  initData: string | null | undefined
): initData is string {
  return typeof initData === 'string' && initData.trim().length > 0;
}

export function shouldEnablePreviewMode(
  initData: string | null | undefined
): boolean {
  return !hasNonEmptyTelegramInitData(initData);
}

