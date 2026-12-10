import type { AchievementId } from '../../game/achievementsConfig';
import type { AvatarId, BoardThemeId, RankId } from '../../game/lexEngine';
import type { StorageLike } from './localStorageRepository';

export type PendingSyncOperation =
  | {
      id: string;
      createdAt: string;
      type: 'claim_daily_reward';
      dateKey: string;
      coinsAwarded?: number;
      doubled?: boolean;
      idempotencyKey?: string;
    }
  | {
      id: string;
      createdAt: string;
      type: 'record_practice_action';
      action: 'practice_finish';
      won: boolean;
      guessesUsed?: number;
      idempotencyKey?: string;
    }
  | {
      id: string;
      createdAt: string;
      type: 'claim_progression_rewards';
      achievementIds: AchievementId[];
      levels: number[];
      milestones: number[];
      ranks?: RankId[];
      idempotencyKey?: string;
    }
  | {
      id: string;
      createdAt: string;
      type: 'equip_cosmetic';
      itemType: 'theme' | 'avatar';
      itemId: BoardThemeId | AvatarId;
    };

export type NewPendingSyncOperation =
  | {
      type: 'claim_daily_reward';
      dateKey: string;
      coinsAwarded?: number;
      doubled?: boolean;
      idempotencyKey?: string;
    }
  | {
      type: 'record_practice_action';
      action: 'practice_finish';
      won: boolean;
      guessesUsed?: number;
      idempotencyKey?: string;
    }
  | {
      type: 'claim_progression_rewards';
      achievementIds: AchievementId[];
      levels: number[];
      milestones: number[];
      ranks?: RankId[];
      idempotencyKey?: string;
    }
  | {
      type: 'equip_cosmetic';
      itemType: 'theme' | 'avatar';
      itemId: BoardThemeId | AvatarId;
    };

const QUEUE_KEY_PREFIX = 'dailylex_pending_sync_v1';

function getStorage(customStorage?: StorageLike | null): StorageLike | null {
  if (customStorage !== undefined) return customStorage;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function getPendingSyncStorageKey(playerId?: string | null): string {
  const normalized = playerId?.trim();
  return normalized ? `${QUEUE_KEY_PREFIX}_${normalized}` : `${QUEUE_KEY_PREFIX}_default`;
}

function isValidOperation(raw: unknown): raw is PendingSyncOperation {
  if (!raw || typeof raw !== 'object') return false;
  const op = raw as Partial<PendingSyncOperation>;
  if (typeof op.id !== 'string' || typeof op.createdAt !== 'string' || typeof op.type !== 'string') {
    return false;
  }
  switch (op.type) {
    case 'claim_daily_reward':
      return typeof op.dateKey === 'string' && op.dateKey.length > 0;
    case 'record_practice_action':
      // Failed coin spends must never be queued offline; only earned practice completions queue
      return op.action === 'practice_finish' && typeof op.won === 'boolean';
    case 'claim_progression_rewards':
      return (
        Array.isArray(op.achievementIds) &&
        Array.isArray(op.levels) &&
        Array.isArray(op.milestones)
      );
    case 'equip_cosmetic':
      return (
        (op.itemType === 'theme' || op.itemType === 'avatar') &&
        typeof op.itemId === 'string' &&
        op.itemId.length > 0
      );
    default:
      return false;
  }
}

export function loadPendingSyncQueue(
  playerId?: string | null,
  customStorage?: StorageLike | null
): PendingSyncOperation[] {
  const storage = getStorage(customStorage);
  if (!storage) return [];
  try {
    const raw = storage.getItem(getPendingSyncStorageKey(playerId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidOperation);
  } catch {
    return [];
  }
}

export function savePendingSyncQueue(
  operations: readonly PendingSyncOperation[],
  playerId?: string | null,
  customStorage?: StorageLike | null
): void {
  const storage = getStorage(customStorage);
  if (!storage) return;
  const key = getPendingSyncStorageKey(playerId);
  try {
    if (operations.length === 0) {
      storage.removeItem(key);
    } else {
      storage.setItem(key, JSON.stringify(operations));
    }
  } catch {
    // Ignore storage quota or privacy errors
  }
}

function createOperationId(): string {
  return `sync_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function enqueuePendingSyncOperation(
  operation: NewPendingSyncOperation,
  playerId?: string | null,
  customStorage?: StorageLike | null
): PendingSyncOperation[] {
  const current = loadPendingSyncQueue(playerId, customStorage);
  let next = [...current];

  if (operation.type === 'equip_cosmetic') {
    next = next.filter(
      (item) => !(item.type === 'equip_cosmetic' && item.itemType === operation.itemType)
    );
  } else if (operation.type === 'claim_daily_reward') {
    const alreadyQueued = next.some(
      (item) => item.type === 'claim_daily_reward' && item.dateKey === operation.dateKey
    );
    if (alreadyQueued) {
      return next;
    }
  } else if (operation.type === 'claim_progression_rewards') {
    // Merge into existing queued progression claim so IDs/levels/milestones/ranks stay deduplicated
    const existingIdx = next.findIndex((item) => item.type === 'claim_progression_rewards');
    if (existingIdx >= 0) {
      const existing = next[existingIdx];
      if (existing.type === 'claim_progression_rewards') {
        next[existingIdx] = {
          ...existing,
          achievementIds: Array.from(
            new Set([...existing.achievementIds, ...operation.achievementIds])
          ),
          levels: Array.from(new Set([...existing.levels, ...operation.levels])),
          milestones: Array.from(new Set([...existing.milestones, ...operation.milestones])),
          ranks: Array.from(new Set([...(existing.ranks ?? []), ...(operation.ranks ?? [])])),
        };
        savePendingSyncQueue(next, playerId, customStorage);
        return next;
      }
    }
  }

  const record: PendingSyncOperation = {
    ...operation,
    id: createOperationId(),
    createdAt: new Date().toISOString(),
  } as PendingSyncOperation;

  next.push(record);
  savePendingSyncQueue(next, playerId, customStorage);
  return next;
}

export function removePendingSyncOperation(
  operationId: string,
  playerId?: string | null,
  customStorage?: StorageLike | null
): PendingSyncOperation[] {
  const current = loadPendingSyncQueue(playerId, customStorage);
  const next = current.filter((item) => item.id !== operationId);
  savePendingSyncQueue(next, playerId, customStorage);
  return next;
}

export function clearPendingSyncQueue(
  playerId?: string | null,
  customStorage?: StorageLike | null
): void {
  savePendingSyncQueue([], playerId, customStorage);
}
