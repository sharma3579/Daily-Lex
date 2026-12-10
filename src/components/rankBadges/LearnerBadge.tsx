import React, { useId } from 'react';
import { getRankBadgeAnimationFlags } from '../../game/rankBadgeHelpers';
import { RankEmblemProps, getBadgeSizeClasses } from './badgeTypes';

export function LearnerBadge({ size = 'medium', locked = false, className }: RankEmblemProps) {
  const uid = useId().replace(/:/g, '');
  const metalId = `g2-metal-${uid}`;
  const flags = getRankBadgeAnimationFlags(size, locked);
  const svgSizeClass = className ?? getBadgeSizeClasses(size);

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${
        locked ? 'opacity-60' : ''
      }`}
      data-rank-emblem="learner"
    >
      {flags.allowSimpleGlow && size !== 'small' && (
        <div
          aria-hidden="true"
          className="badge-glow pointer-events-none absolute w-[78%] h-[78%] rounded-full bg-teal-400/30 blur-2xl"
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
            ? { filter: 'drop-shadow(0 0 4px rgba(20, 184, 166, 0.55))' }
            : undefined
        }
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={metalId} x1="15" y1="35" x2="125" y2="115" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#5EEAD4" />
            <stop offset="50%" stopColor="#0D9488" />
            <stop offset="100%" stopColor="#115E59" />
          </linearGradient>
        </defs>
        {size !== 'small' && (
          <ellipse cx="70" cy="126" rx="48" ry="8" fill="#14B8A6" fillOpacity="0.32" />
        )}
        <path
          d="M14 48 C34 38, 56 40, 70 52 C84 40, 106 38, 126 48 V110 C106 100, 84 102, 70 114 C56 102, 34 100, 14 110 Z"
          fill="#042F2E"
          stroke={`url(#${metalId})`}
          strokeWidth="5"
          strokeLinejoin="round"
        />
        <path
          d="M22 52 C38 44, 56 46, 70 56 C84 46, 102 44, 118 52 V102 C102 94, 84 96, 70 106 C56 96, 38 94, 22 102 Z"
          fill="#131B2E"
          stroke="#5EEAD4"
          strokeWidth="2"
        />
        <line x1="70" y1="56" x2="70" y2="106" stroke="#2DD4BF" strokeWidth="3.5" />
        <line x1="30" y1="66" x2="58" y2="68" stroke="#5EEAD4" strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="30" y1="78" x2="58" y2="80" stroke="#5EEAD4" strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="82" y1="68" x2="110" y2="66" stroke="#5EEAD4" strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="82" y1="80" x2="110" y2="78" stroke="#5EEAD4" strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round" />
        <rect x="49" y="16" width="42" height="42" rx="10" fill="#14B8A6" stroke="#CCFBF1" strokeWidth="3" />
        <path
          d="M53 26 C53 21, 57 19, 70 19 C83 19, 87 21, 87 26 C79 29, 61 29, 53 26 Z"
          fill="#FFFFFF"
          fillOpacity="0.25"
        />
        <text
          x="70"
          y="45"
          textAnchor="middle"
          fill="#042F2E"
          fontFamily="Plus Jakarta Sans, sans-serif"
          fontWeight="800"
          fontSize="24"
        >
          L
        </text>
        <circle
          cx="34"
          cy="36"
          r="2.5"
          fill="#5EEAD4"
          className={flags.allowMediumEffects ? 'badge-sparkle' : undefined}
          style={flags.allowMediumEffects ? { transformBox: 'fill-box', transformOrigin: 'center' } : undefined}
        />
        <circle
          cx="106"
          cy="34"
          r="2.5"
          fill="#99F6E4"
          className={flags.allowMediumEffects ? 'badge-sparkle-delay' : undefined}
          style={flags.allowMediumEffects ? { transformBox: 'fill-box', transformOrigin: 'center' } : undefined}
        />
        <circle
          cx="70"
          cy="10"
          r="2"
          fill="#CCFBF1"
          className={flags.allowMediumEffects ? 'badge-sparkle' : undefined}
          style={flags.allowMediumEffects ? { transformBox: 'fill-box', transformOrigin: 'center' } : undefined}
        />
      </svg>
    </div>
  );
}
