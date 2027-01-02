import type { CoinTransactionRecord } from '../../game/coinWallet';
import { PREVIEW_PUBLIC_UID } from '../../game/publicUid';
import {
  PuzzleHistoryEntry,
  getDaysBetweenLocalDateKeys,
  getPreviousLocalDateKey,
  getTotalXpForLevel,
} from '../../game/lexEngine';
import type { RankedLeaderboardEntry } from '../leaderboard/leaderboardService';
import { STORAGE_SCHEMA_VERSION, type UserStatsRecord } from '../storage/types';
import type { InvitesOverviewResponse, MappedBootstrapState } from '../supabase/dailylexApi';
import { getTelegramInitData } from '../telegram/telegramApp';
import { hasNonEmptyTelegramInitData } from '../telegram/telegramDetection';

export const PREVIEW_USER_ID = 'preview-user-0001';
export const PREVIEW_USER_NAME = 'Preview User';
export const PREVIEW_BLOCKED_MESSAGE = 'Preview mode: this works only inside Telegram';

export class PreviewModeBlockedError extends Error {
  readonly isPreviewBlocked = true;

  constructor(message: string = PREVIEW_BLOCKED_MESSAGE) {
    super(message);
    this.name = 'PreviewModeBlockedError';
  }
}

let previewModeActive = false;

/**
 * Synchronizes preview mode strictly from Telegram initData.
 * When non-empty Telegram initData exists, preview mode is unconditionally locked OFF.
 */
export function syncPreviewModeFromInitData(initData: string | null | undefined): boolean {
  if (hasNonEmptyTelegramInitData(initData)) {
    previewModeActive = false;
    return false;
  }
  previewModeActive = true;
  return true;
}

/**
 * Returns true only when preview mode is enabled AND no real Telegram initData is present.
 */
export function isPreviewModeActive(): boolean {
  if (typeof window !== 'undefined') {
    const liveInitData = getTelegramInitData();
    if (hasNonEmptyTelegramInitData(liveInitData)) {
      previewModeActive = false;
      return false;
    }
  }
  return previewModeActive;
}

/**
 * Guards every Supabase mutation / user-scoped write so preview mode or missing Telegram initData
 * never issues insert/update/delete/write RPC requests.
 */
export function assertWritableTelegramSession(): void {
  if (isPreviewModeActive()) {
    throw new PreviewModeBlockedError();
  }
  if (typeof window !== 'undefined' && !hasNonEmptyTelegramInitData(getTelegramInitData())) {
    throw new PreviewModeBlockedError();
  }
}

export function isPreviewModeBlockedError(err: unknown): boolean {
  if (err instanceof PreviewModeBlockedError) return true;
  if (err && typeof err === 'object' && (err as { isPreviewBlocked?: unknown }).isPreviewBlocked === true) {
    return true;
  }
  return false;
}

export function getPreviewPuzzleNumber(dateKey: string): number {
  const days = getDaysBetweenLocalDateKeys('2025-12-30', dateKey);
  return Math.max(1, days);
}

export const PREVIEW_INVITE_CODE = 'PREVIEW7';

export function buildPreviewBootstrapState(dateKey: string): MappedBootstrapState {
  const puzzleNumber = getPreviewPuzzleNumber(dateKey);
  const prev1 = getPreviousLocalDateKey(dateKey) || dateKey;
  const prev2 = getPreviousLocalDateKey(prev1) || prev1;
  const prev3 = getPreviousLocalDateKey(prev2) || prev2;

  const sampleLevel = 7;
  const sampleXp = getTotalXpForLevel(sampleLevel) + 65;

  const history: PuzzleHistoryEntry[] = [
    {
      puzzleNumber: Math.max(1, puzzleNumber - 1),
      dateKey: prev1,
      word: '',
      guessesUsed: 3,
      won: true,
      elapsedSeconds: 46,
      mode: 'daily',
      score: 760,
      hintsUsed: 0,
      coinsEarned: 80,
    },
    {
      puzzleNumber: Math.max(1, puzzleNumber - 2),
      dateKey: prev2,
      word: '',
      guessesUsed: 4,
      won: true,
      elapsedSeconds: 68,
      mode: 'daily',
      score: 640,
      hintsUsed: 0,
      coinsEarned: 60,
    },
    {
      puzzleNumber: Math.max(1, puzzleNumber - 3),
      dateKey: prev3,
      word: '',
      guessesUsed: 5,
      won: true,
      elapsedSeconds: 94,
      mode: 'daily',
      score: 520,
      hintsUsed: 1,
      coinsEarned: 45,
    },
  ];

  const coinHistory: CoinTransactionRecord[] = [
    {
      id: 'preview_tx_1',
      reason: 'daily_challenge_win',
      amount: 80,
      balanceBefore: 400,
      balanceAfter: 480,
      idempotencyKey: `preview_daily_win_${prev1}`,
      createdAt: `${prev1}T09:15:00Z`,
    },
    {
      id: 'preview_tx_2',
      reason: 'daily_reward',
      amount: 25,
      balanceBefore: 375,
      balanceAfter: 400,
      idempotencyKey: `preview_daily_reward_${prev1}`,
      createdAt: `${prev1}T09:12:00Z`,
    },
  ];

  const profile: UserStatsRecord = {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    userId: PREVIEW_USER_ID,
    publicUid: PREVIEW_PUBLIC_UID,
    streak: 4,
    maxStreak: 9,
    coins: 480,
    level: sampleLevel,
    xp: sampleXp,
    bestScore: 840,
    totalPoints: 7420,
    gamesPlayed: 14,
    gamesWon: 12,
    lastDailyCompletedKey: prev1,
    lastDailyWinDateKey: prev1,
    lastDailyRewardClaimDateKey: null,
    lastStreakActivityDateKey: prev1,
    ownedThemes: ['midnight', 'ocean'],
    activeTheme: 'midnight',
    ownedAvatars: ['headset_boy', 'headset_girl', 'cyber_girl'],
    activeAvatar: 'headset_boy',
    streakFreezes: 1,
    lastStreakFreezeDateKey: null,
    lastStreakNotificationDateKey: dateKey,
    claimedStreakMilestones: [],
    claimedLevelRewards: [2, 3, 4, 5, 6, 7],
    claimedRankRewards: ['newbie'],
    coinHistory,
    history,
    guessDistribution: { 1: 0, 2: 2, 3: 5, 4: 3, 5: 1, 6: 1 },
    updatedAt: new Date().toISOString(),
  };

  return {
    telegramId: PREVIEW_USER_ID,
    displayName: PREVIEW_USER_NAME,
    profile,
    puzzleNumber,
    dailySession: {
      puzzleNumber,
      dateKey,
      guesses: [],
      evaluations: [],
      hintedLetters: {},
      hintsUsed: 0,
      elapsedSeconds: 0,
      won: null,
      solvedAnswerWord: '',
      score: 0,
      coinsEarned: 0,
      xpEarned: 0,
    },
    streakEvent: { type: 'none' },
    inviteSummary: {
      inviteCode: PREVIEW_INVITE_CODE,
      pendingInviterCoins: 0,
      pendingInviterCount: 0,
    },
    paymentsEnabled: false,
    starsTermsAcceptedAt: null,
  };
}

export function buildPreviewInvitesOverview(): InvitesOverviewResponse {
  const now = Date.now();
  const twoDaysAgo = new Date(now - 2 * 86_400_000).toISOString();
  const sixHoursAgo = new Date(now - 6 * 3_600_000).toISOString();

  return {
    inviteCode: PREVIEW_INVITE_CODE,
    totalInvited: 2,
    totalCoinsEarned: 30,
    friends: [
      {
        displayName: '@liam_words',
        joinedAt: sixHoursAgo,
        rewarded: false,
        status: 'Pending',
      },
      {
        displayName: '@maya_lex',
        joinedAt: twoDaysAgo,
        rewarded: true,
        status: 'Rewarded',
      },
    ],
  };
}

export function buildPreviewLeaderboardEntries(
  dateKey: string,
  puzzleNumber = getPreviewPuzzleNumber(dateKey)
): RankedLeaderboardEntry[] {
  return [
    {
      id: `${dateKey}_preview_1`,
      userId: 'preview-lb-1',
      username: 'Aria',
      avatarId: 'astronaut',
      dateKey,
      puzzleNumber,
      won: true,
      elapsedSeconds: 34,
      guessesUsed: 3,
      hintsUsed: 0,
      finishedAt: `${dateKey}T06:10:00Z`,
      isCurrentPlayer: false,
      rank: 1,
    },
    {
      id: `${dateKey}_preview_2`,
      userId: 'preview-lb-2',
      username: 'Nolan',
      avatarId: 'headset_girl',
      dateKey,
      puzzleNumber,
      won: true,
      elapsedSeconds: 47,
      guessesUsed: 3,
      hintsUsed: 0,
      finishedAt: `${dateKey}T06:18:00Z`,
      isCurrentPlayer: false,
      rank: 2,
    },
    {
      id: `${dateKey}_preview_3`,
      userId: 'preview-lb-3',
      username: 'Mina',
      avatarId: 'owl',
      dateKey,
      puzzleNumber,
      won: true,
      elapsedSeconds: 58,
      guessesUsed: 4,
      hintsUsed: 0,
      finishedAt: `${dateKey}T06:24:00Z`,
      isCurrentPlayer: false,
      rank: 3,
    },
    {
      id: `${dateKey}_preview_4`,
      userId: 'preview-lb-4',
      username: 'Kiran',
      avatarId: 'headset_boy',
      dateKey,
      puzzleNumber,
      won: true,
      elapsedSeconds: 74,
      guessesUsed: 4,
      hintsUsed: 1,
      finishedAt: `${dateKey}T07:05:00Z`,
      isCurrentPlayer: false,
      rank: 4,
    },
    {
      id: `${dateKey}_preview_5`,
      userId: 'preview-lb-5',
      username: 'Elena',
      avatarId: 'owl',
      dateKey,
      puzzleNumber,
      won: true,
      elapsedSeconds: 92,
      guessesUsed: 5,
      hintsUsed: 0,
      finishedAt: `${dateKey}T07:40:00Z`,
      isCurrentPlayer: false,
      rank: 5,
    },
    {
      id: `${dateKey}_preview_6`,
      userId: 'preview-lb-6',
      username: 'Devon',
      avatarId: 'headset_boy',
      dateKey,
      puzzleNumber,
      won: false,
      elapsedSeconds: 138,
      guessesUsed: 6,
      hintsUsed: 1,
      finishedAt: `${dateKey}T08:12:00Z`,
      isCurrentPlayer: false,
      rank: null,
    },
  ];
}

export function buildPreviewFriendlyHubState() {
  const now = Date.now();
  return {
    activeRooms: [],
    history: [
      {
        id: 'preview_fmh_1',
        roomCode: 'LEX74K',
        playedAt: new Date(now - 3 * 3_600_000).toISOString(),
        guessCount: 3,
        timeTakenSeconds: 44,
        solved: true,
        finalRank: 2,
        totalPlayers: 6,
        word: 'CRANE',
      },
      {
        id: 'preview_fmh_2',
        roomCode: 'WORD9P',
        playedAt: new Date(now - 26 * 3_600_000).toISOString(),
        guessCount: 5,
        timeTakenSeconds: 89,
        solved: true,
        finalRank: 1,
        totalPlayers: 4,
        word: 'STONE',
      },
    ],
  };
}
