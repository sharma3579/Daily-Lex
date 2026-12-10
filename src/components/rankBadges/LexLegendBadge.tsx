import React from 'react';
import { getRankBadgeAnimationFlags } from '../../game/rankBadgeHelpers';
import { RankEmblemProps, getBadgeSizeClasses } from './badgeTypes';

export function LexLegendBadge({ size = 'medium', locked = false, className }: RankEmblemProps) {
  const flags = getRankBadgeAnimationFlags(size, locked);
  const svgSizeClass = className ?? getBadgeSizeClasses(size);

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${
        locked ? 'opacity-60' : ''
      }`}
      data-rank-emblem="lex_legend"
    >
      {flags.allowSimpleGlow && size !== 'small' && (
        <div
          aria-hidden="true"
          className={`${
            flags.allowHeavyEffects ? 'badge-flame' : 'badge-glow'
          } pointer-events-none absolute w-[84%] h-[84%] rounded-full bg-orange-500/45 blur-2xl`}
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
            ? { filter: 'drop-shadow(0 0 4px rgba(249, 115, 22, 0.72))' }
            : undefined
        }
        fill="none"
        aria-hidden="true"
      >
        {size !== 'small' && (
          <ellipse cx="70" cy="128" rx="50" ry="8" fill="#EA580C" fillOpacity="0.4" />
        )}
        {flags.allowHeavyEffects && (
          <g
            className="badge-rays"
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          >
            <line x1="70" y1="2" x2="70" y2="14" stroke="#FB923C" strokeWidth="3" strokeLinecap="round" />
            <line x1="70" y1="126" x2="70" y2="138" stroke="#FB923C" strokeWidth="3" strokeLinecap="round" />
            <line x1="2" y1="70" x2="14" y2="70" stroke="#FFB95F" strokeWidth="3" strokeLinecap="round" />
            <line x1="126" y1="70" x2="138" y2="70" stroke="#FFB95F" strokeWidth="3" strokeLinecap="round" />
          </g>
        )}
        <path
          d="M38 50 L6 28 L14 54 L34 62 L14 70 L32 82 L40 82 Z"
          fill="#F59E0B"
          fillOpacity="0.4"
          stroke="#FDE68A"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M102 50 L134 28 L126 54 L106 62 L126 70 L108 82 L100 82 Z"
          fill="#F59E0B"
          fillOpacity="0.4"
          stroke="#FDE68A"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M52 32 L58 10 L70 24 L82 10 L88 32"
          fill="#EA580C"
          stroke="#FDBA74"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M70 28 L104 44 V76 C104 96 88 110 70 120 C52 110 36 96 36 76 V44 Z"
          fill="#0B1326"
          stroke="#FFB95F"
          strokeWidth="5"
          strokeLinejoin="round"
        />
        <path
          d="M70 36 L96 48 V74 C96 90 83 101 70 110 C57 101 44 90 44 74 V48 Z"
          fill="#171F33"
          stroke="#FB923C"
          strokeWidth="2.5"
        />
        <polygon points="70,22 76,28 70,34 64,28" fill="#EF4444" stroke="#FECACA" strokeWidth="1.5" />
        <text
          x="70"
          y="80"
          textAnchor="middle"
          fill="#FDE68A"
          fontFamily="Plus Jakarta Sans, sans-serif"
          fontWeight="800"
          fontSize="26"
          letterSpacing="1.5"
        >
          LEX
        </text>
        <circle
          cx="20"
          cy="20"
          r="2.5"
          fill="#FB923C"
          className={flags.allowMediumEffects ? 'badge-sparkle' : undefined}
          style={flags.allowMediumEffects ? { transformBox: 'fill-box', transformOrigin: 'center' } : undefined}
        />
      </svg>
    </div>
  );
}
