import React from 'react';

export interface CoinIconProps {
  className?: string;
}

/**
 * Unified DailyLex gold "C" coin emblem used across every header, card, store item,
 * hint flow, and modal in the app.
 */
export function CoinIcon({ className = 'w-4 h-4' }: CoinIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      data-testid="coin-icon"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9.5" fill="#FFB95F" />
      <circle cx="12" cy="12" r="7" stroke="#2A1700" strokeWidth="1.4" opacity="0.25" />
      <path
        d="M14.2 9.4C13.6 8.8 12.8 8.5 11.9 8.5C10.1 8.5 8.8 9.9 8.8 12C8.8 14.1 10.1 15.5 11.9 15.5C12.8 15.5 13.6 15.2 14.2 14.6"
        stroke="#2A1700"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}
