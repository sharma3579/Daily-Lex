import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MAX_PLAYER_LEVEL,
  RANKS_CONFIG,
  getLevelUpCoinsForLevel,
  getUnclaimedStreakMilestone,
} from '../game/coinEconomyConfig';
import {
  CoinTransactionRecord,
  RankCompletionAward,
  applyCoinTransaction,
  applyProgressionRewards,
  generateWalletTxId,
} from '../game/coinWallet';
import {
  AvatarId,
  BoardThemeId,
  DEFAULT_PROFILE,
  HINT_COST,
  RankId,
  getDailyPuzzleInfo,
  getLevelInfo,
} from '../game/lexEngine';
import {
  ACHIEVEMENTS_ENABLED,
  AchievementDefinition,
  AchievementId,
  DailyAchievementContext,
  PersistedAchievementsRecord,
  applyAchievementUnlocksToRecord,
  createEmptyAchievementsRecord,
  evaluateNewAchievementUnlocks,
  loadAchievementsRecord,
  saveAchievementsRecord,
} from '../game/achievementsConfig';
import {
  StorePurchaseError,
  StreakNotificationEvent,
  applyRoundOutcome,
  buyAvatar,
  buyStreakFreeze,
  buyTheme,
  claimDailyReward,
  computeWinRate,
  evaluateStreakReconciliation,
  selectAvatar,
  selectTheme,
  spendHintCoins,
} from '../game/statsManager';
import { storageRepository } from '../services/storage';
import {
  NewPendingSyncOperation,
  PendingSyncOperation,
  enqueuePendingSyncOperation,
  loadPendingSyncQueue,
  removePendingSyncOperation,
} from '../services/storage/pendingSyncQueue';
import { STORAGE_SCHEMA_VERSION, UserStatsRecord } from '../services/storage/types';
import {
  ensureTelegramWebAppReady,
  hasNonEmptyTelegramInitData,
} from '../services/telegram/telegramApp';
import {
  PREVIEW_BLOCKED_MESSAGE,
  buildPreviewBootstrapState,
  buildPreviewInvitesOverview,
  syncPreviewModeFromInitData,
} from '../services/preview/previewMode';
import { isSupabaseConfigured } from '../services/supabase/client';
import {
  DailyRemoteSessionState,
  InvitesOverviewResponse,
  RawPlayerRow,
  SubmitDailyGuessResponse,
  authenticateWithTelegram,
  claimDailyRewardRemote,
  claimProgressionRewardsRemote,
  equipCosmeticRemote,
  fetchMyInvites,
  fetchPlayerBootstrap,
  mapRawPlayerToProfile,
  markInviteNotificationsSeenRemote,
  purchaseStoreItemRemote,
  recordPracticeActionRemote,
  submitDailyGuessRemote,
  useDailyHintRemote,
} from '../services/supabase/dailylexApi';

export type AuthStatus = 'loading' | 'authenticated' | 'auth_required' | 'error';

export interface LevelUpNotification {
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  coinsEarned: number;
}

export interface RankUpNotification {
  completedRankId: RankId;
  completedRankName: string;
  newRankId: RankId;
  newRankName: string;
  bonusXp: number;
  bonusCoins: number;
}

export interface InviterJoinedNotification {
  coinsAwarded: number;
  friendsCount: number;
}

function createInitialStatsRecord(): UserStatsRecord {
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
    userId: '',
    guessDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 },
    updatedAt: '',
  };
}

function isDeviceOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function classifyPurchaseError(err: unknown): StorePurchaseError | null {
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  if (msg.includes('insufficient_coins') || msg.includes('not enough coins')) {
    return 'insufficient_coins';
  }
  if (msg.includes('already_owned')) {
    return 'already_owned';
  }
  if (msg.includes('not_found') || msg.includes('invalid item')) {
    return 'not_found';
  }
  return null;
}

function isBusinessValidationError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  return (
    msg.includes('insufficient_coins') ||
    msg.includes('not enough coins') ||
    msg.includes('already_owned') ||
    msg.includes('already completed') ||
    msg.includes('no hints left') ||
    msg.includes('only 1 letter left') ||
    msg.includes('not in word list') ||
    msg.includes('theme not owned') ||
    msg.includes('avatar not owned') ||
    msg.includes('invalid_item') ||
    msg.includes('not_found') ||
    msg.includes('practice_rate_limited') ||
    msg.includes('invalid_puzzle_date')
  );
}

function mergeCoinHistory(
  existing: readonly CoinTransactionRecord[] | undefined,
  extra?: CoinTransactionRecord
): CoinTransactionRecord[] {
  const base = Array.isArray(existing) ? existing : [];
  if (!extra) return [...base];
  if (base.some((tx) => tx.idempotencyKey === extra.idempotencyKey)) {
    return [...base];
  }
  return [extra, ...base].slice(0, 100);
}

function mergeRemotePlayerProfile(
  rawPlayer: RawPlayerRow,
  base: UserStatsRecord,
  overrides?: {
    ownedThemes?: readonly BoardThemeId[];
    ownedAvatars?: readonly AvatarId[];
    history?: UserStatsRecord['history'];
    extraTx?: CoinTransactionRecord;
  }
): UserStatsRecord {
  const merged = mapRawPlayerToProfile(
    rawPlayer,
    overrides?.ownedThemes ?? base.ownedThemes,
    overrides?.ownedAvatars ?? base.ownedAvatars,
    overrides?.history ?? base.history,
    {
      coinHistory: mergeCoinHistory(base.coinHistory, overrides?.extraTx),
      claimedStreakMilestones: base.claimedStreakMilestones,
      claimedLevelRewards: base.claimedLevelRewards,
      claimedRankRewards: base.claimedRankRewards,
    }
  );
  return {
    ...merged,
    claimedStreakMilestones: Array.from(
      new Set([...(base.claimedStreakMilestones ?? []), ...(merged.claimedStreakMilestones ?? [])])
    ),
    claimedLevelRewards: Array.from(
      new Set([...(base.claimedLevelRewards ?? []), ...(merged.claimedLevelRewards ?? [])])
    ),
    claimedRankRewards: Array.from(
      new Set([...(base.claimedRankRewards ?? []), ...(merged.claimedRankRewards ?? [])])
    ),
  };
}

export function useDailyLexState() {
  const [authStatus, setAuthStatus] = useState<AuthStatus>('loading');
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveFailedModalOpen, setSaveFailedModalOpen] = useState(false);
  const [isRetryingSync, setIsRetryingSync] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [playerIdentity, setPlayerIdentity] = useState<{
    telegramId: string;
    displayName: string;
  } | null>(null);
  const [rawProfile, setRawProfile] = useState<UserStatsRecord>(() => createInitialStatsRecord());
  const [dailySession, setDailySession] = useState<DailyRemoteSessionState | null>(null);
  const [achievementsRecord, setAchievementsRecord] = useState<PersistedAchievementsRecord>(() =>
    createEmptyAchievementsRecord()
  );
  const [backgroundUnlockedAchievements, setBackgroundUnlockedAchievements] = useState<
    AchievementDefinition[]
  >([]);
  const [levelUpNotification, setLevelUpNotification] = useState<LevelUpNotification | null>(null);
  const [rankUpNotification, setRankUpNotification] = useState<RankUpNotification | null>(null);
  const [inviteCode, setInviteCode] = useState<string>('');
  const [invitesOverview, setInvitesOverview] = useState<InvitesOverviewResponse | null>(null);
  const [isLoadingInvites, setIsLoadingInvites] = useState<boolean>(false);
  const [inviteWelcomeCoins, setInviteWelcomeCoins] = useState<number | null>(null);
  const [inviterJoinedNotification, setInviterJoinedNotification] =
    useState<InviterJoinedNotification | null>(null);
  const [isPreviewMode, setIsPreviewMode] = useState<boolean>(false);
  const [previewBlockedMessage, setPreviewBlockedMessage] = useState<string | null>(null);

  const playerIdRef = useRef<string | null>(null);
  const rawProfileRef = useRef<UserStatsRecord>(rawProfile);
  const authStatusRef = useRef(authStatus);
  const previewModeRef = useRef<boolean>(false);
  const previewToastTimerRef = useRef<number | null>(null);
  const isFlushingRef = useRef(false);
  const failurePopupShownRef = useRef(false);
  const pendingInteractiveRetryRef = useRef<(() => Promise<boolean>) | null>(null);
  const actionLockRef = useRef<Set<string>>(new Set());
  const serverStreakEventRef = useRef<{ dateKey: string; event: StreakNotificationEvent } | null>(
    null
  );

  useEffect(() => {
    rawProfileRef.current = rawProfile;
  }, [rawProfile]);

  useEffect(() => {
    authStatusRef.current = authStatus;
  }, [authStatus]);

  useEffect(() => {
    return () => {
      if (previewToastTimerRef.current !== null) {
        window.clearTimeout(previewToastTimerRef.current);
      }
    };
  }, []);

  const notifyPreviewBlocked = useCallback((): string => {
    setPreviewBlockedMessage(PREVIEW_BLOCKED_MESSAGE);
    if (previewToastTimerRef.current !== null) {
      window.clearTimeout(previewToastTimerRef.current);
    }
    previewToastTimerRef.current = window.setTimeout(() => {
      previewToastTimerRef.current = null;
      setPreviewBlockedMessage(null);
    }, 2500);
    return PREVIEW_BLOCKED_MESSAGE;
  }, []);

  const clearSaveError = useCallback(() => {
    setSaveError(null);
  }, []);

  const persistProfileLocally = useCallback((nextProfile: UserStatsRecord) => {
    rawProfileRef.current = nextProfile;
    setRawProfile(nextProfile);
    if (!previewModeRef.current) {
      storageRepository.saveProfileSync(nextProfile);
    }
  }, []);

  const notifySaveFailureOnce = useCallback(() => {
    if (!failurePopupShownRef.current) {
      failurePopupShownRef.current = true;
      setSaveFailedModalOpen(true);
    }
  }, []);

  const enqueueAndNotifySaveFailure = useCallback(
    (op: NewPendingSyncOperation | null) => {
      if (op) {
        const updatedQueue = enqueuePendingSyncOperation(op, playerIdRef.current);
        setPendingSyncCount(updatedQueue.length);
      }
      notifySaveFailureOnce();
    },
    [notifySaveFailureOnce]
  );

  const dismissLevelUpNotification = useCallback(() => {
    setLevelUpNotification(null);
  }, []);

  const dismissRankUpNotification = useCallback(() => {
    setRankUpNotification(null);
  }, []);

  const dismissInviteWelcomeCoins = useCallback(() => {
    setInviteWelcomeCoins(null);
  }, []);

  const dismissInviterJoinedNotification = useCallback(() => {
    setInviterJoinedNotification(null);
    if (!previewModeRef.current && authStatusRef.current === 'authenticated') {
      void markInviteNotificationsSeenRemote().catch(() => {
        // Non-fatal if offline; server clears on next dismissal
      });
    }
  }, []);

  const refreshInvites = useCallback(async () => {
    if (previewModeRef.current) {
      const preview = buildPreviewInvitesOverview();
      setInvitesOverview(preview);
      if (preview.inviteCode) setInviteCode(preview.inviteCode);
      return;
    }
    if (authStatusRef.current !== 'authenticated') return;
    setIsLoadingInvites(true);
    try {
      const data = await fetchMyInvites();
      setInvitesOverview(data);
      if (data.inviteCode) {
        setInviteCode(data.inviteCode);
      }
    } catch {
      // Keep previous cached overview if transient network failure occurs
    } finally {
      setIsLoadingInvites(false);
    }
  }, []);

  const queueLevelUpPopupIfNeeded = useCallback(
    (profileAfter: UserStatsRecord, newlyReachedLevel: number | null, coinsAwarded: number) => {
      if (newlyReachedLevel === null || newlyReachedLevel < 2 || coinsAwarded <= 0) return;
      const lvlInfo = getLevelInfo(profileAfter.xp);
      setLevelUpNotification({
        level: newlyReachedLevel,
        xpIntoLevel: lvlInfo.xpIntoLevel,
        xpForNextLevel: lvlInfo.xpForNextLevel,
        coinsEarned: coinsAwarded,
      });
    },
    []
  );

  const queueRankUpPopupIfNeeded = useCallback((awards: readonly RankCompletionAward[] | undefined) => {
    if (!awards || awards.length === 0) return;
    const last = awards[awards.length - 1];
    const totalXp = awards.reduce((sum, a) => sum + (a.bonusXp ?? 0), 0);
    const totalCoins = awards.reduce((sum, a) => sum + (a.bonusCoins ?? 0), 0);
    setRankUpNotification({
      completedRankId: awards[0].completedRankId,
      completedRankName: awards[0].completedRankName,
      newRankId: last.newRankId,
      newRankName: last.newRankName,
      bonusXp: totalXp,
      bonusCoins: totalCoins,
    });
  }, []);

  const consumeBackgroundUnlockedAchievements = useCallback((): AchievementDefinition[] => {
    let consumed: AchievementDefinition[] = [];
    setBackgroundUnlockedAchievements((prev) => {
      consumed = prev;
      return prev.length > 0 ? [] : prev;
    });
    return consumed;
  }, []);

  const syncProgressionAndAchievements = useCallback(
    async (
      playerKey: string | null | undefined,
      baseProfile: UserStatsRecord,
      ctx: DailyAchievementContext,
      options?: {
        serverClaimedAchievementIds?: readonly AchievementId[];
        previousLevel?: number;
      }
    ): Promise<{
      nextProfile: UserStatsRecord;
      unlockedAchievements: AchievementDefinition[];
      newlyReachedLevel: number | null;
      levelUpCoinsAwarded: number;
      newlyCompletedRanks: RankCompletionAward[];
    }> => {
      if (previewModeRef.current) {
        return {
          nextProfile: baseProfile,
          unlockedAchievements: [],
          newlyReachedLevel: null,
          levelUpCoinsAwarded: 0,
          newlyCompletedRanks: [],
        };
      }
      const normalizedKey = playerKey?.trim() || null;
      const stored = ACHIEVEMENTS_ENABLED
        ? loadAchievementsRecord(normalizedKey)
        : createEmptyAchievementsRecord();
      const mergedKnownUnlockedIds = ACHIEVEMENTS_ENABLED
        ? Array.from(
            new Set<AchievementId>([
              ...stored.unlockedIds,
              ...(options?.serverClaimedAchievementIds ?? []),
            ])
          )
        : [];

      // Determine newly earned achievements not yet claimed (paused when ACHIEVEMENTS_ENABLED is false)
      const newlyUnlocked = ACHIEVEMENTS_ENABLED
        ? evaluateNewAchievementUnlocks(ctx, mergedKnownUnlockedIds)
        : [];
      const syncedRecord =
        newlyUnlocked.length > 0
          ? applyAchievementUnlocksToRecord(
              { ...stored, unlockedIds: mergedKnownUnlockedIds, bonusCoins: 0, bonusXp: 0 },
              newlyUnlocked
            )
          : {
              nextRecord: { ...stored, unlockedIds: mergedKnownUnlockedIds, bonusCoins: 0, bonusXp: 0 },
              appliedUnlocks: [] as AchievementDefinition[],
              coinsDelta: 0,
              xpDelta: 0,
            };

      if (
        ACHIEVEMENTS_ENABLED &&
        (newlyUnlocked.length > 0 || (options?.serverClaimedAchievementIds?.length ?? 0) > 0)
      ) {
        saveAchievementsRecord(syncedRecord.nextRecord, normalizedKey);
      }
      setAchievementsRecord(syncedRecord.nextRecord);

      // Compute any level-up, rank, milestone, or achievement credits missing from the ledger
      const prevLevel = Math.min(MAX_PLAYER_LEVEL, Math.max(1, options?.previousLevel ?? baseProfile.level));
      const currentXpLevel = Math.min(
        MAX_PLAYER_LEVEL,
        Math.max(baseProfile.level, getLevelInfo(baseProfile.xp).level)
      );

      const unrewardedLevels: number[] = [];
      for (let lvl = Math.max(2, prevLevel + 1); lvl <= currentXpLevel; lvl++) {
        if (!(baseProfile.claimedLevelRewards ?? []).includes(lvl)) {
          unrewardedLevels.push(lvl);
        }
      }

      const unrewardedRanks = RANKS_CONFIG.filter(
        (r) =>
          currentXpLevel >= r.completionTriggerLevel &&
          !(baseProfile.claimedRankRewards ?? []).includes(r.id)
      );

      const milestoneCheck =
        ctx.checkStreakMilestone || ctx.dailyRound
          ? getUnclaimedStreakMilestone(
              baseProfile.streak,
              baseProfile.claimedStreakMilestones ?? []
            )
          : { milestoneDay: null, bonusXp: 0, bonusCoins: 0 };

      const achievementIdsToCredit = syncedRecord.appliedUnlocks.map((a) => a.id);

      if (
        achievementIdsToCredit.length === 0 &&
        unrewardedLevels.length === 0 &&
        unrewardedRanks.length === 0 &&
        milestoneCheck.milestoneDay === null
      ) {
        return {
          nextProfile: baseProfile,
          unlockedAchievements: [],
          newlyReachedLevel: null,
          levelUpCoinsAwarded: 0,
          newlyCompletedRanks: [],
        };
      }

      // Apply locally to the single authoritative balance first
      const progression = applyProgressionRewards(baseProfile, {
        streakForMilestone:
          milestoneCheck.milestoneDay !== null ? baseProfile.streak : undefined,
        previousLevel: prevLevel,
        nextLevel: currentXpLevel,
        addMilestoneXpToProfile: true,
        achievements: syncedRecord.appliedUnlocks,
        claimedAchievementIds: options?.serverClaimedAchievementIds ?? [],
      });

      let workingProfile = progression.nextProfile;
      persistProfileLocally(workingProfile);

      const milestonesPayload =
        progression.milestoneDayReached !== null ? [progression.milestoneDayReached] : [];

      if (isDeviceOffline()) {
        enqueueAndNotifySaveFailure({
          type: 'claim_progression_rewards',
          achievementIds: achievementIdsToCredit,
          levels: progression.newlyClaimedLevels,
          milestones: milestonesPayload,
          ranks: progression.newlyCompletedRanks.map((r) => r.completedRankId),
        });
      } else {
        try {
          const remoteRes = await claimProgressionRewardsRemote({
            achievementIds: achievementIdsToCredit,
            levels: progression.newlyClaimedLevels,
            milestones: milestonesPayload,
          });

          workingProfile = mergeRemotePlayerProfile(remoteRes.player, workingProfile);
          persistProfileLocally(workingProfile);
        } catch (err) {
          if (!isBusinessValidationError(err)) {
            enqueueAndNotifySaveFailure({
              type: 'claim_progression_rewards',
              achievementIds: achievementIdsToCredit,
              levels: progression.newlyClaimedLevels,
              milestones: milestonesPayload,
              ranks: progression.newlyCompletedRanks.map((r) => r.completedRankId),
            });
          }
        }
      }

      const newlyReachedLevel =
        progression.newlyClaimedLevels.length > 0
          ? progression.newlyClaimedLevels[progression.newlyClaimedLevels.length - 1]
          : null;

      return {
        nextProfile: workingProfile,
        unlockedAchievements: syncedRecord.appliedUnlocks,
        newlyReachedLevel,
        levelUpCoinsAwarded: progression.levelUpCoinsAwarded,
        newlyCompletedRanks: progression.newlyCompletedRanks,
      };
    },
    [enqueueAndNotifySaveFailure, persistProfileLocally]
  );

  const executeSingleSyncOperation = useCallback(async (op: PendingSyncOperation): Promise<void> => {
    switch (op.type) {
      case 'claim_daily_reward': {
        await claimDailyRewardRemote(op.dateKey, {
          doubled: op.doubled,
          idempotencyKey: op.idempotencyKey,
        });
        return;
      }
      case 'record_practice_action': {
        const guessesUsed = op.guessesUsed ?? (op.won ? 4 : 6);
        await recordPracticeActionRemote('practice_finish', op.won, op.idempotencyKey, guessesUsed);
        return;
      }
      case 'claim_progression_rewards': {
        await claimProgressionRewardsRemote({
          achievementIds: op.achievementIds,
          levels: op.levels,
          milestones: op.milestones,
        });
        return;
      }
      case 'equip_cosmetic': {
        await equipCosmeticRemote(op.itemType, op.itemId);
        return;
      }
    }
  }, []);

  const flushPendingSyncQueue = useCallback(
    async (options?: { interactive?: boolean }): Promise<boolean> => {
      if (previewModeRef.current) return false;
      if (isFlushingRef.current) return false;
      if (authStatusRef.current !== 'authenticated') return false;

      const playerId = playerIdRef.current;
      const queue = loadPendingSyncQueue(playerId);
      const interactiveRetry = pendingInteractiveRetryRef.current;

      if (queue.length === 0 && !interactiveRetry) {
        setPendingSyncCount(0);
        failurePopupShownRef.current = false;
        return true;
      }

      if (isDeviceOffline()) {
        if (options?.interactive) {
          await new Promise<void>((resolve) => {
            window.setTimeout(resolve, 350);
          });
        }
        return false;
      }

      isFlushingRef.current = true;
      try {
        if (interactiveRetry) {
          const ok = await interactiveRetry();
          if (!ok) {
            return false;
          }
          pendingInteractiveRetryRef.current = null;
        }

        let remaining = loadPendingSyncQueue(playerId);
        for (const op of remaining) {
          if (isDeviceOffline()) {
            return false;
          }
          await executeSingleSyncOperation(op);
          remaining = removePendingSyncOperation(op.id, playerId);
          setPendingSyncCount(remaining.length);
        }

        const currentDateKey = getDailyPuzzleInfo().dateKey;
        if (queue.length > 0) {
          try {
            const bootstrap = await fetchPlayerBootstrap(currentDateKey);
            persistProfileLocally(bootstrap.profile);
            setDailySession(bootstrap.dailySession);
          } catch {
            // Queue is already flushed on server
          }
        }

        failurePopupShownRef.current = false;
        setPendingSyncCount(0);
        setSaveFailedModalOpen(false);
        return true;
      } catch {
        return false;
      } finally {
        isFlushingRef.current = false;
      }
    },
    [executeSingleSyncOperation, persistProfileLocally]
  );

  const retryPendingSaves = useCallback(async (): Promise<boolean> => {
    setIsRetryingSync(true);
    try {
      const ok = await flushPendingSyncQueue({ interactive: true });
      return ok;
    } finally {
      setIsRetryingSync(false);
    }
  }, [flushPendingSyncQueue]);

  const dismissSaveFailedModal = useCallback(() => {
    pendingInteractiveRetryRef.current = null;
    setSaveFailedModalOpen(false);
  }, []);

  const hydrateBootstrapState = useCallback(
    async (
      resolvedId: string,
      serverProfile: UserStatsRecord,
      serverSession: DailyRemoteSessionState,
      serverClaimedAchievements: readonly AchievementId[] = [],
      serverStreakEvent: StreakNotificationEvent = { type: 'none' }
    ) => {
      const queued = loadPendingSyncQueue(resolvedId);
      setPendingSyncCount(queued.length);

      let activeProfile = serverProfile;
      if (queued.length > 0) {
        const cached = storageRepository.loadProfileSync();
        if (cached.userId === resolvedId) {
          // Keep server-authoritative inventory, coins, XP, streak, and daily stats; only preserve active equip choice if pending equip exists
          const hasPendingEquipTheme = queued.some(
            (op) => op.type === 'equip_cosmetic' && op.itemType === 'theme'
          );
          const hasPendingEquipAvatar = queued.some(
            (op) => op.type === 'equip_cosmetic' && op.itemType === 'avatar'
          );
          activeProfile = {
            ...serverProfile,
            activeTheme:
              hasPendingEquipTheme && serverProfile.ownedThemes.includes(cached.activeTheme)
                ? cached.activeTheme
                : serverProfile.activeTheme,
            activeAvatar:
              hasPendingEquipAvatar && serverProfile.ownedAvatars.includes(cached.activeAvatar)
                ? cached.activeAvatar
                : serverProfile.activeAvatar,
          };
        }
      }

      if (serverStreakEvent.type !== 'none') {
        serverStreakEventRef.current = {
          dateKey: serverSession.dateKey,
          event: serverStreakEvent,
        };
      }

      persistProfileLocally(activeProfile);
      setDailySession(serverSession);

      const progRes = await syncProgressionAndAchievements(
        resolvedId,
        activeProfile,
        {
          mode: 'daily',
          checkStreakMilestone: activeProfile.streak > 0,
          profile: activeProfile,
        },
        {
          serverClaimedAchievementIds: serverClaimedAchievements,
          previousLevel: 1,
        }
      );

      if (progRes.unlockedAchievements.length > 0) {
        setBackgroundUnlockedAchievements((prev) => [...prev, ...progRes.unlockedAchievements]);
      }

      if (queued.length > 0 && !isDeviceOffline()) {
        void flushPendingSyncQueue({ interactive: false });
      }
    },
    [flushPendingSyncQueue, persistProfileLocally, syncProgressionAndAchievements]
  );

  const authenticateAndLoad = useCallback(
    async (options?: { dateKey?: string }) => {
      const targetDateKey = options?.dateKey ?? getDailyPuzzleInfo().dateKey;

      setAuthStatus('loading');
      setAuthError(null);
      setSaveError(null);

      const telegramCheck = await ensureTelegramWebAppReady();
      const initData = telegramCheck.initData;
      const enablePreview = syncPreviewModeFromInitData(initData);

      if (enablePreview || !hasNonEmptyTelegramInitData(initData)) {
        previewModeRef.current = true;
        setIsPreviewMode(true);
        setPreviewBlockedMessage(null);
        const previewBootstrap = buildPreviewBootstrapState(targetDateKey);
        playerIdRef.current = previewBootstrap.telegramId;
        setPlayerIdentity({
          telegramId: previewBootstrap.telegramId,
          displayName: previewBootstrap.displayName,
        });
        setPendingSyncCount(0);
        rawProfileRef.current = previewBootstrap.profile;
        setRawProfile(previewBootstrap.profile);
        setDailySession(previewBootstrap.dailySession);
        setAchievementsRecord(createEmptyAchievementsRecord());
        setBackgroundUnlockedAchievements([]);
        setLevelUpNotification(null);
        setRankUpNotification(null);
        setInviteCode(previewBootstrap.inviteSummary.inviteCode);
        setInvitesOverview(buildPreviewInvitesOverview());
        setInviteWelcomeCoins(null);
        setInviterJoinedNotification(null);
        setSaveFailedModalOpen(false);
        setAuthStatus('authenticated');
        authStatusRef.current = 'authenticated';
        return;
      }

      previewModeRef.current = false;
      setIsPreviewMode(false);
      setPreviewBlockedMessage(null);

      if (!isSupabaseConfigured()) {
        setAuthStatus('error');
        setAuthError(
          'Backend configuration is incomplete. Please verify VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.'
        );
        return;
      }

      try {
        const authRes = await authenticateWithTelegram({ initData });
        const bootstrap = await fetchPlayerBootstrap(targetDateKey);
        if (!Number.isInteger(bootstrap.puzzleNumber) || bootstrap.puzzleNumber <= 0) {
          throw new Error('Server did not return a valid daily puzzle number.');
        }
        const resolvedId = bootstrap.telegramId || authRes.telegramId;
        playerIdRef.current = resolvedId;
        setPlayerIdentity({
          telegramId: resolvedId,
          displayName: bootstrap.displayName || authRes.displayName || 'Player',
        });
        setInviteCode(bootstrap.inviteSummary.inviteCode);
        if (
          bootstrap.inviteSummary.pendingInviterCoins > 0 &&
          bootstrap.inviteSummary.pendingInviterCount > 0
        ) {
          setInviterJoinedNotification({
            coinsAwarded: bootstrap.inviteSummary.pendingInviterCoins,
            friendsCount: bootstrap.inviteSummary.pendingInviterCount,
          });
        } else {
          setInviterJoinedNotification(null);
        }
        await hydrateBootstrapState(
          resolvedId,
          bootstrap.profile,
          bootstrap.dailySession,
          bootstrap.claimedAchievements,
          bootstrap.streakEvent
        );
        setAuthStatus('authenticated');
        authStatusRef.current = 'authenticated';
      } catch (err) {
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Unable to verify your Telegram session. Please retry.';
        playerIdRef.current = null;
        setPlayerIdentity(null);
        setRawProfile(createInitialStatsRecord());
        setDailySession(null);
        setAchievementsRecord(createEmptyAchievementsRecord());
        setBackgroundUnlockedAchievements([]);
        setLevelUpNotification(null);
        setRankUpNotification(null);
        setInviteCode('');
        setInvitesOverview(null);
        setInviteWelcomeCoins(null);
        setInviterJoinedNotification(null);
        setAuthStatus('error');
        setAuthError(message);
      }
    },
    [hydrateBootstrapState]
  );

  useEffect(() => {
    void authenticateAndLoad();
  }, [authenticateAndLoad]);

  // Automatic background retry when connectivity returns or periodically while queue is non-empty
  useEffect(() => {
    if (authStatus !== 'authenticated') return;

    const handleOnline = () => {
      void flushPendingSyncQueue({ interactive: false });
    };

    window.addEventListener('online', handleOnline);

    const intervalId =
      pendingSyncCount > 0
        ? window.setInterval(() => {
            if (!isDeviceOffline() && !isFlushingRef.current) {
              void flushPendingSyncQueue({ interactive: false });
            }
          }, 15000)
        : null;

    return () => {
      window.removeEventListener('online', handleOnline);
      if (intervalId !== null) {
        window.clearInterval(intervalId);
      }
    };
  }, [authStatus, pendingSyncCount, flushPendingSyncQueue]);

  const refreshForDate = useCallback(
    async (
      dateKey: string
    ): Promise<{
      puzzleNumber: number;
      dateKey: string;
      streakEvent: StreakNotificationEvent;
    } | null> => {
      if (authStatus !== 'authenticated') return null;
      if (previewModeRef.current) {
        const previewBootstrap = buildPreviewBootstrapState(dateKey);
        rawProfileRef.current = previewBootstrap.profile;
        setRawProfile(previewBootstrap.profile);
        setDailySession(previewBootstrap.dailySession);
        return {
          puzzleNumber: previewBootstrap.puzzleNumber,
          dateKey: previewBootstrap.dailySession.dateKey,
          streakEvent: previewBootstrap.streakEvent,
        };
      }
      if (isDeviceOffline()) return null;
      try {
        const bootstrap = await fetchPlayerBootstrap(dateKey);
        playerIdRef.current = bootstrap.telegramId;
        setPlayerIdentity({
          telegramId: bootstrap.telegramId,
          displayName: bootstrap.displayName || 'Player',
        });
        if (bootstrap.inviteSummary.inviteCode) {
          setInviteCode(bootstrap.inviteSummary.inviteCode);
        }
        if (
          bootstrap.inviteSummary.pendingInviterCoins > 0 &&
          bootstrap.inviteSummary.pendingInviterCount > 0
        ) {
          setInviterJoinedNotification({
            coinsAwarded: bootstrap.inviteSummary.pendingInviterCoins,
            friendsCount: bootstrap.inviteSummary.pendingInviterCount,
          });
        }
        await hydrateBootstrapState(
          bootstrap.telegramId,
          bootstrap.profile,
          bootstrap.dailySession,
          bootstrap.claimedAchievements,
          bootstrap.streakEvent
        );
        return {
          puzzleNumber: bootstrap.puzzleNumber,
          dateKey: bootstrap.dailySession.dateKey,
          streakEvent: bootstrap.streakEvent,
        };
      } catch {
        // Keep current local state if rollover refresh fails while offline
        return null;
      }
    },
    [authStatus, hydrateBootstrapState]
  );

  // Single authoritative coin balance directly from rawProfile (zero split overlays)
  const profile = rawProfile;

  const winRate = useMemo(
    () => computeWinRate(profile.gamesPlayed, profile.gamesWon),
    [profile.gamesPlayed, profile.gamesWon]
  );

  const levelInfo = useMemo(() => getLevelInfo(profile.xp), [profile.xp]);

  const claimDailyBonus = useCallback(
    async (
      dateKey: string,
      coinsAwarded?: number,
      doubled = false
    ): Promise<{ claimed: boolean; coinsAwarded: number; blockedByPreview?: boolean }> => {
      if (previewModeRef.current) {
        notifyPreviewBlocked();
        return { claimed: false, coinsAwarded: 0, blockedByPreview: true };
      }
      const lockKey = `claim_daily_reward:${dateKey}`;
      if (actionLockRef.current.has(lockKey)) {
        return { claimed: false, coinsAwarded: 0 };
      }
      actionLockRef.current.add(lockKey);

      try {
        const current = rawProfileRef.current;
        const idempotencyKey = `daily_reward:${dateKey}`;
        const localRes = claimDailyReward(current, dateKey, {
          coinsAwarded,
          doubled,
          idempotencyKey,
        });
        if (!localRes.claimed) {
          return { claimed: false, coinsAwarded: 0 };
        }

        // Offline-queued earn: credit locally first so progress is safe on device
        persistProfileLocally(localRes.nextProfile);

        setIsSaving(true);
        setSaveError(null);
        try {
          if (isDeviceOffline()) {
            enqueueAndNotifySaveFailure({
              type: 'claim_daily_reward',
              dateKey,
              coinsAwarded: localRes.coinsAwarded,
              doubled,
              idempotencyKey,
            });
            return { claimed: true, coinsAwarded: localRes.coinsAwarded };
          }

          const res = await claimDailyRewardRemote(dateKey, {
            doubled,
            idempotencyKey,
          });
          if (!res.claimed) {
            if (res.player) {
              persistProfileLocally(mergeRemotePlayerProfile(res.player, current));
            } else {
              persistProfileLocally(current);
            }
            return { claimed: false, coinsAwarded: 0 };
          }
          const previousLevel = Math.max(current.level, getLevelInfo(current.xp).level);
          let syncedProfile: UserStatsRecord = res.player
            ? mergeRemotePlayerProfile(res.player, current)
            : {
                ...localRes.nextProfile,
                coins: Math.max(0, Number(res.coins ?? localRes.nextProfile.coins)),
                lastDailyRewardClaimDateKey: res.lastDailyRewardDate ?? dateKey,
              };
          persistProfileLocally(syncedProfile);

          // Immediately claim any 7 / 14 / 30+ day streak milestone unlocked by this Daily Reward
          const prog = await syncProgressionAndAchievements(
            playerIdRef.current,
            syncedProfile,
            {
              mode: 'daily',
              checkStreakMilestone: true,
              profile: syncedProfile,
            },
            {
              serverClaimedAchievementIds: Array.isArray(res.player?.claimed_achievements)
                ? (res.player.claimed_achievements as AchievementId[])
                : undefined,
              previousLevel,
            }
          );
          syncedProfile = prog.nextProfile;
          if (prog.newlyReachedLevel && prog.levelUpCoinsAwarded > 0) {
            queueLevelUpPopupIfNeeded(syncedProfile, prog.newlyReachedLevel, prog.levelUpCoinsAwarded);
          }
          queueRankUpPopupIfNeeded(prog.newlyCompletedRanks);

          failurePopupShownRef.current = false;
          return { claimed: true, coinsAwarded: res.coinsAwarded };
        } catch (err) {
          if (isBusinessValidationError(err)) {
            persistProfileLocally(current);
            return { claimed: false, coinsAwarded: 0 };
          }
          enqueueAndNotifySaveFailure({
            type: 'claim_daily_reward',
            dateKey,
            coinsAwarded: localRes.coinsAwarded,
            doubled,
            idempotencyKey,
          });
          return { claimed: true, coinsAwarded: localRes.coinsAwarded };
        } finally {
          setIsSaving(false);
        }
      } finally {
        actionLockRef.current.delete(lockKey);
      }
    },
    [
      enqueueAndNotifySaveFailure,
      notifyPreviewBlocked,
      persistProfileLocally,
      queueLevelUpPopupIfNeeded,
      queueRankUpPopupIfNeeded,
      syncProgressionAndAchievements,
    ]
  );

  const requestDailyHint = useCallback(
    async (dateKey: string, elapsedSeconds: number) => {
      if (previewModeRef.current) {
        const msg = notifyPreviewBlocked();
        return { success: false as const, error: msg };
      }
      const lockKey = `request_daily_hint:${dateKey}`;
      if (actionLockRef.current.has(lockKey)) {
        return { success: false as const, error: 'Hint request already in progress.' };
      }
      actionLockRef.current.add(lockKey);

      const attemptRemoteHint = async () => {
        const current = rawProfileRef.current;
        const res = await useDailyHintRemote(dateKey, elapsedSeconds);

        const hintedMap: Record<number, string> = {};
        if (res.hintedPositions && typeof res.hintedPositions === 'object') {
          for (const [k, v] of Object.entries(res.hintedPositions)) {
            hintedMap[Number(k)] = String(v).toUpperCase();
          }
        } else {
          hintedMap[res.colIndex] = res.letter.toUpperCase();
        }
        const txCheck = applyCoinTransaction(current, {
          reason: 'hint_daily',
          amount: -HINT_COST,
          idempotencyKey: generateWalletTxId(`hint_daily_${dateKey}`),
          note: `Daily hint (${dateKey})`,
        });
        const updatedProfile: UserStatsRecord = {
          ...txCheck.nextProfile,
          coins: Math.max(0, Number(res.coins)),
        };
        persistProfileLocally(updatedProfile);
        setDailySession((prev) =>
          prev
            ? {
                ...prev,
                hintedLetters: hintedMap,
                hintsUsed: res.hintsUsed,
              }
            : null
        );
        return {
          success: true as const,
          colIndex: res.colIndex,
          letter: res.letter.toUpperCase(),
          hintedLetters: hintedMap,
          hintsUsed: res.hintsUsed,
          coins: Math.max(0, Number(res.coins)),
        };
      };

      setIsSaving(true);
      setSaveError(null);
      try {
        if (isDeviceOffline()) {
          pendingInteractiveRetryRef.current = async () => {
            try {
              const retryRes = await attemptRemoteHint();
              return retryRes.success;
            } catch {
              return false;
            }
          };
          notifySaveFailureOnce();
          return {
            success: false as const,
            error: 'Offline — your coins remain untouched.',
          };
        }

        const out = await attemptRemoteHint();
        failurePopupShownRef.current = false;
        return out;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not use daily hint.';
        if (!isBusinessValidationError(err)) {
          pendingInteractiveRetryRef.current = async () => {
            try {
              const retryRes = await attemptRemoteHint();
              return retryRes.success;
            } catch {
              return false;
            }
          };
          notifySaveFailureOnce();
        }
        return {
          success: false as const,
          error: msg,
        };
      } finally {
        setIsSaving(false);
        actionLockRef.current.delete(lockKey);
      }
    },
    [notifyPreviewBlocked, notifySaveFailureOnce, persistProfileLocally]
  );

  const submitDailyGuess = useCallback(
    async (
      dateKey: string,
      guess: string,
      elapsedSeconds: number,
      hintsUsedCount?: number
    ): Promise<
      | {
          success: true;
          data: SubmitDailyGuessResponse;
          unlockedAchievements: AchievementDefinition[];
        }
      | { success: false; error: string }
    > => {
      if (previewModeRef.current) {
        const msg = notifyPreviewBlocked();
        return { success: false as const, error: msg };
      }
      const attemptRemoteSubmit = async () => {
        const previousProfile = rawProfileRef.current;
        const previousLevel = Math.max(
          previousProfile.level,
          getLevelInfo(previousProfile.xp).level
        );

        const res = await submitDailyGuessRemote(dateKey, guess, elapsedSeconds);

        const resolvedHintsUsed =
          typeof hintsUsedCount === 'number'
            ? hintsUsedCount
            : dailySession?.hintsUsed ?? 0;

        setDailySession((prev) => {
          const resolvedPuzzleNumber = res.puzzleNumber ?? prev?.puzzleNumber;
          if (!resolvedPuzzleNumber || resolvedPuzzleNumber <= 0) {
            return prev;
          }
          return {
            puzzleNumber: resolvedPuzzleNumber,
            dateKey,
            guesses: res.guesses,
            evaluations: res.evaluations,
            hintedLetters: res.finished ? {} : prev?.hintedLetters ?? {},
            hintsUsed: prev?.hintsUsed ?? resolvedHintsUsed,
            elapsedSeconds: Math.max(1, Math.floor(elapsedSeconds)),
            won: res.finished ? res.solved : null,
            solvedAnswerWord: res.solved && res.answerWord ? res.answerWord : '',
            score: res.score ?? 0,
            coinsEarned: res.coinsEarned ?? 0,
            xpEarned: res.xpEarned ?? 0,
          };
        });

        let nextEvalProfile: UserStatsRecord = rawProfileRef.current;
        if (res.player) {
          nextEvalProfile = mergeRemotePlayerProfile(res.player, rawProfileRef.current);
          persistProfileLocally(nextEvalProfile);
        }

        let unlockedAchievements: AchievementDefinition[] = [];
        if (res.finished) {
          const prog = await syncProgressionAndAchievements(
            playerIdRef.current,
            nextEvalProfile,
            {
              mode: 'daily',
              dailyRound: {
                won: res.solved,
                guessesUsed: res.guesses.length,
                hintsUsed: resolvedHintsUsed,
              },
              profile: nextEvalProfile,
            },
            {
              serverClaimedAchievementIds: Array.isArray(res.player?.claimed_achievements)
                ? (res.player.claimed_achievements as AchievementId[])
                : undefined,
              previousLevel,
            }
          );
          nextEvalProfile = prog.nextProfile;
          unlockedAchievements = prog.unlockedAchievements;

          const serverLevelAward = res.levelUpCoinsAwarded ?? 0;
          const serverReachedLevel = res.newlyReachedLevel ?? null;
          const finalReachedLevel = prog.newlyReachedLevel ?? serverReachedLevel;
          const finalLevelCoins =
            prog.levelUpCoinsAwarded > 0 ? prog.levelUpCoinsAwarded : serverLevelAward;

          if (finalReachedLevel && finalLevelCoins > 0) {
            queueLevelUpPopupIfNeeded(nextEvalProfile, finalReachedLevel, finalLevelCoins);
          } else {
            const currentLevel = getLevelInfo(nextEvalProfile.xp).level;
            if (currentLevel > previousLevel) {
              let fallbackCoins = 0;
              for (let lvl = previousLevel + 1; lvl <= currentLevel; lvl++) {
                fallbackCoins += getLevelUpCoinsForLevel(lvl);
              }
              queueLevelUpPopupIfNeeded(nextEvalProfile, currentLevel, fallbackCoins);
            }
          }

          const finalCompletedRanks =
            prog.newlyCompletedRanks.length > 0
              ? prog.newlyCompletedRanks
              : res.newlyCompletedRanks ?? [];
          queueRankUpPopupIfNeeded(finalCompletedRanks);

          if (
            typeof res.inviteWelcomeBonusCoins === 'number' &&
            res.inviteWelcomeBonusCoins > 0
          ) {
            setInviteWelcomeCoins(res.inviteWelcomeBonusCoins);
          }
        }

        if (res.finished) {
          void fetchPlayerBootstrap(dateKey)
            .then(async (bootstrap) => {
              const prog = await syncProgressionAndAchievements(
                bootstrap.telegramId || playerIdRef.current,
                bootstrap.profile,
                {
                  mode: 'daily',
                  profile: bootstrap.profile,
                },
                {
                  serverClaimedAchievementIds: bootstrap.claimedAchievements,
                  previousLevel: previousLevel,
                }
              );
              persistProfileLocally(prog.nextProfile);
              setDailySession(bootstrap.dailySession);
              if (prog.unlockedAchievements.length > 0) {
                setBackgroundUnlockedAchievements((prev) => [...prev, ...prog.unlockedAchievements]);
              }
            })
            .catch(() => {
              // Immediate state is already applied
            });
        }

        return { success: true as const, data: res, unlockedAchievements };
      };

      setIsSaving(true);
      setSaveError(null);
      try {
        if (isDeviceOffline()) {
          storageRepository.saveProfileSync(rawProfileRef.current);
          pendingInteractiveRetryRef.current = async () => {
            try {
              const retryRes = await attemptRemoteSubmit();
              if (retryRes.success && retryRes.unlockedAchievements.length > 0) {
                setBackgroundUnlockedAchievements((prev) => [
                  ...prev,
                  ...retryRes.unlockedAchievements,
                ]);
              }
              return retryRes.success;
            } catch {
              return false;
            }
          };
          notifySaveFailureOnce();
          return {
            success: false,
            error: 'Offline — progress is safe on this device.',
          };
        }

        const result = await attemptRemoteSubmit();
        failurePopupShownRef.current = false;
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not save your guess.';
        if (!isBusinessValidationError(err)) {
          storageRepository.saveProfileSync(rawProfileRef.current);
          pendingInteractiveRetryRef.current = async () => {
            try {
              const retryRes = await attemptRemoteSubmit();
              if (retryRes.success && retryRes.unlockedAchievements.length > 0) {
                setBackgroundUnlockedAchievements((prev) => [
                  ...prev,
                  ...retryRes.unlockedAchievements,
                ]);
              }
              return retryRes.success;
            } catch {
              return false;
            }
          };
          notifySaveFailureOnce();
        }
        return { success: false, error: msg };
      } finally {
        setIsSaving(false);
      }
    },
    [
      dailySession?.hintsUsed,
      notifyPreviewBlocked,
      notifySaveFailureOnce,
      persistProfileLocally,
      queueLevelUpPopupIfNeeded,
      queueRankUpPopupIfNeeded,
      syncProgressionAndAchievements,
    ]
  );

  // Fail-closed spend: NEVER deduct local coins or reveal hint if offline or remote save fails
  const spendPracticeHintCoins = useCallback(async (): Promise<boolean> => {
    if (previewModeRef.current) {
      notifyPreviewBlocked();
      return false;
    }
    const lockKey = 'spend_practice_hint';
    if (actionLockRef.current.has(lockKey)) {
      return false;
    }
    actionLockRef.current.add(lockKey);

    try {
      const current = rawProfileRef.current;
      const idempotencyKey = generateWalletTxId('hint_practice');
      const spendCheck = spendHintCoins(current, HINT_COST, {
        mode: 'practice',
        idempotencyKey,
      });
      if (!spendCheck.success) {
        return false;
      }

      if (isDeviceOffline()) {
        notifySaveFailureOnce();
        return false;
      }

      setIsSaving(true);
      setSaveError(null);
      try {
        const res = await recordPracticeActionRemote('hint_coins', false, idempotencyKey);

        persistProfileLocally(
          mergeRemotePlayerProfile(res.player, current, {
            extraTx: spendCheck.nextProfile.coinHistory?.[0],
          })
        );
        failurePopupShownRef.current = false;
        return true;
      } catch (err) {
        if (!isBusinessValidationError(err)) {
          notifySaveFailureOnce();
        }
        return false;
      } finally {
        setIsSaving(false);
      }
    } finally {
      actionLockRef.current.delete(lockKey);
    }
  }, [notifyPreviewBlocked, notifySaveFailureOnce, persistProfileLocally]);

  const recordPracticeFinish = useCallback(
    async (
      won: boolean,
      guessesUsed: number = won ? 4 : 6
    ): Promise<{ coinsEarned: number; xpEarned: number } | null> => {
      if (previewModeRef.current) {
        notifyPreviewBlocked();
        return null;
      }
      const lockKey = 'record_practice_finish';
      if (actionLockRef.current.has(lockKey)) {
        return null;
      }
      actionLockRef.current.add(lockKey);

      try {
        const clampedGuesses = Math.max(1, Math.min(6, Math.floor(guessesUsed)));
        const current = rawProfileRef.current;
        const previousLevel = Math.max(current.level, getLevelInfo(current.xp).level);
        const info = getDailyPuzzleInfo();
        const idempotencyKey = generateWalletTxId('practice_finish');
        const localOutcome = applyRoundOutcome(current, {
          mode: 'practice',
          puzzleNumber: 0,
          dateKey: info.dateKey,
          targetWord: 'PRACT',
          guessesUsed: clampedGuesses,
          won,
          elapsedSeconds: 45,
          hintsUsed: 0,
        });

        // Save earned progress locally first and queue if offline/remote fails
        persistProfileLocally(localOutcome.nextProfile);
        if (localOutcome.newlyReachedLevel && localOutcome.levelUpCoinsAwarded > 0) {
          queueLevelUpPopupIfNeeded(
            localOutcome.nextProfile,
            localOutcome.newlyReachedLevel,
            localOutcome.levelUpCoinsAwarded
          );
        }
        queueRankUpPopupIfNeeded(localOutcome.newlyCompletedRanks);

        setIsSaving(true);
        setSaveError(null);
        try {
          if (isDeviceOffline()) {
            enqueueAndNotifySaveFailure({
              type: 'record_practice_action',
              action: 'practice_finish',
              won,
              guessesUsed: clampedGuesses,
              idempotencyKey,
            });
            return {
              coinsEarned: localOutcome.coinsEarned,
              xpEarned: localOutcome.xpEarned,
            };
          }

          const res = await recordPracticeActionRemote(
            'practice_finish',
            won,
            idempotencyKey,
            clampedGuesses
          );

          const merged = mergeRemotePlayerProfile(res.player, localOutcome.nextProfile);
          persistProfileLocally(merged);

          if ((res.newlyReachedLevel ?? null) && (res.levelUpCoinsAwarded ?? 0) > 0) {
            queueLevelUpPopupIfNeeded(
              merged,
              res.newlyReachedLevel ?? previousLevel + 1,
              res.levelUpCoinsAwarded ?? getLevelUpCoinsForLevel(previousLevel + 1)
            );
          }
          if (res.newlyCompletedRanks && res.newlyCompletedRanks.length > 0) {
            queueRankUpPopupIfNeeded(res.newlyCompletedRanks);
          }

          failurePopupShownRef.current = false;
          return {
            coinsEarned: res.coinsDelta,
            xpEarned: res.xpDelta,
          };
        } catch (err) {
          if (!isBusinessValidationError(err)) {
            enqueueAndNotifySaveFailure({
              type: 'record_practice_action',
              action: 'practice_finish',
              won,
              guessesUsed: clampedGuesses,
              idempotencyKey,
            });
          }
          return {
            coinsEarned: localOutcome.coinsEarned,
            xpEarned: localOutcome.xpEarned,
          };
        } finally {
          setIsSaving(false);
        }
      } finally {
        actionLockRef.current.delete(lockKey);
      }
    },
    [
      enqueueAndNotifySaveFailure,
      notifyPreviewBlocked,
      persistProfileLocally,
      queueLevelUpPopupIfNeeded,
      queueRankUpPopupIfNeeded,
    ]
  );

  // Fail-closed Store Theme purchase: never deduct locally on failure or offline
  const purchaseTheme = useCallback(
    async (
      themeId: BoardThemeId
    ): Promise<{ success: boolean; error?: StorePurchaseError }> => {
      if (previewModeRef.current) {
        notifyPreviewBlocked();
        return { success: false, error: 'save_failed' };
      }
      const lockKey = `purchase_theme:${themeId}`;
      if (actionLockRef.current.has(lockKey)) {
        return { success: false, error: 'save_failed' };
      }
      actionLockRef.current.add(lockKey);

      try {
        const current = rawProfileRef.current;
        const idempotencyKey = `store_theme:${themeId}`;
        const check = buyTheme(current, themeId, idempotencyKey);
        if (!check.success) {
          return { success: false, error: check.error };
        }

        if (isDeviceOffline()) {
          notifySaveFailureOnce();
          return { success: false, error: 'save_failed' };
        }

        setIsSaving(true);
        setSaveError(null);
        try {
          const res = await purchaseStoreItemRemote('theme', themeId, idempotencyKey);

          persistProfileLocally(
            mergeRemotePlayerProfile(res.player, current, {
              ownedThemes: check.nextProfile.ownedThemes,
              extraTx: check.nextProfile.coinHistory?.[0],
            })
          );
          failurePopupShownRef.current = false;
          return { success: true };
        } catch (err) {
          const classified = classifyPurchaseError(err);
          if (
            classified === 'insufficient_coins' ||
            classified === 'already_owned' ||
            classified === 'not_found'
          ) {
            return { success: false, error: classified };
          }
          notifySaveFailureOnce();
          return { success: false, error: 'save_failed' };
        } finally {
          setIsSaving(false);
        }
      } finally {
        actionLockRef.current.delete(lockKey);
      }
    },
    [notifyPreviewBlocked, notifySaveFailureOnce, persistProfileLocally]
  );

  const equipTheme = useCallback(
    (themeId: BoardThemeId): boolean => {
      if (previewModeRef.current) {
        notifyPreviewBlocked();
        return false;
      }
      const current = rawProfileRef.current;
      const localEquip = selectTheme(current, themeId);
      if (!localEquip.success) {
        return false;
      }

      persistProfileLocally(localEquip.nextProfile);
      setSaveError(null);

      if (isDeviceOffline()) {
        enqueueAndNotifySaveFailure({
          type: 'equip_cosmetic',
          itemType: 'theme',
          itemId: themeId,
        });
        return true;
      }

      void equipCosmeticRemote('theme', themeId)
        .then((res) => {
          persistProfileLocally(mergeRemotePlayerProfile(res.player, rawProfileRef.current));
          failurePopupShownRef.current = false;
        })
        .catch((err) => {
          if (isBusinessValidationError(err)) {
            persistProfileLocally(current);
            return;
          }
          enqueueAndNotifySaveFailure({
            type: 'equip_cosmetic',
            itemType: 'theme',
            itemId: themeId,
          });
        });
      return true;
    },
    [enqueueAndNotifySaveFailure, notifyPreviewBlocked, persistProfileLocally]
  );

  // Fail-closed Store Avatar purchase: never deduct locally on failure or offline
  const purchaseAvatar = useCallback(
    async (
      avatarId: AvatarId
    ): Promise<{ success: boolean; error?: StorePurchaseError }> => {
      if (previewModeRef.current) {
        notifyPreviewBlocked();
        return { success: false, error: 'save_failed' };
      }
      const lockKey = `purchase_avatar:${avatarId}`;
      if (actionLockRef.current.has(lockKey)) {
        return { success: false, error: 'save_failed' };
      }
      actionLockRef.current.add(lockKey);

      try {
        const current = rawProfileRef.current;
        const idempotencyKey = `store_avatar:${avatarId}`;
        const check = buyAvatar(current, avatarId, idempotencyKey);
        if (!check.success) {
          return { success: false, error: check.error };
        }

        if (isDeviceOffline()) {
          notifySaveFailureOnce();
          return { success: false, error: 'save_failed' };
        }

        setIsSaving(true);
        setSaveError(null);
        try {
          const res = await purchaseStoreItemRemote('avatar', avatarId, idempotencyKey);

          persistProfileLocally(
            mergeRemotePlayerProfile(res.player, current, {
              ownedAvatars: check.nextProfile.ownedAvatars,
              extraTx: check.nextProfile.coinHistory?.[0],
            })
          );
          failurePopupShownRef.current = false;
          return { success: true };
        } catch (err) {
          const classified = classifyPurchaseError(err);
          if (
            classified === 'insufficient_coins' ||
            classified === 'already_owned' ||
            classified === 'not_found'
          ) {
            return { success: false, error: classified };
          }
          notifySaveFailureOnce();
          return { success: false, error: 'save_failed' };
        } finally {
          setIsSaving(false);
        }
      } finally {
        actionLockRef.current.delete(lockKey);
      }
    },
    [notifyPreviewBlocked, notifySaveFailureOnce, persistProfileLocally]
  );

  const equipAvatar = useCallback(
    async (avatarId: AvatarId): Promise<boolean> => {
      if (previewModeRef.current) {
        notifyPreviewBlocked();
        return false;
      }
      const current = rawProfileRef.current;
      const localEquip = selectAvatar(current, avatarId);
      if (!localEquip.success) {
        return false;
      }

      persistProfileLocally(localEquip.nextProfile);
      setSaveError(null);

      try {
        if (isDeviceOffline()) {
          enqueueAndNotifySaveFailure({
            type: 'equip_cosmetic',
            itemType: 'avatar',
            itemId: avatarId,
          });
          return true;
        }

        const res = await equipCosmeticRemote('avatar', avatarId);

        persistProfileLocally(mergeRemotePlayerProfile(res.player, rawProfileRef.current));
        failurePopupShownRef.current = false;
        return true;
      } catch (err) {
        if (isBusinessValidationError(err)) {
          persistProfileLocally(current);
          return false;
        }
        enqueueAndNotifySaveFailure({
          type: 'equip_cosmetic',
          itemType: 'avatar',
          itemId: avatarId,
        });
        return true;
      }
    },
    [enqueueAndNotifySaveFailure, notifyPreviewBlocked, persistProfileLocally]
  );

  // Fail-closed Streak Freeze purchase: never deduct locally on failure or offline
  const purchaseStreakFreeze = useCallback(async (): Promise<{
    success: boolean;
    error?: StorePurchaseError;
  }> => {
    if (previewModeRef.current) {
      notifyPreviewBlocked();
      return { success: false, error: 'save_failed' };
    }
    const lockKey = 'purchase_streak_freeze';
    if (actionLockRef.current.has(lockKey)) {
      return { success: false, error: 'save_failed' };
    }
    actionLockRef.current.add(lockKey);

    try {
      const current = rawProfileRef.current;
      const idempotencyKey = generateWalletTxId('store_streak_freeze');
      const check = buyStreakFreeze(current, idempotencyKey);
      if (!check.success) {
        return { success: false, error: check.error };
      }

      if (isDeviceOffline()) {
        notifySaveFailureOnce();
        return { success: false, error: 'save_failed' };
      }

      setIsSaving(true);
      setSaveError(null);
      try {
        const res = await purchaseStoreItemRemote('streak_freeze', 'streak_freeze', idempotencyKey);

        persistProfileLocally(
          mergeRemotePlayerProfile(res.player, current, {
            extraTx: check.nextProfile.coinHistory?.[0],
          })
        );
        failurePopupShownRef.current = false;
        return { success: true };
      } catch (err) {
        const classified = classifyPurchaseError(err);
        if (
          classified === 'insufficient_coins' ||
          classified === 'already_owned' ||
          classified === 'not_found'
        ) {
          return { success: false, error: classified };
        }
        notifySaveFailureOnce();
        return { success: false, error: 'save_failed' };
      } finally {
        setIsSaving(false);
      }
    } finally {
      actionLockRef.current.delete(lockKey);
    }
  }, [notifyPreviewBlocked, notifySaveFailureOnce, persistProfileLocally]);

  // Coin Packs are paused ("Coming Soon") until payment integration is live
  const purchaseCoinPack = useCallback(
    async (
      _packId: string
    ): Promise<{ success: boolean; coinsAdded?: number; error?: StorePurchaseError }> => {
      if (previewModeRef.current) {
        notifyPreviewBlocked();
      }
      return { success: false, error: 'save_failed' };
    },
    [notifyPreviewBlocked]
  );

  const checkAndReconcileStreak = useCallback(
    async (dateKey: string): Promise<StreakNotificationEvent> => {
      if (previewModeRef.current) {
        const current = rawProfileRef.current;
        const { nextProfile, event } = evaluateStreakReconciliation(current, dateKey);
        if (event.type !== 'none') {
          persistProfileLocally(nextProfile);
        }
        return event;
      }

      // Live Telegram sessions rely strictly on server-authoritative reconciliation from get_player_bootstrap
      const pending = serverStreakEventRef.current;
      if (pending && pending.dateKey === dateKey) {
        serverStreakEventRef.current = null;
        return pending.event;
      }
      return { type: 'none' };
    },
    [persistProfileLocally]
  );

  return {
    authStatus,
    authError,
    isPreviewMode,
    previewBlockedMessage,
    notifyPreviewBlocked,
    isSaving,
    saveError,
    clearSaveError,
    saveFailedModalOpen,
    isRetryingSync,
    pendingSyncCount,
    retryPendingSaves,
    dismissSaveFailedModal,
    playerIdentity,
    profile,
    dailySession,
    unlockedAchievements: ACHIEVEMENTS_ENABLED ? achievementsRecord.unlockedIds : [],
    backgroundUnlockedAchievements,
    consumeBackgroundUnlockedAchievements,
    levelUpNotification,
    dismissLevelUpNotification,
    rankUpNotification,
    dismissRankUpNotification,
    inviteCode,
    invitesOverview,
    isLoadingInvites,
    refreshInvites,
    inviteWelcomeCoins,
    dismissInviteWelcomeCoins,
    inviterJoinedNotification,
    dismissInviterJoinedNotification,
    winRate,
    levelInfo,
    authenticateAndLoad,
    refreshForDate,
    checkAndReconcileStreak,
    claimDailyBonus,
    requestDailyHint,
    submitDailyGuess,
    spendPracticeHintCoins,
    recordPracticeFinish,
    purchaseTheme,
    equipTheme,
    purchaseAvatar,
    equipAvatar,
    purchaseStreakFreeze,
    purchaseCoinPack,
  };
}
