import React, { useId } from 'react';
import { getRankBadgeAnimationFlags } from '../../game/rankBadgeHelpers';
import { RankEmblemProps, getBadgeSizeClasses } from './badgeTypes';

export function LexChampionBadge({ size = 'medium', locked = false, className }: RankEmblemProps) {
  const uid = useId().replace(/:/g, '');
  const goldId = `g9-gold-${uid}`;
  const warmId = `g9-warm-${uid}`;
  const flags = getRankBadgeAnimationFlags(size, locked);
  const svgSizeClass = className ?? getBadgeSizeClasses(size);

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${
        locked ? 'opacity-60' : ''
      }`}
      data-rank-emblem="lex_champion"
    >
      {flags.allowSimpleGlow && size !== 'small' && (
        <div
          aria-hidden="true"
          className="badge-glow pointer-events-none absolute w-[84%] h-[84%] rounded-full bg-amber-400/40 blur-2xl"
        />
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
            ? { filter: 'drop-shadow(0 0 4px rgba(245, 158, 11, 0.7))' }
            : undefined
        }
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={goldId} x1="20" y1="10" x2="120" y2="125" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="45%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#92400E" />
          </linearGradient>
          <radialGradient id={warmId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </radialGradient>
        </defs>
        {size !== 'small' && (
          <ellipse cx="70" cy="130" rx="50" ry="7" fill="#F59E0B" fillOpacity="0.4" />
        )}
        {flags.allowHeavyEffects && (
          <g
            className="badge-rays"
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          >
            <line x1="70" y1="2" x2="70" y2="12" stroke="#FDE68A" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="70" y1="126" x2="70" y2="136" stroke="#FDE68A" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="2" y1="64" x2="12" y2="64" stroke="#FFB95F" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="128" y1="64" x2="138" y2="64" stroke="#FFB95F" strokeWidth="2.5" strokeLinecap="round" />
          </g>
        )}
        <g fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.2">
          <ellipse cx="26" cy="92" rx="7" ry="4" transform="rotate(35 26 92)" />
          <ellipse cx="20" cy="79" rx="7" ry="4" transform="rotate(18 20 79)" />
          <ellipse cx="18" cy="64" rx="7" ry="4" transform="rotate(0 18 64)" />
          <ellipse cx="20" cy="49" rx="7" ry="4" transform="rotate(-18 20 49)" />
          <ellipse cx="26" cy="36" rx="7" ry="4" transform="rotate(-35 26 36)" />
          <ellipse cx="36" cy="25" rx="6" ry="3.5" transform="rotate(-50 36 25)" />
          <ellipse cx="114" cy="92" rx="7" ry="4" transform="rotate(-35 114 92)" />
          <ellipse cx="120" cy="79" rx="7" ry="4" transform="rotate(-18 120 79)" />
          <ellipse cx="122" cy="64" rx="7" ry="4" transform="rotate(0 122 64)" />
          <ellipse cx="120" cy="49" rx="7" ry="4" transform="rotate(18 120 49)" />
          <ellipse cx="114" cy="36" rx="7" ry="4" transform="rotate(35 114 36)" />
          <ellipse cx="104" cy="25" rx="6" ry="3.5" transform="rotate(50 104 25)" />
        </g>
        <circle cx="70" cy="64" r="39" fill="#0B1326" stroke={`url(#${goldId})`} strokeWidth="6.5" />
        <circle cx="70" cy="64" r="31" fill="#131B2E" stroke="#FDE68A" strokeWidth="2" />
        <circle cx="70" cy="64" r="24" fill={`url(#${warmId})`} />
        <text
          x="70"
          y="73"
          textAnchor="middle"
          fill="#FEF08A"
          fontFamily="Plus Jakarta Sans, sans-serif"
          fontWeight="800"
          fontSize="25"
          letterSpacing="1.5"
        >
          LEX
        </text>
        <polygon
          points="70,12 73,19 80,19 74,24 76,31 70,27 64,31 66,24 60,19 67,19"
          fill="#FEF08A"
          stroke="#92400E"
          strokeWidth="1.2"
        />
        <polygon
          points="27,64 33,58 39,64 33,70"
          fill="#4EDEA3"
          stroke="#ECFDF5"
          strokeWidth="1.5"
          className={flags.allowMediumEffects ? 'badge-sparkle' : undefined}
          style={flags.allowMediumEffects ? { transformBox: 'fill-box', transformOrigin: 'center' } : undefined}
        />
        <polygon
          points="101,64 107,58 113,64 107,70"
          fill="#4EDEA3"
          stroke="#ECFDF5"
          strokeWidth="1.5"
          className={flags.allowMediumEffects ? 'badge-sparkle-delay' : undefined}
          style={flags.allowMediumEffects ? { transformBox: 'fill-box', transformOrigin: 'center' } : undefined}
        />
        <path d="M40 102 H100 L94 118 H46 Z" fill="#DC2626" stroke="#FCA5A5" strokeWidth="2" strokeLinejoin="round" />
        <polygon points="70,104 72,109 77,109 73,112 74,117 70,114 66,117 67,112 63,109 68,109" fill="#FEF08A" />
      </svg>
    </div>
  );
}
