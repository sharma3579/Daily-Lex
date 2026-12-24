/**
 * Pure public Player UID validation, formatting, and clipboard helpers.
 * Zero JSX or asset imports so Node tests run directly.
 */

export const PUBLIC_UID_REGEX = /^[1-9][0-9]{7}$/;
export const PUBLIC_UID_PLACEHOLDER = '••••••••';
export const PREVIEW_PUBLIC_UID = '48213907';

/**
 * Returns true strictly for an 8-digit string whose first digit is 1-9.
 */
export function isValidPublicUid(value: unknown): value is string {
  return typeof value === 'string' && PUBLIC_UID_REGEX.test(value);
}

/**
 * Normalizes a raw public_uid value into a valid 8-digit string, or null if absent/invalid.
 */
export function normalizePublicUid(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return PUBLIC_UID_REGEX.test(trimmed) ? trimmed : null;
  }
  return null;
}

/**
 * Formats the display label shown on the Profile screen:
 * e.g. "UID 48213907" when loaded, or "UID ••••••••" when loading/missing.
 */
export function formatPublicUidDisplay(value: unknown): string {
  const normalized = normalizePublicUid(value);
  return normalized ? `UID ${normalized}` : `UID ${PUBLIC_UID_PLACEHOLDER}`;
}

/**
 * Copies text to the clipboard using the Clipboard API with a safe textarea fallback
 * for older WebViews (e.g. embedded Telegram browsers).
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy execCommand fallback below.
    }
  }

  if (typeof document === 'undefined' || !document.body) {
    return false;
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
