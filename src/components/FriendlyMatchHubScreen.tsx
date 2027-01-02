import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Home,
  Loader2,
  Plus,
  Swords,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import {
  FriendlyHubState,
  FriendlyRoomErrorInfo,
  formatFriendlyMatchDate,
  formatFriendlyRankLabel,
  formatRoomExpiryRemaining,
} from '../game/friendlyRoom';
import { formatTimer } from '../game/lexEngine';
import { telegramHaptics } from '../services/telegram/telegramApp';

interface FriendlyMatchHubScreenProps {
  hubState: FriendlyHubState;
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
}

export function FriendlyMatchHubScreen({
  hubState,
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
}: FriendlyMatchHubScreenProps) {
  const handleCreateClick = () => {
    telegramHaptics.tap();
    if (isPreviewMode) {
      onPreviewBlocked?.();
      return;
    }
    onCreateRoom();
  };

  return (
    <div className="relative h-[var(--tg-viewport-stable-height,100dvh)] w-full bg-[#0B1326] bg-lex-grid text-[#EEF0FF] font-home-body antialiased selection:bg-[#10B981] selection:text-[#002113] flex justify-center overflow-hidden">
      <div className="relative h-full w-full max-w-[430px] mx-auto flex flex-col overflow-hidden px-4 pt-3">
        {/* Fixed Header */}
        <header className="relative z-10 grid grid-cols-3 items-center shrink-0 pb-3">
          <div className="justify-self-start">
            <button
              type="button"
              data-testid="friendly-hub-back-btn"
              onClick={() => {
                telegramHaptics.tap();
                onBack();
              }}
              aria-label="Back to Home"
              className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#171F33]/85 backdrop-blur-md text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#222A3D] active:scale-95 transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <h1 className="justify-self-center font-home-headline text-[19px] leading-[24px] font-bold text-[#EEF0FF] whitespace-nowrap">
            Friendly Match
          </h1>

          <div className="justify-self-end w-11 h-11" aria-hidden="true" />
        </header>

        {/* Scrollable Content */}
        <div className="relative z-10 flex-1 min-h-0 overflow-y-auto pb-8 flex flex-col gap-4 overscroll-contain">
          {/* Deep-Link / Room Join Error State */}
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
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-[14px] bg-[#10B981] text-[#002113] font-home-display text-[13px] font-bold border border-[#4EDEA3]/50 hover:bg-[#4EDEA3] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>New Room</span>
                </button>
              </div>
            </section>
          )}

          {/* Create Room Card */}
          <section
            aria-label="Create Friendly Match room"
            className="p-4 rounded-[20px] bg-[#171F33]/85 backdrop-blur-md border border-[#4EDEA3]/35 shadow-xl shadow-black/40 flex flex-col gap-3.5"
          >
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-[14px] bg-[#10B981]/15 border border-[#4EDEA3]/30 flex items-center justify-center shrink-0">
                <Swords className="w-5 h-5 text-[#4EDEA3]" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-1 min-w-0">
                <h2 className="font-home-headline text-[16px] leading-[22px] font-bold text-[#EEF0FF]">
                  Play with Friends
                </h2>
                <p className="font-home-body text-[13px] leading-[19px] text-[#A3ABC4]">
                  Up to 10 players solve the same random 5-letter word. No hints, 5-hour room
                  window, live standings.
                </p>
              </div>
            </div>

            <button
              type="button"
              data-testid="friendly-create-room-btn"
              disabled={isCreatingRoom || isJoiningRoom}
              onClick={handleCreateClick}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-5 py-3 rounded-[16px] bg-[#10B981] text-[#002113] font-home-display text-[15px] leading-[20px] font-bold shadow-lg shadow-[#10B981]/25 border border-[#4EDEA3]/50 hover:bg-[#4EDEA3] active:scale-[0.98] transition-all duration-150 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
            >
              {isCreatingRoom ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                  <span>Creating Room...</span>
                </>
              ) : isJoiningRoom ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                  <span>Joining Room...</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Create Room</span>
                </>
              )}
            </button>
          </section>

          {/* Active Rooms (Resume if already joined/playing) */}
          {hubState.activeRooms.length > 0 && (
            <section aria-labelledby="active-rooms-heading" className="flex flex-col gap-2">
              <div className="flex items-center justify-between px-0.5">
                <h2
                  id="active-rooms-heading"
                  className="font-home-headline text-[15px] leading-[20px] font-bold text-[#EEF0FF]"
                >
                  Active Rooms
                </h2>
                <span className="font-home-mono text-[12px] font-semibold text-[#4EDEA3] tabular-nums">
                  {hubState.activeRooms.length}
                </span>
              </div>

              <div className="flex flex-col gap-2">
                {hubState.activeRooms.map((room) => (
                  <button
                    key={room.roomCode}
                    type="button"
                    data-testid={`friendly-resume-room-${room.roomCode}`}
                    disabled={isJoiningRoom}
                    onClick={() => {
                      telegramHaptics.tap();
                      onResumeRoom(room.roomCode);
                    }}
                    className="w-full px-3.5 py-3 rounded-[16px] bg-[#131B2E]/95 border border-[#4EDEA3]/35 hover:bg-[#1E2740] active:scale-[0.99] transition-all flex items-center justify-between gap-3 cursor-pointer text-left"
                  >
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-home-mono text-[14px] font-bold text-[#FFB95F] tracking-wider">
                          {room.roomCode}
                        </span>
                        <span className="font-home-body text-[12px] font-semibold text-[#A3ABC4]">
                          {room.status === 'solved'
                            ? 'Solved'
                            : room.status === 'missed'
                            ? 'Finished'
                            : room.status === 'playing'
                            ? `${room.guessCount}/6 guesses`
                            : 'In Lobby'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-home-mono text-[11px] text-[#A3ABC4] tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3 text-[#4EDEA3]" aria-hidden="true" />
                          {room.playerCount}/{room.maxPlayers}
                        </span>
                        <span>·</span>
                        <span>{formatRoomExpiryRemaining(room.expiresAt)}</span>
                      </div>
                    </div>

                    <span className="px-3 py-1.5 rounded-[12px] bg-[#10B981]/15 border border-[#4EDEA3]/35 text-[#4EDEA3] font-home-body text-[12px] font-bold shrink-0">
                      Open
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Match History (Last 20 finished rooms) */}
          <section
            aria-labelledby="friendly-history-heading"
            className="flex flex-col gap-2.5"
          >
            <div className="flex items-center justify-between px-0.5">
              <h2
                id="friendly-history-heading"
                className="font-home-headline text-[15px] leading-[20px] font-bold text-[#EEF0FF]"
              >
                Match History
              </h2>
              <span className="font-home-mono text-[12px] font-semibold text-[#A3ABC4] tabular-nums">
                Last {Math.max(hubState.history.length, 0)} / 20
              </span>
            </div>

            {isLoading && hubState.history.length === 0 ? (
              <div className="p-5 rounded-[16px] bg-[#131B2E]/90 border border-[#283044] text-center font-home-body text-[13px] text-[#A3ABC4]">
                Loading match history...
              </div>
            ) : hubState.history.length === 0 ? (
              <div
                data-testid="friendly-history-empty"
                className="p-5 rounded-[16px] bg-[#131B2E]/90 border border-[#283044] flex flex-col items-center text-center gap-2"
              >
                <div className="w-11 h-11 rounded-full bg-[#222A3D] border border-[#283044] flex items-center justify-center text-[#FFB95F]">
                  <Trophy className="w-5 h-5" aria-hidden="true" />
                </div>
                <p className="font-home-headline text-[14px] leading-[20px] font-bold text-[#EEF0FF]">
                  No Friendly Matches yet
                </p>
                <p className="font-home-body text-[12px] leading-[18px] text-[#A3ABC4] max-w-[260px]">
                  Your last 20 finished room matches will appear here with rank, guesses, time, and
                  word.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2" data-testid="friendly-history-list">
                {hubState.history.map((item) => (
                  <article
                    key={item.id}
                    data-testid="friendly-history-row"
                    className="px-3.5 py-3 rounded-[16px] bg-[#131B2E]/90 border border-[#283044] flex items-center justify-between gap-3"
                  >
                    <div className="flex flex-col gap-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-home-mono text-[14px] font-bold tracking-wider text-[#EEF0FF]">
                          {item.word}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 font-home-body text-[11px] font-semibold ${
                            item.solved ? 'text-[#4EDEA3]' : 'text-[#FFB4AB]'
                          }`}
                        >
                          {item.solved ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          )}
                          <span>{item.solved ? 'Solved' : 'Missed'}</span>
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 font-home-body text-[12px] text-[#A3ABC4] tabular-nums">
                        <span>{formatFriendlyMatchDate(item.playedAt)}</span>
                        <span>·</span>
                        <span className="font-home-mono">
                          {item.solved ? `${item.guessCount}/6` : 'X/6'}
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 font-home-mono">
                          <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                          {formatTimer(item.timeTakenSeconds)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-0.5 shrink-0">
                      <span
                        className={`font-home-mono text-[13px] font-bold tabular-nums ${
                          item.finalRank === 1
                            ? 'text-[#FFB95F]'
                            : item.solved
                            ? 'text-[#4EDEA3]'
                            : 'text-[#A3ABC4]'
                        }`}
                      >
                        {formatFriendlyRankLabel(item.finalRank, item.totalPlayers)}
                      </span>
                      <span className="font-home-mono text-[11px] text-[#A3ABC4]">
                        {item.roomCode}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
