import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  HelpCircle,
  Link2,
  Loader2,
  Play,
  RefreshCw,
  Share2,
  Timer,
  Trophy,
  UserPlus,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import {
  FRIENDLY_ROOM_POLL_INTERVAL_MS,
  FriendlyRoomState,
  FriendlyRoomTab,
  computeRoomRemainingPercent,
  formatRoomCountdownHms,
  formatShortPlayerName,
  isFriendlyRoomFinished,
  resolveRoomPlayersWithHost,
} from '../game/friendlyRoom';
import {
  MAX_GUESSES,
  areAllSlotsFilled,
  buildMergedGuess,
  createEmptySlots,
  ensureValidGuessesLoaded,
  formatTimer,
  getKeyboardStatesFromEvaluations,
  isExpandedValidGuessesLoaded,
  isValidGuessWord,
} from '../game/lexEngine';
import { soundEngine } from '../game/sound';
import { BoardThemeDefinition } from '../game/storeCatalog';
import { applyBoardKeyToSlots } from '../game/typingInput';
import type { ResolvedTilePalette } from '../services/settings/settingsPreferences';
import {
  buildTelegramRoomLink,
  shareRoomLinkViaTelegram,
  telegramHaptics,
} from '../services/telegram/telegramApp';
import { PlayerAvatar } from './PlayerAvatar';
import { PuzzleGrid } from './PuzzleGrid';
import { QwertyKeyboard } from './QwertyKeyboard';

interface FriendlyRoomScreenProps {
  roomState: FriendlyRoomState;
  theme: BoardThemeDefinition;
  tilePalette: ResolvedTilePalette;
  muted: boolean;
  isStartingRoom: boolean;
  isSubmittingGuess: boolean;
  onToggleMute: () => void;
  onOpenHelp: () => void;
  onStartRoom: (roomCode: string) => Promise<void>;
  onRefreshRoom: (roomCode: string) => Promise<void>;
  onSubmitGuess: (
    roomCode: string,
    guess: string
  ) => Promise<{
    success: boolean;
    error?: string;
    rowEvaluation?: ('empty' | 'tbd' | 'correct' | 'present' | 'absent')[];
    finished?: boolean;
    solved?: boolean;
    guessCount?: number;
  }>;
  onBack: () => void;
}

const EMPTY_HINTS: Readonly<Record<number, string>> = Object.freeze({});

async function copyTextSafe(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return copied;
    } catch {
      return false;
    }
  }
  return false;
}

export function FriendlyRoomScreen({
  roomState,
  theme,
  tilePalette,
  muted,
  isStartingRoom,
  isSubmittingGuess,
  onToggleMute,
  onOpenHelp,
  onStartRoom,
  onRefreshRoom,
  onSubmitGuess,
  onBack,
}: FriendlyRoomScreenProps) {
  const { playerState } = roomState;
  const isInLobby = playerState.status === 'joined';
  const isFinished = isFriendlyRoomFinished(playerState.status);

  const [activeTab, setActiveTab] = useState<FriendlyRoomTab>('play');
  const [activeSlots, setActiveSlots] = useState<string[]>(() => createEmptySlots());
  const [invalidRowShake, setInvalidRowShake] = useState(false);
  const [lastRevealedRow, setLastRevealedRow] = useState<number | null>(null);
  const [wonRow, setWonRow] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [liveElapsedSeconds, setLiveElapsedSeconds] = useState<number>(
    playerState.timeTakenSeconds
  );

  const activeSlotsRef = useRef<string[]>(activeSlots);
  const toastTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const submittingLocalRef = useRef(false);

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

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Sync live elapsed seconds from server startedAt or frozen finish time
  useEffect(() => {
    if (isFinished) {
      setLiveElapsedSeconds(playerState.timeTakenSeconds);
      return;
    }
    if (isInLobby || !playerState.startedAt) {
      setLiveElapsedSeconds(0);
      return;
    }
    const computeElapsed = () => {
      const startedMs = Date.parse(playerState.startedAt as string);
      if (!Number.isFinite(startedMs)) return playerState.timeTakenSeconds;
      return Math.max(playerState.timeTakenSeconds, Math.floor((Date.now() - startedMs) / 1000));
    };
    setLiveElapsedSeconds(computeElapsed());
    const id = window.setInterval(() => {
      setLiveElapsedSeconds(computeElapsed());
    }, 1000);
    return () => window.clearInterval(id);
  }, [isFinished, isInLobby, playerState.startedAt, playerState.timeTakenSeconds]);

  // Update 5-hour expiry countdown every second for live H:MM:SS display
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Poll room state (Lobby & Live Leaderboard) every 6 seconds while inside the room
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void onRefreshRoom(roomState.roomCode);
      }
    }, FRIENDLY_ROOM_POLL_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void onRefreshRoom(roomState.roomCode);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [roomState.roomCode, onRefreshRoom]);

  // Clear active input slots when guess count updates from server
  useEffect(() => {
    commitActiveSlots(createEmptySlots());
    if (playerState.guesses.length > 0) {
      setLastRevealedRow(playerState.guesses.length - 1);
      if (playerState.solved) {
        setWonRow(playerState.guesses.length - 1);
      }
    } else {
      setLastRevealedRow(null);
      setWonRow(null);
    }
  }, [playerState.guesses.length, playerState.solved, commitActiveSlots]);

  const roomShareLink = useMemo(
    () => buildTelegramRoomLink(roomState.roomCode),
    [roomState.roomCode]
  );

  const handleShareLink = () => {
    telegramHaptics.tap();
    shareRoomLinkViaTelegram(roomState.roomCode);
  };

  const handleCopyLink = async () => {
    telegramHaptics.tap();
    const ok = await copyTextSafe(roomShareLink);
    if (ok) {
      setCopiedLink(true);
      showToast('Room link copied!');
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedLink(false), 2000);
    } else {
      showToast('Could not copy link');
    }
  };

  const triggerRowShake = useCallback(
    (msg: string) => {
      soundEngine.playInvalid();
      telegramHaptics.error();
      showToast(msg);
      setInvalidRowShake(true);
      window.setTimeout(() => setInvalidRowShake(false), 380);
    },
    [showToast]
  );

  const handleSubmitCurrentGuess = useCallback(async () => {
    if (isInLobby || isFinished || isSubmittingGuess || submittingLocalRef.current) return;

    const liveSlots = activeSlotsRef.current;
    if (!areAllSlotsFilled(liveSlots, EMPTY_HINTS)) {
      triggerRowShake('Not enough letters');
      return;
    }

    const submitted = buildMergedGuess(liveSlots, EMPTY_HINTS);
    if (!isExpandedValidGuessesLoaded()) {
      submittingLocalRef.current = true;
      try {
        await ensureValidGuessesLoaded();
      } catch {
        // Fallback to built-in set
      } finally {
        submittingLocalRef.current = false;
      }
    }

    if (!isValidGuessWord(submitted)) {
      triggerRowShake('Not in word list');
      return;
    }

    submittingLocalRef.current = true;
    try {
      const res = await onSubmitGuess(roomState.roomCode, submitted);
      if (!res.success) {
        triggerRowShake(res.error || 'Could not submit guess');
        return;
      }

      if (res.rowEvaluation) {
        res.rowEvaluation.forEach((outcome, i) => {
          if (outcome === 'correct' || outcome === 'present' || outcome === 'absent') {
            soundEngine.playRevealStep(i, outcome);
          }
        });
      }

      if (res.finished) {
        if (res.solved) {
          window.setTimeout(() => {
            soundEngine.playVictory();
            telegramHaptics.success();
          }, 420);
        } else {
          window.setTimeout(() => {
            soundEngine.playDefeat();
            telegramHaptics.warning();
          }, 420);
        }
      }
    } finally {
      submittingLocalRef.current = false;
    }
  }, [
    isInLobby,
    isFinished,
    isSubmittingGuess,
    onSubmitGuess,
    roomState.roomCode,
    triggerRowShake,
  ]);

  const handleKeyInput = useCallback(
    (key: string) => {
      if (isInLobby || isFinished || isSubmittingGuess || submittingLocalRef.current) return;
      const result = applyBoardKeyToSlots(activeSlotsRef.current, EMPTY_HINTS, key);

      if (result.action === 'submit') {
        void handleSubmitCurrentGuess();
        return;
      }
      if (!result.changed) return;
      commitActiveSlots(result.nextSlots);
      if (result.action === 'delete') {
        soundEngine.playBackspace();
        telegramHaptics.tap();
      } else if (result.action === 'insert') {
        soundEngine.playKeyTap();
        telegramHaptics.tap();
      }
    },
    [
      isInLobby,
      isFinished,
      isSubmittingGuess,
      handleSubmitCurrentGuess,
      commitActiveSlots,
    ]
  );

  // Physical keyboard support while on Play tab
  useEffect(() => {
    if (isInLobby || activeTab !== 'play' || isFinished) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        handleKeyInput('ENTER');
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleKeyInput('BACKSPACE');
      } else if (/^[a-zA-Z]$/.test(e.key)) {
        e.preventDefault();
        handleKeyInput(e.key.toUpperCase());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isInLobby, activeTab, isFinished, handleKeyInput]);

  const keyboardStates = useMemo(
    () =>
      getKeyboardStatesFromEvaluations(
        playerState.guesses,
        playerState.evaluations,
        EMPTY_HINTS
      ),
    [playerState.guesses, playerState.evaluations]
  );
  const canSubmit = areAllSlotsFilled(activeSlots, EMPTY_HINTS) && !isSubmittingGuess;
  const countdownHms = formatRoomCountdownHms(roomState.expiresAt, nowMs);
  const remainingPercent = computeRoomRemainingPercent(
    roomState.expiresAt,
    roomState.createdAt,
    nowMs
  );
  const orderedLobbyPlayers = useMemo(
    () => resolveRoomPlayersWithHost(roomState.leaderboard, roomState.isCreator),
    [roomState.leaderboard, roomState.isCreator]
  );
  const totalSlots = Math.max(10, roomState.maxPlayers);
  const currentEntry = useMemo(
    () => roomState.leaderboard.find((e) => e.isCurrentPlayer) ?? null,
    [roomState.leaderboard]
  );

  const handleManualRefresh = async () => {
    telegramHaptics.tap();
    setIsManualRefreshing(true);
    try {
      await onRefreshRoom(roomState.roomCode);
    } finally {
      setIsManualRefreshing(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Screen 1: Room Ready (Share Invite Link, Copy Link, Countdown, 10-slot grid)
  // ---------------------------------------------------------------------------
  if (isInLobby) {
    return (
      <div
        data-testid="match-room-ready-screen"
        className="relative h-[var(--tg-viewport-stable-height,100dvh)] w-full bg-[#0B1326] bg-lex-grid text-[#EEF0FF] font-home-body antialiased selection:bg-[#10B981] selection:text-[#002113] flex justify-center overflow-hidden"
      >
        <div className="relative h-full w-full max-w-[430px] mx-auto flex flex-col overflow-hidden px-4 pt-3">
          {toastMessage && (
            <div
              role="status"
              aria-live="polite"
              className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#171F33]/95 backdrop-blur-md border border-[#4EDEA3]/50 text-[#EEF0FF] text-[13px] font-semibold shadow-2xl shadow-black/60 whitespace-nowrap"
            >
              {toastMessage}
            </div>
          )}

          {/* Header */}
          <header className="relative z-10 grid grid-cols-3 items-center shrink-0 pb-4">
            <div className="justify-self-start">
              <button
                type="button"
                data-testid="friendly-lobby-back-btn"
                onClick={() => {
                  telegramHaptics.tap();
                  onBack();
                }}
                aria-label="Back to Home"
                className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#171F33]/85 backdrop-blur-md text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#222A3D] active:scale-95 transition-transform cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <h1 className="justify-self-center font-home-headline text-[20px] leading-[24px] font-bold text-[#EEF0FF] whitespace-nowrap">
              Room Ready
            </h1>

            <div className="justify-self-end">
              <button
                type="button"
                onClick={() => void handleManualRefresh()}
                aria-label="Refresh players"
                className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#171F33]/85 backdrop-blur-md text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#222A3D] active:scale-95 transition-transform cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <RefreshCw
                  className={`w-4 h-4 ${isManualRefreshing ? 'animate-spin text-[#4EDEA3]' : ''}`}
                  aria-hidden="true"
                />
              </button>
            </div>
          </header>

          {/* Scrollable Room Ready Content */}
          <div className="relative z-10 flex-1 min-h-0 overflow-y-auto pb-4 flex flex-col gap-4 overscroll-contain">
            {/* Share & Countdown Card */}
            <section
              aria-label="Share room invite link"
              className="p-5 rounded-[24px] bg-[#131B2E]/95 backdrop-blur-md border border-[#283044] shadow-xl shadow-black/40 flex flex-col items-center gap-4 animate-card-in"
            >
              <button
                type="button"
                data-testid="friendly-share-link-btn"
                onClick={handleShareLink}
                className="w-full inline-flex items-center justify-center gap-2.5 min-h-[56px] px-6 py-3.5 rounded-[16px] bg-[#16C784] hover:bg-[#4EDEA3] text-[#002113] font-home-display text-[17px] leading-[22px] font-bold shadow-lg shadow-[#10B981]/25 active:scale-[0.98] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <Share2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>Share Invite Link</span>
              </button>

              <button
                type="button"
                data-testid="friendly-copy-link-btn"
                onClick={() => void handleCopyLink()}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[50px] px-5 py-3 rounded-[16px] bg-[#171F33]/80 hover:bg-[#222A3D] text-[#4EDEA3] font-home-display text-[15px] leading-[20px] font-semibold border border-[#4EDEA3]/40 active:scale-[0.98] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                {copiedLink ? (
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Link2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>{copiedLink ? 'Link Copied!' : 'Copy Link'}</span>
              </button>

              <div
                data-testid="friendly-room-code-label"
                className="font-home-mono text-[13px] leading-[18px] tracking-wide text-[#A3ABC4]"
              >
                <span>Room code: </span>
                <span className="font-bold text-[#EEF0FF] tracking-[0.14em]">
                  {roomState.roomCode}
                </span>
              </div>

              {/* 5-hour countdown badge */}
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#0B1326]/90 border border-[#283044] font-home-body text-[13px] tabular-nums">
                <Clock className="w-4 h-4 text-[#FFB95F] shrink-0" aria-hidden="true" />
                <span className="text-[#CBD5E1]">Room closes in</span>
                <span
                  data-testid="room-ready-countdown"
                  className="font-home-mono font-bold text-[#FFB95F]"
                >
                  {countdownHms}
                </span>
              </div>

              {/* Remaining time progress bar */}
              <div
                aria-hidden="true"
                className="w-full h-1.5 rounded-full bg-[#222A3D] overflow-hidden"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#10B981] to-[#4EDEA3] transition-[width] duration-1000 ease-linear"
                  style={{ width: `${Math.max(4, remainingPercent)}%` }}
                />
              </div>
            </section>

            {/* Players 10-slot Grid Card */}
            <section
              aria-labelledby="lobby-players-heading"
              className="p-5 rounded-[24px] bg-[#131B2E]/95 backdrop-blur-md border border-[#283044] shadow-xl shadow-black/40 flex flex-col gap-5 animate-card-in"
            >
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="lobby-players-heading"
                  className="font-home-headline text-[18px] leading-[22px] font-bold text-[#EEF0FF]"
                >
                  Players
                </h2>
                <span
                  data-testid="friendly-lobby-player-count"
                  className="font-home-mono text-[13px] font-semibold text-[#4EDEA3] tabular-nums"
                >
                  {roomState.playerCount} of {roomState.maxPlayers} joined
                </span>
              </div>

              <div
                data-testid="friendly-lobby-players-list"
                className="grid grid-cols-5 gap-x-2 gap-y-4 justify-items-center"
              >
                {Array.from({ length: totalSlots }).map((_, idx) => {
                  const player = orderedLobbyPlayers[idx] ?? null;
                  const isFirstEmpty = !player && idx === orderedLobbyPlayers.length;

                  if (player) {
                    const isHost = Boolean(player.isHost);
                    return (
                      <div
                        key={`${player.displayName}-${idx}`}
                        className="flex flex-col items-center gap-2 min-w-0 w-full"
                      >
                        <div className="relative">
                          <div
                            className={`p-[2px] rounded-full ${
                              isHost
                                ? 'ring-2 ring-[#4EDEA3] bg-[#0B1326]'
                                : player.isCurrentPlayer
                                ? 'ring-2 ring-[#4EDEA3]/65 bg-[#0B1326]'
                                : 'ring-1 ring-[#334155] bg-[#0B1326]'
                            }`}
                          >
                            <PlayerAvatar
                              avatarId={player.avatarId}
                              alt={`${player.displayName} avatar`}
                              className="w-12 h-12 rounded-full object-cover"
                            />
                          </div>
                          {isHost && (
                            <span
                              data-testid="room-host-badge"
                              className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-2 py-[1px] rounded-full bg-[#16C784] text-[#002113] font-home-body text-[10px] leading-[13px] font-extrabold shadow-sm whitespace-nowrap"
                            >
                              Host
                            </span>
                          )}
                        </div>
                        <span className="font-home-body text-[11px] leading-[14px] font-medium text-[#CBD5E1] truncate max-w-[58px] text-center">
                          {formatShortPlayerName(player.displayName, 8)}
                        </span>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={`empty-${idx}`}
                      className="flex flex-col items-center gap-2 w-full"
                    >
                      <div
                        aria-label="Open player slot"
                        className="w-[52px] h-[52px] rounded-full border border-dashed border-[#334155] bg-[#0B1326]/35 flex items-center justify-center text-[#64748B]"
                      >
                        {isFirstEmpty && <UserPlus className="w-4 h-4" aria-hidden="true" />}
                      </div>
                      <span className="h-[14px]" aria-hidden="true" />
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Fixed Bottom Start Button */}
          <div className="relative z-10 pt-2 pb-4 shrink-0">
            <button
              type="button"
              data-testid="friendly-start-game-btn"
              disabled={isStartingRoom}
              onClick={() => {
                telegramHaptics.tap();
                void onStartRoom(roomState.roomCode);
              }}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[54px] px-5 py-3 rounded-[16px] bg-[#16C784] text-[#002113] font-home-display text-[16px] font-bold shadow-lg shadow-[#10B981]/25 hover:bg-[#4EDEA3] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
            >
              {isStartingRoom ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
                  <span>Starting Game...</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
                  <span>Start Game</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // View 2: Active Room with Separate "Play" and "Leaderboard" Tabs
  // ---------------------------------------------------------------------------
  const statusChipText = toastMessage
    ? toastMessage
    : isFinished
    ? playerState.solved
      ? `Solved in ${playerState.guessCount}/${MAX_GUESSES}`
      : 'Out of guesses'
    : playerState.guesses.length > 0
    ? `Guess ${playerState.guesses.length}/${MAX_GUESSES} · No hints`
    : 'Guess the 5-letter word';

  return (
    <div
      data-board-theme={theme.id}
      className={`relative h-[var(--tg-viewport-stable-height,100dvh)] w-full flex flex-col overflow-hidden px-3 pt-2.5 pb-3 font-home-body ${
        theme.canvasGridOverlay ? 'bg-lex-grid' : ''
      } ${theme.headerTextClass}`}
      style={{ backgroundColor: theme.canvasBg }}
    >
      <div className="relative z-10 w-full max-w-[430px] mx-auto flex-1 min-h-0 flex flex-col gap-2">
        {/* Compact Room Header matching Screen 3 */}
        <header className="w-full flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            data-testid="friendly-room-back-btn"
            onClick={() => {
              telegramHaptics.tap();
              onBack();
            }}
            aria-label="Back to Home"
            className={`inline-flex items-center justify-center w-11 h-11 shrink-0 rounded-full backdrop-blur-md active:scale-95 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${theme.headerCircleBtnClass}`}
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>

          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-home-headline text-[16px] leading-[20px] font-bold text-[#EEF0FF] whitespace-nowrap">
                Room
              </span>
              <span
                data-testid="friendly-room-code-badge"
                className="font-home-mono text-[15px] leading-[20px] font-bold text-[#4EDEA3] tracking-wider"
              >
                {roomState.roomCode}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#10B981]/15 border border-[#4EDEA3]/30 font-home-body text-[11px] font-semibold text-[#4EDEA3] whitespace-nowrap shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4EDEA3]" aria-hidden="true" />
              Live
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#131B2E]/90 border border-[#283044] font-home-mono text-[11px] font-semibold text-[#FFB95F] tabular-nums whitespace-nowrap">
              <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{countdownHms}</span>
            </div>
            {activeTab === 'play' ? (
              <button
                type="button"
                onClick={onOpenHelp}
                aria-label="How to play"
                className={`inline-flex items-center justify-center w-9 h-9 rounded-full backdrop-blur-md active:scale-95 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${theme.headerCircleBtnClass}`}
              >
                <HelpCircle className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleManualRefresh()}
                aria-label="Refresh leaderboard"
                className={`inline-flex items-center justify-center w-9 h-9 rounded-full backdrop-blur-md active:scale-95 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${theme.headerCircleBtnClass}`}
              >
                <RefreshCw
                  className={`w-4 h-4 ${isManualRefreshing ? 'animate-spin text-[#4EDEA3]' : ''}`}
                  aria-hidden="true"
                />
              </button>
            )}
          </div>
        </header>

        {/* Play / Leaderboard Segmented Tabs */}
        <div
          role="tablist"
          aria-label="Room sections"
          className="grid grid-cols-2 gap-1 p-1 rounded-[16px] bg-[#131B2E]/95 border border-[#283044] shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'play'}
            data-testid="friendly-tab-play"
            onClick={() => {
              telegramHaptics.tap();
              setActiveTab('play');
            }}
            className={`min-h-[42px] rounded-[12px] font-home-body text-[13px] font-bold transition-colors cursor-pointer ${
              activeTab === 'play'
                ? 'bg-[#10B981]/20 text-[#4EDEA3] border border-[#4EDEA3]/35'
                : 'text-[#A3ABC4] hover:text-[#EEF0FF]'
            }`}
          >
            Play
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'leaderboard'}
            data-testid="friendly-tab-leaderboard"
            onClick={() => {
              telegramHaptics.tap();
              setActiveTab('leaderboard');
              void onRefreshRoom(roomState.roomCode);
            }}
            className={`min-h-[42px] rounded-[12px] font-home-body text-[13px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'leaderboard'
                ? 'bg-[#10B981]/20 text-[#4EDEA3] border border-[#4EDEA3]/35'
                : 'text-[#A3ABC4] hover:text-[#EEF0FF]'
            }`}
          >
            <Trophy className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Leaderboard ({roomState.playerCount})</span>
          </button>
        </div>

        {/* Tab 1: Play Board (Reuses PuzzleGrid & QwertyKeyboard) */}
        {activeTab === 'play' ? (
          <div className="flex-1 min-h-0 flex flex-col justify-between gap-2">
            {/* Board Area */}
            <div className="flex-1 flex flex-col items-center justify-center gap-2 my-auto">
              {/* Status Chip & Personal Solve Timer (Hints Disabled) */}
              <div className="w-full max-w-[336px] sm:max-w-[356px] flex items-center justify-between gap-2">
                <div
                  role="status"
                  aria-live="polite"
                  data-testid="friendly-board-status-chip"
                  className={`min-h-[40px] px-3 py-1.5 rounded-full font-home-body text-[12px] leading-[16px] font-semibold flex items-center gap-1.5 min-w-0 ${theme.toastClass}`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      toastMessage ? 'bg-[#FFB95F]' : 'bg-[#4EDEA3]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{statusChipText}</span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={onToggleMute}
                    aria-label={muted ? 'Unmute Sound' : 'Mute Sound'}
                    className={`inline-flex items-center justify-center w-10 h-10 rounded-full backdrop-blur-md active:scale-95 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${theme.headerCircleBtnClass}`}
                  >
                    {muted ? (
                      <VolumeX className="w-4 h-4 opacity-70" aria-hidden="true" />
                    ) : (
                      <Volume2 className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                  <div
                    data-testid="friendly-room-timer"
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-full bg-[#171F33]/90 border border-[#283044] font-home-mono text-[12px] font-bold text-[#EEF0FF] tabular-nums shrink-0"
                  >
                    <Timer className="w-3.5 h-3.5 text-[#FFB95F]" aria-hidden="true" />
                    <span>{formatTimer(liveElapsedSeconds)}</span>
                  </div>
                </div>
              </div>

              <PuzzleGrid
                guesses={playerState.guesses}
                activeSlots={activeSlots}
                targetWord=""
                rowEvaluations={playerState.evaluations}
                invalidRowShake={invalidRowShake}
                lastRevealedRow={lastRevealedRow}
                wonRow={wonRow}
                hintedLetters={EMPTY_HINTS}
                locked={isFinished}
                theme={theme}
                tilePalette={tilePalette}
              />
            </div>

            {/* Bottom Controls: Completion Summary OR QwertyKeyboard */}
            {isFinished ? (
              <section
                data-testid="friendly-finished-banner"
                className="w-full p-3.5 rounded-[18px] bg-[#131B2E]/95 border border-[#283044] shadow-xl flex flex-col gap-3 shrink-0"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {playerState.solved ? (
                      <CheckCircle2 className="w-5 h-5 text-[#4EDEA3] shrink-0" aria-hidden="true" />
                    ) : (
                      <XCircle className="w-5 h-5 text-[#FFB4AB] shrink-0" aria-hidden="true" />
                    )}
                    <div className="flex flex-col min-w-0">
                      <span className="font-home-headline text-[15px] font-bold text-[#EEF0FF]">
                        {playerState.solved
                          ? `Solved in ${playerState.guessCount}/${MAX_GUESSES}`
                          : 'Out of guesses'}
                      </span>
                      <span className="font-home-body text-[12px] text-[#A3ABC4] tabular-nums">
                        Time {formatTimer(playerState.timeTakenSeconds)}
                        {currentEntry?.rank ? ` · Rank #${currentEntry.rank}` : ''}
                      </span>
                    </div>
                  </div>

                  {playerState.answerWord && (
                    <div className="px-3 py-1.5 rounded-[12px] bg-[#0B1326] border border-[#4EDEA3]/40 text-center shrink-0">
                      <span className="block font-home-body text-[10px] uppercase tracking-wider text-[#A3ABC4]">
                        Word
                      </span>
                      <span
                        data-testid="friendly-revealed-word"
                        className="font-home-mono text-[15px] font-bold tracking-widest text-[#4EDEA3]"
                      >
                        {playerState.answerWord}
                      </span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid="friendly-view-leaderboard-btn"
                    onClick={() => {
                      telegramHaptics.tap();
                      setActiveTab('leaderboard');
                      void onRefreshRoom(roomState.roomCode);
                    }}
                    className="min-h-[44px] px-3 py-2 rounded-[14px] bg-[#10B981] text-[#002113] font-home-display text-[13px] font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#4EDEA3] active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <Trophy className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Leaderboard</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      telegramHaptics.tap();
                      onBack();
                    }}
                    className="min-h-[44px] px-3 py-2 rounded-[14px] bg-[#222A3D] text-[#EEF0FF] font-home-body text-[13px] font-semibold border border-[#283044] hover:bg-[#2D3449] active:scale-[0.98] transition-all cursor-pointer"
                  >
                    Back to Home
                  </button>
                </div>
              </section>
            ) : (
              <div className="shrink-0">
                <QwertyKeyboard
                  keyStates={keyboardStates}
                  canSubmit={canSubmit}
                  disabled={isSubmittingGuess}
                  lockedVisual={false}
                  theme={theme}
                  tilePalette={tilePalette}
                  onKeyPress={handleKeyInput}
                />
              </div>
            )}
          </div>
        ) : (
          /* Screen 3: Live Leaderboard */
          <div className="flex-1 min-h-0 overflow-y-auto pb-4 flex flex-col gap-3 overscroll-contain">
            {/* Top Status Summary Card */}
            <section
              data-testid="friendly-leaderboard-status-card"
              className="w-full px-4 py-3.5 rounded-[18px] bg-[#131B2E]/95 border border-[#4EDEA3]/45 shadow-lg shadow-black/30 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-home-body text-[12px] font-bold whitespace-nowrap shrink-0 border ${
                    playerState.status === 'solved'
                      ? 'bg-[#10B981]/20 border-[#4EDEA3]/40 text-[#4EDEA3]'
                      : playerState.status === 'missed'
                      ? 'bg-[#FFB4AB]/15 border-[#FFB4AB]/35 text-[#FFB4AB]'
                      : 'bg-[#10B981]/15 border-[#4EDEA3]/35 text-[#4EDEA3]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      playerState.status === 'missed' ? 'bg-[#FFB4AB]' : 'bg-[#4EDEA3]'
                    }`}
                    aria-hidden="true"
                  />
                  <span>
                    {playerState.status === 'solved'
                      ? 'Solved'
                      : playerState.status === 'missed'
                      ? 'Missed'
                      : 'Playing'}
                  </span>
                </span>

                <div className="flex flex-col min-w-0">
                  <span className="font-home-headline text-[16px] leading-[20px] font-bold text-[#EEF0FF] truncate">
                    {playerState.status === 'solved'
                      ? `Solved in ${playerState.guessCount} of ${MAX_GUESSES}`
                      : playerState.status === 'missed'
                      ? `Missed (${MAX_GUESSES} of ${MAX_GUESSES})`
                      : `Guess ${Math.min(MAX_GUESSES, playerState.guesses.length + 1)} of ${MAX_GUESSES}`}
                  </span>
                  <span className="font-home-body text-[12px] leading-[16px] text-[#A3ABC4] truncate">
                    {isFinished && playerState.answerWord
                      ? `Word: ${playerState.answerWord}`
                      : 'No hints in Match Room'}
                  </span>
                </div>
              </div>

              <span className="font-home-mono text-[16px] font-bold text-[#4EDEA3] tabular-nums shrink-0">
                {formatTimer(liveElapsedSeconds)}
              </span>
            </section>

            {/* Quick Invite Share Strip while room still accepts players */}
            {!roomState.isExpired && roomState.playerCount < roomState.maxPlayers && (
              <div className="px-3.5 py-2.5 rounded-[16px] bg-[#131B2E]/90 border border-[#283044] flex items-center justify-between gap-2">
                <span className="font-home-body text-[12px] font-medium text-[#CBD5E1] tabular-nums">
                  {roomState.playerCount} of {roomState.maxPlayers} players joined
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    aria-label="Copy invite link"
                    className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-[10px] bg-[#222A3D] text-[#EEF0FF] border border-[#283044] hover:bg-[#2D3449] font-home-body text-[12px] font-semibold cursor-pointer"
                  >
                    {copiedLink ? (
                      <Check className="w-3.5 h-3.5 text-[#4EDEA3]" aria-hidden="true" />
                    ) : (
                      <Link2 className="w-3.5 h-3.5 text-[#A3ABC4]" aria-hidden="true" />
                    )}
                    <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleShareLink}
                    aria-label="Share invite link"
                    className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-[10px] bg-[#16C784] text-[#002113] hover:bg-[#4EDEA3] font-home-body text-[12px] font-bold cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Invite</span>
                  </button>
                </div>
              </div>
            )}

            {/* Live Ranked Player Rows */}
            <div className="flex flex-col gap-2" data-testid="friendly-leaderboard-list">
              {roomState.leaderboard.map((entry, idx) => {
                const displayPosition = idx + 1;
                const isSolved = entry.status === 'solved';
                const isMissed = entry.status === 'missed';
                const isWaiting = entry.status === 'joined';
                const isPlaying = entry.status === 'playing';
                const isGold = displayPosition === 1 && isSolved;
                const isSilver = displayPosition === 2 && isSolved;
                const isBronze = displayPosition === 3 && isSolved;

                return (
                  <article
                    key={`${entry.displayName}-${idx}`}
                    data-testid="friendly-leaderboard-row"
                    className={`px-3.5 py-3 rounded-[16px] border flex items-center justify-between gap-3 transition-colors ${
                      entry.isCurrentPlayer
                        ? 'bg-[#10B981]/12 border-[#4EDEA3]/55 shadow-md shadow-[#10B981]/10'
                        : isGold
                        ? 'bg-[#131B2E]/95 border-[#FFB95F]/40'
                        : 'bg-[#131B2E]/90 border-[#283044]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {/* Rank Circle / Number */}
                      <span
                        className={`w-7 h-7 rounded-full inline-flex items-center justify-center font-home-mono text-[13px] font-bold tabular-nums shrink-0 ${
                          isGold
                            ? 'bg-[#F59E0B] text-[#1A1000]'
                            : isSilver
                            ? 'bg-[#E2E8F0] text-[#0F172A]'
                            : isBronze
                            ? 'bg-[#B45309] text-[#FFFBEB]'
                            : 'text-[#94A3B8]'
                        }`}
                      >
                        {displayPosition}
                      </span>

                      <PlayerAvatar
                        avatarId={entry.avatarId}
                        alt={`${entry.displayName} avatar`}
                        className="w-10 h-10 rounded-full object-cover shrink-0 ring-1 ring-[#334155]"
                      />

                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-home-body text-[15px] font-semibold text-[#EEF0FF] truncate">
                          {entry.displayName}
                        </span>
                        {entry.isCurrentPlayer && (
                          <span className="px-2 py-0.5 rounded-full bg-[#10B981]/20 border border-[#4EDEA3]/40 text-[#4EDEA3] font-home-body text-[11px] font-bold shrink-0">
                            You
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Right-side State / Score */}
                    <div className="shrink-0 font-home-mono text-[13px] font-semibold tabular-nums text-right">
                      {isSolved ? (
                        <span className="text-[#4EDEA3] whitespace-nowrap">
                          {entry.guessCount}/{MAX_GUESSES} · {formatTimer(entry.timeTakenSeconds)}
                        </span>
                      ) : isPlaying ? (
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              entry.isCurrentPlayer ? 'bg-[#4EDEA3]' : 'bg-[#FFB95F]'
                            }`}
                            aria-hidden="true"
                          />
                          <span
                            className={
                              entry.isCurrentPlayer ? 'text-[#4EDEA3]' : 'text-[#FFB95F]'
                            }
                          >
                            Playing · {formatTimer(entry.timeTakenSeconds)}
                          </span>
                        </span>
                      ) : isWaiting ? (
                        <span className="text-[#94A3B8] font-home-body font-medium">
                          Waiting
                        </span>
                      ) : isMissed ? (
                        <span className="inline-flex items-center gap-1 text-[#FB7185] font-home-body font-semibold whitespace-nowrap">
                          <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          Missed
                        </span>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
