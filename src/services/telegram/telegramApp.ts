import WebApp from '@twa-dev/sdk';

export interface TelegramUserInfo {
  id: number;
  firstName: string;
  lastName?: string;
  username?: string;
  photoUrl?: string;
}

export interface TelegramInitConfig {
  isTelegram: boolean;
  platform: string;
  startParam: string | null;
  user: TelegramUserInfo | null;
  colorScheme: 'dark' | 'light';
}

const TOP_CHROME_HEX = '#95DBE9';
const BOTTOM_DOCK_HEX = '#141D2B';

export function isTelegramEnvironment(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      Boolean(WebApp.initData && WebApp.initData.length > 0) &&
      WebApp.platform !== 'unknown'
    );
  } catch {
    return false;
  }
}

export function getTelegramInitData(): string | null {
  try {
    const raw = WebApp.initData;
    return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function parseStartParam(): string | null {
  try {
    if (WebApp.initDataUnsafe?.start_param) {
      return WebApp.initDataUnsafe.start_param;
    }
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('tgWebAppStartParam') ?? params.get('startapp');
    }
    return null;
  } catch {
    return null;
  }
}

export function getTelegramUser(): TelegramUserInfo | null {
  try {
    const rawUser = WebApp.initDataUnsafe?.user;
    if (!rawUser) return null;
    return {
      id: rawUser.id,
      firstName: rawUser.first_name,
      lastName: rawUser.last_name,
      username: rawUser.username,
      photoUrl: rawUser.photo_url,
    };
  } catch {
    return null;
  }
}

function syncViewportCssVars(): void {
  if (typeof document === 'undefined') return;
  try {
    const stableHeight = WebApp.viewportStableHeight;
    if (typeof stableHeight === 'number' && stableHeight > 0) {
      document.documentElement.style.setProperty('--tg-viewport-stable-height', `${stableHeight}px`);
    }
    const currentHeight = WebApp.viewportHeight;
    if (typeof currentHeight === 'number' && currentHeight > 0) {
      document.documentElement.style.setProperty('--tg-viewport-height', `${currentHeight}px`);
    }
  } catch {
    // Ignore outside Telegram
  }
}

/**
 * Initializes the Telegram Mini App SDK with optimal theme and viewport parameters
 * for seamless loading inside Telegram WebView while remaining safe in standard browsers.
 */
export function initTelegramMiniApp(): TelegramInitConfig {
  const isTelegram = isTelegramEnvironment();
  let platform = 'web';

  try {
    platform = WebApp.platform || 'web';

    // Signal Telegram immediately that the UI is ready to display
    WebApp.ready();

    // Expand Mini App sheet to full available vertical height
    WebApp.expand();

    // Match Telegram top header & background chrome to DailyLex aqua-mint backdrop & navy keyboard dock
    try {
      WebApp.setHeaderColor(TOP_CHROME_HEX);
    } catch {
      // Older Telegram clients may not support custom hex header colors
    }
    try {
      WebApp.setBackgroundColor(TOP_CHROME_HEX);
    } catch {
      // Ignore if unsupported
    }

    // Prevent accidental pull-to-close gestures during puzzle play
    const webAppAny = WebApp as unknown as {
      disableVerticalSwipes?: () => void;
      setBottomBarColor?: (color: string) => void;
    };
    webAppAny.disableVerticalSwipes?.();
    webAppAny.setBottomBarColor?.(BOTTOM_DOCK_HEX);

    syncViewportCssVars();
    WebApp.onEvent('viewportChanged', syncViewportCssVars);
  } catch {
    // Safe no-op when running outside Telegram WebView
  }

  return {
    isTelegram,
    platform,
    startParam: parseStartParam(),
    user: getTelegramUser(),
    colorScheme: 'dark',
  };
}

export function setTelegramClosingConfirmation(enabled: boolean): void {
  try {
    if (!isTelegramEnvironment()) return;
    if (enabled) {
      WebApp.enableClosingConfirmation();
    } else {
      WebApp.disableClosingConfirmation();
    }
  } catch {
    // Safe no-op outside Telegram
  }
}

export function bindTelegramBackButton(visible: boolean, onBack: () => void): () => void {
  try {
    if (!isTelegramEnvironment()) return () => {};
    if (visible) {
      WebApp.BackButton.show();
      WebApp.BackButton.onClick(onBack);
    } else {
      WebApp.BackButton.hide();
    }
    return () => {
      try {
        WebApp.BackButton.offClick(onBack);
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

export function openTelegramOrExternalLink(url: string): void {
  try {
    if (isTelegramEnvironment() && url.startsWith('https://t.me/')) {
      WebApp.openTelegramLink(url);
      return;
    }
    if (isTelegramEnvironment()) {
      WebApp.openLink(url);
      return;
    }
    triggerAnchorNavigation(url);
  } catch {
    triggerAnchorNavigation(url);
  }
}

export const telegramHaptics = {
  tap() {
    if (!vibrationEnabled) return;
    try {
      if (isTelegramEnvironment()) {
        WebApp.HapticFeedback.impactOccurred('light');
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
      if (isTelegramEnvironment()) {
        WebApp.HapticFeedback.impactOccurred('medium');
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
      if (isTelegramEnvironment()) {
        WebApp.HapticFeedback.notificationOccurred('error');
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
      if (isTelegramEnvironment()) {
        WebApp.HapticFeedback.notificationOccurred('success');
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
      if (isTelegramEnvironment()) {
        WebApp.HapticFeedback.notificationOccurred('warning');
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

export function getDailyLexLaunchUrl(): string {
  if (typeof window === 'undefined') {
    return getTelegramBotLaunchUrl();
  }
  const url = new URL(window.location.href);
  url.search = '?autostart=1';
  url.hash = '';
  return url.toString();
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

  // Prefer Web Share API with PNG File when supported (iOS/Android Telegram WebViews & mobile browsers)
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
          text: `${shareText}\nPlay Now: ${launchUrl}`,
          files: [file],
        });
        return 'native-image';
      }
    } catch {
      // Fall through to Telegram share link if user dismissed or platform blocked file share
    }
  }

  const tgUrl = buildTelegramShareUrl(shareText, launchUrl);
  if (isTelegramEnvironment()) {
    try {
      WebApp.openTelegramLink(tgUrl);
      return 'telegram-link';
    } catch {
      // Fallback below
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(`${shareText}\nPlay Now: ${launchUrl}`);
      return 'clipboard';
    } catch {
      // Fallback
    }
  }

  return 'telegram-link';
}
