import {
  TelegramDetectionResult,
  TelegramUserInfo,
  TelegramWebAppLike,
  detectTelegramEnvironment,
  hasNonEmptyTelegramInitData,
  shouldEnablePreviewMode,
} from './telegramDetection';

export type { TelegramUserInfo, TelegramDetectionResult };
export { hasNonEmptyTelegramInitData, shouldEnablePreviewMode };

export interface TelegramInitConfig {
  isTelegram: boolean;
  platform: string;
  startParam: string | null;
  user: TelegramUserInfo | null;
  colorScheme: 'dark' | 'light';
}

const TELEGRAM_WEBAPP_SCRIPT_URL = 'https://telegram.org/js/telegram-web-app.js';
const TELEGRAM_WEBAPP_SCRIPT_ID = 'telegram-web-app-script';
const TOP_CHROME_HEX = '#95DBE9';
const BOTTOM_DOCK_HEX = '#141D2B';

let scriptLoadFailed = false;
let viewportListenerBound = false;

function getWindowTelegramWebApp(): TelegramWebAppLike | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as { Telegram?: { WebApp?: TelegramWebAppLike } };
  return win.Telegram?.WebApp ?? null;
}

function readStoredInitParams(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage?.getItem('__telegram__initParams') ?? null;
  } catch {
    return null;
  }
}

function findTelegramScriptElement(): HTMLScriptElement | null {
  if (typeof document === 'undefined') return null;
  const byId = document.getElementById(TELEGRAM_WEBAPP_SCRIPT_ID);
  if (byId instanceof HTMLScriptElement) return byId;
  const bySrc = document.querySelector(`script[src*="telegram-web-app.js"]`);
  return bySrc instanceof HTMLScriptElement ? bySrc : null;
}

export function diagnoseTelegramWebApp(): TelegramDetectionResult {
  const webApp = getWindowTelegramWebApp();
  const scriptEl = findTelegramScriptElement();
  return detectTelegramEnvironment({
    webApp,
    locationHash: typeof window !== 'undefined' ? window.location.hash : '',
    locationSearch: typeof window !== 'undefined' ? window.location.search : '',
    storedInitParamsRaw: readStoredInitParams(),
    scriptTagPresent: Boolean(scriptEl),
    scriptLoadFailed,
  });
}

function waitForScriptElement(scriptEl: HTMLScriptElement, timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    if (getWindowTelegramWebApp() || scriptLoadFailed) {
      resolve();
      return;
    }

    let settled = false;
    let timerId: number | null = null;

    const finish = () => {
      if (settled) return;
      settled = true;
      scriptEl.removeEventListener('load', onLoad);
      scriptEl.removeEventListener('error', onError);
      if (timerId !== null) window.clearTimeout(timerId);
      resolve();
    };

    const onLoad = () => finish();
    const onError = () => {
      scriptLoadFailed = true;
      finish();
    };

    scriptEl.addEventListener('load', onLoad, { once: true });
    scriptEl.addEventListener('error', onError, { once: true });
    timerId = window.setTimeout(finish, timeoutMs);
  });
}

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

/**
 * Ensures the official Telegram WebApp script has finished loading without being
 * clobbered by a secondary bundled SDK, and waits briefly for async initData injection.
 */
export async function ensureTelegramWebAppReady(options?: {
  scriptTimeoutMs?: number;
  initDataPollMs?: number;
}): Promise<TelegramDetectionResult> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return diagnoseTelegramWebApp();
  }

  const scriptTimeoutMs = options?.scriptTimeoutMs ?? 1800;
  const initDataPollMs = options?.initDataPollMs ?? 250;

  let scriptEl = findTelegramScriptElement();

  if (!getWindowTelegramWebApp()) {
    if (!scriptEl) {
      scriptLoadFailed = false;
      scriptEl = document.createElement('script');
      scriptEl.id = TELEGRAM_WEBAPP_SCRIPT_ID;
      scriptEl.src = TELEGRAM_WEBAPP_SCRIPT_URL;
      scriptEl.async = true;
      document.head.appendChild(scriptEl);
    }
    await waitForScriptElement(scriptEl, scriptTimeoutMs);
  }

  if (getWindowTelegramWebApp()) {
    scriptLoadFailed = false;
    initTelegramMiniApp();
  }

  let diag = diagnoseTelegramWebApp();
  if (!diag.canAuthenticate && diag.hasWebAppObject && initDataPollMs > 0) {
    const deadline = Date.now() + initDataPollMs;
    while (!diag.canAuthenticate && Date.now() < deadline) {
      await delayMs(50);
      diag = diagnoseTelegramWebApp();
    }
  }

  return diag;
}

export function isTelegramEnvironment(): boolean {
  try {
    return diagnoseTelegramWebApp().isTelegram;
  } catch {
    return false;
  }
}

export function getTelegramInitData(): string | null {
  try {
    return diagnoseTelegramWebApp().initData;
  } catch {
    return null;
  }
}

export function parseStartParam(): string | null {
  try {
    return diagnoseTelegramWebApp().startParam;
  } catch {
    return null;
  }
}

export function getTelegramUser(): TelegramUserInfo | null {
  try {
    return diagnoseTelegramWebApp().user;
  } catch {
    return null;
  }
}

function syncViewportCssVars(): void {
  if (typeof document === 'undefined') return;
  try {
    const webApp = getWindowTelegramWebApp();
    if (webApp) {
      const stableHeight = webApp.viewportStableHeight;
      const currentHeight = webApp.viewportHeight;
      if (typeof stableHeight === 'number' && stableHeight > 0) {
        document.documentElement.style.setProperty('--tg-viewport-stable-height', `${stableHeight}px`);
      } else if (typeof currentHeight === 'number' && currentHeight > 0) {
        document.documentElement.style.setProperty('--tg-viewport-stable-height', `${currentHeight}px`);
      }
      if (typeof currentHeight === 'number' && currentHeight > 0) {
        document.documentElement.style.setProperty('--tg-viewport-height', `${currentHeight}px`);
      }
    }
    if (typeof window !== 'undefined' && (window.scrollY !== 0 || window.scrollX !== 0)) {
      window.scrollTo(0, 0);
    }
    if (document.documentElement.scrollTop !== 0) {
      document.documentElement.scrollTop = 0;
    }
    if (document.body && document.body.scrollTop !== 0) {
      document.body.scrollTop = 0;
    }
  } catch {
    // Ignore outside Telegram
  }
}

/**
 * Initializes the official window.Telegram.WebApp instance loaded by telegram-web-app.js
 * with optimal theme and viewport parameters while remaining safe in standard browsers.
 */
export function initTelegramMiniApp(): TelegramInitConfig {
  const diag = diagnoseTelegramWebApp();
  const webApp = getWindowTelegramWebApp();

  try {
    if (webApp) {
      try {
        webApp.ready?.();
      } catch {
        // Ignore if unsupported
      }
      try {
        webApp.expand?.();
      } catch {
        // Ignore if unsupported
      }
      try {
        webApp.setHeaderColor?.(TOP_CHROME_HEX);
      } catch {
        // Older Telegram clients may not support custom hex header colors
      }
      try {
        webApp.setBackgroundColor?.(TOP_CHROME_HEX);
      } catch {
        // Ignore if unsupported
      }
      try {
        webApp.disableVerticalSwipes?.();
      } catch {
        // Older Telegram clients may not support disableVerticalSwipes
      }
      try {
        webApp.setBottomBarColor?.(BOTTOM_DOCK_HEX);
      } catch {
        // Ignore if unsupported
      }

      syncViewportCssVars();
      if (!viewportListenerBound) {
        webApp.onEvent?.('viewportChanged', syncViewportCssVars);
        if (typeof window !== 'undefined') {
          window.addEventListener('resize', syncViewportCssVars);
        }
        viewportListenerBound = true;
      }
    }
  } catch {
    // Safe no-op when running outside Telegram WebView
  }

  return {
    isTelegram: diag.isTelegram,
    platform: diag.platform,
    startParam: diag.startParam,
    user: diag.user,
    colorScheme: 'dark',
  };
}

export function setTelegramClosingConfirmation(enabled: boolean): void {
  try {
    const webApp = getWindowTelegramWebApp();
    if (!webApp || !isTelegramEnvironment()) return;
    if (enabled) {
      webApp.enableClosingConfirmation?.();
    } else {
      webApp.disableClosingConfirmation?.();
    }
  } catch {
    // Safe no-op outside Telegram
  }
}

export function bindTelegramBackButton(visible: boolean, onBack: () => void): () => void {
  try {
    const webApp = getWindowTelegramWebApp();
    if (!webApp?.BackButton || !isTelegramEnvironment()) return () => {};
    if (visible) {
      webApp.BackButton.show?.();
      webApp.BackButton.onClick?.(onBack);
    } else {
      webApp.BackButton.hide?.();
    }
    return () => {
      try {
        webApp.BackButton?.offClick?.(onBack);
      } catch {
        // Ignore cleanup errors
      }
    };
  } catch {
    return () => {};
  }
}

let vibrationEnabled = true;

export function setVibrationEnabled(enabled: boolean): void {
  vibrationEnabled = enabled;
}

export function isVibrationEnabled(): boolean {
  return vibrationEnabled;
}

function triggerAnchorNavigation(url: string): void {
  if (typeof document === 'undefined') return;
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function openTelegramLinkOrWindow(url: string = 'https://t.me/dailylexofficial'): void {
  try {
    const webApp = getWindowTelegramWebApp();
    if (webApp && typeof webApp.openTelegramLink === 'function') {
      webApp.openTelegramLink(url);
      return;
    }
  } catch (error) {
    console.warn('Telegram.WebApp.openTelegramLink failed, falling back to window.open:', error);
  }

  try {
    if (typeof window !== 'undefined' && typeof window.open === 'function') {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
  } catch (error) {
    console.warn('window.open failed, falling back to anchor navigation:', error);
  }

  triggerAnchorNavigation(url);
}

export function openTelegramOrExternalLink(url: string): void {
  try {
    const webApp = getWindowTelegramWebApp();
    if (webApp && url.startsWith('https://t.me/') && typeof webApp.openTelegramLink === 'function') {
      webApp.openTelegramLink(url);
      return;
    }
    if (webApp && isTelegramEnvironment() && typeof webApp.openLink === 'function') {
      webApp.openLink(url);
      return;
    }
    if (typeof window !== 'undefined' && typeof window.open === 'function') {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    triggerAnchorNavigation(url);
  } catch {
    if (typeof window !== 'undefined' && typeof window.open === 'function') {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    triggerAnchorNavigation(url);
  }
}

export function openTelegramInvoice(
  invoiceLink: string
): Promise<'paid' | 'cancelled' | 'failed' | 'pending' | 'unavailable'> {
  return new Promise((resolve) => {
    try {
      const webApp = getWindowTelegramWebApp();
      if (!webApp || typeof webApp.openInvoice !== 'function') {
        resolve('unavailable');
        return;
      }
      let settled = false;
      const done = (status: 'paid' | 'cancelled' | 'failed' | 'pending' | 'unavailable') => {
        if (settled) return;
        settled = true;
        resolve(status);
      };
      webApp.openInvoice(invoiceLink, (status) => {
        if (status === 'paid' || status === 'cancelled' || status === 'failed' || status === 'pending') {
          done(status);
        } else {
          done('pending');
        }
      });
    } catch {
      resolve('unavailable');
    }
  });
}

export const telegramHaptics = {
  tap() {
    if (!vibrationEnabled) return;
    try {
      const webApp = getWindowTelegramWebApp();
      if (webApp?.HapticFeedback?.impactOccurred && isTelegramEnvironment()) {
        webApp.HapticFeedback.impactOccurred('light');
      } else if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(8);
      }
    } catch {
      // Safe no-op
    }
  },
  hint() {
    if (!vibrationEnabled) return;
    try {
      const webApp = getWindowTelegramWebApp();
      if (webApp?.HapticFeedback?.impactOccurred && isTelegramEnvironment()) {
        webApp.HapticFeedback.impactOccurred('medium');
      } else if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(14);
      }
    } catch {
      // Safe no-op
    }
  },
  error() {
    if (!vibrationEnabled) return;
    try {
      const webApp = getWindowTelegramWebApp();
      if (webApp?.HapticFeedback?.notificationOccurred && isTelegramEnvironment()) {
        webApp.HapticFeedback.notificationOccurred('error');
      } else if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([20, 30, 20]);
      }
    } catch {
      // Safe no-op
    }
  },
  success() {
    if (!vibrationEnabled) return;
    try {
      const webApp = getWindowTelegramWebApp();
      if (webApp?.HapticFeedback?.notificationOccurred && isTelegramEnvironment()) {
        webApp.HapticFeedback.notificationOccurred('success');
      } else if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([12, 20, 18]);
      }
    } catch {
      // Safe no-op
    }
  },
  warning() {
    if (!vibrationEnabled) return;
    try {
      const webApp = getWindowTelegramWebApp();
      if (webApp?.HapticFeedback?.notificationOccurred && isTelegramEnvironment()) {
        webApp.HapticFeedback.notificationOccurred('warning');
      } else if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(18);
      }
    } catch {
      // Safe no-op
    }
  },
};

function readViteEnv(name: string): string {
  const viteEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const raw = viteEnv?.[name];
  return typeof raw === 'string' ? raw.trim() : '';
}

export const DEFAULT_TELEGRAM_BOT_USERNAME = 'DailyLex_bot';
export const DEFAULT_TELEGRAM_APP_SHORT_NAME = 'dailylex';

export function getTelegramBotUsername(): string {
  const username = readViteEnv('VITE_TELEGRAM_BOT_USERNAME').replace(/^@+/, '');
  return username.length > 0 ? username : DEFAULT_TELEGRAM_BOT_USERNAME;
}

export function getTelegramAppShortName(): string {
  const shortName = readViteEnv('VITE_TELEGRAM_APP_SHORT_NAME').replace(/^\/+|\/+$/g, '');
  return shortName.length > 0 ? shortName : DEFAULT_TELEGRAM_APP_SHORT_NAME;
}

export function buildTelegramInviteLink(inviteCode?: string | null): string {
  const cleanCode = (inviteCode ?? '').trim();
  const botUsername = getTelegramBotUsername();
  const appShortName = getTelegramAppShortName();
  const baseUrl = `https://t.me/${botUsername}/${appShortName}`;
  return cleanCode ? `${baseUrl}?startapp=${encodeURIComponent(cleanCode)}` : baseUrl;
}

export function shareInviteLinkViaTelegram(inviteLink: string): void {
  const shareText =
    'Play DailyLex with me! Finish your first Daily Challenge and get 25 bonus coins.';
  const shareUrl = buildTelegramShareUrl(shareText, inviteLink);
  openTelegramLinkOrWindow(shareUrl);
}

export function parseRoomCodeFromStartParam(startParam?: string | null): string | null {
  const raw = (startParam ?? '').trim();
  const match = /^room_([A-Za-z0-9]{6})$/i.exec(raw);
  return match ? match[1].toUpperCase() : null;
}

export function buildTelegramRoomLink(roomCode: string): string {
  const clean = roomCode.trim().toUpperCase();
  return buildTelegramInviteLink(`room_${clean}`);
}

export function shareRoomLinkViaTelegram(roomCode: string): void {
  const clean = roomCode.trim().toUpperCase();
  const roomLink = buildTelegramRoomLink(clean);
  const shareText = `Join my Friendly Match room (${clean}) on DailyLex! Same 5-letter word, up to 10 friends.`;
  const shareUrl = buildTelegramShareUrl(shareText, roomLink);
  openTelegramLinkOrWindow(shareUrl);
}

export function getTelegramBotLaunchUrl(): string {
  const explicitUrl = readViteEnv('VITE_TELEGRAM_BOT_URL');
  if (explicitUrl.length > 0) {
    return explicitUrl;
  }
  const username = readViteEnv('VITE_TELEGRAM_BOT_USERNAME').replace(/^@+/, '');
  if (username.length > 0) {
    return `https://t.me/${username}`;
  }
  return '';
}

export function getDailyLexLaunchUrl(inviteCode?: string | null): string {
  return buildTelegramInviteLink(inviteCode);
}

export function buildTelegramShareUrl(shareText: string, launchUrl: string): string {
  return `https://t.me/share/url?url=${encodeURIComponent(launchUrl)}&text=${encodeURIComponent(
    shareText
  )}`;
}

export async function shareScorecardViaTelegram(options: {
  shareText: string;
  launchUrl: string;
  imageBlob?: Blob | null;
  fileName: string;
}): Promise<'native-image' | 'telegram-link' | 'clipboard'> {
  const { shareText, launchUrl, imageBlob, fileName } = options;

  const plainFullText = launchUrl ? `${launchUrl}\n${shareText}` : shareText;

  // Prefer Web Share API with PNG File when supported (iOS/Android Telegram WebViews & mobile browsers)
  // Note: Web Share API only supports plain text, so the invite link stays on line 1 (no raw HTML tags).
  if (
    imageBlob &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof File !== 'undefined'
  ) {
    try {
      const file = new File([imageBlob], fileName, { type: 'image/png' });
      const canShareFiles =
        typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : false;
      if (canShareFiles) {
        await navigator.share({
          title: 'DailyLex Scorecard',
          text: plainFullText,
          files: [file],
        });
        return 'native-image';
      }
    } catch {
      // Fall through to Telegram share link if user dismissed or platform blocked file share
    }
  }

  // t.me/share/url places `url` on line 1 with the Mini App preview card below (plain text only, no HTML).
  const tgUrl = buildTelegramShareUrl(shareText, launchUrl);
  const webApp = getWindowTelegramWebApp();
  if (webApp?.openTelegramLink && isTelegramEnvironment()) {
    try {
      webApp.openTelegramLink(tgUrl);
      return 'telegram-link';
    } catch {
      // Fallback below
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(plainFullText);
      return 'clipboard';
    } catch {
      // Fallback
    }
  }

  return 'telegram-link';
}
