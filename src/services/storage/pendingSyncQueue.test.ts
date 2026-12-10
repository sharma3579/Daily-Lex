import test from 'node:test';
import assert from 'node:assert/strict';
import type { StorageLike } from './localStorageRepository';
import {
  clearPendingSyncQueue,
  enqueuePendingSyncOperation,
  getPendingSyncStorageKey,
  loadPendingSyncQueue,
  removePendingSyncOperation,
} from './pendingSyncQueue';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('pendingSyncQueue persists FIFO earn/equip operations per player across reloads and discards fail-closed spend entries', () => {
  const storage = createMemoryStorage();

  enqueuePendingSyncOperation(
    { type: 'claim_daily_reward', dateKey: '2026-12-08', coinsAwarded: 25, doubled: false },
    'player_1',
    storage
  );
  enqueuePendingSyncOperation(
    { type: 'record_practice_action', action: 'practice_finish', won: true },
    'player_1',
    storage
  );
  enqueuePendingSyncOperation(
    {
      type: 'claim_progression_rewards',
      achievementIds: ['first_win'],
      levels: [2],
      milestones: [7],
    },
    'player_1',
    storage
  );

  // Inject legacy/unsafe spend operations directly to verify loadPendingSyncQueue filters them out
  const key = getPendingSyncStorageKey('player_1');
  const existing = JSON.parse(storage.getItem(key) ?? '[]') as unknown[];
  existing.push(
    {
      id: 'bad_store',
      createdAt: '2026-12-08T00:00:00Z',
      type: 'purchase_store_item',
      itemType: 'streak_freeze',
      itemId: 'streak_freeze',
    },
    {
      id: 'bad_hint',
      createdAt: '2026-12-08T00:00:00Z',
      type: 'record_practice_action',
      action: 'hint_coins',
      won: false,
    }
  );
  storage.setItem(key, JSON.stringify(existing));

  const loaded = loadPendingSyncQueue('player_1', storage);
  assert.equal(loaded.length, 3);
  assert.equal(loaded[0].type, 'claim_daily_reward');
  assert.equal(loaded[1].type, 'record_practice_action');
  assert.equal(loaded[2].type, 'claim_progression_rewards');

  // Scoped per player
  assert.equal(loadPendingSyncQueue('player_2', storage).length, 0);
});

test('pendingSyncQueue deduplicates equip_cosmetic, daily claims per date, and merges queued progression claims', () => {
  const storage = createMemoryStorage();

  enqueuePendingSyncOperation(
    { type: 'equip_cosmetic', itemType: 'theme', itemId: 'neon' },
    'p1',
    storage
  );
  enqueuePendingSyncOperation(
    { type: 'equip_cosmetic', itemType: 'theme', itemId: 'sunset' },
    'p1',
    storage
  );
  enqueuePendingSyncOperation(
    { type: 'equip_cosmetic', itemType: 'avatar', itemId: 'owl' },
    'p1',
    storage
  );

  // Duplicate daily reward ignored
  enqueuePendingSyncOperation(
    { type: 'claim_daily_reward', dateKey: '2026-12-08', coinsAwarded: 25 },
    'p1',
    storage
  );
  enqueuePendingSyncOperation(
    { type: 'claim_daily_reward', dateKey: '2026-12-08', coinsAwarded: 50, doubled: true },
    'p1',
    storage
  );

  // Progression claims merge cleanly with deduplicated arrays
  enqueuePendingSyncOperation(
    {
      type: 'claim_progression_rewards',
      achievementIds: ['first_win'],
      levels: [2],
      milestones: [],
    },
    'p1',
    storage
  );
  enqueuePendingSyncOperation(
    {
      type: 'claim_progression_rewards',
      achievementIds: ['first_win', 'no_hint_hero'],
      levels: [2, 3],
      milestones: [7],
    },
    'p1',
    storage
  );

  const queue = loadPendingSyncQueue('p1', storage);
  const equips = queue.filter((q) => q.type === 'equip_cosmetic');
  assert.equal(equips.length, 2);
  assert.equal(equips.find((q) => q.itemType === 'theme')?.itemId, 'sunset');
  assert.equal(equips.find((q) => q.itemType === 'avatar')?.itemId, 'owl');

  assert.equal(queue.filter((q) => q.type === 'claim_daily_reward').length, 1);

  const progOps = queue.filter((q) => q.type === 'claim_progression_rewards');
  assert.equal(progOps.length, 1);
  if (progOps[0]?.type === 'claim_progression_rewards') {
    assert.deepEqual(progOps[0].achievementIds, ['first_win', 'no_hint_hero']);
    assert.deepEqual(progOps[0].levels, [2, 3]);
    assert.deepEqual(progOps[0].milestones, [7]);
  }

  // Remove first item and clear rest
  const afterRemove = removePendingSyncOperation(queue[0].id, 'p1', storage);
  assert.equal(afterRemove.length, queue.length - 1);

  clearPendingSyncQueue('p1', storage);
  assert.equal(loadPendingSyncQueue('p1', storage).length, 0);
});
