import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Home,
  Lock,
  Settings,
  Snowflake,
  Star,
  Store,
  Trophy,
  X,
} from 'lucide-react';
import { AvatarId, BoardThemeId, PlayerProfile } from '../game/lexEngine';
import {
  AVATAR_CATALOG,
  BOARD_THEMES,
  COIN_PACKS,
  STREAK_FREEZE_PRICE,
} from '../game/storeCatalog';
import { StorePurchaseError } from '../game/statsManager';
import { CoinIcon } from './CoinIcon';
import { PlayerAvatar } from './PlayerAvatar';

import {
  StorePurchaseItemKind,
  StorePurchaseModal,
  StorePurchaseModalStep,
} from './StorePurchaseModal';

type PurchaseResult = {
  success: boolean;
  error?: StorePurchaseError;
};

interface PendingPurchase {
  itemKind: StorePurchaseItemKind;
  itemName: string;
  description: string;
  price: number;
  priceLabel?: string;
  coinsToCredit?: number;
  canEquip: boolean;
  onConfirm: () => Promise<PurchaseResult> | PurchaseResult;
  onEquip?: () => void;
}

interface StoreScreenProps {
  profile: PlayerProfile;
  focusSection?: 'coin-packs' | 'streak-freeze' | null;
  onClearFocusSection?: () => void;
  onClose: () => void;
  onReturnHome: () => void;
  onOpenLeaderboard: () => void;
  onOpenSettings?: () => void;
  onPurchaseTheme: (themeId: BoardThemeId) => Promise<PurchaseResult> | PurchaseResult;
  onEquipTheme: (themeId: BoardThemeId) => Promise<boolean> | boolean;
  onPurchaseAvatar: (avatarId: AvatarId) => Promise<PurchaseResult> | PurchaseResult;
  onEquipAvatar: (avatarId: AvatarId) => Promise<boolean> | boolean;
  onPurchaseStreakFreeze: () => Promise<PurchaseResult> | PurchaseResult;
  onPurchaseCoinPack?: (packId: string) => Promise<PurchaseResult> | PurchaseResult;
  onInsufficientCoins?: (needed: number, current: number) => void;
}

export function StoreScreen({
  profile,
  focusSection = null,
  onClearFocusSection,
  onClose,
  onReturnHome,
  onOpenLeaderboard,
  onOpenSettings,
  onPurchaseTheme,
  onEquipTheme,
  onPurchaseAvatar,
  onEquipAvatar,
  onPurchaseStreakFreeze,
  onPurchaseCoinPack: _onPurchaseCoinPack,
  onInsufficientCoins,
}: StoreScreenProps) {
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingPurchase, setPendingPurchase] = useState<PendingPurchase | null>(null);
  const [purchaseStep, setPurchaseStep] = useState<StorePurchaseModalStep>('confirm');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const purchaseLockRef = useRef(false);
  const noticeTimerRef = useRef<number | null>(null);
  const coinPacksRef = useRef<HTMLElement | null>(null);
  const streakProtectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!focusSection) return;
    const id = window.requestAnimationFrame(() => {
      if (focusSection === 'coin-packs') {
        coinPacksRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        onClearFocusSection?.();
      } else if (focusSection === 'streak-freeze') {
        streakProtectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        onClearFocusSection?.();
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [focusSection, onClearFocusSection]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const showNotice = (msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
    }, 2400);
  };

  const closePurchaseModal = () => {
    if (isSubmitting || purchaseLockRef.current) return;
    setPendingPurchase(null);
    setPurchaseStep('confirm');
  };

  const requestCoinPurchase = (item: PendingPurchase) => {
    if (isSubmitting || purchaseLockRef.current) return;
    if (item.itemKind === 'coin_pack') return;
    if (profile.coins < item.price) {
      if (onInsufficientCoins) {
        onInsufficientCoins(item.price, profile.coins);
      } else {
        showNotice('Not enough coins');
      }
      return;
    }
    setPurchaseStep('confirm');
    setPendingPurchase(item);
  };

  const handleConfirmPurchase = async () => {
    if (!pendingPurchase || isSubmitting || purchaseLockRef.current) return;
    purchaseLockRef.current = true;
    setIsSubmitting(true);
    try {
      const res = await pendingPurchase.onConfirm();
      if (res.success) {
        setPurchaseStep('purchased');
      } else if (res.error === 'insufficient_coins') {
        const needed = pendingPurchase.price;
        setPendingPurchase(null);
        setPurchaseStep('confirm');
        if (onInsufficientCoins) {
          onInsufficientCoins(needed, profile.coins);
        } else {
          showNotice('Not enough coins');
        }
      } else if (res.error === 'already_owned') {
        setPendingPurchase(null);
        setPurchaseStep('confirm');
        showNotice('Already owned');
      } else if (res.error === 'save_failed') {
        setPendingPurchase(null);
        setPurchaseStep('confirm');
      } else {
        setPendingPurchase(null);
        setPurchaseStep('confirm');
        showNotice('Could not complete purchase');
      }
    } finally {
      purchaseLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-[var(--tg-viewport-stable-height,100dvh)] w-full bg-[#0B1326] bg-lex-grid text-[#EEF0FF] font-home-body antialiased selection:bg-[#10B981] selection:text-[#002113] flex justify-center overflow-x-hidden">
      <div className="relative min-h-[var(--tg-viewport-stable-height,100dvh)] w-full max-w-[430px] mx-auto flex flex-col justify-between overflow-hidden px-4 pt-3 pb-4">
        {/* Non-shifting floating Store toast */}
        {notice && (
          <div
            role="status"
            aria-live="polite"
            data-testid="store-notice"
            className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-[#171F33]/95 backdrop-blur-md border border-[#4EDEA3]/45 text-[#EEF0FF] font-home-body text-[13px] font-semibold shadow-xl shadow-black/50 whitespace-nowrap"
          >
            {notice}
          </div>
        )}

        {/* Main Content */}
        <div className="relative z-10 flex flex-col gap-4">
          {/* Header: Left 2x2 Logo + Store | Right Live Coin Pill + X Close */}
          <header className="flex items-center justify-between gap-2 animate-card-in">
            <div className="flex items-center gap-2.5">
              <div
                className="grid grid-cols-2 gap-0.5 p-1 rounded-[8px] bg-[#171F33] border border-[#283044] shadow-sm"
                aria-hidden="true"
              >
                <span className="w-2.5 h-2.5 rounded-[3px] bg-[#10B981]" />
                <span className="w-2.5 h-2.5 rounded-[3px] bg-[#F59E0B]" />
                <span className="w-2.5 h-2.5 rounded-[3px] bg-[#2D3449]" />
                <span className="w-2.5 h-2.5 rounded-[3px] bg-[#10B981]/60" />
              </div>
              <h1 className="font-home-display text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#EEF0FF]">
                Store
              </h1>
            </div>

            <div className="flex items-center gap-2">
              <span
                data-testid="store-coins"
                role="status"
                aria-label={`${profile.coins} coins`}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1 rounded-full bg-[#171F33]/85 backdrop-blur-md border border-[#283044] shadow-sm"
              >
                <CoinIcon className="w-4 h-4 shrink-0" />
                <span className="font-home-mono text-[14px] leading-[18px] font-bold text-[#EEF0FF] tabular-nums">
                  {profile.coins.toLocaleString('en-US')}
                </span>
              </span>

              <button
                type="button"
                onClick={onClose}
                data-testid="store-close"
                aria-label="Close Store"
                className="w-11 h-11 rounded-full bg-[#171F33]/90 hover:bg-[#222A3D] border border-[#283044] text-[#A3ABC4] hover:text-[#EEF0FF] inline-flex items-center justify-center transition-colors active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </header>

          {/* 1. Board Themes (Horizontal Swipeable Carousel) */}
          <section aria-labelledby="themes-heading" className="flex flex-col gap-2 animate-card-in">
            <div className="flex items-center justify-between">
              <h2
                id="themes-heading"
                className="font-home-display text-[16px] leading-[22px] font-bold text-[#EEF0FF]"
              >
                Board Themes
              </h2>
              <span className="font-home-body text-[12px] leading-[16px] font-semibold text-[#A3ABC4]">
                Swipe to preview
              </span>
            </div>

            <div className="flex gap-2.5 overflow-x-auto pb-1 snap-x">
              {BOARD_THEMES.map((theme) => {
                const isOwned = profile.ownedThemes.includes(theme.id);
                const isActive = profile.activeTheme === theme.id;

                return (
                  <article
                    key={theme.id}
                    data-testid={`theme-card-${theme.id}`}
                    data-selected={isActive ? 'true' : 'false'}
                    className={`snap-start shrink-0 w-[152px] p-3 rounded-[20px] bg-[#171F33]/80 backdrop-blur-md border flex flex-col gap-2 transition-colors ${
                      isActive
                        ? 'border-[#4EDEA3]/75 shadow-[0_0_0_1px_rgba(78,222,163,0.2)]'
                        : 'border-[#283044]'
                    }`}
                  >
                    {/* Mini tile + keyboard swatch */}
                    <div
                      className="p-2 rounded-[10px] border border-[#283044] flex flex-col gap-1.5"
                      style={{ backgroundColor: theme.previewBg }}
                    >
                      <div className="grid grid-cols-5 gap-1">
                        {[0, 1, 2, 3, 4].map((idx) => (
                          <span
                            key={idx}
                            className="h-3 rounded-[3px]"
                            style={{
                              backgroundColor:
                                idx === 0 || idx === 2 || (theme.id === 'neon' && idx === 3)
                                  ? theme.previewTile
                                  : theme.previewKey,
                            }}
                          />
                        ))}
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {[0, 1, 2, 3].map((idx) => (
                          <span
                            key={idx}
                            className="h-2 rounded-[3px]"
                            style={{
                              backgroundColor: idx === 1 ? theme.previewTile : theme.previewKey,
                            }}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-1">
                      <span className="font-home-display text-[13px] leading-[18px] font-semibold text-[#EEF0FF] whitespace-nowrap">
                        {theme.name}
                      </span>
                      {isActive ? (
                        <span className="inline-flex items-center gap-0.5 font-home-mono text-[11px] leading-[15px] font-semibold text-[#4EDEA3] shrink-0">
                          <Check className="w-3 h-3" aria-hidden="true" />
                          Active
                        </span>
                      ) : isOwned ? (
                        <span className="font-home-mono text-[11px] leading-[15px] font-semibold text-[#4EDEA3] shrink-0">
                          Owned
                        </span>
                      ) : (
                        <Lock
                          className="w-3.5 h-3.5 text-[#A3ABC4] shrink-0"
                          aria-label="Locked"
                        />
                      )}
                    </div>

                    {isOwned ? (
                      <button
                        type="button"
                        data-testid={`theme-action-${theme.id}`}
                        aria-pressed={isActive}
                        onClick={async () => {
                          const equipped = await onEquipTheme(theme.id);
                          if (equipped) {
                            showNotice(`${theme.name} theme active`);
                          }
                        }}
                        className={`w-full min-h-[44px] rounded-[12px] font-home-body text-[13px] font-bold transition-all active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${
                          isActive
                            ? 'bg-[#10B981] text-[#002113] shadow-sm shadow-[#10B981]/30'
                            : 'bg-[#222A3D] hover:bg-[#10B981] text-[#4EDEA3] hover:text-[#002113] border border-[#4EDEA3]/50'
                        }`}
                      >
                        Use
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-testid={`theme-action-${theme.id}`}
                        onClick={() =>
                          requestCoinPurchase({
                            itemKind: 'theme',
                            itemName: `${theme.name} Theme`,
                            description: 'Unlock this board and keyboard style for your games.',
                            price: theme.price,
                            canEquip: true,
                            onConfirm: () => onPurchaseTheme(theme.id),
                            onEquip: async () => {
                              const equipped = await onEquipTheme(theme.id);
                              if (equipped) {
                                showNotice(`${theme.name} theme active`);
                              }
                            },
                          })
                        }
                        className="w-full min-h-[44px] rounded-[12px] bg-[#222A3D] hover:bg-[#2D3449] border border-[#283044] text-[#FFB95F] font-home-mono text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
                      >
                        <CoinIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>{theme.price}</span>
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          </section>

          {/* 2. Coin Packs (Coming Soon — disabled until real payment is connected) */}
          <section
            ref={coinPacksRef}
            aria-labelledby="coins-heading"
            className="flex flex-col gap-2 animate-card-in"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="coins-heading"
                className="font-home-display text-[16px] leading-[22px] font-bold text-[#EEF0FF]"
              >
                Coin Packs
              </h2>
              <span className="font-home-body text-[12px] leading-[16px] font-semibold text-[#A3ABC4]">
                Coming Soon
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {COIN_PACKS.map((pack) => (
                <button
                  key={pack.id}
                  type="button"
                  disabled
                  aria-disabled="true"
                  data-testid={`coin-pack-${pack.coins}`}
                  aria-label={`${pack.coins.toLocaleString('en-US')} coins pack, coming soon`}
                  className="relative min-h-[56px] p-3 rounded-[16px] bg-[#131B2E]/70 border border-[#283044]/80 flex items-center justify-between gap-2 opacity-80 cursor-not-allowed select-none"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CoinIcon className="w-5 h-5 shrink-0 opacity-85" />
                    <span className="font-home-mono text-[14px] leading-[18px] font-bold text-[#EEF0FF]/90 tabular-nums">
                      {pack.coins.toLocaleString('en-US')}
                    </span>
                  </div>
                  <span className="font-home-body text-[11px] leading-[15px] font-semibold text-[#A3ABC4] whitespace-nowrap">
                    Coming Soon
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* 3. Streak Protection */}
          <section
            ref={streakProtectionRef}
            aria-labelledby="powerups-heading"
            className="flex flex-col gap-2 animate-card-in"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="powerups-heading"
                className="font-home-display text-[16px] leading-[22px] font-bold text-[#EEF0FF]"
              >
                Streak Protection
              </h2>
              {profile.streakFreezes > 0 && (
                <span className="font-home-mono text-[11px] font-semibold text-[#4EDEA3] tabular-nums">
                  Owned: {profile.streakFreezes}
                </span>
              )}
            </div>
            <button
              type="button"
              data-testid="buy-streak-freeze"
              onClick={() =>
                requestCoinPurchase({
                  itemKind: 'streak_freeze',
                  itemName: 'Streak Freeze',
                  description:
                    'Automatically protects 1 missed day so your daily streak stays intact.',
                  price: STREAK_FREEZE_PRICE,
                  canEquip: false,
                  onConfirm: () => onPurchaseStreakFreeze(),
                })
              }
              className="w-full min-h-[60px] px-3.5 py-3 rounded-[16px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] flex items-center justify-between gap-3 hover:bg-[#222A3D] active:scale-[0.98] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
            >
              <div className="flex items-center gap-3 text-left min-w-0">
                <div className="w-10 h-10 rounded-[12px] bg-[#10B981]/12 border border-[#4EDEA3]/30 flex items-center justify-center shrink-0">
                  <Snowflake className="w-5 h-5 text-[#4EDEA3]" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="font-home-display text-[14px] leading-[18px] font-bold text-[#EEF0FF]">
                    Streak Freeze
                  </p>
                  <p className="font-home-body text-[12px] leading-[16px] text-[#A3ABC4]">
                    Protects 1 missed day
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#222A3D] border border-[#283044] font-home-mono text-[13px] font-bold text-[#FFB95F] tabular-nums shrink-0">
                <CoinIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{STREAK_FREEZE_PRICE}</span>
              </span>
            </button>
          </section>

          {/* 4. Avatars Row */}
          <section aria-labelledby="avatars-heading" className="flex flex-col gap-2 animate-card-in">
            <h2
              id="avatars-heading"
              className="font-home-display text-[16px] leading-[22px] font-bold text-[#EEF0FF]"
            >
              Avatars
            </h2>
            <div className="grid grid-cols-4 gap-2">
              {AVATAR_CATALOG.map((avatar) => {
                const isStarsLocked = Boolean(avatar.starsLocked || avatar.currency === 'stars');
                const isOwned = !isStarsLocked && profile.ownedAvatars.includes(avatar.id);
                const isActive = !isStarsLocked && profile.activeAvatar === avatar.id;

                return (
                  <button
                    key={avatar.id}
                    type="button"
                    data-testid={`avatar-card-${avatar.id}`}
                    aria-pressed={isActive}
                    aria-label={
                      isStarsLocked
                        ? `Locked ${avatar.name} avatar, ${avatar.starsPrice ?? 0} Stars, coming soon`
                        : isActive
                        ? `${avatar.name} avatar, Active`
                        : isOwned
                        ? `${avatar.name} avatar, ${avatar.freeByDefault ? 'Free' : 'Owned'}`
                        : `Locked ${avatar.name} avatar, ${avatar.price} coins`
                    }
                    onClick={async () => {
                      if (isStarsLocked) {
                        showNotice('Coming soon with Telegram Stars.');
                        return;
                      }
                      if (isOwned) {
                        const equipped = await onEquipAvatar(avatar.id);
                        if (equipped) {
                          showNotice(`${avatar.name} avatar equipped!`);
                        }
                      } else {
                        requestCoinPurchase({
                          itemKind: 'avatar',
                          itemName: `${avatar.name} Avatar`,
                          description:
                            'Unlock this portrait for your profile and leaderboard badge.',
                          price: avatar.price,
                          canEquip: true,
                          onConfirm: () => onPurchaseAvatar(avatar.id),
                          onEquip: async () => {
                            const equipped = await onEquipAvatar(avatar.id);
                            if (equipped) {
                              showNotice(`${avatar.name} avatar equipped!`);
                            }
                          },
                        });
                      }
                    }}
                    className={`p-2 rounded-[16px] bg-[#171F33]/80 border flex flex-col items-center justify-center gap-1.5 min-h-[84px] transition-all active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${
                      isActive
                        ? 'border-[#4EDEA3]/75 shadow-[0_0_0_1px_rgba(78,222,163,0.2)]'
                        : 'border-[#283044] hover:bg-[#222A3D]'
                    }`}
                  >
                    <div className="relative">
                      <PlayerAvatar
                        avatarId={avatar.id}
                        className={`w-11 h-11 rounded-full object-cover ${
                          !isOwned ? 'opacity-70' : ''
                        }`}
                      />
                      {!isOwned && (
                        <span
                          className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#2D3449] border border-[#283044] text-[#EEF0FF] inline-flex items-center justify-center"
                          aria-hidden="true"
                        >
                          <Lock className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    {isStarsLocked ? (
                      <span
                        data-testid={`avatar-stars-badge-${avatar.id}`}
                        className="inline-flex items-center gap-1 font-home-mono text-[12px] leading-[16px] font-semibold text-[#FFB95F] tabular-nums"
                      >
                        <Star
                          className="w-3.5 h-3.5 fill-[#FFB95F] text-[#FFB95F] shrink-0"
                          aria-hidden="true"
                        />
                        <span>{avatar.starsPrice}</span>
                      </span>
                    ) : isActive ? (
                      <span className="font-home-mono text-[12px] leading-[16px] font-semibold text-[#4EDEA3]">
                        Active
                      </span>
                    ) : isOwned ? (
                      <span className="font-home-mono text-[12px] leading-[16px] font-semibold text-[#A3ABC4]">
                        {avatar.freeByDefault ? 'Free' : 'Owned'}
                      </span>
                    ) : (
                      <span className="font-home-mono text-[12px] leading-[16px] font-semibold text-[#FFB95F] tabular-nums">
                        {avatar.price}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Bottom Navigation Bar (Shell Parity with Home) */}
        <footer className="relative z-10 pt-3">
          <nav aria-label="Primary navigation">
            <div
              role="tablist"
              aria-label="Bottom navigation"
              className="grid grid-cols-4 gap-1 p-1.5 rounded-[20px] bg-[#131B2E]/95 backdrop-blur-md border border-[#283044] shadow-lg shadow-black/40"
            >
              <button
                type="button"
                role="tab"
                data-testid="store-nav-home"
                aria-selected="false"
                tabIndex={-1}
                onClick={onReturnHome}
                className="flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-[12px] text-[#A3ABC4] hover:text-[#EEF0FF] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <Home className="w-5 h-5" aria-hidden="true" />
                <span className="font-home-body text-[12px] leading-[16px] font-semibold">
                  Home
                </span>
              </button>

              <button
                type="button"
                role="tab"
                data-testid="store-nav-leaderboard"
                aria-selected="false"
                tabIndex={-1}
                onClick={onOpenLeaderboard}
                className="flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-[12px] text-[#A3ABC4] hover:text-[#EEF0FF] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <Trophy className="w-5 h-5" aria-hidden="true" />
                <span className="font-home-body text-[12px] leading-[16px] font-semibold">
                  Leaderboard
                </span>
              </button>

              <button
                type="button"
                role="tab"
                data-testid="store-nav-store"
                aria-selected="true"
                tabIndex={0}
                onClick={() => setNotice(null)}
                className="flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-[12px] bg-[#10B981]/15 text-[#4EDEA3] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <Store className="w-5 h-5" aria-hidden="true" />
                <span className="font-home-body text-[12px] leading-[16px] font-semibold">
                  Store
                </span>
              </button>

              <button
                type="button"
                role="tab"
                data-testid="store-nav-settings"
                aria-selected="false"
                tabIndex={-1}
                onClick={() => {
                  if (onOpenSettings) onOpenSettings();
                  else showNotice('Settings — Coming soon');
                }}
                className="flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-[12px] text-[#A3ABC4] hover:text-[#EEF0FF] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <Settings className="w-5 h-5" aria-hidden="true" />
                <span className="font-home-body text-[12px] leading-[16px] font-semibold">
                  Settings
                </span>
              </button>
            </div>
          </nav>
        </footer>
      </div>

      {/* Stitch Store Purchase Confirm & Purchased Modal */}
      {pendingPurchase && (
        <StorePurchaseModal
          itemKind={pendingPurchase.itemKind}
          itemName={pendingPurchase.itemName}
          description={pendingPurchase.description}
          price={pendingPurchase.price}
          priceLabel={pendingPurchase.priceLabel}
          coinsToCredit={pendingPurchase.coinsToCredit}
          currentCoins={profile.coins}
          step={purchaseStep}
          isSubmitting={isSubmitting}
          canEquip={pendingPurchase.canEquip}
          onConfirm={handleConfirmPurchase}
          onEquip={
            pendingPurchase.onEquip
              ? () => {
                  pendingPurchase.onEquip?.();
                  closePurchaseModal();
                }
              : undefined
          }
          onClose={closePurchaseModal}
        />
      )}
    </div>
  );
}
