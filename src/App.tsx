import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Home, Lightbulb, Play, Settings, Store, Trophy } from 'lucide-react';
import {
  AvatarId,
  GameMode,
  GameStatus,
  HINT_COST,
  TileState,
  applyHintToSlots,
  areAllSlotsFilled,
  buildMergedGuess,
  calculateOutcomeRewards,
  createEmptySlots,
  ensureValidGuessesLoaded,
  formatCountdown,
  getDailyPuzzleInfo,
  getKeyboardStatesFromEvaluations,
  getMaxHintsForMode,
  getRandomPracticeWord,
  getSecondsUntilLocalMidnight,
  isExpandedValidGuessesLoaded,
  isValidGuessWord,
  pickHintPosition,
  preloadValidGuesses,
  resolveRoundState,
} from './game/lexEngine';
import { applyBoardKeyToSlots } from './game/typingInput';
import { getBoardTheme } from './game/storeCatalog';
import { useDailyLexState } from './hooks/useDailyLexState';
import { soundEngine } from './game/sound';
import {
  bindTelegramBackButton,
  initTelegramMiniApp,
  parseRoomCodeFromStartParam,
  setTelegramClosingConfirmation,
  setVibrationEnabled,
  telegramHaptics,
} from './services/telegram/telegramApp';
import {
  SettingsPreferences,
  loadSettingsPreferences,
  resolveTelegramDisplayName,
  resolveTilePalette,
  saveSettingsPreferences,
} from './services/settings/settingsPreferences';
import { DailyLexSplashScreen } from './components/DailyLexSplashScreen';
import { TelegramRequiredModal } from './components/TelegramRequiredModal';
import { TitleScreen } from './components/TitleScreen';
import { StoreScreen } from './components/StoreScreen';
import { DailyResultScreen } from './components/DailyResultScreen';
import { ProfileScreen } from './components/ProfileScreen';
import { LeaderboardScreen } from './components/LeaderboardScreen';
import { SettingsScreen } from './components/SettingsScreen';
import type { HowToPlayView } from './game/howToPlayContent';
import { GameHeader } from './components/GameHeader';
import { PuzzleGrid } from './components/PuzzleGrid';
import { QwertyKeyboard } from './components/QwertyKeyboard';
import { DesktopLeftPanel, DesktopRightPanel } from './components/DesktopSidePanels';
import {
  HelpModal,
  OutcomeModal,
  PauseModal,
} from './components/GameModals';
import { PracticeHintChoiceModal } from './components/PracticeHintModals';
import {
  canOpenPracticeHintConfirm,
  createPracticeSetRecord,
  loadPracticeSetRecord,
  savePracticeSetRecord,
} from './game/practiceHintConfig';
import { LevelUpModal } from './components/LevelUpModal';
import { RankUpModal } from './components/RankUpModal';
import { RanksScreen, type RanksSubView } from './components/RanksScreen';
import { InviteScreen } from './components/InviteScreen';
import { InviteWelcomeModal, InviterRewardModal } from './components/InviteRewardModals';
import { DailyHintConfirmModal } from './components/DailyHintConfirmModal';
import { canOpenDailyHintConfirm } from './game/dailyHintConfig';
import { NotEnoughCoinsModal } from './components/NotEnoughCoinsModal';
import { SaveFailedModal } from './components/SaveFailedModal';
import { FreshStartTodayModal, StreakFreezeUsedModal } from './components/StreakModals';
import { StarsSuccessModal } from './components/StarsSuccessModal';
import { StreakNotificationEvent } from './game/statsManager';
import { resolveActiveNotificationPopup } from './game/popupQueue';
import {
  getTodayLeaderboard,
  RankedLeaderboardEntry,
} from './services/leaderboard/leaderboardService';
import {
  FriendlyHubState,
  FriendlyRoomErrorInfo,
  FriendlyRoomPreview,
  FriendlyRoomState,
  classifyFriendlyRoomError,
} from './game/friendlyRoom';
import {
  createFriendlyRoomRemote,
  fetchFriendlyHubStateRemote,
  fetchFriendlyRoomStateRemote,
  joinFriendlyRoomRemote,
  previewFriendlyRoomRemote,
  startFriendlyRoomRemote,
  submitFriendlyGuessRemote,
} from './services/supabase/friendlyRoomApi';
import { buildPreviewFriendlyHubState } from './services/preview/previewMode';
import { FriendlyMatchHubScreen } from './components/FriendlyMatchHubScreen';
import { FriendlyRoomScreen } from './components/FriendlyRoomScreen';
import { MatchRoomJoinScreen } from './components/MatchRoomJoinScreen';
import {
  MatchRoomStatusScreen,
  MatchRoomStatusVariant,
} from './components/MatchRoomStatusScreen';

export default function App() {
  const [isSplashDismissed, setIsSplashDismissed] = useState(false);
  const [dailyInfo, setDailyInfo] = useState(() => getDailyPuzzleInfo());
  const [secondsUntilMidnight, setSecondsUntilMidnight] = useState(() =>
    getSecondsUntilLocalMidnight()
  );

  const telegramConfig = useMemo(() => initTelegramMiniApp(), []);
  const pendingRoomCode = useMemo(
    () => parseRoomCodeFromStartParam(telegramConfig.startParam),
    [telegramConfig.startParam]
  );
  const initialAutostart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return true;
    return telegramConfig.startParam === 'daily' || telegramConfig.startParam === 'practice';
  }, [telegramConfig.startParam]);

  const {
    authStatus,
    authError,
    isPreviewMode,
    previewBlockedMessage,
    notifyPreviewBlocked,
    isSaving,
    saveFailedModalOpen,
    isRetryingSync,
    retryPendingSaves,
    dismissSaveFailedModal,
    playerIdentity,
    profile,
    dailySession,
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
    paymentsEnabled,
    starsTermsAcceptedAt,
    unnotifiedStarOrders,
    acceptStarsTerms,
    refreshStarOrdersAndProfile,
    dismissUnnotifiedStarOrders,
  } = useDailyLexState();

  const activePuzzleNumber = useMemo<number | null>(() => {
    if (
      dailySession &&
      dailySession.dateKey === dailyInfo.dateKey &&
      Number.isInteger(dailySession.puzzleNumber) &&
      dailySession.puzzleNumber > 0
    ) {
      return dailySession.puzzleNumber;
    }
    return null;
  }, [dailySession, dailyInfo.dateKey]);

  const [gameStatus, setGameStatus] = useState<GameStatus>('title');
  const [mode, setMode] = useState<GameMode>(() =>
    telegramConfig.startParam === 'practice' ? 'practice' : 'daily'
  );

  // For Daily mode, targetWord stays '' unless solved (never revealed on client during play or loss)
  const [targetWord, setTargetWord] = useState<string>('');
  const [guesses, setGuesses] = useState<string[]>([]);
  const [dailyEvaluations, setDailyEvaluations] = useState<TileState[][]>([]);
  const [activeSlots, setActiveSlots] = useState<string[]>(() => createEmptySlots());
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [hintedLetters, setHintedLetters] = useState<Record<number, string>>({});
  const [hintsUsed, setHintsUsed] = useState<number>(0);
  const [roundWon, setRoundWon] = useState<boolean | null>(null);
  const [lastOutcomeReward, setLastOutcomeReward] = useState<{
    score: number;
    coinsEarned: number;
    xpEarned: number;
    capReached?: boolean;
  }>({
    score: 0,
    coinsEarned: 0,
    xpEarned: 0,
    capReached: false,
  });

  const [invalidRowShake, setInvalidRowShake] = useState(false);
  const [lastRevealedRow, setLastRevealedRow] = useState<number | null>(null);
  const [wonRow, setWonRow] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [preferences, setPreferences] = useState<SettingsPreferences>(() =>
    loadSettingsPreferences()
  );

  const [showHelp, setShowHelp] = useState(false);
  const [leaderboardEntries, setLeaderboardEntries] = useState<RankedLeaderboardEntry[]>([]);
  const [practiceSetId, setPracticeSetId] = useState<string | null>(null);
  const [showPracticeHintModal, setShowPracticeHintModal] = useState(false);
  const [showDailyHintConfirm, setShowDailyHintConfirm] = useState(false);
  const [insufficientCoinsData, setInsufficientCoinsData] = useState<{
    neededCoins: number;
    currentCoins: number;
    source: 'daily' | 'practice' | 'store';
  } | null>(null);
  const [showOutcomeModal, setShowOutcomeModal] = useState(false);
  const [activeStreakNotification, setActiveStreakNotification] =
    useState<StreakNotificationEvent | null>(null);
  const [pendingStreakNotification, setPendingStreakNotification] =
    useState<StreakNotificationEvent | null>(null);
  const [storeFocusSection, setStoreFocusSection] = useState<
    'coin-packs' | 'streak-freeze' | null
  >(null);
  const [previousScreen, setPreviousScreen] = useState<Exclude<GameStatus, 'store'>>('title');
  const [pauseOrigin, setPauseOrigin] = useState<Exclude<GameStatus, 'paused'>>('playing');
  const [settingsOrigin, setSettingsOrigin] = useState<Exclude<GameStatus, 'settings'>>('title');
  const [ranksOrigin, setRanksOrigin] = useState<'title' | 'profile'>('title');
  const [ranksSubView, setRanksSubView] = useState<RanksSubView>('overview');
  const [howToPlayView, setHowToPlayView] = useState<HowToPlayView>('closed');

  // Friendly Match state
  const [friendlyHubState, setFriendlyHubState] = useState<FriendlyHubState>({
    activeRooms: [],
    history: [],
  });
  const [isLoadingFriendlyHub, setIsLoadingFriendlyHub] = useState(false);
  const [isCreatingFriendlyRoom, setIsCreatingFriendlyRoom] = useState(false);
  const [isJoiningFriendlyRoom, setIsJoiningFriendlyRoom] = useState(false);
  const [isStartingFriendlyRoom, setIsStartingFriendlyRoom] = useState(false);
  const [isSubmittingFriendlyGuess, setIsSubmittingFriendlyGuess] = useState(false);
  const [activeFriendlyRoom, setActiveFriendlyRoom] = useState<FriendlyRoomState | null>(null);
  const [friendlyRoomError, setFriendlyRoomError] = useState<FriendlyRoomErrorInfo | null>(null);
  const [pendingRoomPreview, setPendingRoomPreview] = useState<FriendlyRoomPreview | null>(null);
  const [matchRoomStatusView, setMatchRoomStatusView] = useState<{
    variant: MatchRoomStatusVariant;
    message?: string;
  } | null>(null);
  const [joinScreenError, setJoinScreenError] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const outcomeTimerRef = useRef<number | null>(null);
  const hydratedAuthRef = useRef<boolean>(false);
  const handledRoomDeepLinkRef = useRef<string | null>(null);
  const isSubmittingGuessRef = useRef<boolean>(false);
  const isRequestingHintRef = useRef<boolean>(false);
  const activeSlotsRef = useRef<string[]>(activeSlots);
  const hintedLettersRef = useRef<Record<number, string>>(hintedLetters);
  const handleSubmitGuessRef = useRef<() => Promise<void>>(async () => {});
  const inputGuardsRef = useRef({
    gameStatus,
    roundWon,
    showHelp,
    showDailyHintConfirm,
    showPracticeHintModal,
  });
  inputGuardsRef.current = {
    gameStatus,
    roundWon,
    showHelp,
    showDailyHintConfirm,
    showPracticeHintModal,
  };
  hintedLettersRef.current = hintedLetters;

  const commitActiveSlots = useCallback(
    (updater: string[] | ((prev: string[]) => string[])) => {
      const next =
        typeof updater === 'function' ? updater(activeSlotsRef.current) : updater;
      if (next === activeSlotsRef.current) return;
      activeSlotsRef.current = next;
      setActiveSlots(next);
    },
    []
  );

  const activeTheme = useMemo(() => getBoardTheme(profile.activeTheme), [profile.activeTheme]);
  const tilePalette = useMemo(
    () => resolveTilePalette(preferences.tileColors),
    [preferences.tileColors]
  );
  const maxHintsForMode = getMaxHintsForMode(mode);
  const hintsLeft = Math.max(0, maxHintsForMode - hintsUsed);

  const activePlayerKey = useMemo(
    () => playerIdentity?.telegramId ?? (profile.userId || null),
    [playerIdentity?.telegramId, profile.userId]
  );

  const currentUsername = useMemo(
    () => playerIdentity?.displayName || resolveTelegramDisplayName(telegramConfig.user),
    [playerIdentity?.displayName, telegramConfig.user]
  );

  const updatePreferences = useCallback(
    (updater: (prev: SettingsPreferences) => SettingsPreferences) => {
      setPreferences((prev) => {
        const next = updater(prev);
        saveSettingsPreferences(next);
        return next;
      });
    },
    []
  );

  useEffect(() => {
    soundEngine.setMuted(!preferences.soundEffects);
    soundEngine.setMusicEnabled(preferences.music);
    setVibrationEnabled(preferences.vibration);
  }, [preferences.soundEffects, preferences.music, preferences.vibration]);

  useEffect(() => {
    if (!preferences.music) return;
    const resumeAmbientOnGesture = () => {
      soundEngine.setMusicEnabled(true);
    };
    window.addEventListener('pointerdown', resumeAmbientOnGesture, { once: true });
    window.addEventListener('keydown', resumeAmbientOnGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', resumeAmbientOnGesture);
      window.removeEventListener('keydown', resumeAmbientOnGesture);
    };
  }, [preferences.music]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2200);
  }, []);

  // Preload expanded valid-guess dictionary in background after Home screen appears
  useEffect(() => {
    if (authStatus !== 'authenticated' || !dailySession || !isSplashDismissed) {
      return;
    }
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(() => preloadValidGuesses(), { timeout: 1500 });
      return () => win.cancelIdleCallback?.(idleId);
    }
    const timer = window.setTimeout(() => preloadValidGuesses(), 120);
    return () => window.clearTimeout(timer);
  }, [authStatus, dailySession, isSplashDismissed]);

  // Hydrate Daily (or an in-progress Practice set) cleanly once authentication & bootstrap finish
  useEffect(() => {
    if (authStatus !== 'authenticated') {
      hydratedAuthRef.current = false;
      return;
    }
    if (!dailySession || hydratedAuthRef.current) return;
    hydratedAuthRef.current = true;

    if (pendingRoomCode && handledRoomDeepLinkRef.current !== pendingRoomCode) {
      handledRoomDeepLinkRef.current = pendingRoomCode;
      preloadValidGuesses();
      setMode('daily');
      setFriendlyRoomError(null);
      setJoinScreenError(null);
      setMatchRoomStatusView(null);
      setPendingRoomPreview(null);
      setIsJoiningFriendlyRoom(true);
      void (async () => {
        const routeErrorToStatus = (err: unknown) => {
          const info = classifyFriendlyRoomError(err);
          if (info.code === 'room_full') {
            setMatchRoomStatusView({ variant: 'full' });
            setGameStatus('friendly_full');
            return;
          }
          if (info.code === 'room_expired') {
            setMatchRoomStatusView({ variant: 'expired' });
            setGameStatus('friendly_expired');
            return;
          }
          if (info.code === 'room_not_found') {
            setMatchRoomStatusView({ variant: 'not_found' });
            setGameStatus('friendly_expired');
            return;
          }
          setFriendlyRoomError(info);
          setGameStatus('friendly_hub');
        };

        try {
          if (isPreviewMode) {
            setMatchRoomStatusView({
              variant: 'not_found',
              message: 'Match Room invite links can only be opened inside Telegram.',
            });
            setGameStatus('friendly_expired');
            return;
          }

          try {
            const preview = await previewFriendlyRoomRemote(pendingRoomCode);
            if (preview.roomStatus === 'full') {
              setMatchRoomStatusView({ variant: 'full' });
              setGameStatus('friendly_full');
              return;
            }
            if (preview.roomStatus === 'expired') {
              setMatchRoomStatusView({ variant: 'expired' });
              setGameStatus('friendly_expired');
              return;
            }
            if (preview.roomStatus === 'not_found') {
              setMatchRoomStatusView({ variant: 'not_found' });
              setGameStatus('friendly_expired');
              return;
            }
            if (preview.alreadyJoined && preview.myStatus !== 'joined') {
              const rejoined = await joinFriendlyRoomRemote(pendingRoomCode);
              setActiveFriendlyRoom(rejoined);
              setGameStatus('friendly_room');
              return;
            }
            setPendingRoomPreview(preview);
            setGameStatus('friendly_join');
            return;
          } catch (previewErr) {
            const isMissingPreviewRpc =
              previewErr instanceof Error && previewErr.message === 'preview_rpc_missing';
            if (!isMissingPreviewRpc) {
              routeErrorToStatus(previewErr);
              return;
            }
          }

          // Fallback when friendly_room_part5_preview_rpc.sql has not been executed yet
          const joinedRoom = await joinFriendlyRoomRemote(pendingRoomCode);
          setActiveFriendlyRoom(joinedRoom);
          setGameStatus('friendly_room');
        } catch (err) {
          routeErrorToStatus(err);
        } finally {
          setIsJoiningFriendlyRoom(false);
        }
      })();
      return;
    }

    const savedPractice = loadPracticeSetRecord(activePlayerKey);
    if (savedPractice && savedPractice.won === null && savedPractice.activeOnBoard) {
      setMode('practice');
      setPracticeSetId(savedPractice.setId);
      setTargetWord(savedPractice.targetWord);
      setGuesses(savedPractice.guesses);
      setDailyEvaluations([]);
      commitActiveSlots(createEmptySlots());
      setElapsedSeconds(savedPractice.elapsedSeconds);
      setHintedLetters(savedPractice.hintedLetters);
      setHintsUsed(savedPractice.hintsUsed);
      setRoundWon(null);
      setLastOutcomeReward({ score: 0, coinsEarned: 0, xpEarned: 0 });
      setGameStatus('playing');
      return;
    }

    if (initialAutostart && telegramConfig.startParam === 'practice') {
      const nextWord = getRandomPracticeWord();
      const freshSet = createPracticeSetRecord(nextWord);
      savePracticeSetRecord(freshSet, activePlayerKey);
      setMode('practice');
      setPracticeSetId(freshSet.setId);
      setTargetWord(freshSet.targetWord);
      setGuesses([]);
      setDailyEvaluations([]);
      commitActiveSlots(createEmptySlots());
      setElapsedSeconds(0);
      setHintedLetters({});
      setHintsUsed(0);
      setRoundWon(null);
      setLastOutcomeReward({ score: 0, coinsEarned: 0, xpEarned: 0 });
      setGameStatus('playing');
      return;
    }

    setMode('daily');
    setGuesses(dailySession.guesses);
    setDailyEvaluations(dailySession.evaluations);
    commitActiveSlots(createEmptySlots());
    setElapsedSeconds(dailySession.elapsedSeconds);
    setHintedLetters(dailySession.hintedLetters);
    setHintsUsed(dailySession.hintsUsed);
    setRoundWon(dailySession.won);
    setTargetWord(dailySession.won === true ? dailySession.solvedAnswerWord : '');
    setLastOutcomeReward({
      score: dailySession.score,
      coinsEarned: dailySession.coinsEarned,
      xpEarned: dailySession.xpEarned,
    });

    if (initialAutostart) {
      setGameStatus(dailySession.won !== null ? 'result' : 'playing');
    } else {
      setGameStatus('title');
    }
  }, [
    authStatus,
    dailySession,
    activePlayerKey,
    initialAutostart,
    telegramConfig.startParam,
    pendingRoomCode,
    isPreviewMode,
  ]);

  // Keep active Daily board synced if an offline guess/hint succeeds on Retry
  useEffect(() => {
    if (
      authStatus !== 'authenticated' ||
      !hydratedAuthRef.current ||
      mode !== 'daily' ||
      !dailySession ||
      dailySession.dateKey !== dailyInfo.dateKey
    ) {
      return;
    }

    if (dailySession.guesses.length > guesses.length) {
      setGuesses(dailySession.guesses);
      setDailyEvaluations(dailySession.evaluations);
      commitActiveSlots(createEmptySlots());
      setLastRevealedRow(dailySession.guesses.length - 1);
    }

    if (dailySession.hintsUsed > hintsUsed) {
      setHintedLetters(dailySession.hintedLetters);
      setHintsUsed(dailySession.hintsUsed);
      commitActiveSlots((prev) => {
        let next = [...prev];
        for (const key of Object.keys(dailySession.hintedLetters)) {
          next = applyHintToSlots(next, dailySession.hintedLetters, Number(key));
        }
        return next;
      });
    }

    if (dailySession.won !== null && roundWon === null) {
      setRoundWon(dailySession.won);
      setTargetWord(dailySession.won ? dailySession.solvedAnswerWord : '');
      setLastOutcomeReward({
        score: dailySession.score,
        coinsEarned: dailySession.coinsEarned,
        xpEarned: dailySession.xpEarned,
      });
      if (gameStatus === 'playing') {
        setShowOutcomeModal(false);
        setGameStatus('result');
      }
    }
  }, [
    authStatus,
    mode,
    dailySession,
    dailyInfo.dateKey,
    guesses.length,
    hintsUsed,
    roundWon,
    gameStatus,
  ]);

  const refreshLeaderboard = useCallback(async () => {
    if (authStatus !== 'authenticated' || activePuzzleNumber === null) return;
    try {
      const entries = await getTodayLeaderboard(dailyInfo.dateKey, activePuzzleNumber);
      setLeaderboardEntries(entries);
    } catch {
      // Preserve current leaderboard snapshot on transient network failure
    }
  }, [authStatus, dailyInfo.dateKey, activePuzzleNumber]);

  useEffect(() => {
    if (authStatus === 'authenticated' && activePuzzleNumber !== null) {
      void refreshLeaderboard();
    } else if (authStatus !== 'authenticated') {
      setLeaderboardEntries([]);
    }
  }, [authStatus, activePuzzleNumber, refreshLeaderboard, gameStatus]);

  const handleEquipAvatar = useCallback(
    (avatarId: AvatarId): boolean => {
      if (isPreviewMode) {
        notifyPreviewBlocked();
        return false;
      }
      if (!profile.ownedAvatars.includes(avatarId)) {
        return false;
      }
      void equipAvatar(avatarId).then((equipped) => {
        if (equipped) {
          void refreshLeaderboard();
        }
      });
      return true;
    },
    [isPreviewMode, notifyPreviewBlocked, profile.ownedAvatars, equipAvatar, refreshLeaderboard]
  );

  const openStore = useCallback(
    (
      from?: Exclude<GameStatus, 'store'>,
      focusSection: 'coin-packs' | 'streak-freeze' | null = null
    ) => {
      const origin = from ?? (gameStatus === 'store' ? previousScreen : gameStatus);
      setPreviousScreen(origin);
      setStoreFocusSection(focusSection);
      setGameStatus('store');
    },
    [gameStatus, previousScreen]
  );

  const openSettings = useCallback(
    (from?: Exclude<GameStatus, 'settings'>) => {
      const origin = from ?? (gameStatus === 'settings' ? settingsOrigin : gameStatus);
      setSettingsOrigin(origin);
      setHowToPlayView('closed');
      setGameStatus('settings');
    },
    [gameStatus, settingsOrigin]
  );

  const openHowToPlayGuide = useCallback(() => {
    setShowHelp(false);
    setSettingsOrigin(gameStatus === 'friendly_room' ? 'friendly_room' : 'playing');
    setHowToPlayView('list');
    setGameStatus('settings');
  }, [gameStatus]);

  const openInvite = useCallback(() => {
    setGameStatus('invite');
    void refreshInvites();
  }, [refreshInvites]);

  const refreshFriendlyHub = useCallback(async () => {
    if (isPreviewMode) {
      setFriendlyHubState(buildPreviewFriendlyHubState());
      return;
    }
    setIsLoadingFriendlyHub(true);
    try {
      const hub = await fetchFriendlyHubStateRemote();
      setFriendlyHubState(hub);
    } catch {
      // Preserve last hub snapshot on transient error
    } finally {
      setIsLoadingFriendlyHub(false);
    }
  }, [isPreviewMode]);

  const routeFriendlyError = useCallback((err: unknown): FriendlyRoomErrorInfo => {
    const info = classifyFriendlyRoomError(err);
    if (info.code === 'room_full') {
      setPendingRoomPreview(null);
      setMatchRoomStatusView({ variant: 'full' });
      setGameStatus('friendly_full');
    } else if (info.code === 'room_expired') {
      setPendingRoomPreview(null);
      setMatchRoomStatusView({ variant: 'expired' });
      setGameStatus('friendly_expired');
    } else if (info.code === 'room_not_found') {
      setPendingRoomPreview(null);
      setMatchRoomStatusView({ variant: 'not_found' });
      setGameStatus('friendly_expired');
    } else {
      setFriendlyRoomError(info);
    }
    return info;
  }, []);

  const handleCreateFriendlyRoom = useCallback(async () => {
    if (isPreviewMode) {
      notifyPreviewBlocked();
      return;
    }
    if (isCreatingFriendlyRoom) return;
    preloadValidGuesses();
    setFriendlyRoomError(null);
    setJoinScreenError(null);
    setMatchRoomStatusView(null);
    setPendingRoomPreview(null);
    setIsCreatingFriendlyRoom(true);
    try {
      const created = await createFriendlyRoomRemote();
      setActiveFriendlyRoom(created);
      setGameStatus('friendly_room');
    } catch (err) {
      const info = classifyFriendlyRoomError(err);
      setFriendlyRoomError(info);
      setToastMessage(info.message || 'Could not create Match Room');
    } finally {
      setIsCreatingFriendlyRoom(false);
    }
  }, [isPreviewMode, notifyPreviewBlocked, isCreatingFriendlyRoom]);

  const openFriendlyMatch = useCallback(() => {
    preloadValidGuesses();
    setFriendlyRoomError(null);
    setGameStatus('friendly_hub');
    void refreshFriendlyHub();
  }, [refreshFriendlyHub]);

  const handleJoinFriendlyRoom = useCallback(
    async (roomCode: string) => {
      if (isPreviewMode) {
        notifyPreviewBlocked();
        return;
      }
      if (isJoiningFriendlyRoom) return;
      preloadValidGuesses();
      setFriendlyRoomError(null);
      setJoinScreenError(null);
      setIsJoiningFriendlyRoom(true);
      try {
        const joined = await joinFriendlyRoomRemote(roomCode);
        setActiveFriendlyRoom(joined);
        setPendingRoomPreview(null);
        setMatchRoomStatusView(null);
        setGameStatus('friendly_room');
      } catch (err) {
        const info = routeFriendlyError(err);
        if (
          info.code !== 'room_full' &&
          info.code !== 'room_expired' &&
          info.code !== 'room_not_found'
        ) {
          setGameStatus('friendly_hub');
        }
      } finally {
        setIsJoiningFriendlyRoom(false);
      }
    },
    [isPreviewMode, notifyPreviewBlocked, isJoiningFriendlyRoom, routeFriendlyError]
  );

  const handleJoinAndPlayFromPreview = useCallback(
    async (roomCode: string) => {
      if (isPreviewMode) {
        notifyPreviewBlocked();
        return;
      }
      if (isJoiningFriendlyRoom) return;
      preloadValidGuesses();
      setFriendlyRoomError(null);
      setJoinScreenError(null);
      setIsJoiningFriendlyRoom(true);
      try {
        const joined = await joinFriendlyRoomRemote(roomCode);
        let readyRoom = joined;
        if (joined.playerState.status === 'joined') {
          try {
            readyRoom = await startFriendlyRoomRemote(roomCode);
          } catch {
            // If start fails transiently, still open the room cleanly
          }
        }
        setActiveFriendlyRoom(readyRoom);
        setPendingRoomPreview(null);
        setMatchRoomStatusView(null);
        setGameStatus('friendly_room');
      } catch (err) {
        const info = routeFriendlyError(err);
        if (
          info.code !== 'room_full' &&
          info.code !== 'room_expired' &&
          info.code !== 'room_not_found'
        ) {
          setJoinScreenError(info.message || 'Could not join room. Please try again.');
        }
      } finally {
        setIsJoiningFriendlyRoom(false);
      }
    },
    [isPreviewMode, notifyPreviewBlocked, isJoiningFriendlyRoom, routeFriendlyError]
  );

  const handleStartFriendlyRoom = useCallback(
    async (roomCode: string) => {
      setIsStartingFriendlyRoom(true);
      try {
        const updated = await startFriendlyRoomRemote(roomCode);
        setActiveFriendlyRoom(updated);
      } catch (err) {
        const info = routeFriendlyError(err);
        if (
          info.code !== 'room_full' &&
          info.code !== 'room_expired' &&
          info.code !== 'room_not_found'
        ) {
          setGameStatus('friendly_hub');
          void refreshFriendlyHub();
        }
      } finally {
        setIsStartingFriendlyRoom(false);
      }
    },
    [refreshFriendlyHub, routeFriendlyError]
  );

  const handleRefreshFriendlyRoom = useCallback(
    async (roomCode: string) => {
      try {
        const updated = await fetchFriendlyRoomStateRemote(roomCode);
        setActiveFriendlyRoom((prev) =>
          prev && prev.roomCode === updated.roomCode ? updated : updated
        );
      } catch (err) {
        const info = classifyFriendlyRoomError(err);
        if (info.code === 'room_expired') {
          setMatchRoomStatusView({ variant: 'expired' });
          setGameStatus('friendly_expired');
        }
      }
    },
    []
  );

  const handleSubmitFriendlyGuess = useCallback(
    async (roomCode: string, guess: string) => {
      setIsSubmittingFriendlyGuess(true);
      try {
        const res = await submitFriendlyGuessRemote(roomCode, guess);
        setActiveFriendlyRoom(res.roomState);
        if (res.finished) {
          void refreshFriendlyHub();
        }
        return {
          success: true,
          rowEvaluation: res.rowEvaluation,
          finished: res.finished,
          solved: res.solved,
          guessCount: res.guessCount,
        };
      } catch (err) {
        const info = classifyFriendlyRoomError(err);
        if (info.code === 'room_expired') {
          setMatchRoomStatusView({ variant: 'expired' });
          setGameStatus('friendly_expired');
        } else if (info.code === 'room_not_found') {
          setMatchRoomStatusView({ variant: 'not_found' });
          setGameStatus('friendly_expired');
        }
        return {
          success: false,
          error: err instanceof Error ? err.message : 'Could not submit guess',
        };
      } finally {
        setIsSubmittingFriendlyGuess(false);
      }
    },
    [refreshFriendlyHub]
  );

  const openPauseModal = useCallback(
    (from?: Exclude<GameStatus, 'paused'>) => {
      const origin = from ?? (gameStatus === 'paused' ? pauseOrigin : gameStatus);
      setPauseOrigin(origin);
      setGameStatus('paused');
    },
    [gameStatus, pauseOrigin]
  );

  const openRanks = useCallback((from: 'title' | 'profile') => {
    setRanksOrigin(from);
    setRanksSubView('overview');
    setGameStatus('ranks');
  }, []);

  const closeStore = useCallback(() => {
    setStoreFocusSection(null);
    setGameStatus(previousScreen);
  }, [previousScreen]);

  const handleGetCoinsFromModal = useCallback(() => {
    setInsufficientCoinsData(null);
    setShowDailyHintConfirm(false);
    setShowPracticeHintModal(false);
    openStore(
      gameStatus === 'store'
        ? previousScreen
        : (gameStatus as Exclude<GameStatus, 'store'>),
      'coin-packs'
    );
  }, [gameStatus, previousScreen, openStore]);

  const handleCloseStreakModal = useCallback(() => {
    setActiveStreakNotification(null);
  }, []);

  const handleGetStreakFreezeFromModal = useCallback(() => {
    setActiveStreakNotification(null);
    openStore(
      gameStatus === 'store'
        ? previousScreen
        : (gameStatus as Exclude<GameStatus, 'store'>),
      'streak-freeze'
    );
  }, [gameStatus, previousScreen, openStore]);

  const activeQueuedPopup = useMemo(
    () =>
      !isSplashDismissed
        ? null
        : resolveActiveNotificationPopup({
        hasPendingStreak: Boolean(pendingStreakNotification),
        hasActiveStreak: Boolean(activeStreakNotification),
        hasLevelUp: Boolean(levelUpNotification),
        hasRankUp: Boolean(rankUpNotification),
        hasInviteWelcome: Boolean(inviteWelcomeCoins && inviteWelcomeCoins > 0),
        hasInviterJoined: Boolean(inviterJoinedNotification),
        gameStatus,
        showOutcomeModal,
        showHelp,
        showDailyHintConfirm,
        showPracticeHintModal,
        hasInsufficientCoins: Boolean(insufficientCoinsData),
        saveFailedModalOpen,
      }),
    [
      pendingStreakNotification,
      activeStreakNotification,
      levelUpNotification,
      rankUpNotification,
      inviteWelcomeCoins,
      inviterJoinedNotification,
      gameStatus,
      showOutcomeModal,
      showHelp,
      showDailyHintConfirm,
      showPracticeHintModal,
      insufficientCoinsData,
      saveFailedModalOpen,
      isSplashDismissed,
    ]
  );

  // Mirror game state to document.body.dataset.state & sync Telegram Mini App controls
  useEffect(() => {
    const ready = authStatus === 'authenticated' && Boolean(dailySession) && isSplashDismissed;
    document.body.dataset.state = ready
      ? gameStatus
      : authStatus === 'auth_required' || authStatus === 'error'
      ? authStatus
      : 'loading';
    setTelegramClosingConfirmation(
      ready &&
        ((gameStatus === 'playing' && guesses.length > 0 && roundWon === null) ||
          (gameStatus === 'friendly_room' &&
            activeFriendlyRoom?.playerState.status === 'playing' &&
            (activeFriendlyRoom.playerState.guesses.length ?? 0) > 0))
    );
  }, [
    authStatus,
    dailySession,
    gameStatus,
    guesses.length,
    roundWon,
    isSplashDismissed,
    activeFriendlyRoom,
  ]);

  // Shared streak check when app opens or day changes
  useEffect(() => {
    if (authStatus !== 'authenticated') return;
    let cancelled = false;

    void checkAndReconcileStreak(dailyInfo.dateKey).then((evt) => {
      if (cancelled) return;
      if (evt.type !== 'none') {
        setPendingStreakNotification(evt);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [authStatus, dailyInfo.dateKey, checkAndReconcileStreak]);

  // Present streak popup before Level-Up / Rank-Up / Invite popups when not in active play
  useEffect(() => {
    if (
      pendingStreakNotification &&
      gameStatus !== 'playing' &&
      !showOutcomeModal &&
      !activeStreakNotification
    ) {
      setActiveStreakNotification(pendingStreakNotification);
      setPendingStreakNotification(null);
    }
  }, [pendingStreakNotification, gameStatus, showOutcomeModal, activeStreakNotification]);

  // Live local-midnight countdown & automatic daily puzzle rollover
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = new Date();
      setSecondsUntilMidnight(getSecondsUntilLocalMidnight(now));
      const nextInfo = getDailyPuzzleInfo(now);
      if (nextInfo.dateKey !== dailyInfo.dateKey) {
        setDailyInfo(nextInfo);
        if (authStatus === 'authenticated') {
          void refreshForDate(nextInfo.dateKey).then((refreshed) => {
            if (refreshed?.streakEvent && refreshed.streakEvent.type !== 'none') {
              setPendingStreakNotification(refreshed.streakEvent);
            }
            if (mode === 'daily') {
              showToast(
                refreshed?.puzzleNumber
                  ? `Daily Puzzle #${refreshed.puzzleNumber} is live!`
                  : "Today's Daily Puzzle is live!"
              );
            }
          });
        }
        if (mode === 'daily') {
          setTargetWord('');
          setGuesses([]);
          setDailyEvaluations([]);
          commitActiveSlots(createEmptySlots());
          setElapsedSeconds(0);
          setHintedLetters({});
          setHintsUsed(0);
          setRoundWon(null);
          setLastOutcomeReward({ score: 0, coinsEarned: 0, xpEarned: 0 });
          setLastRevealedRow(null);
          setWonRow(null);
          setShowOutcomeModal(false);
          setShowDailyHintConfirm(false);
          setShowPracticeHintModal(false);
          if (gameStatus === 'result') {
            setGameStatus('title');
          } else if (gameStatus === 'gameover') {
            setGameStatus('playing');
          }
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [authStatus, dailyInfo.dateKey, mode, gameStatus, refreshForDate, showToast]);

  // Puzzle timer tick (pauses on modals/gameover/title/unauthenticated)
  useEffect(() => {
    if (
      authStatus !== 'authenticated' ||
      gameStatus !== 'playing' ||
      roundWon !== null ||
      showHelp ||
      showPracticeHintModal
    ) {
      return;
    }
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [
    authStatus,
    gameStatus,
    roundWon,
    showHelp,
    showPracticeHintModal,
  ]);

  // Cleanup pending timeouts on unmount
  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (outcomeTimerRef.current !== null) window.clearTimeout(outcomeTimerRef.current);
    };
  }, []);

  // Keep stored active Practice board flag synced so returning to Title starts a fresh set next time,
  // while reloading mid-Practice puzzle restores exact hintsUsed and board progress.
  useEffect(() => {
    if (authStatus !== 'authenticated' || mode !== 'practice' || !practiceSetId || !targetWord) {
      return;
    }
    if (gameStatus === 'title') {
      savePracticeSetRecord(
        {
          setId: practiceSetId,
          targetWord,
          guesses,
          hintedLetters,
          hintsUsed,
          elapsedSeconds,
          won: roundWon,
          activeOnBoard: false,
          updatedAt: new Date().toISOString(),
        },
        activePlayerKey
      );
    }
  }, [
    authStatus,
    mode,
    practiceSetId,
    targetWord,
    guesses,
    hintedLetters,
    hintsUsed,
    elapsedSeconds,
    roundWon,
    gameStatus,
    activePlayerKey,
  ]);

  const startGame = useCallback(
    (selectedMode: GameMode) => {
      if (outcomeTimerRef.current !== null) {
        window.clearTimeout(outcomeTimerRef.current);
        outcomeTimerRef.current = null;
      }
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }

      preloadValidGuesses();
      setMode(selectedMode);
      setInvalidRowShake(false);
      setLastRevealedRow(null);
      setWonRow(null);
      setToastMessage(null);
      setShowDailyHintConfirm(false);
      setShowPracticeHintModal(false);

      if (selectedMode === 'daily') {
        if (practiceSetId && targetWord) {
          savePracticeSetRecord(
            {
              setId: practiceSetId,
              targetWord,
              guesses,
              hintedLetters,
              hintsUsed,
              elapsedSeconds,
              won: roundWon,
              activeOnBoard: false,
              updatedAt: new Date().toISOString(),
            },
            activePlayerKey
          );
        }
        const session =
          dailySession && dailySession.dateKey === dailyInfo.dateKey ? dailySession : null;
        const historyFallback =
          !session && profile.lastDailyCompletedKey === dailyInfo.dateKey
            ? profile.history.find(
                (entry) => entry.mode === 'daily' && entry.dateKey === dailyInfo.dateKey
              ) ?? null
            : null;

        const restoredWon = session ? session.won : historyFallback ? historyFallback.won : null;
        setTargetWord(restoredWon === true && session ? session.solvedAnswerWord : '');
        setGuesses(session ? session.guesses : []);
        setDailyEvaluations(session ? session.evaluations : []);
        commitActiveSlots(createEmptySlots());
        setElapsedSeconds(session ? session.elapsedSeconds : historyFallback?.elapsedSeconds ?? 0);
        setHintedLetters(session ? session.hintedLetters : {});
        setHintsUsed(
          session
            ? Math.max(session.hintsUsed, Object.keys(session.hintedLetters).length)
            : historyFallback?.hintsUsed ?? 0
        );
        setRoundWon(restoredWon);
        setLastOutcomeReward({
          score: session?.score ?? historyFallback?.score ?? 0,
          coinsEarned: session?.coinsEarned ?? historyFallback?.coinsEarned ?? 0,
          xpEarned: session?.xpEarned ?? 0,
        });
        const completed = Boolean(
          restoredWon !== null || profile.lastDailyCompletedKey === dailyInfo.dateKey
        );
        setShowOutcomeModal(false);
        setGameStatus(completed ? 'result' : 'playing');
      } else {
        const nextWord = getRandomPracticeWord(targetWord);
        const freshSet = createPracticeSetRecord(nextWord);
        savePracticeSetRecord(freshSet, activePlayerKey);
        setPracticeSetId(freshSet.setId);
        setTargetWord(freshSet.targetWord);
        setGuesses([]);
        setDailyEvaluations([]);
        commitActiveSlots(createEmptySlots());
        setElapsedSeconds(0);
        setHintedLetters({});
        setHintsUsed(0);
        setRoundWon(null);
        setLastOutcomeReward({ score: 0, coinsEarned: 0, xpEarned: 0, capReached: false });
        setShowOutcomeModal(false);
        setGameStatus('playing');
      }
    },
    [
      dailyInfo.dateKey,
      dailySession,
      profile.history,
      profile.lastDailyCompletedKey,
      targetWord,
      practiceSetId,
      guesses,
      hintedLetters,
      hintsUsed,
      elapsedSeconds,
      roundWon,
      activePlayerKey,
    ]
  );

  const triggerRowShake = useCallback(
    (message: string) => {
      soundEngine.playInvalid();
      telegramHaptics.error();
      showToast(message);
      setInvalidRowShake(true);
      window.setTimeout(() => setInvalidRowShake(false), 380);
    },
    [showToast]
  );

  const handleSubmitGuess = useCallback(async () => {
    if (gameStatus !== 'playing' || roundWon !== null || isSubmittingGuessRef.current) return;

    const liveSlots = activeSlotsRef.current;
    const liveHints = hintedLettersRef.current;

    if (!areAllSlotsFilled(liveSlots, liveHints)) {
      triggerRowShake('Not enough letters');
      return;
    }

    const submitted = buildMergedGuess(liveSlots, liveHints);
    if (!isExpandedValidGuessesLoaded()) {
      isSubmittingGuessRef.current = true;
      try {
        await ensureValidGuessesLoaded();
      } catch {
        // Fallback to built-in word set if lazy dictionary chunk fails offline
      } finally {
        isSubmittingGuessRef.current = false;
      }
    }
    if (!isValidGuessWord(submitted, mode === 'practice' ? targetWord : undefined)) {
      triggerRowShake('Not in word list');
      return;
    }

    if (mode === 'daily') {
      isSubmittingGuessRef.current = true;
      try {
        const res = await submitDailyGuess(
          dailyInfo.dateKey,
          submitted,
          Math.max(1, elapsedSeconds),
          hintsUsed
        );
        if (!res.success) {
          triggerRowShake(res.error || 'Could not submit guess');
          return;
        }

        const data = res.data;
        const rowIdx = Math.max(0, data.guesses.length - 1);

        data.rowEvaluation.forEach((outcome, i) => {
          if (outcome === 'correct' || outcome === 'present' || outcome === 'absent') {
            soundEngine.playRevealStep(i, outcome);
          }
        });

        setGuesses(data.guesses);
        setDailyEvaluations(data.evaluations);
        commitActiveSlots(createEmptySlots());
        setLastRevealedRow(rowIdx);

        if (data.finished) {
          const won = data.solved;
          setRoundWon(won);
          setTargetWord(won && data.answerWord ? data.answerWord : '');
          setLastOutcomeReward({
            score: data.score ?? 0,
            coinsEarned: data.coinsEarned ?? 0,
            xpEarned: data.xpEarned ?? 0,
          });
          if (won) {
            window.setTimeout(() => {
              setWonRow(rowIdx);
              soundEngine.playVictory();
              telegramHaptics.success();
            }, 420);
          } else {
            window.setTimeout(() => {
              soundEngine.playDefeat();
              telegramHaptics.warning();
            }, 420);
          }

          void refreshLeaderboard();

          outcomeTimerRef.current = window.setTimeout(() => {
            setShowOutcomeModal(false);
            setGameStatus('result');
          }, 700);
        }
      } finally {
        isSubmittingGuessRef.current = false;
      }
      return;
    }

    // Practice Mode (words local, rewards synced via Supabase)
    const rowIdx = guesses.length;
    const nextGuesses = [...guesses, submitted];
    const resolution = resolveRoundState(nextGuesses, targetWord, hintedLetters);
    const evalStates = resolution.rowEvaluations[rowIdx];
    const isWin = resolution.outcome === 'won';
    const isLoss = resolution.outcome === 'lost';

    evalStates.forEach((outcome, i) => {
      if (outcome === 'correct' || outcome === 'present' || outcome === 'absent') {
        soundEngine.playRevealStep(i, outcome);
      }
    });

    setGuesses(nextGuesses);
    commitActiveSlots(createEmptySlots());
    setLastRevealedRow(rowIdx);

    const practiceFinished = isWin || isLoss;
    savePracticeSetRecord(
      {
        setId: practiceSetId ?? `pset_${Date.now()}`,
        targetWord,
        guesses: nextGuesses,
        hintedLetters,
        hintsUsed,
        elapsedSeconds,
        won: practiceFinished ? isWin : null,
        activeOnBoard: !practiceFinished,
        updatedAt: new Date().toISOString(),
      },
      activePlayerKey
    );

    if (isWin || isLoss) {
      const won = isWin;
      setRoundWon(won);
      if (won) {
        window.setTimeout(() => {
          setWonRow(rowIdx);
          soundEngine.playVictory();
          telegramHaptics.success();
        }, 420);
      } else {
        window.setTimeout(() => {
          soundEngine.playDefeat();
          telegramHaptics.warning();
        }, 420);
      }

      const fallbackRewards = calculateOutcomeRewards({
        mode: 'practice',
        guessesUsed: nextGuesses.length,
        won,
        nextStreak: profile.streak,
        elapsedSeconds,
        hintsUsed,
      });

      const remoteRewards = await recordPracticeFinish(won, nextGuesses.length);
      const capReached = Boolean(remoteRewards?.capReached && remoteRewards.rewarded === false);
      setLastOutcomeReward({
        score: 0,
        coinsEarned: isPreviewMode
          ? 0
          : (remoteRewards?.coinsEarned ?? fallbackRewards.coinsEarned),
        xpEarned: isPreviewMode
          ? 0
          : (remoteRewards?.xpEarned ?? fallbackRewards.xpEarned),
        capReached,
      });

      outcomeTimerRef.current = window.setTimeout(() => {
        setShowOutcomeModal(true);
        setGameStatus('gameover');
      }, 700);
    }
  }, [
    gameStatus,
    roundWon,
    activeSlots,
    hintedLetters,
    mode,
    targetWord,
    dailyInfo.dateKey,
    elapsedSeconds,
    guesses,
    profile.streak,
    hintsUsed,
    practiceSetId,
    activePlayerKey,
    isPreviewMode,
    submitDailyGuess,
    recordPracticeFinish,
    refreshLeaderboard,
    triggerRowShake,
  ]);

  handleSubmitGuessRef.current = handleSubmitGuess;

  const handleKeyInput = useCallback(
    (key: string) => {
      const guards = inputGuardsRef.current;
      if (
        guards.gameStatus !== 'playing' ||
        guards.roundWon !== null ||
        guards.showHelp ||
        guards.showDailyHintConfirm ||
        guards.showPracticeHintModal ||
        isSubmittingGuessRef.current
      ) {
        return;
      }

      const result = applyBoardKeyToSlots(
        activeSlotsRef.current,
        hintedLettersRef.current,
        key
      );

      if (result.action === 'submit') {
        void handleSubmitGuessRef.current();
        return;
      }

      if (!result.changed) {
        return;
      }

      commitActiveSlots(result.nextSlots);
      if (result.action === 'delete') {
        soundEngine.playBackspace();
        telegramHaptics.tap();
      } else if (result.action === 'insert') {
        soundEngine.playKeyTap();
        telegramHaptics.tap();
      }
    },
    [commitActiveSlots]
  );

  const handleDailyHintPurchase = useCallback(async (): Promise<boolean> => {
    if (isPreviewMode) {
      setShowDailyHintConfirm(false);
      notifyPreviewBlocked();
      return false;
    }
    if (gameStatus !== 'playing' || roundWon !== null || isRequestingHintRef.current) {
      return false;
    }
    const limit = getMaxHintsForMode('daily');

    if (hintsUsed >= limit) {
      telegramHaptics.warning();
      showToast('Hint already used');
      return false;
    }

    if (profile.coins < HINT_COST) {
      telegramHaptics.error();
      setShowDailyHintConfirm(false);
      setInsufficientCoinsData({
        neededCoins: HINT_COST,
        currentCoins: profile.coins,
        source: 'daily',
      });
      return false;
    }

    isRequestingHintRef.current = true;
    try {
      const res = await requestDailyHint(dailyInfo.dateKey, elapsedSeconds);
      if (!res.success) {
        telegramHaptics.warning();
        if ((res.error ?? '').toLowerCase().includes('not enough coins')) {
          setShowDailyHintConfirm(false);
          setInsufficientCoinsData({
            neededCoins: HINT_COST,
            currentCoins: profile.coins,
            source: 'daily',
          });
        } else {
          showToast(res.error || 'Could not reveal hint');
        }
        return false;
      }

      soundEngine.playHint();
      telegramHaptics.hint();

      const nextSlots = applyHintToSlots(
        activeSlotsRef.current,
        res.hintedLetters,
        res.colIndex
      );
      hintedLettersRef.current = res.hintedLetters;
      setHintedLetters(res.hintedLetters);
      commitActiveSlots(nextSlots);
      setHintsUsed(res.hintsUsed);

      const remaining = limit - res.hintsUsed;
      showToast(
        remaining === 0
          ? `Hint: "${res.letter}" at col ${res.colIndex + 1} · 0 left`
          : `Hint: "${res.letter}" locked at col ${res.colIndex + 1}`
      );
      return true;
    } finally {
      isRequestingHintRef.current = false;
    }
  }, [
    isPreviewMode,
    notifyPreviewBlocked,
    gameStatus,
    roundWon,
    hintsUsed,
    profile.coins,
    requestDailyHint,
    dailyInfo.dateKey,
    elapsedSeconds,
    activeSlots,
    showToast,
  ]);

  const revealPracticeHintLetter = useCallback(
    async (chargeCoins: boolean): Promise<boolean> => {
      if (
        mode !== 'practice' ||
        gameStatus !== 'playing' ||
        roundWon !== null ||
        isRequestingHintRef.current
      ) {
        return false;
      }
      const limit = getMaxHintsForMode('practice');

      if (hintsUsed >= limit) {
        telegramHaptics.warning();
        showToast('No hints left');
        return false;
      }

      const existingIndices = Object.keys(hintedLetters).map(Number);
      const nextHint = pickHintPosition(
        guesses,
        targetWord,
        existingIndices,
        Math.random,
        limit
      );
      if (!nextHint) {
        telegramHaptics.warning();
        showToast('Only 1 letter left — solve without full reveal');
        return false;
      }

      isRequestingHintRef.current = true;
      try {
        if (chargeCoins) {
          if (profile.coins < HINT_COST) {
            telegramHaptics.error();
            setInsufficientCoinsData({
              neededCoins: HINT_COST,
              currentCoins: profile.coins,
              source: 'practice',
            });
            return false;
          }
          const paid = await spendPracticeHintCoins();
          if (!paid) {
            return false;
          }
        }

        const nextHintsMap = {
          ...hintedLetters,
          [nextHint.index]: nextHint.letter,
        };
        const nextSlots = applyHintToSlots(activeSlots, nextHintsMap, nextHint.index);
        const nextHintsUsed = hintsUsed + 1;

        // Persist hintsUsed + hintedLetters in browser storage in one step
        savePracticeSetRecord(
          {
            setId: practiceSetId ?? `pset_${Date.now()}`,
            targetWord,
            guesses,
            hintedLetters: nextHintsMap,
            hintsUsed: nextHintsUsed,
            elapsedSeconds,
            won: null,
            activeOnBoard: true,
            updatedAt: new Date().toISOString(),
          },
          activePlayerKey
        );

        soundEngine.playHint();
        telegramHaptics.hint();

        hintedLettersRef.current = nextHintsMap;
        setHintedLetters(nextHintsMap);
        commitActiveSlots(nextSlots);
        setHintsUsed(nextHintsUsed);

        const remaining = limit - nextHintsUsed;
        showToast(
          remaining === 0
            ? `Hint: "${nextHint.letter}" at col ${nextHint.index + 1} · 0 left`
            : `Hint: "${nextHint.letter}" locked at col ${nextHint.index + 1}`
        );
        return true;
      } finally {
        isRequestingHintRef.current = false;
      }
    },
    [
      mode,
      gameStatus,
      roundWon,
      hintsUsed,
      hintedLetters,
      guesses,
      targetWord,
      profile.coins,
      spendPracticeHintCoins,
      activeSlots,
      practiceSetId,
      elapsedSeconds,
      activePlayerKey,
      showToast,
    ]
  );

  const handleHintButtonClick = useCallback(() => {
    if (gameStatus !== 'playing' || roundWon !== null) return;
    const limit = getMaxHintsForMode(mode);

    if (hintsUsed >= limit) {
      telegramHaptics.warning();
      showToast(mode === 'daily' ? 'Hint already used' : 'No hints left');
      return;
    }

    if (mode === 'daily') {
      if (
        canOpenDailyHintConfirm({
          mode,
          gameStatus,
          roundWon,
          hintsUsed,
          isSaving,
        })
      ) {
        if (profile.coins < HINT_COST) {
          telegramHaptics.error();
          setInsufficientCoinsData({
            neededCoins: HINT_COST,
            currentCoins: profile.coins,
            source: 'daily',
          });
          return;
        }
        setShowDailyHintConfirm(true);
      }
      return;
    }

    if (
      !canOpenPracticeHintConfirm({
        mode,
        gameStatus,
        roundWon,
        hintsUsed,
        isSaving,
      })
    ) {
      return;
    }

    // Practice Mode: check whether a valid unrevealed letter remains before opening choice popup
    const existingIndices = Object.keys(hintedLetters).map(Number);
    const previewHint = pickHintPosition(
      guesses,
      targetWord,
      existingIndices,
      Math.random,
      limit
    );
    if (!previewHint) {
      telegramHaptics.warning();
      showToast('Only 1 letter left — solve without full reveal');
      return;
    }

    setShowPracticeHintModal(true);
  }, [
    gameStatus,
    roundWon,
    mode,
    hintsUsed,
    isSaving,
    profile.coins,
    hintedLetters,
    guesses,
    targetWord,
    showToast,
  ]);

  const handlePracticeHintCoins = useCallback(async (): Promise<boolean> => {
    if (isPreviewMode) {
      setShowPracticeHintModal(false);
      notifyPreviewBlocked();
      return false;
    }
    if (profile.coins < HINT_COST) {
      telegramHaptics.error();
      setInsufficientCoinsData({
        neededCoins: HINT_COST,
        currentCoins: profile.coins,
        source: 'practice',
      });
      return false;
    }
    return revealPracticeHintLetter(true);
  }, [isPreviewMode, notifyPreviewBlocked, profile.coins, revealPracticeHintLetter]);

  const handlePracticeHintAd = useCallback(async (): Promise<boolean> => {
    if (isPreviewMode) {
      setShowPracticeHintModal(false);
      notifyPreviewBlocked();
      return false;
    }
    return revealPracticeHintLetter(false);
  }, [isPreviewMode, notifyPreviewBlocked, revealPracticeHintLetter]);

  const toggleMute = useCallback(() => {
    updatePreferences((prev) => ({
      ...prev,
      soundEffects: !prev.soundEffects,
    }));
  }, [updatePreferences]);

  useEffect(() => {
    if (authStatus !== 'authenticated') {
      return bindTelegramBackButton(false, () => {});
    }
    const showBack =
      gameStatus !== 'title' ||
      showHelp ||
      showDailyHintConfirm ||
      showPracticeHintModal ||
      saveFailedModalOpen ||
      unnotifiedStarOrders.length > 0 ||
      Boolean(insufficientCoinsData) ||
      activeQueuedPopup !== null;
    return bindTelegramBackButton(showBack, () => {
      if (saveFailedModalOpen) {
        if (!isRetryingSync) dismissSaveFailedModal();
      } else if (unnotifiedStarOrders.length > 0) {
        dismissUnnotifiedStarOrders([unnotifiedStarOrders[0].orderId]);
      } else if (insufficientCoinsData) {
        setInsufficientCoinsData(null);
      } else if (activeQueuedPopup === 'streak') {
        handleCloseStreakModal();
      } else if (activeQueuedPopup === 'level_up') {
        dismissLevelUpNotification();
      } else if (activeQueuedPopup === 'rank_up') {
        dismissRankUpNotification();
      } else if (activeQueuedPopup === 'invite_welcome') {
        dismissInviteWelcomeCoins();
      } else if (activeQueuedPopup === 'invite_joined') {
        dismissInviterJoinedNotification();
      } else if (showDailyHintConfirm) {
        setShowDailyHintConfirm(false);
      } else if (showPracticeHintModal) {
        setShowPracticeHintModal(false);
      } else if (showHelp) {
        setShowHelp(false);
      } else if (gameStatus === 'ranks') {
        if (ranksSubView === 'all') {
          setRanksSubView('overview');
        } else {
          setGameStatus(ranksOrigin);
        }
      } else if (gameStatus === 'store') {
        closeStore();
      } else if (showOutcomeModal) {
        setShowOutcomeModal(false);
      } else if (gameStatus === 'paused') {
        setGameStatus(pauseOrigin);
      } else if (gameStatus === 'settings') {
        if (howToPlayView === 'list') {
          setHowToPlayView('closed');
        } else if (howToPlayView !== 'closed') {
          setHowToPlayView('list');
        } else {
          setGameStatus(settingsOrigin);
        }
      } else if (
        gameStatus === 'friendly_room' ||
        gameStatus === 'friendly_join' ||
        gameStatus === 'friendly_full' ||
        gameStatus === 'friendly_expired'
      ) {
        setPendingRoomPreview(null);
        setMatchRoomStatusView(null);
        setJoinScreenError(null);
        setGameStatus('title');
      } else {
        setGameStatus('title');
      }
    });
  }, [
    authStatus,
    gameStatus,
    showHelp,
    showDailyHintConfirm,
    showOutcomeModal,
    showPracticeHintModal,
    saveFailedModalOpen,
    isRetryingSync,
    dismissSaveFailedModal,
    insufficientCoinsData,
    activeQueuedPopup,
    handleCloseStreakModal,
    dismissLevelUpNotification,
    dismissRankUpNotification,
    dismissInviteWelcomeCoins,
    dismissInviterJoinedNotification,
    closeStore,
    pauseOrigin,
    settingsOrigin,
    howToPlayView,
    ranksOrigin,
    ranksSubView,
    unnotifiedStarOrders,
    dismissUnnotifiedStarOrders,
  ]);

  // Physical keyboard support across Title, Playing, and Modals
  useEffect(() => {
    if (authStatus !== 'authenticated') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || !isSplashDismissed) return;

      if (
        saveFailedModalOpen ||
        Boolean(insufficientCoinsData) ||
        showDailyHintConfirm ||
        showPracticeHintModal ||
        activeQueuedPopup !== null
      ) {
        return;
      }
      if (showHelp) {
        if (e.key === 'Escape') setShowHelp(false);
        return;
      }
      if (gameStatus === 'gameover' && showOutcomeModal) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setShowOutcomeModal(false);
        }
        return;
      }

      if (gameStatus === 'title') {
        if (document.querySelector('[role="dialog"]')) {
          return;
        }
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          startGame('daily');
        }
        return;
      }

      if (gameStatus === 'paused') {
        if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
          e.preventDefault();
          setGameStatus(pauseOrigin);
        }
        return;
      }

      if (gameStatus === 'playing') {
        if (e.key === 'Escape') {
          e.preventDefault();
          openPauseModal('playing');
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          handleKeyInput('ENTER');
          return;
        }
        if (e.key === 'Backspace') {
          e.preventDefault();
          handleKeyInput('BACKSPACE');
          return;
        }
        if (/^[a-zA-Z]$/.test(e.key)) {
          e.preventDefault();
          handleKeyInput(e.key.toUpperCase());
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    authStatus,
    gameStatus,
    activeQueuedPopup,
    insufficientCoinsData,
    showDailyHintConfirm,
    showHelp,
    showPracticeHintModal,
    showOutcomeModal,
    saveFailedModalOpen,
    startGame,
    handleKeyInput,
    openPauseModal,
    pauseOrigin,
    isSplashDismissed,
  ]);

  const keyboardStates = useMemo(() => {
    if (mode === 'daily') {
      return getKeyboardStatesFromEvaluations(guesses, dailyEvaluations, hintedLetters);
    }
    return resolveRoundState(guesses, targetWord, hintedLetters).keyboardStates;
  }, [mode, guesses, dailyEvaluations, targetWord, hintedLetters]);

  const matchedLettersCount = useMemo(
    () =>
      Object.values(keyboardStates).filter(
        (state) => state === 'correct' || state === 'present'
      ).length,
    [keyboardStates]
  );
  const canSubmit = areAllSlotsFilled(activeSlots, hintedLetters);
  const countdownText = formatCountdown(secondsUntilMidnight);

  const todayDailySession = useMemo(() => {
    if (dailySession && dailySession.dateKey === dailyInfo.dateKey) {
      return dailySession;
    }
    if (
      mode === 'daily' &&
      activePuzzleNumber !== null &&
      gameStatus !== 'title' &&
      gameStatus !== 'store' &&
      gameStatus !== 'settings'
    ) {
      return {
        puzzleNumber: activePuzzleNumber,
        dateKey: dailyInfo.dateKey,
        guesses,
        evaluations: dailyEvaluations,
        hintedLetters,
        hintsUsed,
        elapsedSeconds,
        won: roundWon,
        solvedAnswerWord: roundWon === true ? targetWord : '',
        score: lastOutcomeReward.score,
        coinsEarned: lastOutcomeReward.coinsEarned,
        xpEarned: lastOutcomeReward.xpEarned,
      };
    }
    return null;
  }, [
    dailySession,
    dailyInfo.dateKey,
    activePuzzleNumber,
    mode,
    gameStatus,
    guesses,
    dailyEvaluations,
    hintedLetters,
    hintsUsed,
    elapsedSeconds,
    roundWon,
    targetWord,
    lastOutcomeReward.score,
    lastOutcomeReward.coinsEarned,
    lastOutcomeReward.xpEarned,
  ]);

  const dailyCompleted =
    profile.lastDailyCompletedKey === dailyInfo.dateKey ||
    Boolean(todayDailySession && todayDailySession.won !== null);

  const currentUserLeaderboardEntry = useMemo(
    () => leaderboardEntries.find((entry) => entry.isCurrentPlayer) ?? null,
    [leaderboardEntries]
  );

  const todayRankLabel = useMemo(() => {
    if (currentUserLeaderboardEntry) {
      return currentUserLeaderboardEntry.rank !== null
        ? `#${currentUserLeaderboardEntry.rank}`
        : '—';
    }
    return levelInfo.tier;
  }, [currentUserLeaderboardEntry, levelInfo.tier]);

  const dailyRewardClaimedToday =
    profile.lastDailyRewardClaimDateKey === dailyInfo.dateKey;

  const statusChipLabel = toastMessage
    ? toastMessage
    : guesses.length > 0
    ? `${matchedLettersCount} ${matchedLettersCount === 1 ? 'letter' : 'letters'} matched`
    : 'Guess the 5-letter word';

  const isBoardLocked = gameStatus !== 'playing' || roundWon !== null || isSaving;
  const hintButtonDisabled = isBoardLocked || hintsLeft === 0;

  if (authStatus === 'auth_required') {
    return <TelegramRequiredModal failureReason={authError} />;
  }

  const isDataReady = authStatus === 'authenticated' && !!dailySession;
  const hasAuthError = authStatus === 'error';

  return (
    <>
      {!isSplashDismissed && (
        <DailyLexSplashScreen
          isDataReady={isDataReady}
          hasError={hasAuthError}
          onRetry={() => void authenticateAndLoad({ dateKey: dailyInfo.dateKey })}
          onComplete={() => setIsSplashDismissed(true)}
        />
      )}

      {isDataReady && (
        <>

      {gameStatus === 'title' ? (
        <TitleScreen
          profile={profile}
          puzzleNumber={activePuzzleNumber}
          dateKey={dailyInfo.dateKey}
          formattedDate={dailyInfo.formattedDate}
          secondsUntilMidnight={secondsUntilMidnight}
          countdownText={countdownText}
          dailyCompleted={dailyCompleted}
          todayRankLabel={todayRankLabel}
          dailyRewardClaimedToday={dailyRewardClaimedToday}
          playerName={currentUsername}
          playerId={playerIdentity?.telegramId ?? profile.userId}
          isPreviewMode={isPreviewMode}
          onPreviewBlocked={notifyPreviewBlocked}
          onStartGame={startGame}
          onOpenProfile={() => setGameStatus('profile')}
          onOpenRanks={() => openRanks('title')}
          onOpenInvite={openInvite}
          onOpenFriendlyMatch={openFriendlyMatch}
          onOpenLeaderboard={() => setGameStatus('leaderboard')}
          onOpenStore={() => openStore('title')}
          onOpenSettings={() => openSettings('title')}
          onClaimDailyReward={(coinsAwarded, doubled) =>
            claimDailyBonus(dailyInfo.dateKey, coinsAwarded, doubled)
          }
        />
      ) : gameStatus === 'friendly_join' && pendingRoomPreview ? (
        <MatchRoomJoinScreen
          preview={pendingRoomPreview}
          isJoining={isJoiningFriendlyRoom}
          errorMessage={joinScreenError}
          onJoinAndPlay={() => void handleJoinAndPlayFromPreview(pendingRoomPreview.roomCode)}
          onNotNow={() => {
            setPendingRoomPreview(null);
            setJoinScreenError(null);
            setGameStatus('title');
          }}
        />
      ) : gameStatus === 'friendly_full' ? (
        <MatchRoomStatusScreen
          variant="full"
          message={matchRoomStatusView?.message}
          isCreatingRoom={isCreatingFriendlyRoom}
          onCreateRoom={() => void handleCreateFriendlyRoom()}
          onBackHome={() => {
            setMatchRoomStatusView(null);
            setGameStatus('title');
          }}
        />
      ) : gameStatus === 'friendly_expired' ? (
        <MatchRoomStatusScreen
          variant={matchRoomStatusView?.variant ?? 'expired'}
          message={matchRoomStatusView?.message}
          isCreatingRoom={isCreatingFriendlyRoom}
          onCreateRoom={() => void handleCreateFriendlyRoom()}
          onBackHome={() => {
            setMatchRoomStatusView(null);
            setGameStatus('title');
          }}
        />
      ) : gameStatus === 'friendly_hub' ? (
        <FriendlyMatchHubScreen
          hubState={friendlyHubState}
          coins={profile.coins}
          isLoading={isLoadingFriendlyHub}
          isCreatingRoom={isCreatingFriendlyRoom}
          isJoiningRoom={isJoiningFriendlyRoom}
          joinError={friendlyRoomError}
          isPreviewMode={isPreviewMode}
          onPreviewBlocked={notifyPreviewBlocked}
          onCreateRoom={() => void handleCreateFriendlyRoom()}
          onResumeRoom={(roomCode) => void handleJoinFriendlyRoom(roomCode)}
          onDismissError={() => setFriendlyRoomError(null)}
          onBack={() => {
            setFriendlyRoomError(null);
            setGameStatus('title');
          }}
          onOpenLeaderboard={() => setGameStatus('leaderboard')}
          onOpenStore={() => openStore('title')}
          onOpenSettings={() => openSettings('title')}
        />
      ) : gameStatus === 'friendly_room' && activeFriendlyRoom ? (
        <FriendlyRoomScreen
          roomState={activeFriendlyRoom}
          theme={activeTheme}
          tilePalette={tilePalette}
          muted={!preferences.soundEffects}
          isStartingRoom={isStartingFriendlyRoom}
          isSubmittingGuess={isSubmittingFriendlyGuess}
          onToggleMute={toggleMute}
          onOpenHelp={() => setShowHelp(true)}
          onStartRoom={handleStartFriendlyRoom}
          onRefreshRoom={handleRefreshFriendlyRoom}
          onSubmitGuess={handleSubmitFriendlyGuess}
          onBack={() => {
            setGameStatus('title');
          }}
        />
      ) : gameStatus === 'invite' ? (
        <InviteScreen
          inviteCode={inviteCode}
          overview={invitesOverview}
          isLoading={isLoadingInvites}
          isPreviewMode={isPreviewMode}
          onPreviewBlocked={notifyPreviewBlocked}
          onBack={() => setGameStatus('title')}
        />
      ) : gameStatus === 'profile' ? (
        <ProfileScreen
          profile={profile}
          playerName={currentUsername}
          onBack={() => setGameStatus('title')}
          onOpenLeaderboard={() => setGameStatus('leaderboard')}
          onOpenStore={() => openStore('profile')}
          onOpenRanks={() => openRanks('profile')}
          onEquipAvatar={handleEquipAvatar}
        />
      ) : gameStatus === 'ranks' ? (
        <RanksScreen
          xp={profile.xp}
          origin={ranksOrigin}
          subView={ranksSubView}
          onChangeSubView={setRanksSubView}
          onBack={() => setGameStatus(ranksOrigin)}
          onBackToHome={() => setGameStatus('title')}
        />
      ) : gameStatus === 'leaderboard' ? (
        <LeaderboardScreen
          puzzleNumber={activePuzzleNumber}
          countdownText={countdownText}
          entries={leaderboardEntries}
          currentUserEntry={currentUserLeaderboardEntry}
          playerLevel={levelInfo.level}
          hasCompletedDaily={dailyCompleted}
          onPlayDaily={() => startGame('daily')}
          onNavigateHome={() => setGameStatus('title')}
          onNavigateStore={() => openStore('leaderboard')}
          onOpenSettings={() => openSettings('leaderboard')}
        />
      ) : gameStatus === 'store' ? (
        <StoreScreen
          profile={profile}
          focusSection={storeFocusSection}
          onClearFocusSection={() => setStoreFocusSection(null)}
          onClose={closeStore}
          onReturnHome={() => setGameStatus('title')}
          onOpenLeaderboard={() => setGameStatus('leaderboard')}
          onOpenSettings={() => openSettings('store')}
          onPurchaseTheme={purchaseTheme}
          onEquipTheme={equipTheme}
          onPurchaseAvatar={purchaseAvatar}
          onEquipAvatar={handleEquipAvatar}
          onPurchaseStreakFreeze={purchaseStreakFreeze}
          onPurchaseCoinPack={purchaseCoinPack}
          paymentsEnabled={paymentsEnabled}
          starsTermsAcceptedAt={starsTermsAcceptedAt}
          isPreviewMode={isPreviewMode}
          onPreviewBlocked={notifyPreviewBlocked}
          onAcceptStarsTerms={acceptStarsTerms}
          onRefreshStarOrders={refreshStarOrdersAndProfile}
          onInsufficientCoins={(needed, current) =>
            setInsufficientCoinsData({
              neededCoins: needed,
              currentCoins: current,
              source: 'store',
            })
          }
        />
      ) : gameStatus === 'settings' ? (
        <SettingsScreen
          profile={profile}
          preferences={preferences}
          howToPlayView={howToPlayView}
          onChangeHowToPlayView={setHowToPlayView}
          onUpdatePreferences={updatePreferences}
          onEquipAvatar={handleEquipAvatar}
          onEquipTheme={equipTheme}
          onNavigateHome={() => {
            setHowToPlayView('closed');
            setGameStatus('title');
          }}
          onNavigateLeaderboard={() => {
            setHowToPlayView('closed');
            setGameStatus('leaderboard');
          }}
          onNavigateStore={() => {
            setHowToPlayView('closed');
            openStore('settings');
          }}
        />
      ) : gameStatus === 'result' ? (
        <DailyResultScreen
          profile={profile}
          puzzleNumber={activePuzzleNumber}
          formattedDate={dailyInfo.formattedDate}
          targetWord={
            todayDailySession?.won === true ? todayDailySession.solvedAnswerWord : ''
          }
          guesses={todayDailySession?.guesses ?? guesses}
          rowEvaluations={todayDailySession?.evaluations ?? dailyEvaluations}
          won={Boolean(todayDailySession?.won ?? roundWon)}
          elapsedSeconds={todayDailySession?.elapsedSeconds ?? elapsedSeconds}
          hintsUsed={todayDailySession?.hintsUsed ?? hintsUsed}
          score={todayDailySession?.score ?? lastOutcomeReward.score}
          coinsEarned={todayDailySession?.coinsEarned ?? lastOutcomeReward.coinsEarned}
          xpEarned={todayDailySession?.xpEarned ?? lastOutcomeReward.xpEarned}
          todayRankLabel={todayRankLabel}
          countdownText={countdownText}
          playerName={currentUsername}
          inviteCode={inviteCode}
          tilePalette={tilePalette}
          onBack={() => setGameStatus('title')}
          onOpenStore={() => openStore('result')}
          onOpenLeaderboard={() => setGameStatus('leaderboard')}
          onOpenProfile={() => setGameStatus('profile')}
          onOpenSettings={() => openSettings('result')}
          onPlayPractice={() => startGame('practice')}
        />
      ) : (
        <div
          data-board-theme={activeTheme.id}
          className={`relative min-h-[var(--tg-viewport-stable-height,100dvh)] w-full flex flex-col justify-between px-3 pt-2.5 pb-3 sm:px-6 sm:py-5 overflow-x-hidden font-home-body ${
            activeTheme.canvasGridOverlay ? 'bg-lex-grid' : ''
          } ${activeTheme.headerTextClass}`}
          style={{ backgroundColor: activeTheme.canvasBg }}
        >
          <div className="relative z-10 w-full max-w-6xl mx-auto flex-1 flex flex-col lg:grid lg:grid-cols-[260px_minmax(0,430px)_260px] lg:items-center lg:justify-center lg:gap-8">
            {/* Left Desktop Panel */}
            <DesktopLeftPanel profile={profile} theme={activeTheme} />

            {/* Core Mobile-First Centered Play Column matching Stitch proportions */}
            <main className="w-full max-w-[430px] mx-auto flex-1 lg:flex-none flex flex-col justify-between gap-2 h-full lg:h-auto">
              <GameHeader
                mode={mode}
                puzzleNumber={activePuzzleNumber}
                guessesCount={guesses.length}
                elapsedSeconds={elapsedSeconds}
                profile={profile}
                theme={activeTheme}
                muted={!preferences.soundEffects}
                onToggleMute={toggleMute}
                onOpenHelp={() => setShowHelp(true)}
                onOpenLeaderboard={() => setGameStatus('leaderboard')}
                onReturnTitle={() => setGameStatus('title')}
              />

              {/* Centered Status + Hint Row & 5x6 Grid */}
              <div className="flex-1 flex flex-col items-center justify-center gap-2 my-auto">
                <div className="w-full max-w-[336px] sm:max-w-[356px] flex items-center justify-between gap-2">
                  {gameStatus === 'gameover' && roundWon !== null && !showOutcomeModal && !toastMessage ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShowOutcomeModal(true)}
                        className={`min-h-[44px] px-3 py-1.5 rounded-full font-home-body font-bold text-[12px] transition-colors cursor-pointer ${activeTheme.headerRightPillClass}`}
                      >
                        View Result
                      </button>
                      <button
                        type="button"
                        data-start="true"
                        onClick={() => startGame('practice')}
                        className={`min-h-[44px] px-3 py-1.5 rounded-full font-home-body font-bold text-[12px] transition-colors cursor-pointer ${activeTheme.keyCorrectClass}`}
                      >
                        Practice
                      </button>
                    </div>
                  ) : (
                    <div
                      id="board-toast"
                      role="status"
                      aria-live="polite"
                      data-testid="board-status-chip"
                      className={`min-h-[44px] px-3 py-1.5 rounded-full font-home-body text-[12px] leading-[16px] font-semibold flex items-center gap-1.5 min-w-0 ${activeTheme.toastClass}`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          toastMessage ? 'bg-[#FFB95F]' : 'bg-[#4EDEA3]'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{statusChipLabel}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    data-testid="game-hint-button"
                    disabled={hintButtonDisabled}
                    onClick={handleHintButtonClick}
                    aria-label={
                      hintsLeft === 0
                        ? mode === 'daily'
                          ? 'Hint already used'
                          : 'No hints left'
                        : mode === 'daily'
                        ? `Use hint for ${HINT_COST} coins (${hintsLeft} of ${maxHintsForMode} left)`
                        : `Get hint: ${HINT_COST} coins or watch ad (${hintsLeft} of ${maxHintsForMode} left)`
                    }
                    className={`inline-flex items-center gap-1.5 min-h-[44px] px-3 py-1.5 rounded-full backdrop-blur-md border active:scale-95 transition-transform duration-150 shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${
                      hintsLeft === 0
                        ? 'bg-[#171F33]/75 border-[#283044] text-[#A3ABC4]'
                        : 'bg-[#171F33]/90 hover:bg-[#222A3D] border-[#FFB95F]/50 text-[#EEF0FF]'
                    }`}
                  >
                    <Lightbulb
                      className={`w-4 h-4 shrink-0 ${
                        hintsLeft === 0 ? 'text-[#A3ABC4]' : 'text-[#FFB95F]'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="font-home-body text-[12px] font-semibold whitespace-nowrap">
                      {hintsLeft === 0
                        ? mode === 'daily'
                          ? 'Hint already used'
                          : 'No hints left'
                        : 'Hint'}
                    </span>
                    {hintsLeft > 0 && (
                      <span className="font-home-mono text-[12px] font-semibold text-[#FFB95F] tabular-nums">
                        {HINT_COST}
                      </span>
                    )}
                    <span
                      data-testid="hint-count-badge"
                      className="px-1.5 py-0.5 rounded-full bg-[#2D3449] font-home-mono text-[11px] font-semibold text-[#A3ABC4] tabular-nums"
                    >
                      {hintsLeft}/{maxHintsForMode}
                    </span>
                  </button>
                </div>

                <PuzzleGrid
                  guesses={guesses}
                  activeSlots={activeSlots}
                  targetWord={targetWord}
                  rowEvaluations={mode === 'daily' ? dailyEvaluations : undefined}
                  invalidRowShake={invalidRowShake}
                  lastRevealedRow={lastRevealedRow}
                  wonRow={wonRow}
                  hintedLetters={hintedLetters}
                  locked={mode === 'practice' && roundWon !== null}
                  theme={activeTheme}
                  tilePalette={tilePalette}
                />

                {mode === 'practice' && gameStatus === 'gameover' && roundWon !== null && (
                  <button
                    type="button"
                    data-start="true"
                    data-testid="board-next-puzzle-btn"
                    onClick={() => startGame('practice')}
                    className="w-full max-w-[336px] sm:max-w-[356px] min-h-[46px] px-4 py-2.5 rounded-xl bg-[#17B96B] hover:bg-[#19CC76] active:scale-[0.99] text-white font-display font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
                  >
                    <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                    <span>Next Puzzle</span>
                  </button>
                )}
              </div>

              {/* Bottom 3-Row QWERTY On-Screen Keyboard + Shared Bottom Navigation Bar */}
              <div className="flex flex-col gap-2 shrink-0">
                <QwertyKeyboard
                  keyStates={keyboardStates}
                  canSubmit={canSubmit}
                  disabled={isBoardLocked}
                  lockedVisual={mode === 'practice' && roundWon !== null}
                  theme={activeTheme}
                  tilePalette={tilePalette}
                  onKeyPress={handleKeyInput}
                />

                <nav aria-label="Primary navigation">
                  <div
                    role="tablist"
                    aria-label="Bottom navigation"
                    className="grid grid-cols-4 gap-1 p-1.5 rounded-[20px] bg-[#131B2E]/95 backdrop-blur-md border border-[#283044] shadow-lg shadow-black/40"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected="false"
                      data-testid="board-nav-home"
                      onClick={() => setGameStatus('title')}
                      className="flex flex-col items-center justify-center gap-0.5 min-h-[46px] rounded-[12px] text-[#A3ABC4] hover:text-[#EEF0FF] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
                    >
                      <Home className="w-[18px] h-[18px]" aria-hidden="true" />
                      <span className="font-home-body text-[11px] leading-[14px] font-semibold">
                        Home
                      </span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected="false"
                      data-testid="board-nav-leaderboard"
                      onClick={() => setGameStatus('leaderboard')}
                      className="flex flex-col items-center justify-center gap-0.5 min-h-[46px] rounded-[12px] text-[#A3ABC4] hover:text-[#EEF0FF] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
                    >
                      <Trophy className="w-[18px] h-[18px]" aria-hidden="true" />
                      <span className="font-home-body text-[11px] leading-[14px] font-semibold">
                        Leaderboard
                      </span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected="false"
                      data-testid="board-nav-store"
                      onClick={() =>
                        openStore(gameStatus === 'gameover' ? 'gameover' : 'playing')
                      }
                      className="flex flex-col items-center justify-center gap-0.5 min-h-[46px] rounded-[12px] text-[#A3ABC4] hover:text-[#EEF0FF] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
                    >
                      <Store className="w-[18px] h-[18px]" aria-hidden="true" />
                      <span className="font-home-body text-[11px] leading-[14px] font-semibold">
                        Store
                      </span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected="false"
                      data-testid="board-nav-settings"
                      onClick={() =>
                        openSettings(gameStatus === 'gameover' ? 'gameover' : 'playing')
                      }
                      className="flex flex-col items-center justify-center gap-0.5 min-h-[46px] rounded-[12px] text-[#A3ABC4] hover:text-[#EEF0FF] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
                    >
                      <Settings className="w-[18px] h-[18px]" aria-hidden="true" />
                      <span className="font-home-body text-[11px] leading-[14px] font-semibold">
                        Settings
                      </span>
                    </button>
                  </div>
                </nav>
              </div>
            </main>

            {/* Right Desktop Panel */}
            <DesktopRightPanel
              mode={mode}
              guessesCount={guesses.length}
              profile={profile}
              theme={activeTheme}
              tilePalette={tilePalette}
            />
          </div>
        </div>
      )}

      {/* Modals */}
      {showDailyHintConfirm && mode === 'daily' && gameStatus === 'playing' && roundWon === null && (
        <DailyHintConfirmModal
          currentCoins={profile.coins}
          cost={HINT_COST}
          isTopModal={!insufficientCoinsData && !saveFailedModalOpen}
          onConfirm={handleDailyHintPurchase}
          onGetCoins={() => {
            setShowDailyHintConfirm(false);
            openStore('playing', 'coin-packs');
          }}
          onInsufficientCoins={() =>
            setInsufficientCoinsData({
              neededCoins: HINT_COST,
              currentCoins: profile.coins,
              source: 'daily',
            })
          }
          onCloseComplete={() => setShowDailyHintConfirm(false)}
        />
      )}

      {showPracticeHintModal && mode === 'practice' && gameStatus === 'playing' && roundWon === null && (
        <PracticeHintChoiceModal
          coins={profile.coins}
          hintsUsed={hintsUsed}
          cost={HINT_COST}
          isTopModal={!insufficientCoinsData && !saveFailedModalOpen}
          isPreviewMode={isPreviewMode}
          onPreviewBlocked={notifyPreviewBlocked}
          onSpendCoins={handlePracticeHintCoins}
          onGrantAdHint={handlePracticeHintAd}
          onInsufficientCoins={() =>
            setInsufficientCoinsData({
              neededCoins: HINT_COST,
              currentCoins: profile.coins,
              source: 'practice',
            })
          }
          onClose={() => setShowPracticeHintModal(false)}
        />
      )}

      {gameStatus === 'paused' && (
        <PauseModal
          mode={mode}
          onResume={() => setGameStatus(pauseOrigin)}
          onNewPractice={() => startGame('practice')}
          onReturnTitle={() => setGameStatus('title')}
        />
      )}

      {gameStatus === 'gameover' && roundWon !== null && showOutcomeModal && (
        <OutcomeModal
          won={roundWon}
          mode={mode}
          targetWord={targetWord}
          guesses={guesses}
          puzzleNumber={activePuzzleNumber}
          elapsedSeconds={elapsedSeconds}
          hintsUsed={hintsUsed}
          score={lastOutcomeReward.score}
          coinsEarned={lastOutcomeReward.coinsEarned}
          xpEarned={lastOutcomeReward.xpEarned}
          practiceRewardCapReached={mode === 'practice' && Boolean(lastOutcomeReward.capReached)}
          countdownText={countdownText}
          profile={profile}
          playerName={currentUsername}
          inviteCode={inviteCode}
          tilePalette={tilePalette}
          onPlayPractice={() => startGame('practice')}
          onReturnTitle={() => {
            setShowOutcomeModal(false);
            setGameStatus('title');
          }}
          onInspectBoard={() => setShowOutcomeModal(false)}
        />
      )}

      {showHelp && (
        <HelpModal
          tilePalette={tilePalette}
          onOpenFullGuide={openHowToPlayGuide}
          onClose={() => setShowHelp(false)}
        />
      )}

      {/* Unified Notification Popup Queue: Streak -> Level-Up -> Rank-Up -> Invite */}
      {activeQueuedPopup === 'streak' && activeStreakNotification?.type === 'freeze_used' && (
        <StreakFreezeUsedModal
          streakKept={activeStreakNotification.streakKept}
          freezesLeft={activeStreakNotification.freezesLeft}
          isTopModal={!saveFailedModalOpen}
          onClose={handleCloseStreakModal}
        />
      )}

      {activeQueuedPopup === 'streak' && activeStreakNotification?.type === 'streak_lost' && (
        <FreshStartTodayModal
          previousStreak={activeStreakNotification.previousStreak}
          isTopModal={!saveFailedModalOpen}
          onClose={handleCloseStreakModal}
          onGetStreakFreeze={handleGetStreakFreezeFromModal}
        />
      )}

      {activeQueuedPopup === 'level_up' && levelUpNotification && (
        <LevelUpModal
          level={levelUpNotification.level}
          currentXp={levelUpNotification.xpIntoLevel}
          nextLevelXp={levelUpNotification.xpForNextLevel}
          coinsEarned={levelUpNotification.coinsEarned}
          isTopModal={!saveFailedModalOpen}
          onClose={dismissLevelUpNotification}
        />
      )}

      {activeQueuedPopup === 'rank_up' && rankUpNotification && (
        <RankUpModal
          completedRankId={rankUpNotification.completedRankId}
          completedRankName={rankUpNotification.completedRankName}
          newRankId={rankUpNotification.newRankId}
          newRankName={rankUpNotification.newRankName}
          bonusXp={rankUpNotification.bonusXp}
          bonusCoins={rankUpNotification.bonusCoins}
          isTopModal={!saveFailedModalOpen}
          onClose={dismissRankUpNotification}
        />
      )}

      {activeQueuedPopup === 'invite_welcome' && inviteWelcomeCoins && inviteWelcomeCoins > 0 && (
        <InviteWelcomeModal
          coinsAwarded={inviteWelcomeCoins}
          isTopModal={!saveFailedModalOpen}
          onClose={dismissInviteWelcomeCoins}
        />
      )}

      {activeQueuedPopup === 'invite_joined' && inviterJoinedNotification && (
        <InviterRewardModal
          coinsAwarded={inviterJoinedNotification.coinsAwarded}
          friendsCount={inviterJoinedNotification.friendsCount}
          isTopModal={!saveFailedModalOpen}
          onClose={dismissInviterJoinedNotification}
        />
      )}

      {insufficientCoinsData && (
        <NotEnoughCoinsModal
          neededCoins={insufficientCoinsData.neededCoins}
          currentCoins={insufficientCoinsData.currentCoins}
          source={insufficientCoinsData.source}
          isTopModal={!saveFailedModalOpen}
          onGetCoins={handleGetCoinsFromModal}
          onClose={() => setInsufficientCoinsData(null)}
        />
      )}

      {saveFailedModalOpen && (
        <SaveFailedModal
          isRetrying={isRetryingSync}
          onRetry={() => void retryPendingSaves()}
          onClose={dismissSaveFailedModal}
        />
      )}

      {isSplashDismissed && unnotifiedStarOrders.length > 0 && !saveFailedModalOpen && (
        <StarsSuccessModal
          order={unnotifiedStarOrders[0]}
          isTopModal={!saveFailedModalOpen}
          onClose={() => dismissUnnotifiedStarOrders([unnotifiedStarOrders[0].orderId])}
        />
      )}

      {isPreviewMode && isSplashDismissed && (
        <div
          data-testid="preview-mode-badge"
          aria-label="Preview mode active"
          className="pointer-events-none fixed top-2 right-2 z-[90] px-2 py-0.5 rounded-[6px] bg-[#171F33]/90 backdrop-blur-sm border border-[#FFB95F]/55 text-[#FFB95F] font-home-mono text-[10px] leading-[14px] font-bold tracking-[0.08em] uppercase shadow-md shadow-black/40 select-none"
        >
          PREVIEW
        </div>
      )}

      {isPreviewMode && previewBlockedMessage && (
        <div
          role="status"
          aria-live="polite"
          data-testid="preview-blocked-toast"
          className="pointer-events-none fixed bottom-20 left-1/2 -translate-x-1/2 z-[120] max-w-[calc(100vw-2rem)] px-4 py-2 rounded-full bg-[#171F33]/95 backdrop-blur-md border border-[#FFB95F]/60 text-[#EEF0FF] font-home-body text-[13px] font-semibold shadow-2xl shadow-black/70 text-center"
        >
          {previewBlockedMessage}
        </div>
      )}
        </>
      )}
    </>
  );
}
