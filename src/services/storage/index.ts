import { LocalStorageRepository, StorageLike } from './localStorageRepository';
import type { StorageRepository } from './types';

export type {
  GuessBucket,
  GuessDistribution,
  PersistedPuzzleSession,
  RoundOutcomePayload,
  StorageRepository,
  UserStatsRecord,
} from './types';
export { STORAGE_SCHEMA_VERSION } from './types';
export {
  LocalStorageRepository,
  STORAGE_KEYS,
  createDefaultStatsRecord,
  migrateProfileRecord,
} from './localStorageRepository';

/**
 * Factory for creating the active persistence repository.
 * Replace with a remote database repository (e.g. Firestore / Cloud SQL API)
 * when backend persistence is enabled.
 */
export function createStorageRepository(customStorage?: StorageLike | null): StorageRepository {
  return new LocalStorageRepository(customStorage);
}

export const storageRepository: StorageRepository = createStorageRepository();
