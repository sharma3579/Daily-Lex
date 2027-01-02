import React from 'react';
import { AlertTriangle, Clock, Loader2, Lock } from 'lucide-react';
import { telegramHaptics } from '../services/telegram/telegramApp';

export type MatchRoomStatusVariant = 'full' | 'expired' | 'not_found';

interface MatchRoomStatusScreenProps {
  variant: MatchRoomStatusVariant;
  message?: string;
  isCreatingRoom: boolean;
  onCreateRoom: () => void;
  onBackHome: () => void;
}

export function MatchRoomStatusScreen({
  variant,
  message,
  isCreatingRoom,
  onCreateRoom,
  onBackHome,
}: MatchRoomStatusScreenProps) {
  const isFull = variant === 'full';
  const isNotFound = variant === 'not_found';

  const kicker = isFull ? 'Room Full' : isNotFound ? 'Room Unavailable' : 'Room Expired';
  const title = isFull
    ? 'This room is full'
    : isNotFound
    ? 'Room not found'
    : 'This room has closed';
  const subtitle = message
    ? message
    : isFull
    ? '10 of 10 players have joined'
    : isNotFound
    ? 'This invite link is no longer valid'
    : 'Rooms stay open for 5 hours';
  const primaryLabel = isFull ? 'Create My Own Room' : 'Create New Room';

  return (
    <div
      data-testid={isFull ? 'match-room-full-screen' : 'match-room-expired-screen'}
      className="relative h-[var(--tg-viewport-stable-height,100dvh)] w-full bg-[#0B1326] bg-lex-grid text-[#EEF0FF] font-home-body antialiased selection:bg-[#10B981] selection:text-[#002113] flex items-center justify-center overflow-hidden px-5"
    >
      <section className="w-full max-w-[390px] rounded-[26px] bg-[#131B2E]/95 backdrop-blur-md border border-[#283044] shadow-2xl shadow-black/50 p-7 flex flex-col items-center text-center gap-5 animate-card-in">
        {/* Status Icon */}
        <div
          className={`w-16 h-16 rounded-full border flex items-center justify-center ${
            isFull
              ? 'bg-[#B45309]/18 border-[#FFB95F]/35 text-[#FFB95F]'
              : isNotFound
              ? 'bg-[#FFB4AB]/12 border-[#FFB4AB]/35 text-[#FFB4AB]'
              : 'bg-[#222A3D] border-[#334155] text-[#CBD5E1]'
          }`}
        >
          {isFull ? (
            <Lock className="w-7 h-7" aria-hidden="true" />
          ) : isNotFound ? (
            <AlertTriangle className="w-7 h-7" aria-hidden="true" />
          ) : (
            <Clock className="w-7 h-7" aria-hidden="true" />
          )}
        </div>

        {/* Heading + Copy */}
        <div className="flex flex-col items-center gap-2">
          <span
            className={`font-home-mono text-[12px] leading-[16px] font-bold tracking-[0.14em] uppercase ${
              isFull
                ? 'text-[#FFB95F]'
                : isNotFound
                ? 'text-[#FFB4AB]'
                : 'text-[#A3ABC4]'
            }`}
          >
            {kicker}
          </span>
          <h1 className="font-home-headline text-[24px] leading-[30px] font-bold text-[#EEF0FF]">
            {title}
          </h1>
          <p className="font-home-body text-[15px] leading-[22px] text-[#A3ABC4]">
            {subtitle}
          </p>
        </div>

        {/* Primary & Secondary Actions */}
        <div className="w-full flex flex-col gap-3 pt-1">
          <button
            type="button"
            data-testid={isFull ? 'room-full-create-btn' : 'room-expired-create-btn'}
            disabled={isCreatingRoom}
            onClick={() => {
              telegramHaptics.tap();
              onCreateRoom();
            }}
            className="w-full min-h-[54px] px-6 py-3.5 rounded-[16px] bg-[#16C784] hover:bg-[#4EDEA3] text-[#002113] font-home-display text-[16px] font-bold inline-flex items-center justify-center gap-2 shadow-lg shadow-[#10B981]/25 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
          >
            {isCreatingRoom ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
                <span>Creating Room...</span>
              </>
            ) : (
              <span>{primaryLabel}</span>
            )}
          </button>

          {!isFull && (
            <button
              type="button"
              data-testid="room-status-home-btn"
              onClick={() => {
                telegramHaptics.tap();
                onBackHome();
              }}
              className="w-full min-h-[52px] px-6 py-3 rounded-[16px] bg-[#222A3D] hover:bg-[#2D3449] text-[#EEF0FF] border border-[#283044] font-home-body text-[15px] font-semibold active:scale-[0.98] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
            >
              Back to Home
            </button>
          )}

          {isFull && (
            <button
              type="button"
              data-testid="room-status-home-btn"
              onClick={() => {
                telegramHaptics.tap();
                onBackHome();
              }}
              className="w-full min-h-[44px] px-4 py-2 rounded-[14px] text-[#A3ABC4] hover:text-[#EEF0FF] font-home-body text-[14px] font-semibold active:scale-[0.98] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
            >
              Back to Home
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
