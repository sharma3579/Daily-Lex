import React from 'react';
import { getRankBadgeAnimationFlags } from '../../game/rankBadgeHelpers';
import { RankEmblemProps, getBadgeSizeClasses } from './badgeTypes';

export function WordMasterBadge({ size = 'medium', locked = false, className }: RankEmblemProps) {
  const flags = getRankBadgeAnimationFlags(size, locked);
  const svgSizeClass = className ?? getBadgeSizeClasses(size);

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${
        locked ? 'opacity-60' : ''
      }`}
      data-rank-emblem="word_master"
    >
      {flags.allowSimpleGlow && size !== 'small' && (
        <div
          aria-hidden="true"
          className="badge-glow pointer-events-none absolute w-[78%] h-[78%] rounded-full bg-blue-500/35 blur-2xl"
        />
      )}
      {flags.allowMediumEffects && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2 overflow-hidden rounded-full z-20"
        >
          <div className="badge-shine absolute inset-y-0 w-10 bg-white/15" />
        </div>
      )}
      <svg
        viewBox="0 0 140 140"
        className={`relative z-10 ${svgSizeClass} ${size === 'medium' || size === 'large' ? 'drop-shadow-xl' : ''}`}
        style={
          size === 'small' && flags.allowSimpleGlow
            ? { filter: 'drop-shadow(0 0 4px rgba(59, 130, 246, 0.6))' }
            : undefined
        }
        fill="none"
        aria-hidden="true"
      >
        {size !== 'small' && (
          <ellipse cx="70" cy="128" rx="48" ry="7" fill="#3B82F6" fillOpacity="0.35" />
        )}
        <path d="M26 42 L6 30 L12 58 L26 68 Z" fill="#94A3B8" stroke="#F1F5F9" strokeWidth="2" strokeLinejoin="round" />
        <path d="M114 42 L134 30 L128 58 L114 68 Z" fill="#94A3B8" stroke="#F1F5F9" strokeWidth="2" strokeLinejoin="round" />
        <path
          d="M24 28 L46 18 H94 L116 28 L108 76 C103 98 86 112 70 122 C54 112 37 98 32 76 Z"
          fill="#0B1326"
          stroke="#E2E8F0"
          strokeWidth="5.5"
          strokeLinejoin="round"
        />
        <path
          d="M33 34 L49 26 H91 L107 34 L100 74 C96 92 83 103 70 112 C57 103 44 92 40 74 Z"
          fill="#1E293B"
          stroke="#3B82F6"
          strokeWidth="2.5"
        />
        <polygon points="70,10 80,20 70,30 60,20" fill="#3B82F6" stroke="#DBEAFE" strokeWidth="2" />
        <text
          x="70"
          y="84"
          textAnchor="middle"
          fill="#EEF0FF"
          fontFamily="Plus Jakarta Sans, sans-serif"
          fontWeight="800"
          fontSize="44"
        >
          W
        </text>
        <circle
          cx="24"
          cy="100"
          r="2.5"
          fill="#60A5FA"
          className={flags.allowMediumEffects ? 'badge-sparkle' : undefined}
          style={flags.allowMediumEffects ? { transformBox: 'fill-box', transformOrigin: 'center' } : undefined}
        />
      </svg>
    </div>
  );
}
