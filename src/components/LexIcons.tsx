import React from 'react';
import type { RankId } from '../game/coinEconomyConfig';
import { CoinIcon } from './CoinIcon';
import { RankBadge } from './RankBadge';

export function DailyLexLogo({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Outer dark silhouette & subtle frame */}
      <rect x="2" y="2" width="36" height="36" rx="10" fill="#0F172A" stroke="#1E293B" strokeWidth="2" />
      {/* 2x2 Tile Motif */}
      <rect x="6.5" y="6.5" width="12.5" height="12.5" rx="3.5" fill="#10B981" />
      <rect x="6.5" y="6.5" width="12.5" height="4" rx="2" fill="#34D399" fillOpacity="0.35" />
      <rect x="21" y="6.5" width="12.5" height="12.5" rx="3.5" fill="#F59E0B" />
      <rect x="21" y="6.5" width="12.5" height="4" rx="2" fill="#FBBF24" fillOpacity="0.35" />
      <rect x="6.5" y="21" width="12.5" height="12.5" rx="3.5" fill="#253044" stroke="#3B4963" strokeWidth="1" />
      <rect x="21" y="21" width="12.5" height="12.5" rx="3.5" fill="#10B981" />
      {/* Letter L glyph in bottom-right tile */}
      <path d="M25.5 24.5V30H30" stroke="#06281E" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      {/* Letter D glyph in top-left tile */}
      <path d="M10.5 10V15.5H12.7C14.3 15.5 15.2 14.4 15.2 12.75C15.2 11.1 14.3 10 12.7 10H10.5Z" stroke="#06281E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function StreakFlameIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <path
        d="M12.6 2.3C12.3 2 11.8 2.2 11.7 2.6C11.1 5.1 9.5 6.8 7.8 8.7C6.1 10.6 4.7 12.6 4.7 15.1C4.7 19.1 7.9 22 12 22C16.1 22 19.3 19.1 19.3 15.1C19.3 11.4 16.9 8.4 14.9 6.1C14.1 5.1 13.3 3.9 12.6 2.3Z"
        fill="#F59E0B"
        stroke="#0B0F17"
        strokeWidth="1.5"
      />
      <path
        d="M12 20C14.1 20 15.6 18.4 15.6 16.3C15.6 14.4 14.3 12.9 13.1 11.7C12.7 11.3 12.3 10.8 12 10.2C11.4 11.3 10.6 12.2 9.8 13.1C9 14 8.4 15 8.4 16.3C8.4 18.4 9.9 20 12 20Z"
        fill="#FDE68A"
      />
    </svg>
  );
}

export function RankCrestIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <path
        d="M12 2.5L19.5 5.6V11.6C19.5 16.4 16.3 20.3 12 21.8C7.7 20.3 4.5 16.4 4.5 11.6V5.6L12 2.5Z"
        fill="#14B8A6"
        stroke="#0B0F17"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M12 5.2L17 7.3V11.5C17 15 14.9 17.9 12 19.2C9.1 17.9 7 15 7 11.5V7.3L12 5.2Z"
        fill="#0F766E"
      />
      <path
        d="M12 8.2L13.1 10.5L15.6 10.8L13.8 12.6L14.2 15.1L12 13.9L9.8 15.1L10.2 12.6L8.4 10.8L10.9 10.5L12 8.2Z"
        fill="#99F6E4"
      />
    </svg>
  );
}

export function CoinEmblemIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return <CoinIcon className={className} />;
}

export function RankBadgeIcon({
  rankId,
  className = 'w-5 h-5',
}: {
  rankId: RankId;
  className?: string;
}) {
  return <RankBadge rank={rankId} size="small" className={className} />;
}

