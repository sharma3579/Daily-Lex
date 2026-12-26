import { TERMS_URL } from '../services/settings/settingsPreferences';

export type StarItemType = 'coin_pack' | 'avatar';

export type StarOrderStatus =
  | 'created'
  | 'pre_checkout_ok'
  | 'paid'
  | 'delivered'
  | 'expired'
  | 'cancelled'
  | 'refunded'
  | 'failed';

export type TelegramInvoiceCallbackStatus = 'paid' | 'cancelled' | 'failed' | 'pending';

export interface StarCatalogItem {
  itemId: 'coins_500' | 'coins_1500' | 'coins_3500' | 'owl' | 'dragon_knight';
  itemType: StarItemType;
  title: string;
  starsAmount: number;
  coinsAmount: number;
  bestValue?: boolean;
}

export interface UnnotifiedStarOrder {
  orderId: string;
  itemId: string;
  itemType: StarItemType;
  starsAmount: number;
  coinsAmount: number;
  deliveredAt: string | null;
}

export interface StarOrderStatusSnapshot {
  orderId: string;
  itemId: string;
  itemType: StarItemType;
  starsAmount: number;
  coinsAmount: number;
  status: StarOrderStatus;
  paidAt: string | null;
  deliveredAt: string | null;
  expiresAt: string | null;
  notifiedAt: string | null;
}

export const STARS_TERMS_OF_USE_URL = TERMS_URL;
export const STARS_CURRENCY = 'XTR';
export const STAR_ORDER_TTL_MS = 15 * 60_000;

export const STAR_CATALOG: readonly StarCatalogItem[] = [
  {
    itemId: 'coins_500',
    itemType: 'coin_pack',
    title: '500 DailyLex Coins',
    starsAmount: 25,
    coinsAmount: 500,
  },
  {
    itemId: 'coins_1500',
    itemType: 'coin_pack',
    title: '1,500 DailyLex Coins',
    starsAmount: 65,
    coinsAmount: 1500,
    bestValue: true,
  },
  {
    itemId: 'coins_3500',
    itemType: 'coin_pack',
    title: '3,500 DailyLex Coins',
    starsAmount: 140,
    coinsAmount: 3500,
  },
  {
    itemId: 'owl',
    itemType: 'avatar',
    title: 'Owl Avatar',
    starsAmount: 20,
    coinsAmount: 0,
  },
  {
    itemId: 'dragon_knight',
    itemType: 'avatar',
    title: 'Dragon Knight Avatar',
    starsAmount: 50,
    coinsAmount: 0,
  },
];

export const STAR_COIN_PACKS: readonly StarCatalogItem[] = STAR_CATALOG.filter(
  (item) => item.itemType === 'coin_pack'
);

export function getStarCatalogItem(itemId: string): StarCatalogItem | null {
  return STAR_CATALOG.find((item) => item.itemId === itemId) ?? null;
}

export function getStarPriceForCoinPack(itemId: string): number | null {
  const item = getStarCatalogItem(itemId);
  return item && item.itemType === 'coin_pack' ? item.starsAmount : null;
}

export function getStarOrderDisplayTitle(order: Pick<UnnotifiedStarOrder, 'itemId' | 'itemType' | 'coinsAmount'>): string {
  if (order.itemType === 'coin_pack') {
    return `${order.coinsAmount.toLocaleString('en-US')} Coins`;
  }
  const match = getStarCatalogItem(order.itemId);
  return match ? match.title : order.itemId;
}

export interface EvaluableStarOrder {
  id: string;
  player: number;
  itemId: string;
  itemType: StarItemType;
  starsAmount: number;
  coinsAmount: number;
  status: StarOrderStatus;
  expiresAtMs: number;
  invoiceLink: string | null;
  telegramPaymentChargeId: string | null;
}

export function isOpenStarOrder(order: EvaluableStarOrder, nowMs: number): boolean {
  return (
    (order.status === 'created' || order.status === 'pre_checkout_ok') &&
    order.expiresAtMs > nowMs
  );
}

/**
 * Pure mirror of the server-side create-star-invoice rules (for unit verification).
 */
export function evaluateCreateStarOrder(input: {
  paymentsEnabled: boolean;
  playerId: number;
  itemId: string;
  ownedAvatars: readonly string[];
  existingOrders: readonly EvaluableStarOrder[];
  nowMs: number;
}):
  | { ok: true; action: 'reuse'; order: EvaluableStarOrder }
  | { ok: true; action: 'create'; item: StarCatalogItem }
  | { ok: false; reason: 'payments_disabled' | 'invalid_item' | 'already_owned' } {
  if (!input.paymentsEnabled) {
    return { ok: false, reason: 'payments_disabled' };
  }
  const item = getStarCatalogItem(input.itemId);
  if (!item) {
    return { ok: false, reason: 'invalid_item' };
  }
  if (item.itemType === 'avatar' && input.ownedAvatars.includes(item.itemId)) {
    return { ok: false, reason: 'already_owned' };
  }
  const openExisting = input.existingOrders.find(
    (order) =>
      order.player === input.playerId &&
      order.itemId === item.itemId &&
      isOpenStarOrder(order, input.nowMs)
  );
  if (openExisting && openExisting.invoiceLink) {
    return { ok: true, action: 'reuse', order: openExisting };
  }
  return { ok: true, action: 'create', item };
}

/**
 * Pure mirror of the server-side pre_checkout_query checks (for unit verification).
 */
export function evaluatePreCheckout(input: {
  paymentsEnabled: boolean;
  order: EvaluableStarOrder | null;
  payerId: number;
  currency: string;
  totalAmount: number;
  ownedAvatars: readonly string[];
  nowMs: number;
}):
  | { ok: true }
  | {
      ok: false;
      reason:
        | 'payments_disabled'
        | 'order_not_found'
        | 'user_mismatch'
        | 'order_not_open'
        | 'order_expired'
        | 'currency_mismatch'
        | 'amount_mismatch'
        | 'already_owned';
    } {
  if (!input.paymentsEnabled) return { ok: false, reason: 'payments_disabled' };
  if (!input.order) return { ok: false, reason: 'order_not_found' };
  if (input.order.player !== input.payerId) return { ok: false, reason: 'user_mismatch' };
  if (input.order.status !== 'created' && input.order.status !== 'pre_checkout_ok') {
    return { ok: false, reason: 'order_not_open' };
  }
  if (input.order.expiresAtMs <= input.nowMs) return { ok: false, reason: 'order_expired' };
  if (input.currency !== STARS_CURRENCY) return { ok: false, reason: 'currency_mismatch' };
  if (input.totalAmount !== input.order.starsAmount) return { ok: false, reason: 'amount_mismatch' };
  if (input.order.itemType === 'avatar' && input.ownedAvatars.includes(input.order.itemId)) {
    return { ok: false, reason: 'already_owned' };
  }
  return { ok: true };
}

/**
 * Pure mirror of the server-side deliver_star_order checks (for unit verification).
 */
export function evaluateDeliverStarOrder(input: {
  order: EvaluableStarOrder | null;
  existingDeliveredChargeIds: ReadonlySet<string>;
  payerId: number;
  currency: string;
  totalAmount: number;
  chargeId: string;
  nowMs: number;
}):
  | { ok: true; duplicate: boolean; latePayment: boolean }
  | {
      ok: false;
      reason: 'order_not_found' | 'user_mismatch' | 'currency_mismatch' | 'amount_mismatch';
    } {
  if (input.existingDeliveredChargeIds.has(input.chargeId)) {
    return { ok: true, duplicate: true, latePayment: false };
  }
  if (!input.order) return { ok: false, reason: 'order_not_found' };
  if (input.order.status === 'delivered' || input.order.status === 'refunded') {
    return { ok: true, duplicate: true, latePayment: false };
  }
  if (input.order.player !== input.payerId) return { ok: false, reason: 'user_mismatch' };
  if (input.currency !== STARS_CURRENCY) return { ok: false, reason: 'currency_mismatch' };
  if (input.totalAmount !== input.order.starsAmount) return { ok: false, reason: 'amount_mismatch' };

  const latePayment =
    input.order.status === 'expired' || input.order.expiresAtMs <= input.nowMs;
  return { ok: true, duplicate: false, latePayment };
}

/**
 * Pure mirror of the server-side prepare_star_refund check (for unit verification).
 */
export function evaluatePrepareStarRefund(input: {
  order: EvaluableStarOrder | null;
  playerCoins: number;
}):
  | { ok: true }
  | { ok: false; reason: 'order_not_found' | 'already_refunded' | 'order_not_refundable' | 'insufficient_coins' } {
  if (!input.order) return { ok: false, reason: 'order_not_found' };
  if (input.order.status === 'refunded') return { ok: false, reason: 'already_refunded' };
  if (input.order.status !== 'delivered' || !input.order.telegramPaymentChargeId) {
    return { ok: false, reason: 'order_not_refundable' };
  }
  if (input.order.itemType === 'coin_pack' && input.playerCoins < input.order.coinsAmount) {
    return { ok: false, reason: 'insufficient_coins' };
  }
  return { ok: true };
}
