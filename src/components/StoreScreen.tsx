import React, { useEffect, useRef, useState } from 'react';
import {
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
  COIN_PACKS,
  FREE_STARTER_AVATAR_IDS,
  STREAK_FREEZE_PRICE,
  isThemeOwned,
  sortStoreAvatars,
  sortStoreThemes,
} from '../game/storeCatalog';
import {
  STAR_COIN_PACKS,
  StarCatalogItem,
  getStarCatalogItem,
} from '../game/starPayments';
import { StorePurchaseError } from '../game/statsManager';
import {
  STARS_DEBUG_ERRORS, // TEMP-DEBUG-STARS
  checkStarOrderStatusRemote,
  createStarInvoiceRemote,
} from '../services/supabase/dailylexApi';
import { openTelegramInvoice } from '../services/telegram/telegramApp';
import { CoinIcon } from './CoinIcon';
import { DailyLexLogo } from './DailyLexLogo';
import { PlayerAvatar } from './PlayerAvatar';
import { StarsTermsModal } from './StarsTermsModal';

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
  paymentsEnabled?: boolean;
  starsTermsAcceptedAt?: string | null;
  isPreviewMode?: boolean;
  onPreviewBlocked?: () => void;
  onAcceptStarsTerms?: () => Promise<boolean>;
  onRefreshStarOrders?: () => Promise<void>;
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
  onEquipTheme: _onEquipTheme,
  onPurchaseAvatar,
  onEquipAvatar: _onEquipAvatar,
  onPurchaseStreakFreeze,
  onPurchaseCoinPack: _onPurchaseCoinPack,
  onInsufficientCoins,
  paymentsEnabled = false,
  starsTermsAcceptedAt = null,
  isPreviewMode = false,
  onPreviewBlocked,
  onAcceptStarsTerms,
  onRefreshStarOrders,
}: StoreScreenProps) {
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingPurchase, setPendingPurchase] = useState<PendingPurchase | null>(null);
  const [purchaseStep, setPurchaseStep] = useState<StorePurchaseModalStep>('confirm');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingStarItemId, setPendingStarItemId] = useState<string | null>(null);
  const [termsModalItem, setTermsModalItem] = useState<StarCatalogItem | null>(null);
  const [isAcceptingTerms, setIsAcceptingTerms] = useState(false);
  const [statusCheckOrder, setStatusCheckOrder] = useState<{
    orderId: string;
    itemTitle: string;
  } | null>(null);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [slowNetworkHint, setSlowNetworkHint] = useState(false);
  const purchaseLockRef = useRef(false);
  const starLockRef = useRef(false);
  const slowTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const coinPacksRef = useRef<HTMLElement | null>(null);
  const streakProtectionRef = useRef<HTMLElement | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (slowTimerRef.current !== null) {
        window.clearTimeout(slowTimerRef.current);
      }
    };
  }, []);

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

  const showNotice = (msg: string, durationMs = 2400) => { // TEMP-DEBUG-STARS
    setNotice(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
    }, durationMs); // TEMP-DEBUG-STARS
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

  const clearSlowTimer = () => {
    if (slowTimerRef.current !== null) {
      window.clearTimeout(slowTimerRef.current);
      slowTimerRef.current = null;
    }
    setSlowNetworkHint(false);
  };

  const pollOrderDelivery = async (
    orderId: string,
    itemTitle: string,
    delaysMs: number[] = [0, 1500, 3000, 6000]
  ): Promise<boolean> => {
    for (const delay of delaysMs) {
      if (!isMountedRef.current) return false;
      if (delay > 0) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, delay));
      }
      if (!isMountedRef.current) return false;
      try {
        const res = await checkStarOrderStatusRemote(orderId);
        if (res.order.status === 'delivered') {
          setStatusCheckOrder(null);
          await onRefreshStarOrders?.();
          return true;
        }
        if (res.order.status === 'refunded' || res.order.status === 'failed' || res.order.status === 'cancelled') {
          setStatusCheckOrder(null);
          showNotice('Payment could not be completed. Please try again.');
          return false;
        }
      } catch {
        // Keep polling gracefully on transient network failure
      }
    }
    if (isMountedRef.current) {
      setStatusCheckOrder({ orderId, itemTitle });
      showNotice('Payment is confirming. Tap Check payment status.');
    }
    return false;
  };

  const startStarInvoiceFlow = async (item: StarCatalogItem) => {
    if (starLockRef.current || pendingStarItemId) return;
    starLockRef.current = true;
    setPendingStarItemId(item.itemId);
    setSlowNetworkHint(false);
    if (slowTimerRef.current !== null) {
      window.clearTimeout(slowTimerRef.current);
    }
    slowTimerRef.current = window.setTimeout(() => {
      if (isMountedRef.current) setSlowNetworkHint(true);
    }, 8000);

    try {
      const invoice = await createStarInvoiceRemote(item.itemId);
      clearSlowTimer();
      setStatusCheckOrder({ orderId: invoice.orderId, itemTitle: item.title });

      const invoiceStatus = await openTelegramInvoice(invoice.invoiceLink);
      if (!isMountedRef.current) return;

      if (invoiceStatus === 'cancelled') {
        setStatusCheckOrder(null);
        showNotice('Payment cancelled. No Stars were charged.');
        return;
      }
      if (invoiceStatus === 'failed') {
        setStatusCheckOrder(null);
        showNotice('Payment could not be completed. Please try again.');
        return;
      }
      // For 'paid', 'pending', or 'unavailable': NEVER credit locally — verify with server only
      await pollOrderDelivery(invoice.orderId, item.title);
    } catch (err) {
      clearSlowTimer();
      const rawMsg = err instanceof Error ? err.message.toLowerCase() : '';
      if (rawMsg.includes('already_owned') || rawMsg.includes('already own')) {
        showNotice('Already owned');
      } else if (rawMsg.includes('payments_disabled') || rawMsg.includes('coming soon')) {
        showNotice('Payments are not enabled yet.');
      } else {
        if (STARS_DEBUG_ERRORS) { // TEMP-DEBUG-STARS
          const debugErr = err as { name?: string; message?: string; debugStatus?: number; debugBody?: string }; // TEMP-DEBUG-STARS
          const errName = typeof debugErr?.name === 'string' && debugErr.name ? debugErr.name : 'Error'; // TEMP-DEBUG-STARS
          const errMsg = (typeof debugErr?.message === 'string' && debugErr.message ? debugErr.message : String(err)).replace(/\s+/g, ' ').trim(); // TEMP-DEBUG-STARS
          const shortBody = typeof debugErr?.debugBody === 'string' ? debugErr.debugBody.slice(0, 150) : ''; // TEMP-DEBUG-STARS
          const statusPart = debugErr?.debugStatus !== undefined ? ` (status ${debugErr.debugStatus}${shortBody && !errMsg.includes(shortBody) ? `: ${shortBody}` : ''})` : ''; // TEMP-DEBUG-STARS
          showNotice(`Could not start payment. [DEBUG] ${errName}: ${errMsg}${statusPart}`, 10000); // TEMP-DEBUG-STARS
        } else { // TEMP-DEBUG-STARS
          showNotice('Could not start payment. Please try again.');
        } // TEMP-DEBUG-STARS
      }
    } finally {
      clearSlowTimer();
      starLockRef.current = false;
      if (isMountedRef.current) setPendingStarItemId(null);
    }
  };

  const handleRequestStarPurchase = (item: StarCatalogItem) => {
    if (isPreviewMode) {
      onPreviewBlocked?.();
      return;
    }
    if (!paymentsEnabled) {
      showNotice('Coming soon with Telegram Stars.');
      return;
    }
    if (starLockRef.current || pendingStarItemId) return;
    if (!starsTermsAcceptedAt) {
      setTermsModalItem(item);
      return;
    }
    void startStarInvoiceFlow(item);
  };

  const handleConfirmTermsAndBuy = async () => {
    if (!termsModalItem || isAcceptingTerms) return;
    setIsAcceptingTerms(true);
    try {
      const ok = onAcceptStarsTerms ? await onAcceptStarsTerms() : false;
      if (!ok) {
        showNotice('Could not save Terms agreement. Please try again.');
        return;
      }
      const nextItem = termsModalItem;
      setTermsModalItem(null);
      await startStarInvoiceFlow(nextItem);
    } finally {
      if (isMountedRef.current) setIsAcceptingTerms(false);
    }
  };

  const handleManualStatusCheck = async () => {
    if (!statusCheckOrder || isCheckingStatus) return;
    setIsCheckingStatus(true);
    try {
      const delivered = await pollOrderDelivery(
        statusCheckOrder.orderId,
        statusCheckOrder.itemTitle,
        [0]
      );
      if (!delivered && isMountedRef.current) {
        showNotice('Still waiting for Telegram confirmation.');
      }
    } finally {
      if (isMountedRef.current) setIsCheckingStatus(false);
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
            onClick={() => { // TEMP-DEBUG-STARS
              if (!STARS_DEBUG_ERRORS || !notice.includes('[DEBUG]')) return; // TEMP-DEBUG-STARS
              if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current); // TEMP-DEBUG-STARS
              setNotice(null); // TEMP-DEBUG-STARS
            }} // TEMP-DEBUG-STARS
            className={
              STARS_DEBUG_ERRORS && notice.includes('[DEBUG]') // TEMP-DEBUG-STARS
                ? 'pointer-events-auto cursor-pointer fixed top-16 left-1/2 -translate-x-1/2 z-40 w-[calc(100vw-24px)] max-w-[400px] px-4 py-2.5 rounded-2xl bg-[#171F33]/95 backdrop-blur-md border border-[#4EDEA3]/45 text-[#EEF0FF] font-home-body text-[12px] leading-snug font-semibold shadow-xl shadow-black/50 text-center break-words' // TEMP-DEBUG-STARS
                : 'pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-[#171F33]/95 backdrop-blur-md border border-[#4EDEA3]/45 text-[#EEF0FF] font-home-body text-[13px] font-semibold shadow-xl shadow-black/50 whitespace-nowrap'
            }
          >
            {notice}
          </div>
        )}

        {/* Main Content */}
        <div className="relative z-10 flex flex-col gap-4">
          {/* Header: Left 2x2 Logo + Store | Right Live Coin Pill + X Close */}
          <header className="flex items-center justify-between gap-2 animate-card-in">
            <div className="flex items-center gap-2.5">
              <DailyLexLogo size="sm" />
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

            <div className="flex gap-2.5 overflow-x-auto pb-1 snap-x" data-testid="store-themes-list">
              {sortStoreThemes(profile.ownedThemes).map((theme) => {
                const isOwned = isThemeOwned(theme.id, profile.ownedThemes);

                if (isOwned) {
                  return (
                    <div
                      key={theme.id}
                      data-testid={`theme-card-${theme.id}`}
                      aria-disabled="true"
                      aria-label={`${theme.name} theme, Owned`}
                      className="snap-start shrink-0 w-[152px] p-3 rounded-[20px] bg-[#171F33]/55 border border-[#283044]/70 flex flex-col gap-2 opacity-60 select-none cursor-default"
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
                      </div>

                      <div className="w-full min-h-[44px] rounded-[12px] flex items-center justify-center font-home-mono text-[12px] leading-[16px] font-semibold text-[#A3ABC4]">
                        Owned
                      </div>
                    </div>
                  );
                }

                return (
                  <article
                    key={theme.id}
                    data-testid={`theme-card-${theme.id}`}
                    className="snap-start shrink-0 w-[152px] p-3 rounded-[20px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] flex flex-col gap-2 transition-colors"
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
                      <Lock
                        className="w-3.5 h-3.5 text-[#A3ABC4] shrink-0"
                        aria-label="Locked"
                      />
                    </div>

                    <button
                      type="button"
                      data-testid={`theme-action-${theme.id}`}
                      onClick={() =>
                        requestCoinPurchase({
                          itemKind: 'theme',
                          itemName: `${theme.name} Theme`,
                          description:
                            'Unlock this board and keyboard style for your games. Equip owned themes in Settings.',
                          price: theme.price,
                          canEquip: false,
                          onConfirm: () => onPurchaseTheme(theme.id),
                        })
                      }
                      className="w-full min-h-[44px] rounded-[12px] bg-[#222A3D] hover:bg-[#2D3449] border border-[#283044] text-[#FFB95F] font-home-mono text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
                    >
                      <CoinIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>{theme.price}</span>
                    </button>
                  </article>
                );
              })}
            </div>
          </section>

          {/* 2. Coin Packs (Master-switched: 3 Stars packs when ON, Coming Soon when OFF) */}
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
                {paymentsEnabled ? 'Telegram Stars' : 'Coming Soon'}
              </span>
            </div>

            {statusCheckOrder && (
              <div
                data-testid="star-status-check-banner"
                className="p-3 rounded-[14px] bg-[#171F33]/90 border border-[#FFB95F]/45 flex items-center justify-between gap-2"
              >
                <span className="font-home-body text-[12px] leading-[16px] text-[#EEF0FF] truncate">
                  Checking {statusCheckOrder.itemTitle}
                </span>
                <button
                  type="button"
                  data-testid="star-check-status-btn"
                  disabled={isCheckingStatus}
                  onClick={() => void handleManualStatusCheck()}
                  className="shrink-0 min-h-[36px] px-3 rounded-[10px] bg-[#222A3D] hover:bg-[#2D3449] border border-[#FFB95F]/45 text-[#FFB95F] font-home-body text-[12px] font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isCheckingStatus ? 'Checking...' : 'Check payment status'}
                </button>
              </div>
            )}

            {slowNetworkHint && pendingStarItemId && (
              <p
                role="status"
                data-testid="star-slow-network-note"
                className="font-home-body text-[12px] leading-[16px] text-[#FFB95F]"
              >
                Taking longer than usual. Please wait a moment without tapping again.
              </p>
            )}

            {paymentsEnabled ? (
              <div className="grid grid-cols-1 gap-2" data-testid="star-coin-packs-list">
                {STAR_COIN_PACKS.map((pack) => {
                  const isBusy = pendingStarItemId === pack.itemId;
                  return (
                    <button
                      key={pack.itemId}
                      type="button"
                      disabled={pendingStarItemId !== null}
                      data-testid={`coin-pack-${pack.coinsAmount}`}
                      aria-label={`Buy ${pack.coinsAmount.toLocaleString('en-US')} coins for ${pack.starsAmount} Stars`}
                      onClick={() => handleRequestStarPurchase(pack)}
                      className={`relative min-h-[58px] px-3.5 py-2.5 rounded-[16px] bg-[#171F33]/85 hover:bg-[#222A3D] border ${
                        pack.bestValue ? 'border-[#4EDEA3]/55' : 'border-[#283044]'
                      } flex items-center justify-between gap-2 transition-all active:scale-[0.99] cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CoinIcon className="w-5 h-5 shrink-0" />
                        <div className="flex flex-col items-start min-w-0">
                          <span className="font-home-mono text-[15px] leading-[19px] font-bold text-[#EEF0FF] tabular-nums">
                            {pack.coinsAmount.toLocaleString('en-US')} Coins
                          </span>
                          {pack.bestValue && (
                            <span className="font-home-body text-[11px] leading-[14px] font-semibold text-[#4EDEA3]">
                              Popular pack
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1.5 min-w-[78px] justify-center px-3 py-1.5 rounded-full bg-[#222A3D] border border-[#FFB95F]/40 font-home-mono text-[13px] font-bold text-[#FFB95F] tabular-nums shrink-0">
                        {isBusy ? (
                          <span className="font-home-body text-[12px]">Opening...</span>
                        ) : (
                          <>
                            <Star className="w-3.5 h-3.5 fill-[#FFB95F] text-[#FFB95F] shrink-0" aria-hidden="true" />
                            <span>{pack.starsAmount}</span>
                          </>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2">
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
            )}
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
            <div className="grid grid-cols-4 gap-2" data-testid="store-avatars-grid">
              {sortStoreAvatars(profile.ownedAvatars).map((avatar) => {
                const isStarsLocked = Boolean(avatar.starsLocked || avatar.currency === 'stars');
                const isOwned =
                  FREE_STARTER_AVATAR_IDS.includes(avatar.id) ||
                  profile.ownedAvatars.includes(avatar.id);
                const starCatalogItem = isStarsLocked ? getStarCatalogItem(avatar.id) : null;
                const isStarBusy = isStarsLocked && pendingStarItemId === avatar.id;

                if (isOwned) {
                  return (
                    <div
                      key={avatar.id}
                      data-testid={`avatar-card-${avatar.id}`}
                      aria-disabled="true"
                      aria-label={`${avatar.name} avatar, Owned`}
                      className="p-2 rounded-[16px] bg-[#171F33]/55 border border-[#283044]/70 flex flex-col items-center justify-center gap-1.5 min-h-[84px] opacity-60 select-none cursor-default"
                    >
                      <PlayerAvatar
                        avatarId={avatar.id}
                        className="w-11 h-11 rounded-full object-cover"
                      />
                      <span className="font-home-mono text-[12px] leading-[16px] font-semibold text-[#A3ABC4]">
                        Owned
                      </span>
                    </div>
                  );
                }

                return (
                  <button
                    key={avatar.id}
                    type="button"
                    disabled={isStarsLocked && pendingStarItemId !== null}
                    data-testid={`avatar-card-${avatar.id}`}
                    aria-label={
                      isStarsLocked
                        ? paymentsEnabled
                          ? `Buy ${avatar.name} avatar for ${avatar.starsPrice ?? 0} Stars`
                          : `Locked ${avatar.name} avatar, ${avatar.starsPrice ?? 0} Stars, coming soon`
                        : `Locked ${avatar.name} avatar, ${avatar.price} coins`
                    }
                    onClick={() => {
                      if (isStarsLocked) {
                        if (!paymentsEnabled) {
                          showNotice('Coming soon with Telegram Stars.');
                          return;
                        }
                        if (starCatalogItem) {
                          handleRequestStarPurchase(starCatalogItem);
                        }
                        return;
                      }
                      requestCoinPurchase({
                        itemKind: 'avatar',
                        itemName: `${avatar.name} Avatar`,
                        description:
                          'Unlock this portrait for your profile and leaderboard badge. Equip owned avatars in Settings.',
                        price: avatar.price,
                        canEquip: false,
                        onConfirm: () => onPurchaseAvatar(avatar.id),
                      });
                    }}
                    className="p-2 rounded-[16px] bg-[#171F33]/80 border border-[#283044] hover:bg-[#222A3D] flex flex-col items-center justify-center gap-1.5 min-h-[84px] transition-all active:scale-95 cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
                  >
                    <div className="relative">
                      <PlayerAvatar
                        avatarId={avatar.id}
                        className="w-11 h-11 rounded-full object-cover opacity-70"
                      />
                      <span
                        className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#2D3449] border border-[#283044] text-[#EEF0FF] inline-flex items-center justify-center"
                        aria-hidden="true"
                      >
                        <Lock className="w-3 h-3" />
                      </span>
                    </div>
                    {isStarsLocked ? (
                      <span
                        data-testid={`avatar-stars-badge-${avatar.id}`}
                        className="inline-flex items-center gap-1 font-home-mono text-[12px] leading-[16px] font-semibold text-[#FFB95F] tabular-nums"
                      >
                        {isStarBusy ? (
                          <span className="font-home-body text-[11px]">...</span>
                        ) : (
                          <>
                            <Star
                              className="w-3.5 h-3.5 fill-[#FFB95F] text-[#FFB95F] shrink-0"
                              aria-hidden="true"
                            />
                            <span>{avatar.starsPrice}</span>
                          </>
                        )}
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

      {termsModalItem && (
        <StarsTermsModal
          itemName={termsModalItem.title}
          starsAmount={termsModalItem.starsAmount}
          isSubmitting={isAcceptingTerms}
          onConfirm={() => void handleConfirmTermsAndBuy()}
          onClose={() => {
            if (!isAcceptingTerms) setTermsModalItem(null);
          }}
        />
      )}
    </div>
  );
}
