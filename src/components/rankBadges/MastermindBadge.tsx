import React, { useId } from 'react';
import { getRankBadgeAnimationFlags } from '../../game/rankBadgeHelpers';
import { RankEmblemProps, getBadgeSizeClasses } from './badgeTypes';

export function MastermindBadge({ size = 'medium', locked = false, className }: RankEmblemProps) {
  const uid = useId().replace(/:/g, '');
  const crysLId = `g7-crys-l-${uid}`;
  const crysRId = `g7-crys-r-${uid}`;
  const clawId = `g7-claw-${uid}`;
  const flags = getRankBadgeAnimationFlags(size, locked);
  const svgSizeClass = className ?? getBadgeSizeClasses(size);

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${
        locked ? 'opacity-60' : ''
      }`}
      data-rank-emblem="mastermind"
    >
      {flags.allowSimpleGlow && size !== 'small' && (
        <>
          <div
            aria-hidden="true"
            className="badge-glow pointer-events-none absolute w-[88%] h-[88%] rounded-full bg-cyan-400/45 blur-2xl"
          />
          <div
            aria-hidden="true"
            className="badge-glow pointer-events-none absolute w-[46%] h-[46%] rounded-full bg-white/30 blur-xl"
          />
        </>
      )}
      {flags.allowMediumEffects && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2 overflow-hidden rounded-full z-20"
        >
          <div className="badge-shine absolute inset-y-0 w-10 bg-white/25" />
        </div>
      )}
      <svg
        viewBox="0 0 140 140"
        className={`relative z-10 ${svgSizeClass} ${size === 'medium' || size === 'large' ? 'drop-shadow-xl' : ''}`}
        style={
          size === 'small' && flags.allowSimpleGlow
            ? { filter: 'drop-shadow(0 0 4px rgba(34, 211, 238, 0.65))' }
            : undefined
        }
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={crysLId} x1="30" y1="12" x2="70" y2="115" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#A5F3FC" />
            <stop offset="50%" stopColor="#22D3EE" />
            <stop offset="100%" stopColor="#0891B2" />
          </linearGradient>
          <linearGradient id={crysRId} x1="70" y1="12" x2="110" y2="115" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#22D3EE" />
            <stop offset="55%" stopColor="#0891B2" />
            <stop offset="100%" stopColor="#164E63" />
          </linearGradient>
          <linearGradient id={clawId} x1="20" y1="60" x2="120" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F1F5F9" />
            <stop offset="50%" stopColor="#94A3B8" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>
        </defs>
        {size !== 'small' && (
          <ellipse cx="70" cy="130" rx="50" ry="7" fill="#22D3EE" fillOpacity="0.45" />
        )}
        <circle
          cx="70"
          cy="66"
          r="54"
          stroke="#67E8F9"
          strokeOpacity="0.3"
          strokeWidth="1.5"
          strokeDasharray="5 6"
          className={flags.allowHeavyEffects ? 'badge-orbit' : undefined}
          style={flags.allowHeavyEffects ? { transformBox: 'fill-box', transformOrigin: 'center' } : undefined}
        />
        <polygon
          points="70,8 108,42 96,104 70,120 44,104 32,42"
          fill={`url(#${crysRId})`}
          stroke="#A5F3FC"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <polygon points="70,8 70,120 44,104 32,42" fill={`url(#${crysLId})`} />
        <polygon points="70,8 52,44 70,56 88,44" fill="#ECFEFF" fillOpacity="0.55" />
        <polygon points="32,42 52,44 44,104" fill="#CFFAFE" fillOpacity="0.25" />
        <path
          d="M52 54 H63 M77 54 H88 M70 30 V44 M70 68 V96 M56 78 L64 70 M84 78 L76 70"
          stroke="#ECFEFF"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="70" cy="56" r="10" fill="#ECFEFF" />
        <circle cx="70" cy="56" r="15" fill="#67E8F9" fillOpacity="0.35" />
        <path
          d="M26 56 L38 48 L44 88 L60 112 L52 122 L32 96 Z"
          fill={`url(#${clawId})`}
          stroke="#F8FAFC"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M114 56 L102 48 L96 88 L80 112 L88 122 L108 96 Z"
          fill={`url(#${clawId})`}
          stroke="#F8FAFC"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M48 112 H92 L84 124 H56 Z" fill="#475569" stroke="#E2E8F0" strokeWidth="2" />
        <polygon
          points="18,32 25,44 18,56 11,44"
          fill="#22D3EE"
          stroke="#ECFEFF"
          strokeWidth="1.5"
          className={flags.allowMediumEffects ? 'badge-sparkle' : undefined}
          style={flags.allowMediumEffects ? { transformBox: 'fill-box', transformOrigin: 'center' } : undefined}
        />
        <polygon
          points="122,74 129,86 122,98 115,86"
          fill="#22D3EE"
          stroke="#ECFEFF"
          strokeWidth="1.5"
          className={flags.allowMediumEffects ? 'badge-sparkle-delay' : undefined}
          style={flags.allowMediumEffects ? { transformBox: 'fill-box', transformOrigin: 'center' } : undefined}
        />
        <rect x="104" y="16" width="18" height="18" rx="4" fill="#0B1326" stroke="#67E8F9" strokeWidth="2" />
        <text
          x="113"
          y="29"
          textAnchor="middle"
          fill="#ECFEFF"
          fontFamily="Plus Jakarta Sans, sans-serif"
          fontWeight="800"
          fontSize="10"
        >
          M
        </text>
        <rect x="16" y="88" width="18" height="18" rx="4" fill="#0B1326" stroke="#4EDEA3" strokeWidth="2" />
        <text
          x="25"
          y="101"
          textAnchor="middle"
          fill="#4EDEA3"
          fontFamily="Plus Jakarta Sans, sans-serif"
          fontWeight="800"
          fontSize="10"
        >
          X
        </text>
      </svg>
    </div>
  );
}
