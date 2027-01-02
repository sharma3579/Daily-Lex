import React, { useEffect, useState } from 'react';
import { Clock, Loader2, Play, Swords } from 'lucide-react';
import {
  FriendlyRoomPreview,
  formatRoomCountdownHms,
  formatShortPlayerName,
} from '../game/friendlyRoom';
import { telegramHaptics } from '../services/telegram/telegramApp';
import { PlayerAvatar } from './PlayerAvatar';

interface MatchRoomJoinScreenProps {
  preview: FriendlyRoomPreview;
  isJoining: boolean;
  errorMessage?: string | null;
  onJoinAndPlay: () => void;
  onNotNow: () => void;
}

export function MatchRoomJoinScreen({
  preview,
  isJoining,
  errorMessage,
  onJoinAndPlay,
  onNotNow,
}: MatchRoomJoinScreenProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const countdown = formatRoomCountdownHms(preview.expiresAt, nowMs);

  return (
    <div
      data-testid="match-room-join-screen"
      className="relative h-[var(--tg-viewport-stable-height,100dvh)] w-full bg-[#0B1326] bg-lex-grid text-[#EEF0FF] font-home-body antialiased selection:bg-[#10B981] selection:text-[#002113] flex justify-center overflow-hidden"
    >
      <div className="relative h-full w-full max-w-[430px] mx-auto flex flex-col justify-center overflow-y-auto px-5 py-6 gap-4 overscroll-contain">
        {/* Main Invite Card */}
        <section
          aria-labelledby="match-room-invite-heading"
          className="w-full rounded-[26px] bg-[#131B2E]/95 backdrop-blur-md border border-[#283044] shadow-2xl shadow-black/50 p-6 flex flex-col items-center text-center gap-5 animate-card-in"
        >
          {/* Crossed Swords Emblem */}
          <div className="w-16 h-16 rounded-full bg-[#10B981]/15 border border-[#4EDEA3]/30 flex items-center justify-center shadow-lg shadow-[#10B981]/15">
            <Swords className="w-7 h-7 text-[#4EDEA3]" aria-hidden="true" />
          </div>

          <div className="flex flex-col items-center gap-3">
            <h1
              id="match-room-invite-heading"
              className="font-home-headline text-[24px] leading-[30px] font-bold text-[#EEF0FF] max-w-[280px] text-balance"
            >
              You have been invited to a Match Room
            </h1>

            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#0B1326]/90 border border-[#283044] font-home-mono text-[13px] tracking-wider">
              <span className="text-[#A3ABC4] font-medium">Code</span>
              <span
                data-testid="join-room-code"
                className="text-[#4EDEA3] font-bold tracking-[0.14em]"
              >
                {preview.roomCode}
              </span>
            </div>
          </div>

          {/* Host Info Card */}
          <div className="w-full rounded-[18px] bg-[#0B1326]/65 border border-[#283044] px-4 py-3.5 flex items-center justify-center gap-3.5">
            <div className="p-0.5 rounded-full ring-2 ring-[#4EDEA3]/70 shrink-0">
              <PlayerAvatar
                avatarId={preview.hostAvatarId}
                alt={`${preview.hostDisplayName} avatar`}
                className="w-12 h-12 rounded-full object-cover"
              />
            </div>
            <div className="flex flex-col items-start min-w-0 text-left">
              <span className="font-home-body text-[12px] leading-[16px] text-[#A3ABC4]">
                Hosted by
              </span>
              <span
                data-testid="join-room-host-name"
                className="font-home-headline text-[18px] leading-[22px] font-bold text-[#EEF0FF] truncate max-w-[200px]"
              >
                {preview.hostDisplayName}
              </span>
            </div>
          </div>

          {/* Player Count + Live Countdown */}
          <div className="w-full rounded-[16px] bg-[#0B1326]/55 border border-[#283044] px-4 py-3 flex items-center justify-between gap-2 font-home-mono text-[13px] tabular-nums">
            <span
              data-testid="join-room-player-count"
              className="text-[#4EDEA3] font-semibold whitespace-nowrap"
            >
              {preview.playerCount} of {preview.maxPlayers} players joined
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#FFB95F] font-semibold whitespace-nowrap shrink-0">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span data-testid="join-room-countdown">{countdown}</span>
            </span>
          </div>

          {errorMessage && (
            <p
              role="alert"
              className="w-full px-3 py-2 rounded-[12px] bg-[#FFB4AB]/10 border border-[#FFB4AB]/35 text-[#FFB4AB] text-[13px] font-medium"
            >
              {errorMessage}
            </p>
          )}

          {/* Actions */}
          <div className="w-full flex flex-col gap-3 pt-1">
            <button
              type="button"
              data-testid="join-and-play-btn"
              disabled={isJoining}
              onClick={() => {
                telegramHaptics.tap();
                onJoinAndPlay();
              }}
              className="w-full min-h-[54px] px-6 py-3.5 rounded-[16px] bg-[#16C784] hover:bg-[#4EDEA3] text-[#002113] font-home-display text-[16px] font-bold inline-flex items-center justify-center gap-2.5 shadow-lg shadow-[#10B981]/25 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
            >
              {isJoining ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
                  <span>Joining Room...</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
                  <span>Join and Play</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="join-not-now-btn"
              disabled={isJoining}
              onClick={() => {
                telegramHaptics.tap();
                onNotNow();
              }}
              className="w-full min-h-[44px] px-4 py-2 rounded-[14px] text-[#A3ABC4] hover:text-[#EEF0FF] font-home-body text-[15px] font-semibold active:scale-[0.98] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
            >
              Not now
            </button>
          </div>
        </section>

        {/* Already in Room Card */}
        {preview.players.length > 0 && (
          <section
            aria-label="Players already in room"
            className="w-full rounded-[22px] bg-[#131B2E]/95 border border-[#283044] p-5 flex flex-col gap-3.5 animate-card-in"
          >
            <h2 className="font-home-body text-[12px] leading-[16px] font-semibold tracking-[0.08em] uppercase text-[#A3ABC4]">
              Already in Room
            </h2>

            <div className="grid grid-cols-4 gap-y-4 gap-x-2" data-testid="join-room-players-grid">
              {preview.players.map((player, idx) => (
                <div
                  key={`${player.displayName}-${idx}`}
                  className="flex flex-col items-center gap-1.5 min-w-0"
                >
                  <div
                    className={`p-0.5 rounded-full ${
                      player.isHost
                        ? 'ring-2 ring-[#4EDEA3]'
                        : 'ring-1 ring-[#334155]'
                    }`}
                  >
                    <PlayerAvatar
                      avatarId={player.avatarId}
                      alt={`${player.displayName} avatar`}
                      className="w-12 h-12 rounded-full object-cover"
                    />
                  </div>
                  <span className="font-home-body text-[12px] leading-[16px] font-semibold text-[#CBD5E1] truncate max-w-full">
                    {formatShortPlayerName(player.displayName)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
