import React, { useId } from 'react';
import { getRankBadgeAnimationFlags } from '../../game/rankBadgeHelpers';
import { RankEmblemProps, getBadgeSizeClasses } from './badgeTypes';

export function ScholarBadge({ size = 'medium', locked = false, className }: RankEmblemProps) {
  const uid = useId().replace(/:/g, '');
  const silverId = `g3-silver-${uid}`;
  const flags = getRankBadgeAnimationFlags(size, locked);
  const svgSizeClass = className ?? getBadgeSizeClasses(size);

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${
        locked ? 'opacity-60' : ''
      }`}
      data-rank-emblem="scholar"
    >
      {flags.allowSimpleGlow && size !== 'small' && (
        <div
          aria-hidden="true"
          className="badge-glow pointer-events-none absolute w-[78%] h-[78%] rounded-full bg-sky-400/35 blur-2xl"
        />
      )}
      {flags.allowMediumEffects && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2 overflow-hidden rounded-full z-20"
        >
          <div className="badge-shine absolute inset-y-0 w-10 bg-white/20" />
        </div>
      )}
      <svg
        viewBox="0 0 140 140"
        className={`relative z-10 ${svgSizeClass} ${size === 'medium' || size === 'large' ? 'drop-shadow-xl' : ''}`}
        style={
          size === 'small' && flags.allowSimpleGlow
            ? { filter: 'drop-shadow(0 0 4px rgba(56, 189, 248, 0.55))' }
            : undefined
        }
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={silverId} x1="20" y1="10" x2="120" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="45%" stopColor="#94A3B8" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>
        </defs>
        {size !== 'small' && (
          <ellipse cx="70" cy="128" rx="46" ry="7" fill="#38BDF8" fillOpacity="0.32" />
        )}
        <path
          d="M70 12 L116 28 V64 C116 94 96 112 70 122 C44 112 24 94 24 64 V28 Z"
          fill="#0B1326"
          stroke={`url(#${silverId})`}
          strokeWidth="6"
          strokeLinejoin="round"
        />
        <path
          d="M70 21 L107 34 V64 C107 88 90 103 70 112 C50 103 33 88 33 64 V34 Z"
          fill="#171F33"
          stroke="#38BDF8"
          strokeWidth="2.5"
        />
        <polygon points="70,8 79,17 70,26 61,17" fill="#38BDF8" stroke="#E0F2FE" strokeWidth="2" />
        <circle cx="68" cy="15" r="2" fill="#FFFFFF" />
        <circle cx="32" cy="34" r="2" fill="#E2E8F0" />
        <circle cx="108" cy="34" r="2" fill="#E2E8F0" />
        <polygon
          points="70,34 102,48 70,62 38,48"
          fill="#0284C7"
          stroke="#E0F2FE"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path d="M51 55 V68 C51 74 89 74 89 68 V55" fill="#0F172A" stroke="#38BDF8" strokeWidth="2.5" />
        <line x1="98" y1="50" x2="98" y2="70" stroke="#FFB95F" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="98" cy="72" r="3.5" fill="#FFB95F" />
        <rect x="44" y="80" width="52" height="14" rx="7" fill="#E2E8F0" stroke="#64748B" strokeWidth="2" />
        <path d="M40 94 H100 L94 104 H46 Z" fill="#0284C7" stroke="#BAE6FD" strokeWidth="1.8" />
        <circle
          cx="24"
          cy="22"
          r="2.5"
          fill="#38BDF8"
          className={flags.allowMediumEffects ? 'badge-sparkle' : undefined}
          style={flags.allowMediumEffects ? { transformBox: 'fill-box', transformOrigin: 'center' } : undefined}
        />
      </svg>
    </div>
  );
}
