import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  STAR_CATALOG,
  STAR_COIN_PACKS,
  STARS_CURRENCY,
  evaluateCreateStarOrder,
  evaluateDeliverStarOrder,
  evaluatePreCheckout,
  evaluatePrepareStarRefund,
  type EvaluableStarOrder,
} from './starPayments';
import { COIN_PACKS, getOwnedAvatarCatalog, sortStoreAvatars } from './storeCatalog';
import { buyAvatar, selectAvatar } from './statsManager';
import { DEFAULT_PROFILE } from './lexEngine';
import { STORAGE_SCHEMA_VERSION, type UserStatsRecord } from '../services/storage/types';

function makeOrder(overrides: Partial<EvaluableStarOrder> = {}): EvaluableStarOrder {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    player: 1001,
    itemId: 'coins_500',
    itemType: 'coin_pack',
    starsAmount: 25,
    coinsAmount: 500,
    status: 'created',
    expiresAtMs: 1_000_000,
    invoiceLink: 'https://t.me/$test_invoice',
    telegramPaymentChargeId: null,
    ...overrides,
  };
}

function makeProfile(overrides: Partial<UserStatsRecord> = {}): UserStatsRecord {
  return {
    ...DEFAULT_PROFILE,
    ownedThemes: [...DEFAULT_PROFILE.ownedThemes],
    ownedAvatars: [...DEFAULT_PROFILE.ownedAvatars],
    claimedStreakMilestones: [],
    claimedLevelRewards: [],
    claimedRankRewards: [],
    coinHistory: [],
    history: [],
    schemaVersion: STORAGE_SCHEMA_VERSION,
    userId: '1001',
    guessDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 },
    updatedAt: '',
    ...overrides,
  };
}

test('Star catalog matches exact coin packs and avatars pricing', () => {
  assert.equal(STAR_COIN_PACKS.length, 3);
  assert.deepEqual(
    STAR_COIN_PACKS.map((p) => [p.itemId, p.coinsAmount, p.starsAmount]),
    [
      ['coins_500', 500, 25],
      ['coins_1500', 1500, 65],
      ['coins_3500', 3500, 140],
    ]
  );
  const avatars = STAR_CATALOG.filter((i) => i.itemType === 'avatar');
  assert.deepEqual(
    avatars.map((a) => [a.itemId, a.starsAmount]),
    [
      ['owl', 20],
      ['dragon_knight', 50],
    ]
  );

  // Frontend COIN_PACKS must also contain only the same 3 packs (no 8,000 pack)
  assert.deepEqual(
    COIN_PACKS.map((p) => [p.id, p.coins]),
    [
      ['coins_500', 500],
      ['coins_1500', 1500],
      ['coins_3500', 3500],
    ]
  );
});

test('Master switch OFF refuses order creation and pre-checkout', () => {
  const createRes = evaluateCreateStarOrder({
    paymentsEnabled: false,
    playerId: 1001,
    itemId: 'coins_500',
    ownedAvatars: [],
    existingOrders: [],
    nowMs: 500_000,
  });
  assert.deepEqual(createRes, { ok: false, reason: 'payments_disabled' });

  const preRes = evaluatePreCheckout({
    paymentsEnabled: false,
    order: makeOrder(),
    payerId: 1001,
    currency: STARS_CURRENCY,
    totalAmount: 25,
    ownedAvatars: [],
    nowMs: 500_000,
  });
  assert.deepEqual(preRes, { ok: false, reason: 'payments_disabled' });
});

test('Double tap reuses existing open non-expired order and creates new order after expiry', () => {
  const existing = makeOrder({ expiresAtMs: 900_000 });
  const reused = evaluateCreateStarOrder({
    paymentsEnabled: true,
    playerId: 1001,
    itemId: 'coins_500',
    ownedAvatars: [],
    existingOrders: [existing],
    nowMs: 500_000,
  });
  assert.equal(reused.ok, true);
  if (reused.ok) {
    assert.equal(reused.action, 'reuse');
    assert.equal(reused.order.id, existing.id);
  }

  const afterExpiry = evaluateCreateStarOrder({
    paymentsEnabled: true,
    playerId: 1001,
    itemId: 'coins_500',
    ownedAvatars: [],
    existingOrders: [existing],
    nowMs: 900_001,
  });
  assert.equal(afterExpiry.ok, true);
  if (afterExpiry.ok) {
    assert.equal(afterExpiry.action, 'create');
  }
});

test('Already-owned avatar is rejected at invoice creation and pre-checkout', () => {
  const createRes = evaluateCreateStarOrder({
    paymentsEnabled: true,
    playerId: 1001,
    itemId: 'owl',
    ownedAvatars: ['headset_boy', 'owl'],
    existingOrders: [],
    nowMs: 500_000,
  });
  assert.deepEqual(createRes, { ok: false, reason: 'already_owned' });

  const preRes = evaluatePreCheckout({
    paymentsEnabled: true,
    order: makeOrder({ itemId: 'owl', itemType: 'avatar', starsAmount: 20, coinsAmount: 0 }),
    payerId: 1001,
    currency: STARS_CURRENCY,
    totalAmount: 20,
    ownedAvatars: ['headset_boy', 'owl'],
    nowMs: 500_000,
  });
  assert.deepEqual(preRes, { ok: false, reason: 'already_owned' });
});

test('Pre-checkout rejects wrong user, wrong currency, wrong amount, and expired order', () => {
  const order = makeOrder({ expiresAtMs: 600_000 });
  assert.deepEqual(
    evaluatePreCheckout({
      paymentsEnabled: true,
      order,
      payerId: 9999,
      currency: STARS_CURRENCY,
      totalAmount: 25,
      ownedAvatars: [],
      nowMs: 500_000,
    }),
    { ok: false, reason: 'user_mismatch' }
  );
  assert.deepEqual(
    evaluatePreCheckout({
      paymentsEnabled: true,
      order,
      payerId: 1001,
      currency: 'USD',
      totalAmount: 25,
      ownedAvatars: [],
      nowMs: 500_000,
    }),
    { ok: false, reason: 'currency_mismatch' }
  );
  assert.deepEqual(
    evaluatePreCheckout({
      paymentsEnabled: true,
      order,
      payerId: 1001,
      currency: STARS_CURRENCY,
      totalAmount: 1,
      ownedAvatars: [],
      nowMs: 500_000,
    }),
    { ok: false, reason: 'amount_mismatch' }
  );
  assert.deepEqual(
    evaluatePreCheckout({
      paymentsEnabled: true,
      order,
      payerId: 1001,
      currency: STARS_CURRENCY,
      totalAmount: 25,
      ownedAvatars: [],
      nowMs: 600_001,
    }),
    { ok: false, reason: 'order_expired' }
  );
});

test('Delivery is idempotent on duplicate charge ID and flags late payment after expiry', () => {
  const order = makeOrder({ status: 'expired', expiresAtMs: 600_000 });
  const late = evaluateDeliverStarOrder({
    order,
    existingDeliveredChargeIds: new Set(),
    payerId: 1001,
    currency: STARS_CURRENCY,
    totalAmount: 25,
    chargeId: 'tg_charge_1',
    nowMs: 700_000,
  });
  assert.deepEqual(late, { ok: true, duplicate: false, latePayment: true });

  const dup = evaluateDeliverStarOrder({
    order: makeOrder({ status: 'delivered' }),
    existingDeliveredChargeIds: new Set(['tg_charge_1']),
    payerId: 1001,
    currency: STARS_CURRENCY,
    totalAmount: 25,
    chargeId: 'tg_charge_1',
    nowMs: 700_000,
  });
  assert.deepEqual(dup, { ok: true, duplicate: true, latePayment: false });
});

test('Refund checks player balance before calling Telegram refund', () => {
  const deliveredPack = makeOrder({
    status: 'delivered',
    coinsAmount: 1500,
    telegramPaymentChargeId: 'tg_charge_99',
  });
  assert.deepEqual(
    evaluatePrepareStarRefund({ order: deliveredPack, playerCoins: 1499 }),
    { ok: false, reason: 'insufficient_coins' }
  );
  assert.deepEqual(
    evaluatePrepareStarRefund({ order: deliveredPack, playerCoins: 1500 }),
    { ok: true }
  );

  const deliveredAvatar = makeOrder({
    itemId: 'dragon_knight',
    itemType: 'avatar',
    starsAmount: 50,
    coinsAmount: 0,
    status: 'delivered',
    telegramPaymentChargeId: 'tg_charge_100',
  });
  assert.deepEqual(
    evaluatePrepareStarRefund({ order: deliveredAvatar, playerCoins: 0 }),
    { ok: true }
  );
});

test('Owned Stars avatars are equippable and sorted to Owned, while coin buy stays blocked', () => {
  const baseProfile = makeProfile({
    coins: 99999,
    ownedAvatars: ['headset_boy', 'headset_girl', 'owl'],
  });
  // Coin buy must remain blocked for Stars avatars
  const coinBuyAttempt = buyAvatar(baseProfile, 'dragon_knight');
  assert.equal(coinBuyAttempt.success, false);
  assert.equal(coinBuyAttempt.error, 'stars_only');

  // Equipping owned Stars avatar must succeed
  const equipRes = selectAvatar(baseProfile, 'owl');
  assert.equal(equipRes.success, true);
  assert.equal(equipRes.nextProfile.activeAvatar, 'owl');

  // Equipping unowned Stars avatar must fail
  const unownedEquip = selectAvatar(baseProfile, 'dragon_knight');
  assert.equal(unownedEquip.success, false);

  // Store sorts owned owl into Owned bucket at the end
  const sorted = sortStoreAvatars(['headset_boy', 'headset_girl', 'owl']).map((a) => a.id);
  assert.equal(sorted[sorted.length - 1], 'owl');

  // Picker includes owned owl and excludes unowned dragon_knight
  const pickerIds = getOwnedAvatarCatalog(['headset_boy', 'headset_girl', 'owl']).map((a) => a.id);
  assert.deepEqual(pickerIds, ['headset_boy', 'headset_girl', 'owl']);
});

test('SQL schema contains zero destructive table/column/data statements and enforces server-side guards', () => {
  const sql = readFileSync(resolve(process.cwd(), 'supabase/stars_payments_schema.sql'), 'utf-8');
  const sqlWithoutComments = sql.replace(/--.*$/gm, '');
  assert.doesNotMatch(sqlWithoutComments, /\bDROP\s+TABLE\b/i);
  assert.doesNotMatch(sqlWithoutComments, /\bDROP\s+COLUMN\b/i);
  assert.doesNotMatch(sqlWithoutComments, /\bTRUNCATE\b/i);
  assert.doesNotMatch(sqlWithoutComments, /\bDELETE\s+FROM\b/i);

  // Master switch defaults OFF
  assert.match(sql, /'PAYMENTS_ENABLED',\s*false/);
  // Unique charge ID & partial unique index
  assert.match(sql, /telegram_payment_charge_id\s+text\s+unique/i);
  assert.match(sql, /star_orders_one_open_per_player_item_idx/i);
  // Atomic delivery with FOR UPDATE and coin ledger reason
  assert.match(sql, /for update/i);
  assert.match(sql, /'star_purchase'/);
  assert.match(sql, /'star_refund'/);
  assert.match(sql, /late_payment_after_expiry/);
});

test('StoreScreen and App wire master switch, Terms gate, status check, and recovery modal safely', () => {
  const storeSource = readFileSync(resolve(process.cwd(), 'src/components/StoreScreen.tsx'), 'utf-8');
  const appSource = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
  const webhookSource = readFileSync(
    resolve(process.cwd(), 'supabase/functions/telegram-payments-webhook/index.ts'),
    'utf-8'
  );
  const createSource = readFileSync(
    resolve(process.cwd(), 'supabase/functions/create-star-invoice/index.ts'),
    'utf-8'
  );

  // Store UI contracts
  assert.match(storeSource, /paymentsEnabled\s*\?\s*\(/);
  assert.match(storeSource, /STAR_COIN_PACKS\.map/);
  assert.match(storeSource, /\) : \(\s*<div className="grid grid-cols-1 gap-2">\s*\{COIN_PACKS\.map/);
  assert.match(storeSource, /<StarsTermsModal/);
  assert.match(storeSource, /Check payment status/);
  assert.match(storeSource, /openTelegramInvoice/);
  assert.match(storeSource, /Payment cancelled\. No Stars were charged\./);
  assert.doesNotMatch(storeSource, /onEquipAvatar\(avatar\.id\)/);

  // App recovery modal & equip fix
  assert.match(appSource, /<StarsSuccessModal/);
  assert.doesNotMatch(appSource, /if \(isStarsLockedAvatar\(avatarId\)/);

  // Single-file Edge Functions (no _shared imports)
  assert.doesNotMatch(webhookSource, /_shared/);
  assert.doesNotMatch(createSource, /_shared/);
  assert.match(webhookSource, /DailyLexFeedbackbot/);
  assert.match(webhookSource, /\/paysupport/);
  assert.match(webhookSource, /\/terms/);
  assert.match(createSource, /currency:\s*'XTR'/);
  assert.match(createSource, /provider_token:\s*''/);
});
