import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Home,
  Loader2,
  Plus,
  Settings,
  Store,
  Trophy,
  Users,
} from 'lucide-react';
import {
  FriendlyHubState,
  FriendlyRoomErrorInfo,
  filterActiveValidRooms,
  formatFriendlyMatchDate,
  formatRoomCountdownPaddedHms,
  resolveFriendlyMatchOutcome,
} from '../game/friendlyRoom';
import { telegramHaptics } from '../services/telegram/telegramApp';
import { CoinIcon } from './CoinIcon';

interface FriendlyMatchHubScreenProps {
  hubState: FriendlyHubState;
  coins: number;
  isLoading: boolean;
  isCreatingRoom: boolean;
  isJoiningRoom: boolean;
  joinError: FriendlyRoomErrorInfo | null;
  isPreviewMode?: boolean;
  onPreviewBlocked?: () => void;
  onCreateRoom: () => void;
  onResumeRoom: (roomCode: string) => void;
  onDismissError: () => void;
  onBack: () => void;
  onOpenLeaderboard: () => void;
  onOpenStore: () => void;
  onOpenSettings: () => void;
}

export function FriendlyMatchHubScreen({
  hubState,
  coins,
  isLoading,
  isCreatingRoom,
  isJoiningRoom,
  joinError,
  isPreviewMode = false,
  onPreviewBlocked,
  onCreateRoom,
  onResumeRoom,
  onDismissError,
  onBack,
  onOpenLeaderboard,
  onOpenStore,
  onOpenSettings,
}: FriendlyMatchHubScreenProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const activeValidRooms = useMemo(
    () => filterActiveValidRooms(hubState.activeRooms, nowMs),
    [hubState.activeRooms, nowMs]
  );

  const recentMatches = useMemo(
    () => hubState.history.slice(0, 20),
    [hubState.history]
  );

  const handleCreateClick = () => {
    telegramHaptics.tap();
    if (isPreviewMode) {
      onPreviewBlocked?.();
      return;
    }
    onCreateRoom();
  };

  return (
    <div
      data-testid="friendly-matches-screen"
      className="relative h-[var(--tg-viewport-stable-height,100dvh)] w-full bg-[#0B1326] bg-lex-grid text-[#EEF0FF] font-home-body antialiased selection:bg-[#10B981] selection:text-[#002113] flex justify-center overflow-hidden"
    >
      <div className="relative h-full w-full max-w-[430px] mx-auto flex flex-col overflow-hidden px-4 pt-3 pb-3">
        {/* Top Bar: Back Arrow, Title, Coin Balance */}
        <header className="relative z-10 flex items-center justify-between gap-3 shrink-0 pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              data-testid="friendly-hub-back-btn"
              onClick={() => {
                telegramHaptics.tap();
                onBack();
              }}
              aria-label="Back to Home"
              className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#171F33]/85 backdrop-blur-md text-[#EEF0FF] border border-[#283044] hover:bg-[#222A3D] active:scale-95 transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            </button>

            <h1 className="font-home-headline text-[21px] leading-[26px] font-bold text-[#EEF0FF] truncate">
              Friendly Matches
            </h1>
          </div>

          <div
            data-testid="friendly-hub-coins"
            aria-label={`Coin balance: ${coins}`}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#171F33]/90 border border-[#283044] shadow-sm shrink-0"
          >
            <CoinIcon className="w-4 h-4 shrink-0" />
            <span className="font-home-mono text-[14px] leading-[18px] font-bold text-[#EEF0FF] tabular-nums">
              {coins.toLocaleString()}
            </span>
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="relative z-10 flex-1 min-h-0 overflow-y-auto pb-4 flex flex-col gap-5 overscroll-contain">
          {/* Room Error Banner (if any) */}
          {joinError && (
            <section
              role="alert"
              data-testid="friendly-room-error-card"
              className="p-4 rounded-[20px] bg-[#171F33]/95 border border-[#FFB4AB]/45 shadow-xl shadow-black/40 flex flex-col gap-3"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-[12px] bg-[#FFB4AB]/15 border border-[#FFB4AB]/35 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5 text-[#FFB4AB]" aria-hidden="true" />
                </div>
                <div className="flex flex-col gap-1 min-w-0 flex-1">
                  <h2 className="font-home-headline text-[16px] leading-[22px] font-bold text-[#EEF0FF]">
                    {joinError.title}
                  </h2>
                  <p className="font-home-body text-[13px] leading-[18px] text-[#A3ABC4]">
                    {joinError.message}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="friendly-error-home-btn"
                  onClick={() => {
                    telegramHaptics.tap();
                    onDismissError();
                    onBack();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-[14px] bg-[#222A3D] text-[#EEF0FF] font-home-body text-[13px] font-semibold border border-[#283044] hover:bg-[#2D3449] active:scale-[0.98] transition-all cursor-pointer"
                >
                  <Home className="w-4 h-4 text-[#A3ABC4]" aria-hidden="true" />
                  <span>Return Home</span>
                </button>

                <button
                  type="button"
                  data-testid="friendly-error-new-room-btn"
                  disabled={isCreatingRoom}
                  onClick={() => {
                    onDismissError();
                    handleCreateClick();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-[14px] bg-[#16C784] text-[#002113] font-home-display text-[13px] font-bold hover:bg-[#4EDEA3] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Create Room</span>
                </button>
              </div>
            </section>
          )}

          {/* Primary Action: Full-width Green Create Room Button */}
          <button
            type="button"
            data-testid="friendly-create-room-btn"
            disabled={isCreatingRoom || isJoiningRoom}
            onClick={handleCreateClick}
            className="w-full shrink-0 inline-flex items-center justify-center gap-2 min-h-[54px] px-5 py-3.5 rounded-[16px] bg-[#16C784] text-[#002113] font-home-display text-[17px] leading-[22px] font-bold shadow-lg shadow-[#10B981]/25 hover:bg-[#4EDEA3] active:scale-[0.98] transition-all duration-150 cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
          >
            {isCreatingRoom ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
                <span>Creating Room...</span>
              </>
            ) : (
              <>
                <Plus className="w-5 h-5 stroke-[2.5] shrink-0" aria-hidden="true" />
                <span>Create Room</span>
              </>
            )}
          </button>

          {/* Section 1: Your Active Rooms */}
          <section aria-labelledby="active-rooms-heading" className="flex flex-col gap-3">
            <h2
              id="active-rooms-heading"
              className="font-home-headline text-[18px] leading-[22px] font-bold text-[#EEF0FF] px-0.5"
            >
              Your Active Rooms
            </h2>

            {isLoading && activeValidRooms.length === 0 ? (
              <div className="p-5 rounded-[18px] bg-[#131B2E]/90 border border-[#283044] text-center font-home-body text-[13px] text-[#A3ABC4]">
                Loading active rooms...
              </div>
            ) : activeValidRooms.length === 0 ? (
              <div
                data-testid="friendly-active-rooms-empty"
                className="px-5 py-6 rounded-[18px] bg-[#131B2E]/90 border border-[#283044] text-center"
              >
                <p className="font-home-body text-[14px] leading-[20px] text-[#A3ABC4]">
                  No active rooms. Create one and invite your friends.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3" data-testid="friendly-active-rooms-list">
                {activeValidRooms.map((room) => {
                  const isWaiting = room.status === 'joined';
                  const countdown = formatRoomCountdownPaddedHms(room.expiresAt, nowMs);

                  return (
                    <article
                      key={room.roomCode}
                      data-testid={`friendly-active-room-${room.roomCode}`}
                      className="rounded-[20px] bg-[#131B2E]/95 border border-[#283044] p-4 flex items-center justify-between gap-3 shadow-md shadow-black/25"
                    >
                      <div className="flex flex-col gap-2 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-home-headline text-[17px] leading-[22px] font-bold text-[#EEF0FF] whitespace-nowrap">
                            Room #{room.roomCode}
                          </span>
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-home-body text-[12px] leading-[16px] font-semibold border whitespace-nowrap ${
                              isWaiting
                                ? 'bg-[#B45309]/20 border-[#FFB95F]/40 text-[#FFB95F]'
                                : 'bg-[#10B981]/18 border-[#4EDEA3]/40 text-[#4EDEA3]'
                            }`}
                          >
                            {isWaiting ? 'Waiting' : 'In Progress'}
                          </span>
                        </div>

                        <div className="inline-flex items-center gap-1.5 font-home-mono text-[13px] leading-[18px] text-[#CBD5E1] tabular-nums">
                          <Users className="w-3.5 h-3.5 text-[#4EDEA3] shrink-0" aria-hidden="true" />
                          <span>
                            {room.playerCount}/{room.maxPlayers} players
                          </span>
                        </div>

                        <span
                          data-testid={`friendly-room-countdown-${room.roomCode}`}
                          className="font-home-mono text-[13px] leading-[18px] font-semibold text-[#FFB95F] tabular-nums"
                        >
                          Ends in {countdown}
                        </span>
                      </div>

                      <button
                        type="button"
                        data-testid={`friendly-resume-room-${room.roomCode}`}
                        disabled={isJoiningRoom}
                        onClick={() => {
                          telegramHaptics.tap();
                          onResumeRoom(room.roomCode);
                        }}
                        className={`min-h-[46px] px-5 rounded-[14px] font-home-display text-[15px] font-bold transition-all active:scale-[0.96] cursor-pointer disabled:opacity-60 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${
                          isWaiting
                            ? 'bg-[#10B981]/10 border border-[#4EDEA3]/45 text-[#4EDEA3] hover:bg-[#10B981]/20'
                            : 'bg-[#16C784] text-[#002113] hover:bg-[#4EDEA3] shadow-md shadow-[#10B981]/20'
                        }`}
                      >
                        Enter
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section 2: Previous Matches */}
          <section
            aria-labelledby="friendly-history-heading"
            className="flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h2
                id="friendly-history-heading"
                className="font-home-headline text-[18px] leading-[22px] font-bold text-[#EEF0FF]"
              >
                Previous Matches
              </h2>
              <span className="font-home-mono text-[12px] leading-[16px] font-medium text-[#A3ABC4] whitespace-nowrap">
                Last 20 matches
              </span>
            </div>

            {isLoading && recentMatches.length === 0 ? (
              <div className="p-5 rounded-[16px] bg-[#131B2E]/90 border border-[#283044] text-center font-home-body text-[13px] text-[#A3ABC4]">
                Loading matches...
              </div>
            ) : recentMatches.length === 0 ? (
              <div
                data-testid="friendly-history-empty"
                className="px-5 py-6 rounded-[18px] bg-[#131B2E]/90 border border-[#283044] text-center"
              >
                <p className="font-home-body text-[14px] leading-[20px] text-[#A3ABC4]">
                  No matches played yet.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5" data-testid="friendly-history-list">
                {recentMatches.map((item) => {
                  const outcome = resolveFriendlyMatchOutcome(item);

                  const badgeClasses =
                    outcome === 'won'
                      ? 'bg-[#10B981]/15 border-[#4EDEA3]/45 text-[#4EDEA3]'
                      : outcome === 'draw'
                      ? 'bg-[#334155]/45 border-[#64748B]/50 text-[#CBD5E1]'
                      : 'bg-[#7F1D1D]/45 border-[#FB7185]/45 text-[#FCA5A5]';

                  const badgeLabel =
                    outcome === 'won' ? 'Won' : outcome === 'draw' ? 'Draw' : 'Lost';

                  return (
                    <article
                      key={item.id}
                      data-testid="friendly-history-row"
                      className="px-3.5 py-3 rounded-[16px] bg-[#131B2E]/90 border border-[#283044] flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`inline-flex items-center justify-center min-w-[54px] px-2.5 py-1 rounded-full border font-home-body text-[12px] leading-[16px] font-bold shrink-0 ${badgeClasses}`}
                        >
                          {badgeLabel}
                        </span>
                        <span className="font-home-headline text-[15px] leading-[20px] font-semibold text-[#EEF0FF] truncate">
                          Room #{item.roomCode}
                        </span>
                      </div>

                      <span className="shrink-0 font-home-mono text-[13px] leading-[18px] text-[#A3ABC4] tabular-nums whitespace-nowrap">
                        {formatFriendlyMatchDate(item.playedAt)}
                      </span>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Bottom Shell: Navigation (Matches Home Screen exactly) */}
        <footer className="relative z-10 pt-2 shrink-0">
          <nav aria-label="Primary navigation">
            <div
              role="tablist"
              aria-label="Bottom navigation"
              className="grid grid-cols-4 gap-1 p-1.5 rounded-[20px] bg-[#131B2E]/95 backdrop-blur-md border border-[#283044] shadow-lg shadow-black/40"
            >
              <button
                type="button"
                role="tab"
                data-testid="nav-home-tab"
                aria-selected="false"
                onClick={() => {
                  telegramHaptics.tap();
                  onBack();
                }}
                className="flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-[12px] bg-[#10B981]/15 text-[#4EDEA3] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <Home className="w-5 h-5" aria-hidden="true" />
                <span className="font-home-body text-[12px] leading-[16px] font-semibold">
                  Home
                </span>
              </button>

              <button
                type="button"
                role="tab"
                data-testid="nav-leaderboard-tab"
                aria-selected="false"
                onClick={() => {
                  telegramHaptics.tap();
                  onOpenLeaderboard();
                }}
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
                data-testid="nav-store-tab"
                aria-selected="false"
                onClick={() => {
                  telegramHaptics.tap();
                  onOpenStore();
                }}
                className="flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-[12px] text-[#A3ABC4] hover:text-[#EEF0FF] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <Store className="w-5 h-5" aria-hidden="true" />
                <span className="font-home-body text-[12px] leading-[16px] font-semibold">
                  Store
                </span>
              </button>

              <button
                type="button"
                role="tab"
                data-testid="nav-settings-tab"
                aria-selected="false"
                onClick={() => {
                  telegramHaptics.tap();
                  onOpenSettings();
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
    </div>
  );
}
