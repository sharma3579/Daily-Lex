import React, { useEffect, useState } from 'react';
import {
  Clock,
  Crown,
  Home,
  Info,
  Lightbulb,
  Play,
  Settings,
  Store,
  Trophy,
  X,
} from 'lucide-react';
import { formatTimer } from '../game/lexEngine';
import { RankedLeaderboardEntry } from '../services/leaderboard/leaderboardService';
import { PlayerAvatar } from './PlayerAvatar';
import { RankBadge } from './RankBadge';

interface LeaderboardScreenProps {
  puzzleNumber: number | null;
  countdownText: string;
  entries: readonly RankedLeaderboardEntry[];
  currentUserEntry?: RankedLeaderboardEntry | null;
  playerLevel?: number;
  hasCompletedDaily: boolean;
  onPlayDaily: () => void;
  onNavigateHome: () => void;
  onNavigateStore: () => void;
  onOpenSettings: () => void;
}

export function LeaderboardScreen({
  puzzleNumber,
  countdownText,
  entries,
  currentUserEntry,
  playerLevel = 1,
  hasCompletedDaily,
  onPlayDaily,
  onNavigateHome,
  onNavigateStore,
  onOpenSettings,
}: LeaderboardScreenProps) {
  const [showInfoModal, setShowInfoModal] = useState(false);

  // Partition entries into solved and failed
  const solvedPlayers = entries.filter((e) => e.won);
  const failedPlayers = entries.filter((e) => !e.won);

  // Podium positions: 1st (index 0), 2nd (index 1), 3rd (index 2)
  const firstPlace = solvedPlayers[0] ?? null;
  const secondPlace = solvedPlayers[1] ?? null;
  const thirdPlace = solvedPlayers[2] ?? null;

  // Remaining ranked players: rank 4+
  const listPlayers = solvedPlayers.slice(3);

  const formatUsername = (name: string) => {
    const trimmed = name?.trim();
    return trimmed || 'Player';
  };

  return (
    <div className="relative min-h-[var(--tg-viewport-stable-height,100dvh)] w-full bg-[#0B1326] bg-lex-grid text-[#EEF0FF] font-home-body antialiased selection:bg-[#10B981] selection:text-[#002113] flex justify-center overflow-x-hidden">
      <div className="relative min-h-[var(--tg-viewport-stable-height,100dvh)] w-full max-w-[430px] mx-auto flex flex-col justify-between overflow-hidden px-4 pt-3 pb-3">
        {/* Upper Area: Header + Scrollable Content */}
        <div className="relative z-10 flex flex-col gap-3.5 flex-1 min-h-0">
          {/* Top Bar (No Back Arrow, Main Tab Screen) */}
          <header className="flex items-start justify-between gap-2 shrink-0">
            <div className="flex flex-col gap-0.5 min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="font-home-headline text-[20px] leading-[26px] font-bold text-[#EEF0FF]">
                  Leaderboard
                </h1>
                <button
                  type="button"
                  onClick={() => setShowInfoModal(true)}
                  aria-label="How ranking works"
                  className="inline-flex items-center justify-center w-9 h-9 -my-1 rounded-full text-[#A3ABC4] hover:text-[#4EDEA3] active:scale-95 transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
                >
                  <Info className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
              <p className="font-home-body text-[12px] text-[#A3ABC4]">
                {puzzleNumber !== null
                  ? `Today's Daily Challenge · Puzzle #${puzzleNumber}`
                  : "Today's Daily Challenge"}
              </p>
            </div>

            {/* Reset Countdown Chip */}
            <span className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1 rounded-full bg-[#171F33]/85 backdrop-blur-md border border-[#283044] shrink-0">
              <Clock className="w-3.5 h-3.5 text-[#4EDEA3]" aria-hidden="true" />
              <span className="font-home-body text-[12px] font-semibold text-[#A3ABC4]">
                Resets in
              </span>
              <span className="font-home-mono text-[12px] font-bold text-[#EEF0FF] tabular-nums">
                {countdownText}
              </span>
            </span>
          </header>

          {/* Scrollable Center Content */}
          <div className="flex-1 overflow-y-auto no-scrollbar flex flex-col gap-3 pb-3">
            {entries.length === 0 ? (
              /* Empty State (0 scores recorded today) */
              <section
                aria-label="Empty leaderboard"
                className="my-auto py-12 px-4 rounded-xl bg-[#171F33]/80 backdrop-blur-md border border-[#283044] flex flex-col items-center text-center gap-3.5"
              >
                <div className="w-14 h-14 rounded-full bg-[#222A3D] border border-[#283044] flex items-center justify-center text-[#4EDEA3]">
                  <Trophy className="w-7 h-7" aria-hidden="true" />
                </div>
                <div className="flex flex-col gap-1 max-w-xs">
                  <h2 className="font-home-headline text-[16px] font-bold text-[#EEF0FF]">
                    No scores yet today
                  </h2>
                  <p className="font-home-body text-[13px] text-[#A3ABC4]">
                    Be the first to finish today&apos;s Daily Challenge and claim rank #1!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onPlayDaily}
                  className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#002113] font-home-headline text-[14px] font-bold shadow-lg shadow-[#10B981]/25 border border-[#4EDEA3]/50 cursor-pointer active:scale-95 transition-transform"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>Play Daily Challenge</span>
                </button>
              </section>
            ) : (
              <main className="flex flex-col gap-3">
                {/* Top 3 Podium (Only rendered if at least 1 player has solved) */}
                {solvedPlayers.length > 0 && (
                  <section
                    aria-label="Top 3 players"
                    className="grid grid-cols-3 items-end gap-2 pt-2"
                  >
                    {/* 2nd Place (Silver - Left) */}
                    {secondPlace ? (
                      <article className="p-2.5 rounded-xl bg-[#171F33]/80 backdrop-blur-md border border-[#283044] flex flex-col items-center text-center gap-1.5 shadow-md shadow-black/20">
                        <span className="px-2 py-0.5 rounded-full bg-[#2D3449] font-home-mono text-[12px] font-bold text-[#EEF0FF] tabular-nums">
                          #2
                        </span>
                        <div className="w-11 h-11 rounded-full overflow-hidden border-2 border-[#A3ABC4] shrink-0">
                          <PlayerAvatar
                            avatarId={secondPlace.avatarId}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex items-center justify-center gap-1 w-full min-w-0">
                          {secondPlace.isCurrentPlayer && (
                            <RankBadge level={playerLevel} size="small" />
                          )}
                          <span className="font-home-body text-[12px] font-semibold text-[#EEF0FF] truncate">
                            {formatUsername(secondPlace.username)}
                          </span>
                        </div>
                        <span className="font-home-mono text-[16px] font-bold text-[#EEF0FF] tabular-nums">
                          {formatTimer(secondPlace.elapsedSeconds)}
                        </span>
                        <div className="flex items-center justify-center gap-1">
                          <span className="px-1.5 py-0.5 rounded bg-[#222A3D] font-home-mono text-[11px] font-bold text-[#A3ABC4] tabular-nums">
                            {secondPlace.guessesUsed}/6
                          </span>
                          {secondPlace.hintsUsed > 0 && (
                            <Lightbulb
                              className="w-3.5 h-3.5 text-[#FFB95F] fill-[#FFB95F] shrink-0"
                              aria-label="Used hint"
                            />
                          )}
                        </div>
                      </article>
                    ) : (
                      <div className="p-2.5 rounded-xl bg-[#171F33]/40 border border-[#283044]/40 flex flex-col items-center justify-center min-h-[140px] text-center opacity-40">
                        <span className="font-home-mono text-[12px] text-[#A3ABC4]">#2</span>
                        <span className="font-home-body text-[11px] text-[#A3ABC4] mt-1">Open</span>
                      </div>
                    )}

                    {/* 1st Place (Gold Crown + Glow, Center Raised) */}
                    {firstPlace && (
                      <article className="relative p-3 pb-3.5 rounded-xl bg-[#171F33]/95 backdrop-blur-md border border-[#FFB95F]/70 shadow-lg shadow-[#F59E0B]/20 flex flex-col items-center text-center gap-1.5">
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute -inset-1 rounded-xl bg-[#F59E0B]/15 blur-md"
                        />
                        {/* Gold Crown SVG with glow animation */}
                        <Crown
                          className="relative w-6 h-6 text-[#FFB95F] fill-[#FFB95F] animate-crown-glow"
                          aria-hidden="true"
                        />
                        <div className="relative w-14 h-14 rounded-full overflow-hidden border-2 border-[#FFB95F] shadow-md shadow-[#F59E0B]/30 shrink-0">
                          <PlayerAvatar
                            avatarId={firstPlace.avatarId}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="relative flex items-center justify-center gap-1 w-full min-w-0">
                          {firstPlace.isCurrentPlayer && (
                            <RankBadge level={playerLevel} size="small" />
                          )}
                          <span className="font-home-headline text-[13px] font-bold text-[#EEF0FF] truncate">
                            {formatUsername(firstPlace.username)}
                          </span>
                        </div>
                        <span className="relative font-home-mono text-[20px] leading-[24px] font-bold text-[#FFB95F] tabular-nums">
                          {formatTimer(firstPlace.elapsedSeconds)}
                        </span>
                        <div className="relative flex items-center justify-center gap-1">
                          <span className="px-1.5 py-0.5 rounded bg-[#222A3D] font-home-mono text-[11px] font-bold text-[#4EDEA3] tabular-nums">
                            {firstPlace.guessesUsed}/6
                          </span>
                          {firstPlace.hintsUsed > 0 && (
                            <Lightbulb
                              className="w-3.5 h-3.5 text-[#FFB95F] fill-[#FFB95F] shrink-0"
                              aria-label="Used hint"
                            />
                          )}
                        </div>
                      </article>
                    )}

                    {/* 3rd Place (Bronze - Right) */}
                    {thirdPlace ? (
                      <article className="p-2.5 rounded-xl bg-[#171F33]/80 backdrop-blur-md border border-[#283044] flex flex-col items-center text-center gap-1.5 shadow-md shadow-black/20">
                        <span className="px-2 py-0.5 rounded-full bg-[#2D3449] font-home-mono text-[12px] font-bold text-[#FFB95F] tabular-nums">
                          #3
                        </span>
                        <div className="w-11 h-11 rounded-full overflow-hidden border-2 border-[#FFB95F]/60 shrink-0">
                          <PlayerAvatar
                            avatarId={thirdPlace.avatarId}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex items-center justify-center gap-1 w-full min-w-0">
                          {thirdPlace.isCurrentPlayer && (
                            <RankBadge level={playerLevel} size="small" />
                          )}
                          <span className="font-home-body text-[12px] font-semibold text-[#EEF0FF] truncate">
                            {formatUsername(thirdPlace.username)}
                          </span>
                        </div>
                        <span className="font-home-mono text-[16px] font-bold text-[#EEF0FF] tabular-nums">
                          {formatTimer(thirdPlace.elapsedSeconds)}
                        </span>
                        <div className="flex items-center justify-center gap-1">
                          <span className="px-1.5 py-0.5 rounded bg-[#222A3D] font-home-mono text-[11px] font-bold text-[#A3ABC4] tabular-nums">
                            {thirdPlace.guessesUsed}/6
                          </span>
                          {thirdPlace.hintsUsed > 0 && (
                            <Lightbulb
                              className="w-3.5 h-3.5 text-[#FFB95F] fill-[#FFB95F] shrink-0"
                              aria-label="Used hint"
                            />
                          )}
                        </div>
                      </article>
                    ) : (
                      <div className="p-2.5 rounded-xl bg-[#171F33]/40 border border-[#283044]/40 flex flex-col items-center justify-center min-h-[140px] text-center opacity-40">
                        <span className="font-home-mono text-[12px] text-[#A3ABC4]">#3</span>
                        <span className="font-home-body text-[11px] text-[#A3ABC4] mt-1">Open</span>
                      </div>
                    )}
                  </section>
                )}

                {/* Ranked List (Rank 4 and below) */}
                {listPlayers.length > 0 && (
                  <section aria-label="Ranked players list" className="flex flex-col gap-1.5">
                    {listPlayers.map((player) => (
                      <article
                        key={player.id}
                        className="animate-row-in px-3 py-2.5 rounded-xl bg-[#171F33]/85 backdrop-blur-md border border-[#283044] flex items-center justify-between gap-2 shadow-sm"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-6 font-home-mono text-[14px] font-bold text-[#A3ABC4] tabular-nums">
                            {player.rank}
                          </span>
                          <div className="w-8 h-8 rounded-full overflow-hidden border border-[#283044] shrink-0">
                            <PlayerAvatar
                              avatarId={player.avatarId}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          {player.isCurrentPlayer && (
                            <RankBadge level={playerLevel} size="small" />
                          )}
                          <span className="font-home-body text-[14px] font-semibold text-[#EEF0FF] truncate">
                            {formatUsername(player.username)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <div className="flex items-center gap-1">
                            {player.hintsUsed > 0 && (
                              <Lightbulb
                                className="w-3.5 h-3.5 text-[#FFB95F] fill-[#FFB95F] shrink-0"
                                aria-label="Used hint"
                              />
                            )}
                            <span className="font-home-mono text-[12px] font-semibold text-[#A3ABC4] tabular-nums">
                              {player.guessesUsed}/6
                            </span>
                          </div>
                          <span className="font-home-mono text-[14px] font-bold text-[#EEF0FF] tabular-nums">
                            {formatTimer(player.elapsedSeconds)}
                          </span>
                        </div>
                      </article>
                    ))}
                  </section>
                )}

                {/* Failed / Not Solved Section (Muted, em-dash rank, no time) */}
                {failedPlayers.length > 0 && (
                  <section
                    aria-label="Unsolved players list"
                    className="flex flex-col gap-1.5 pt-1 border-t border-[#283044]/60"
                  >
                    {failedPlayers.map((player) => (
                      <article
                        key={player.id}
                        className="animate-row-in px-3 py-2.5 rounded-xl bg-[#131B2E]/70 border border-[#283044]/60 flex items-center justify-between gap-2 opacity-75 shadow-sm"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-6 font-home-mono text-[14px] text-[#A3ABC4] tabular-nums">
                            —
                          </span>
                          <div className="w-8 h-8 rounded-full overflow-hidden border border-[#283044] shrink-0">
                            <PlayerAvatar
                              avatarId={player.avatarId}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          {player.isCurrentPlayer && (
                            <RankBadge level={playerLevel} size="small" />
                          )}
                          <span className="font-home-body text-[14px] text-[#A3ABC4] truncate">
                            {formatUsername(player.username)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-home-mono text-[12px] font-semibold text-[#FFB4AB] tabular-nums">
                            X/6
                          </span>
                          <span className="font-home-body text-[12px] font-medium text-[#A3ABC4]">
                            Not solved
                          </span>
                        </div>
                      </article>
                    ))}
                  </section>
                )}
              </main>
            )}
          </div>
        </div>

        {/* Bottom Area: Sticky "You" Row + Shared 4-Tab Navigation */}
        <footer className="relative z-10 flex flex-col gap-2 shrink-0 pt-1">
          {/* Sticky Player Card */}
          {hasCompletedDaily && currentUserEntry ? (
            /* Completed Today: Shows computed rank or dash */
            <div className="relative">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-0.5 rounded-xl bg-[#10B981]/25 blur-md"
              />
              <article className="relative px-3.5 py-2.5 rounded-xl bg-[#222A3D]/95 backdrop-blur-md border border-[#4EDEA3]/70 flex items-center justify-between gap-2 shadow-lg shadow-black/40">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-home-mono text-[14px] font-bold text-[#4EDEA3] tabular-nums">
                    {currentUserEntry.rank ? `#${currentUserEntry.rank}` : '—'}
                  </span>
                  <div className="w-8 h-8 rounded-full overflow-hidden border-2 border-[#4EDEA3] shrink-0">
                    <PlayerAvatar
                      avatarId={currentUserEntry.avatarId}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <RankBadge level={playerLevel} size="small" />
                  <span className="font-home-headline text-[15px] font-bold text-[#EEF0FF]">
                    You
                  </span>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <div className="flex items-center gap-1">
                    {currentUserEntry.hintsUsed > 0 && (
                      <Lightbulb
                        className="w-3.5 h-3.5 text-[#FFB95F] fill-[#FFB95F] shrink-0"
                        aria-label="Used hint"
                      />
                    )}
                    <span className="font-home-mono text-[12px] font-semibold text-[#A3ABC4] tabular-nums">
                      {currentUserEntry.won ? `${currentUserEntry.guessesUsed}/6` : 'X/6'}
                    </span>
                  </div>
                  {currentUserEntry.won ? (
                    <span className="font-home-mono text-[16px] font-bold text-[#4EDEA3] tabular-nums">
                      {formatTimer(currentUserEntry.elapsedSeconds)}
                    </span>
                  ) : (
                    <span className="font-home-body text-[12px] font-medium text-[#A3ABC4]">
                      Not solved
                    </span>
                  )}
                </div>
              </article>
            </div>
          ) : (
            /* Unranked: Call to play today's challenge */
            <div className="px-3.5 py-2.5 rounded-xl bg-[#222A3D]/95 backdrop-blur-md border border-[#4EDEA3]/50 flex items-center justify-between gap-2 shadow-md">
              <span className="font-home-body text-[13px] font-semibold text-[#EEF0FF] truncate">
                Play today&apos;s challenge to get ranked
              </span>
              <button
                type="button"
                onClick={onPlayDaily}
                className="shrink-0 min-h-[40px] px-3 py-1.5 rounded-lg bg-[#10B981] hover:bg-[#059669] text-[#002113] font-home-headline text-[13px] font-bold active:scale-95 transition-transform cursor-pointer"
              >
                Play Daily
              </button>
            </div>
          )}

          {/* Unified 4-Tab Bottom Navigation: Home, Leaderboard (active), Store, Settings */}
          <nav aria-label="Primary navigation">
            <div
              role="tablist"
              aria-label="Bottom navigation"
              className="grid grid-cols-4 gap-1 p-1.5 rounded-xl bg-[#131B2E]/95 backdrop-blur-md border border-[#283044] shadow-lg shadow-black/40"
            >
              <button
                type="button"
                role="tab"
                aria-selected="false"
                onClick={onNavigateHome}
                className="flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-lg text-[#A3ABC4] hover:text-[#EEF0FF] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <Home className="w-5 h-5" aria-hidden="true" />
                <span className="font-home-body text-[11px] leading-[14px] font-semibold">
                  Home
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected="true"
                className="flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-lg bg-[#10B981]/15 text-[#4EDEA3] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <Trophy className="w-5 h-5 fill-current" aria-hidden="true" />
                <span className="font-home-body text-[11px] leading-[14px] font-bold">
                  Leaderboard
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected="false"
                onClick={onNavigateStore}
                className="flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-lg text-[#A3ABC4] hover:text-[#EEF0FF] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <Store className="w-5 h-5" aria-hidden="true" />
                <span className="font-home-body text-[11px] leading-[14px] font-semibold">
                  Store
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected="false"
                onClick={onOpenSettings}
                className="flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-lg text-[#A3ABC4] hover:text-[#EEF0FF] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <Settings className="w-5 h-5" aria-hidden="true" />
                <span className="font-home-body text-[11px] leading-[14px] font-semibold">
                  Settings
                </span>
              </button>
            </div>
          </nav>
        </footer>

        {/* "How ranking works" Info Sheet Modal */}
        {showInfoModal && (
          <LeaderboardInfoModal onClose={() => setShowInfoModal(false)} />
        )}
      </div>
    </div>
  );
}

function LeaderboardInfoModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="info-sheet-title"
      data-testid="leaderboard-info-modal"
      onClick={onClose}
      className="fixed inset-0 z-[56] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-4 animate-card-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[390px] p-5 rounded-2xl bg-[#171F33] border border-[#283044] shadow-2xl flex flex-col gap-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <h2
            id="info-sheet-title"
            className="font-home-headline text-[18px] font-bold text-[#EEF0FF]"
          >
            How ranking works
          </h2>
          <button
            type="button"
            data-testid="leaderboard-info-close-btn"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#222A3D] text-[#A3ABC4] hover:text-[#EEF0FF] cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        <ol className="flex flex-col gap-2.5 font-home-body text-[13px] text-[#A3ABC4] list-decimal list-inside">
          <li className="leading-[18px]">
            <strong className="text-[#EEF0FF]">Solved beats not solved:</strong> Players who solved
            the puzzle always rank above unsolved players.
          </li>
          <li className="leading-[18px]">
            <strong className="text-[#EEF0FF]">Shorter solve time:</strong> Players who solved
            faster rank higher.
          </li>
          <li className="leading-[18px]">
            <strong className="text-[#EEF0FF]">Fewer hints used:</strong> If time is equal, using
            0 hints beats using 1 hint.
          </li>
          <li className="leading-[18px]">
            <strong className="text-[#EEF0FF]">Fewer guesses:</strong> If still equal, fewer guesses
            used ranks higher.
          </li>
          <li className="leading-[18px]">
            <strong className="text-[#EEF0FF]">Finished earlier:</strong> If all else is equal, the
            player who completed earlier ranks higher.
          </li>
        </ol>
      </div>
    </div>
  );
}
