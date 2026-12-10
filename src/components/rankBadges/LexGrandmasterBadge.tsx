import React, { useId } from 'react';
import { getRankBadgeAnimationFlags } from '../../game/rankBadgeHelpers';
import { RankEmblemProps, getBadgeSizeClasses } from './badgeTypes';

export function LexGrandmasterBadge({ size = 'medium', locked = false, className }: RankEmblemProps) {
  const uid = useId().replace(/:/g, '');
  const goldId = `ov-gm-gold-${uid}`;
  const coreId = `ov-gm-core-${uid}`;
  const flags = getRankBadgeAnimationFlags(size, locked);
  const svgSizeClass = className ?? getBadgeSizeClasses(size, true);

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${
        locked ? 'opacity-60' : ''
      }`}
      data-rank-emblem="lex_grandmaster"
    >
      {flags.allowSimpleGlow && size !== 'small' && (
        <>
          <div
            aria-hidden="true"
            className="badge-glow pointer-events-none absolute w-[88%] h-[88%] rounded-full bg-amber-400/45 blur-2xl"
          />
          <div
            aria-hidden="true"
            className="badge-glow pointer-events-none absolute w-[42%] h-[42%] rounded-full bg-white/45 blur-xl"
          />
        </>
      )}
      {flags.allowMediumEffects && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2 overflow-hidden rounded-full z-20"
        >
          <div className="badge-shine absolute inset-y-0 w-14 bg-white/25" />
        </div>
      )}
      <svg
        viewBox="0 0 240 180"
        className={`relative z-10 ${svgSizeClass} ${size === 'medium' || size === 'large' ? 'drop-shadow-xl' : ''}`}
        style={
          size === 'small' && flags.allowSimpleGlow
            ? { filter: 'drop-shadow(0 0 5px rgba(251, 191, 36, 0.8))' }
            : undefined
        }
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={goldId} x1="40" y1="10" x2="200" y2="170" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="45%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#92400E" />
          </linearGradient>
          <radialGradient id={coreId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="45%" stopColor="#FDE047" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </radialGradient>
        </defs>
        {size !== 'small' && (
          <ellipse cx="120" cy="168" rx="84" ry="8" fill="#F59E0B" fillOpacity="0.45" />
        )}
        {flags.allowHeavyEffects && (
          <g
            className="badge-rays"
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          >
            <line x1="120" y1="2" x2="120" y2="22" stroke="#FEF08A" strokeWidth="3" strokeLinecap="round" />
            <line x1="120" y1="158" x2="120" y2="178" stroke="#FEF08A" strokeWidth="3" strokeLinecap="round" />
            <line x1="20" y1="90" x2="40" y2="90" stroke="#FDE047" strokeWidth="3" strokeLinecap="round" />
            <line x1="200" y1="90" x2="220" y2="90" stroke="#FDE047" strokeWidth="3" strokeLinecap="round" />
            <line x1="46" y1="20" x2="62" y2="36" stroke="#FEF08A" strokeOpacity="0.7" strokeWidth="2" strokeLinecap="round" />
            <line x1="178" y1="144" x2="194" y2="160" stroke="#FEF08A" strokeOpacity="0.7" strokeWidth="2" strokeLinecap="round" />
            <line x1="194" y1="20" x2="178" y2="36" stroke="#FDE047" strokeOpacity="0.7" strokeWidth="2" strokeLinecap="round" />
            <line x1="62" y1="144" x2="46" y2="160" stroke="#FDE047" strokeOpacity="0.7" strokeWidth="2" strokeLinecap="round" />
          </g>
        )}
        <g className={flags.allowHeavyEffects ? 'badge-wing-light' : undefined}>
          <path d="M74 62 L10 24 L26 52 L74 72 Z" fill={`url(#${goldId})`} stroke="#FEF08A" strokeWidth="2" strokeLinejoin="round" />
          <path d="M74 72 L6 48 L24 72 L74 84 Z" fill={`url(#${goldId})`} stroke="#FEF08A" strokeWidth="2" strokeLinejoin="round" />
          <path d="M74 84 L12 72 L30 92 L74 96 Z" fill={`url(#${goldId})`} stroke="#FEF08A" strokeWidth="2" strokeLinejoin="round" />
          <path d="M74 96 L24 94 L42 110 L76 108 Z" fill={`url(#${goldId})`} stroke="#FEF08A" strokeWidth="2" strokeLinejoin="round" />
          <path d="M76 108 L38 114 L56 124 L80 118 Z" fill="#B45309" stroke="#FDE68A" strokeWidth="1.8" strokeLinejoin="round" />

          <path d="M166 62 L230 24 L214 52 L166 72 Z" fill={`url(#${goldId})`} stroke="#FEF08A" strokeWidth="2" strokeLinejoin="round" />
          <path d="M166 72 L234 48 L216 72 L166 84 Z" fill={`url(#${goldId})`} stroke="#FEF08A" strokeWidth="2" strokeLinejoin="round" />
          <path d="M166 84 L228 72 L210 92 L166 96 Z" fill={`url(#${goldId})`} stroke="#FEF08A" strokeWidth="2" strokeLinejoin="round" />
          <path d="M166 96 L216 94 L198 110 L164 108 Z" fill={`url(#${goldId})`} stroke="#FEF08A" strokeWidth="2" strokeLinejoin="round" />
          <path d="M164 108 L202 114 L184 124 L160 118 Z" fill="#B45309" stroke="#FDE68A" strokeWidth="1.8" strokeLinejoin="round" />
        </g>
        <path
          d="M80 48 L88 14 L104 32 L120 8 L136 32 L152 14 L160 48 Z"
          fill={`url(#${goldId})`}
          stroke="#FEF08A"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <rect x="82" y="42" width="76" height="8" rx="3" fill="#B45309" stroke="#FEF08A" strokeWidth="1.8" />
        <polygon
          points="120,16 127,25 120,34 113,25"
          fill="#FFFFFF"
          stroke="#BAE6FD"
          strokeWidth="1.5"
          className={flags.allowMediumEffects ? 'badge-sparkle' : undefined}
          style={flags.allowMediumEffects ? { transformBox: 'fill-box', transformOrigin: 'center' } : undefined}
        />
        <circle
          cx="96"
          cy="34"
          r="4"
          fill="#EF4444"
          stroke="#FECACA"
          strokeWidth="1.2"
          className={flags.allowMediumEffects ? 'badge-sparkle-delay' : undefined}
          style={flags.allowMediumEffects ? { transformBox: 'fill-box', transformOrigin: 'center' } : undefined}
        />
        <circle
          cx="144"
          cy="34"
          r="4"
          fill="#3B82F6"
          stroke="#DBEAFE"
          strokeWidth="1.2"
          className={flags.allowMediumEffects ? 'badge-sparkle' : undefined}
          style={flags.allowMediumEffects ? { transformBox: 'fill-box', transformOrigin: 'center' } : undefined}
        />
        <path
          d="M120 46 L168 64 V102 C168 128 146 146 120 158 C94 146 72 128 72 102 V64 Z"
          fill="#0B1326"
          stroke={`url(#${goldId})`}
          strokeWidth="6"
          strokeLinejoin="round"
        />
        <path
          d="M120 55 L158 69 V101 C158 122 140 137 120 147 C100 137 82 122 82 101 V69 Z"
          fill="#171F33"
          stroke="#FEF08A"
          strokeWidth="2"
        />
        <circle cx="120" cy="100" r="32" fill={`url(#${coreId})`} />
        <text
          x="120"
          y="110"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="Plus Jakarta Sans, sans-serif"
          fontWeight="800"
          fontSize="32"
          letterSpacing="2"
        >
          LEX
        </text>
        <path d="M58 142 H182 L172 160 H68 Z" fill="#92400E" stroke="#FEF08A" strokeWidth="2.2" strokeLinejoin="round" />
        <polygon points="120,145 125,151 120,157 115,151" fill="#FEF08A" />
        {flags.allowHeavyEffects && (
          <g
            className="badge-orbit"
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          >
            <circle cx="44" cy="26" r="3.5" fill="#FEF08A" />
            <circle cx="196" cy="150" r="3.5" fill="#FFFFFF" />
            <circle cx="196" cy="26" r="3" fill="#4EDEA3" />
          </g>
        )}
      </svg>
    </div>
  );
}
