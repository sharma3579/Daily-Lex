import type { AvatarId, BoardThemeId } from './lexEngine';
import { COIN_ECONOMY_CONFIG } from './coinEconomyConfig';

export const STREAK_FREEZE_PRICE = COIN_ECONOMY_CONFIG.store.streakFreezePrice;

export interface BoardThemeDefinition {
  id: BoardThemeId;
  name: string;
  price: number;
  ownedByDefault: boolean;
  previewBg: string;
  previewTile: string;
  previewKey: string;
  canvasBg: string;
  canvasGridOverlay: boolean;
  headerCircleBtnClass: string;
  headerWordmarkClass: string;
  headerRightPillClass: string;
  headerAvatarCircleClass: string;
  headerTextClass: string;
  headerSubtleTextClass: string;
  headerMeterTrackClass: string;
  headerStreakTextClass: string;
  headerHintTextClass: string;
  gridShellClass: string;
  tileCorrectClass: string;
  tilePresentClass: string;
  tileAbsentClass: string;
  tileTbdClass: string;
  tileEmptyClass: string;
  tileCursorClass: string;
  cursorBarClass: string;
  emptyDashClass: string;
  hintBadgeClass: string;
  keyboardShellClass: string;
  keyDefaultClass: string;
  keyCorrectClass: string;
  keyPresentClass: string;
  keyAbsentClass: string;
  keyBackspaceClass: string;
  enterReadyClass: string;
  enterIdleClass: string;
  sideCardClass: string;
  sideSubCardClass: string;
  sideDividerClass: string;
  sideTitleClass: string;
  sideMutedClass: string;
  toastClass: string;
}

export const BOARD_THEMES: readonly BoardThemeDefinition[] = [
  {
    id: 'midnight',
    name: 'Midnight',
    price: COIN_ECONOMY_CONFIG.store.themePrices.midnight,
    ownedByDefault: true,
    previewBg: '#0B1326',
    previewTile: '#10B981',
    previewKey: '#222A3D',
    canvasBg: '#0B1326',
    canvasGridOverlay: true,
    headerCircleBtnClass:
      'bg-[#171F33] hover:bg-[#222A3D] border border-[#283044] text-[#EEF0FF] shadow-sm',
    headerWordmarkClass: 'text-[#EEF0FF]',
    headerRightPillClass:
      'bg-[#171F33]/90 hover:bg-[#222A3D] border border-[#283044] text-[#EEF0FF] shadow-sm',
    headerAvatarCircleClass: 'bg-[#2D3449] text-[#4EDEA3]',
    headerTextClass: 'text-[#EEF0FF]',
    headerSubtleTextClass: 'text-[#A3ABC4]',
    headerMeterTrackClass: 'bg-[#131B2E] border-[#283044]',
    headerStreakTextClass: 'text-[#4EDEA3]',
    headerHintTextClass: 'text-[#FFB95F]',
    gridShellClass:
      'bg-[#131B2E]/75 backdrop-blur-md border border-[#283044] shadow-xl shadow-black/40',
    tileCorrectClass:
      'bg-[#10B981] border-[#4EDEA3]/50 text-[#002113] shadow-sm',
    tilePresentClass:
      'bg-[#F59E0B] border-[#FFB95F]/50 text-[#2A1700] shadow-sm',
    tileAbsentClass: 'bg-[#2D3449] border-[#283044] text-[#A3ABC4]',
    tileTbdClass: 'bg-[#222A3D] border-[#A3ABC4]/60 text-[#EEF0FF]',
    tileEmptyClass: 'bg-[#171F33]/60 border-[#283044] text-[#EEF0FF]',
    tileCursorClass:
      'bg-[#171F33] border-2 border-[#4EDEA3]/70 text-[#EEF0FF]',
    cursorBarClass: 'bg-[#4EDEA3]',
    emptyDashClass: 'bg-[#A3ABC4]/30',
    hintBadgeClass: 'text-[#002113]/85',
    keyboardShellClass: 'bg-transparent',
    keyDefaultClass:
      'bg-[#222A3D] hover:bg-[#2D3449] border border-[#283044] text-[#EEF0FF]',
    keyCorrectClass:
      'bg-[#10B981] hover:bg-[#4EDEA3] border border-[#4EDEA3]/50 text-[#002113] font-bold',
    keyPresentClass:
      'bg-[#F59E0B] hover:bg-[#FFB95F] border border-[#FFB95F]/50 text-[#2A1700] font-bold',
    keyAbsentClass:
      'bg-[#060E20] border border-[#283044]/60 text-[#A3ABC4]',
    keyBackspaceClass:
      'bg-[#222A3D] hover:bg-[#2D3449] border border-[#283044] text-[#EEF0FF]',
    enterReadyClass:
      'bg-[#10B981] hover:bg-[#4EDEA3] border border-[#4EDEA3]/50 text-[#002113] font-bold shadow-sm',
    enterIdleClass:
      'bg-[#10B981]/85 hover:bg-[#10B981] border border-[#4EDEA3]/40 text-[#002113] font-bold',
    sideCardClass:
      'bg-[#171F33]/85 backdrop-blur-md border border-[#283044] shadow-[0_16px_40px_-14px_rgba(0,0,0,0.55)] text-[#EEF0FF]',
    sideSubCardClass: 'bg-[#131B2E] border border-[#283044]',
    sideDividerClass: 'border-[#283044]',
    sideTitleClass: 'text-[#EEF0FF]',
    sideMutedClass: 'text-[#A3ABC4]',
    toastClass: 'bg-[#222A3D]/90 border border-[#283044] text-[#A3ABC4]',
  },
  {
    id: 'neon',
    name: 'Neon',
    price: COIN_ECONOMY_CONFIG.store.themePrices.neon,
    ownedByDefault: false,
    previewBg: '#090D16',
    previewTile: '#00F5A0',
    previewKey: '#1F2937',
    canvasBg: '#090D16',
    canvasGridOverlay: true,
    headerCircleBtnClass:
      'bg-[#111827] hover:bg-[#1F2937] border border-[#00F5A0]/35 text-[#F0FDF4] shadow-sm',
    headerWordmarkClass: 'text-[#00F5A0]',
    headerRightPillClass:
      'bg-[#111827]/95 hover:bg-[#1F2937] border border-[#00F5A0]/40 text-[#F0FDF4] shadow-sm',
    headerAvatarCircleClass: 'bg-[#1F2937] text-[#00F5A0]',
    headerTextClass: 'text-[#F0FDF4]',
    headerSubtleTextClass: 'text-[#9CA3AF]',
    headerMeterTrackClass: 'bg-[#111827] border-[#1F2937]',
    headerStreakTextClass: 'text-[#00F5A0]',
    headerHintTextClass: 'text-[#FFD166]',
    gridShellClass:
      'bg-[#111827]/90 backdrop-blur-md border-2 border-[#00F5A0]/35 shadow-[0_20px_48px_-14px_rgba(0,245,160,0.18)]',
    tileCorrectClass:
      'bg-[#00F5A0] border-[#6EE7B7] text-[#022C22] shadow-[0_3px_12px_rgba(0,245,160,0.35)]',
    tilePresentClass:
      'bg-[#FFD166] border-[#FDE68A] text-[#3B2300] shadow-[0_3px_12px_rgba(255,209,102,0.3)]',
    tileAbsentClass: 'bg-[#1F2937] border-[#374151] text-[#D1D5DB]',
    tileTbdClass: 'bg-[#172032] border-[#00F5A0]/55 text-[#F0FDF4]',
    tileEmptyClass: 'bg-[#0C1220] border-[#1F2937] text-[#9CA3AF]',
    tileCursorClass:
      'bg-[#111B2E] border-[#00F5A0] text-[#F0FDF4] shadow-[0_0_0_2px_rgba(0,245,160,0.28)]',
    cursorBarClass: 'bg-[#00F5A0]',
    emptyDashClass: 'bg-[#00F5A0]/35',
    hintBadgeClass: 'bg-[#022C22]/85 text-[#00F5A0]',
    keyboardShellClass:
      'bg-[#0D1320]/95 border-t border-x lg:border border-[#1F2937] shadow-[0_-12px_34px_rgba(0,0,0,0.55)]',
    keyDefaultClass:
      'bg-[#1F2937] hover:bg-[#374151] text-[#F9FAFB] border-b-[#090D16]',
    keyCorrectClass:
      'bg-[#00F5A0] hover:bg-[#34D399] text-[#022C22] border-b-[#059669] font-bold',
    keyPresentClass:
      'bg-[#FFD166] hover:bg-[#FDE68A] text-[#3B2300] border-b-[#D97706] font-bold',
    keyAbsentClass: 'bg-[#111827] text-[#6B7280] border-b-[#05080F]',
    keyBackspaceClass:
      'bg-[#374151] hover:bg-[#4B5563] text-[#F9FAFB] border-b-[#111827]',
    enterReadyClass:
      'bg-gradient-to-r from-[#00F5A0] to-[#00D9F5] hover:brightness-105 text-[#022C22] border-b-[#047857] shadow-[0_6px_18px_rgba(0,245,160,0.32)]',
    enterIdleClass:
      'bg-gradient-to-r from-[#00F5A0]/80 to-[#00D9F5]/80 hover:brightness-105 text-[#022C22] border-b-[#047857]',
    sideCardClass:
      'bg-[#111827]/90 backdrop-blur-md border border-[#00F5A0]/25 shadow-[0_16px_40px_-14px_rgba(0,0,0,0.6)] text-[#F0FDF4]',
    sideSubCardClass: 'bg-[#0C1220] border border-[#1F2937]',
    sideDividerClass: 'border-[#1F2937]',
    sideTitleClass: 'text-[#F0FDF4]',
    sideMutedClass: 'text-[#9CA3AF]',
    toastClass: 'bg-[#111827] border border-[#00F5A0]/55 text-[#F0FDF4]',
  },
  {
    id: 'sunset',
    name: 'Sunset',
    price: COIN_ECONOMY_CONFIG.store.themePrices.sunset,
    ownedByDefault: false,
    previewBg: '#1C1224',
    previewTile: '#F59E0B',
    previewKey: '#362242',
    canvasBg: '#1C1224',
    canvasGridOverlay: true,
    headerCircleBtnClass:
      'bg-[#281933] hover:bg-[#362242] border border-[#F59E0B]/35 text-[#FFF7ED] shadow-sm',
    headerWordmarkClass: 'text-[#FBBF24]',
    headerRightPillClass:
      'bg-[#281933]/95 hover:bg-[#362242] border border-[#F59E0B]/40 text-[#FFF7ED] shadow-sm',
    headerAvatarCircleClass: 'bg-[#362242] text-[#FBBF24]',
    headerTextClass: 'text-[#FFF7ED]',
    headerSubtleTextClass: 'text-[#D8B4FE]',
    headerMeterTrackClass: 'bg-[#22152C] border-[#4A2E5A]',
    headerStreakTextClass: 'text-[#FBBF24]',
    headerHintTextClass: 'text-[#FB7185]',
    gridShellClass:
      'bg-[#281933]/90 backdrop-blur-md border-2 border-[#4A2E5A] shadow-[0_20px_48px_-14px_rgba(245,158,11,0.18)]',
    tileCorrectClass:
      'bg-[#F59E0B] border-[#FCD34D] text-[#2A1700] shadow-[0_3px_10px_rgba(245,158,11,0.3)]',
    tilePresentClass:
      'bg-[#FB7185] border-[#FDA4AF] text-[#2D0612] shadow-[0_3px_10px_rgba(251,113,133,0.28)]',
    tileAbsentClass: 'bg-[#3D274B] border-[#533666] text-[#F3E8FF]',
    tileTbdClass: 'bg-[#362242] border-[#FBBF24]/55 text-[#FFF7ED]',
    tileEmptyClass: 'bg-[#21142B] border-[#4A2E5A] text-[#D8B4FE]',
    tileCursorClass:
      'bg-[#2D1C3A] border-[#FBBF24] text-[#FFF7ED] shadow-[0_0_0_2px_rgba(251,191,36,0.26)]',
    cursorBarClass: 'bg-[#FBBF24]',
    emptyDashClass: 'bg-[#D8B4FE]/35',
    hintBadgeClass: 'bg-[#2A1700]/85 text-[#FCD34D]',
    keyboardShellClass:
      'bg-[#21142B]/95 border-t border-x lg:border border-[#4A2E5A] shadow-[0_-12px_34px_rgba(0,0,0,0.5)]',
    keyDefaultClass:
      'bg-[#362242] hover:bg-[#492F59] text-[#FFF7ED] border-b-[#170D1E]',
    keyCorrectClass:
      'bg-[#F59E0B] hover:bg-[#FBBF24] text-[#2A1700] border-b-[#B45309] font-bold',
    keyPresentClass:
      'bg-[#FB7185] hover:bg-[#FDA4AF] text-[#2D0612] border-b-[#BE123C] font-bold',
    keyAbsentClass: 'bg-[#22152C] text-[#9D84B7] border-b-[#140B1B]',
    keyBackspaceClass:
      'bg-[#4A2E5A] hover:bg-[#5E3B73] text-[#FFF7ED] border-b-[#22152C]',
    enterReadyClass:
      'bg-gradient-to-r from-[#F59E0B] to-[#FB7185] hover:brightness-105 text-[#2A1700] border-b-[#B45309] shadow-[0_6px_18px_rgba(245,158,11,0.3)]',
    enterIdleClass:
      'bg-gradient-to-r from-[#F59E0B]/80 to-[#FB7185]/80 hover:brightness-105 text-[#2A1700] border-b-[#B45309]',
    sideCardClass:
      'bg-[#281933]/88 backdrop-blur-md border border-[#4A2E5A] shadow-[0_16px_40px_-14px_rgba(0,0,0,0.55)] text-[#FFF7ED]',
    sideSubCardClass: 'bg-[#21142B] border border-[#4A2E5A]',
    sideDividerClass: 'border-[#4A2E5A]',
    sideTitleClass: 'text-[#FFF7ED]',
    sideMutedClass: 'text-[#D8B4FE]',
    toastClass: 'bg-[#281933] border border-[#FBBF24]/55 text-[#FFF7ED]',
  },
  {
    id: 'ocean',
    name: 'Ocean',
    price: COIN_ECONOMY_CONFIG.store.themePrices.ocean,
    ownedByDefault: false,
    previewBg: '#081B26',
    previewTile: '#06B6D4',
    previewKey: '#163242',
    canvasBg: '#081B26',
    canvasGridOverlay: true,
    headerCircleBtnClass:
      'bg-[#0F2938] hover:bg-[#163242] border border-[#06B6D4]/35 text-[#ECFEFF] shadow-sm',
    headerWordmarkClass: 'text-[#22D3EE]',
    headerRightPillClass:
      'bg-[#0F2938]/95 hover:bg-[#163242] border border-[#06B6D4]/40 text-[#ECFEFF] shadow-sm',
    headerAvatarCircleClass: 'bg-[#163242] text-[#22D3EE]',
    headerTextClass: 'text-[#ECFEFF]',
    headerSubtleTextClass: 'text-[#93C5FD]',
    headerMeterTrackClass: 'bg-[#0B222F] border-[#1D4357]',
    headerStreakTextClass: 'text-[#22D3EE]',
    headerHintTextClass: 'text-[#FBBF24]',
    gridShellClass:
      'bg-[#0F2938]/90 backdrop-blur-md border-2 border-[#1D4357] shadow-[0_20px_48px_-14px_rgba(6,182,212,0.2)]',
    tileCorrectClass:
      'bg-[#06B6D4] border-[#67E8F9] text-[#02242D] shadow-[0_3px_10px_rgba(6,182,212,0.3)]',
    tilePresentClass:
      'bg-[#FBBF24] border-[#FDE68A] text-[#2A1700] shadow-[0_3px_10px_rgba(251,191,36,0.28)]',
    tileAbsentClass: 'bg-[#1D3C4E] border-[#2B5268] text-[#CFFAFE]',
    tileTbdClass: 'bg-[#163242] border-[#22D3EE]/55 text-[#ECFEFF]',
    tileEmptyClass: 'bg-[#0A1F2B] border-[#1D4357] text-[#93C5FD]',
    tileCursorClass:
      'bg-[#112E3E] border-[#22D3EE] text-[#ECFEFF] shadow-[0_0_0_2px_rgba(34,211,238,0.26)]',
    cursorBarClass: 'bg-[#22D3EE]',
    emptyDashClass: 'bg-[#93C5FD]/35',
    hintBadgeClass: 'bg-[#02242D]/85 text-[#67E8F9]',
    keyboardShellClass:
      'bg-[#0C212E]/95 border-t border-x lg:border border-[#1D4357] shadow-[0_-12px_34px_rgba(0,0,0,0.5)]',
    keyDefaultClass:
      'bg-[#163242] hover:bg-[#1F4459] text-[#ECFEFF] border-b-[#05131B]',
    keyCorrectClass:
      'bg-[#06B6D4] hover:bg-[#22D3EE] text-[#02242D] border-b-[#0E7490] font-bold',
    keyPresentClass:
      'bg-[#FBBF24] hover:bg-[#FCD34D] text-[#2A1700] border-b-[#B45309] font-bold',
    keyAbsentClass: 'bg-[#0B202C] text-[#64889E] border-b-[#040E14]',
    keyBackspaceClass:
      'bg-[#1E4357] hover:bg-[#285670] text-[#ECFEFF] border-b-[#0B202C]',
    enterReadyClass:
      'bg-gradient-to-r from-[#06B6D4] to-[#2DD4BF] hover:brightness-105 text-[#02242D] border-b-[#0E7490] shadow-[0_6px_18px_rgba(6,182,212,0.3)]',
    enterIdleClass:
      'bg-gradient-to-r from-[#06B6D4]/80 to-[#2DD4BF]/80 hover:brightness-105 text-[#02242D] border-b-[#0E7490]',
    sideCardClass:
      'bg-[#0F2938]/88 backdrop-blur-md border border-[#1D4357] shadow-[0_16px_40px_-14px_rgba(0,0,0,0.55)] text-[#ECFEFF]',
    sideSubCardClass: 'bg-[#0A1F2B] border border-[#1D4357]',
    sideDividerClass: 'border-[#1D4357]',
    sideTitleClass: 'text-[#ECFEFF]',
    sideMutedClass: 'text-[#93C5FD]',
    toastClass: 'bg-[#0F2938] border border-[#22D3EE]/55 text-[#ECFEFF]',
  },
];

export function getBoardTheme(themeId: BoardThemeId): BoardThemeDefinition {
  return BOARD_THEMES.find((t) => t.id === themeId) ?? BOARD_THEMES[0];
}

export interface CoinPackDefinition {
  id: string;
  coins: number;
  priceInr: string;
  bestValue?: boolean;
}

export const COIN_PACKS: readonly CoinPackDefinition[] = COIN_ECONOMY_CONFIG.store.coinPacks;

export interface AvatarDefinition {
  id: AvatarId;
  name: string;
  price: number;
  freeByDefault: boolean;
  currency?: 'coins' | 'stars';
  starsPrice?: number;
  starsLocked?: boolean;
}

export const DEFAULT_AVATAR_ID: AvatarId = 'headset_boy';
export const FREE_STARTER_AVATAR_IDS: readonly AvatarId[] = ['headset_boy', 'headset_girl'];

const LEGACY_AVATAR_ALIASES: Readonly<Record<string, AvatarId>> = {
  headset: 'headset_boy',
  gamer: 'headset_girl',
  cyber: 'cyber_boy',
};

export const AVATAR_CATALOG: readonly AvatarDefinition[] = [
  {
    id: 'headset_boy',
    name: 'Headset Boy',
    price: COIN_ECONOMY_CONFIG.store.avatarPrices.headset_boy,
    freeByDefault: true,
    currency: 'coins',
  },
  {
    id: 'headset_girl',
    name: 'Headset Girl',
    price: COIN_ECONOMY_CONFIG.store.avatarPrices.headset_girl,
    freeByDefault: true,
    currency: 'coins',
  },
  {
    id: 'cyber_girl',
    name: 'Cyber Girl',
    price: COIN_ECONOMY_CONFIG.store.avatarPrices.cyber_girl,
    freeByDefault: false,
    currency: 'coins',
  },
  {
    id: 'cyber_boy',
    name: 'Cyber Boy',
    price: COIN_ECONOMY_CONFIG.store.avatarPrices.cyber_boy,
    freeByDefault: false,
    currency: 'coins',
  },
  {
    id: 'astronaut',
    name: 'Astronaut',
    price: COIN_ECONOMY_CONFIG.store.avatarPrices.astronaut,
    freeByDefault: false,
    currency: 'coins',
  },
  {
    id: 'owl',
    name: 'Owl',
    price: COIN_ECONOMY_CONFIG.store.avatarPrices.owl,
    freeByDefault: false,
    currency: 'stars',
    starsPrice: COIN_ECONOMY_CONFIG.store.avatarStarsPrices.owl,
    starsLocked: true,
  },
  {
    id: 'dragon_knight',
    name: 'Dragon Knight',
    price: COIN_ECONOMY_CONFIG.store.avatarPrices.dragon_knight,
    freeByDefault: false,
    currency: 'stars',
    starsPrice: COIN_ECONOMY_CONFIG.store.avatarStarsPrices.dragon_knight,
    starsLocked: true,
  },
];

export function resolveAvatarId(raw: string | null | undefined): AvatarId {
  if (!raw || typeof raw !== 'string') return DEFAULT_AVATAR_ID;
  const trimmed = raw.trim();
  if (trimmed in LEGACY_AVATAR_ALIASES) {
    return LEGACY_AVATAR_ALIASES[trimmed];
  }
  const match = AVATAR_CATALOG.find((a) => a.id === trimmed);
  return match ? match.id : DEFAULT_AVATAR_ID;
}

export function isStarsLockedAvatar(id: AvatarId): boolean {
  const def = getAvatarDefinition(id);
  return Boolean(def?.starsLocked || def?.currency === 'stars');
}

export function sortStoreAvatars(
  ownedAvatars: readonly AvatarId[]
): AvatarDefinition[] {
  const ownedSet = new Set<AvatarId>([...FREE_STARTER_AVATAR_IDS, ...ownedAvatars]);
  const unownedCoin: AvatarDefinition[] = [];
  const starLocked: AvatarDefinition[] = [];
  const owned: AvatarDefinition[] = [];

  for (const avatar of AVATAR_CATALOG) {
    if (avatar.starsLocked || avatar.currency === 'stars') {
      starLocked.push(avatar);
    } else if (ownedSet.has(avatar.id)) {
      owned.push(avatar);
    } else {
      unownedCoin.push(avatar);
    }
  }

  return [...unownedCoin, ...starLocked, ...owned];
}

export function getOwnedAvatarCatalog(
  ownedAvatars: readonly AvatarId[]
): AvatarDefinition[] {
  return AVATAR_CATALOG.filter(
    (avatar) =>
      !avatar.starsLocked &&
      avatar.currency !== 'stars' &&
      ownedAvatars.includes(avatar.id)
  );
}

export const DEFAULT_THEME_ID: BoardThemeId = 'midnight';

export function isThemeOwned(
  themeId: BoardThemeId,
  ownedThemes: readonly BoardThemeId[]
): boolean {
  return themeId === DEFAULT_THEME_ID || ownedThemes.includes(themeId);
}

/**
 * Orders Store Board Themes:
 * 1. Unbought themes first (in original catalog order)
 * 2. Owned themes last (free default Midnight always counts as owned)
 */
export function sortStoreThemes(
  ownedThemes: readonly BoardThemeId[]
): BoardThemeDefinition[] {
  const unowned: BoardThemeDefinition[] = [];
  const owned: BoardThemeDefinition[] = [];

  for (const theme of BOARD_THEMES) {
    if (isThemeOwned(theme.id, ownedThemes)) {
      owned.push(theme);
    } else {
      unowned.push(theme);
    }
  }

  return [...unowned, ...owned];
}

/**
 * Returns only owned themes for Settings (Midnight is always included),
 * placing the currently active theme first in the list.
 */
export function getOwnedThemeCatalog(
  ownedThemes: readonly BoardThemeId[],
  activeTheme: BoardThemeId
): BoardThemeDefinition[] {
  const owned = BOARD_THEMES.filter((theme) => isThemeOwned(theme.id, ownedThemes));
  const resolvedActiveId = owned.some((t) => t.id === activeTheme)
    ? activeTheme
    : DEFAULT_THEME_ID;

  const activeItems = owned.filter((theme) => theme.id === resolvedActiveId);
  const rest = owned.filter((theme) => theme.id !== resolvedActiveId);
  return [...activeItems, ...rest];
}

export function getThemeDefinition(id: BoardThemeId): BoardThemeDefinition | undefined {
  return BOARD_THEMES.find((t) => t.id === id);
}

export function getAvatarDefinition(id: AvatarId): AvatarDefinition | undefined {
  return AVATAR_CATALOG.find((a) => a.id === id);
}

export function getCoinPackDefinition(id: string): CoinPackDefinition | undefined {
  return COIN_PACKS.find((p) => p.id === id);
}
