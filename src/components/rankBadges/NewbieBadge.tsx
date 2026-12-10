import React, { useId } from 'react';
import { getRankBadgeAnimationFlags } from '../../game/rankBadgeHelpers';
import { RankEmblemProps, getBadgeSizeClasses } from './badgeTypes';

export function NewbieBadge({ size = 'medium', locked = false, className }: RankEmblemProps) {
  const uid = useId().replace(/:/g, '');
  const frameId = `g1-frame-${uid}`;
  const glassId = `g1-glass-${uid}`;
  const flags = getRankBadgeAnimationFlags(size, locked);
  const svgSizeClass = className ?? getBadgeSizeClasses(size);

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${
        locked ? 'opacity-60' : ''
      }`}
      data-rank-emblem="newbie"
    >
      {flags.allowSimpleGlow && size !== 'small' && (
        <div
          aria-hidden="true"
          className="badge-glow pointer-events-none absolute w-[78%] h-[78%] rounded-full bg-emerald-400/25 blur-2xl"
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
            ? { filter: 'drop-shadow(0 0 4px rgba(16, 185, 129, 0.55))' }
            : undefined
        }
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={frameId} x1="20" y1="10" x2="120" y2="125" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#A7F3D0" />
            <stop offset="45%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#064E3B" />
          </linearGradient>
          <linearGradient id={glassId} x1="70" y1="22" x2="70" y2="110" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E293B" />
            <stop offset="100%" stopColor="#060E20" />
          </linearGradient>
        </defs>
        {size !== 'small' && (
          <>
            <ellipse cx="70" cy="126" rx="44" ry="8" fill="#10B981" fillOpacity="0.3" />
            <ellipse cx="70" cy="126" rx="28" ry="4" fill="#4EDEA3" fillOpacity="0.45" />
          </>
        )}
        <rect x="22" y="22" width="96" height="96" rx="26" fill="#022C22" />
        <rect x="22" y="16" width="96" height="96" rx="26" fill={`url(#${frameId})`} stroke="#D1FAE5" strokeWidth="2.5" />
        <rect x="31" y="25" width="78" height="78" rx="19" fill={`url(#${glassId})`} stroke="#34D399" strokeWidth="2" />
        <path
          d="M35 42 C35 30, 44 27, 70 27 C96 27, 105 30, 105 42 C88 48, 52 48, 35 42 Z"
          fill="#FFFFFF"
          fillOpacity="0.1"
        />
        <circle cx="38" cy="32" r="2" fill="#A7F3D0" />
        <circle cx="102" cy="32" r="2" fill="#A7F3D0" />
        <circle cx="38" cy="96" r="2" fill="#A7F3D0" />
        <circle cx="102" cy="96" r="2" fill="#A7F3D0" />
        <text
          x="70"
          y="79"
          textAnchor="middle"
          fill="#EEF0FF"
          fontFamily="Plus Jakarta Sans, sans-serif"
          fontWeight="800"
          fontSize="46"
        >
          A
        </text>
        <path
          d="M104 26 C104 14, 118 8, 122 16 C118 24, 108 26, 104 26 Z"
          fill="#4EDEA3"
          stroke="#064E3B"
          strokeWidth="1.5"
        />
        <path
          d="M104 26 C94 18, 92 8, 100 6 C106 10, 106 20, 104 26 Z"
          fill="#A7F3D0"
          stroke="#064E3B"
          strokeWidth="1.5"
        />
        <circle
          cx="24"
          cy="24"
          r="2.5"
          fill="#4EDEA3"
          className={flags.allowMediumEffects ? 'badge-sparkle' : undefined}
          style={flags.allowMediumEffects ? { transformBox: 'fill-box', transformOrigin: 'center' } : undefined}
        />
      </svg>
    </div>
  );
}
