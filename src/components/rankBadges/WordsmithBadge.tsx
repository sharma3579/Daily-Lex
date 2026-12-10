import React from 'react';
import { getRankBadgeAnimationFlags } from '../../game/rankBadgeHelpers';
import { RankEmblemProps, getBadgeSizeClasses } from './badgeTypes';

export function WordsmithBadge({ size = 'medium', locked = false, className }: RankEmblemProps) {
  const flags = getRankBadgeAnimationFlags(size, locked);
  const svgSizeClass = className ?? getBadgeSizeClasses(size);

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${
        locked ? 'opacity-60' : ''
      }`}
      data-rank-emblem="wordsmith"
    >
      {flags.allowSimpleGlow && size !== 'small' && (
        <div
          aria-hidden="true"
          className="badge-glow pointer-events-none absolute w-[78%] h-[78%] rounded-full bg-orange-500/30 blur-2xl"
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
            ? { filter: 'drop-shadow(0 0 4px rgba(249, 115, 22, 0.55))' }
            : undefined
        }
        fill="none"
        aria-hidden="true"
      >
        {size !== 'small' && (
          <ellipse cx="70" cy="128" rx="48" ry="7" fill="#F97316" fillOpacity="0.3" />
        )}
        <polygon
          points="44,14 96,14 126,44 126,92 96,122 44,122 14,92 14,44"
          fill="#0B1326"
          stroke="#94A3B8"
          strokeWidth="6"
          strokeLinejoin="round"
        />
        <polygon
          points="48,22 92,22 118,48 118,88 92,114 48,114 22,88 22,48"
          fill="#171F33"
          stroke="#FB923C"
          strokeWidth="2.5"
        />
        <circle cx="48" cy="22" r="2.5" fill="#FB923C" />
        <circle cx="92" cy="22" r="2.5" fill="#FB923C" />
        <path
          d="M28 76 H112 C112 86 100 90 88 90 H52 C40 90 28 86 28 76 Z"
          fill="#334155"
          stroke="#CBD5E1"
          strokeWidth="2.5"
        />
        <path
          d="M42 90 H98 L104 106 H36 Z"
          fill="#1E293B"
          stroke="#94A3B8"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <rect x="48" y="48" width="30" height="28" rx="6" fill="#EA580C" stroke="#FDE68A" strokeWidth="2.5" />
        <text
          x="63"
          y="68"
          textAnchor="middle"
          fill="#FFFBEB"
          fontFamily="Plus Jakarta Sans, sans-serif"
          fontWeight="800"
          fontSize="18"
        >
          W
        </text>
        <path d="M76 26 L98 40 L90 52 L68 38 Z" fill="#CBD5E1" stroke="#F8FAFC" strokeWidth="2" />
        <line x1="86" y1="38" x2="112" y2="20" stroke="#FB923C" strokeWidth="4.5" strokeLinecap="round" />
        <circle
          cx="38"
          cy="44"
          r="3"
          fill="#FB923C"
          className={flags.allowMediumEffects ? 'badge-sparkle' : undefined}
          style={flags.allowMediumEffects ? { transformBox: 'fill-box', transformOrigin: 'center' } : undefined}
        />
        <circle
          cx="32"
          cy="58"
          r="2"
          fill="#FDE68A"
          className={flags.allowMediumEffects ? 'badge-sparkle-delay' : undefined}
          style={flags.allowMediumEffects ? { transformBox: 'fill-box', transformOrigin: 'center' } : undefined}
        />
      </svg>
    </div>
  );
}
