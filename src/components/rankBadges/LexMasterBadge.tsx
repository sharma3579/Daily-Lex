import React, { useId } from 'react';
import { getRankBadgeAnimationFlags } from '../../game/rankBadgeHelpers';
import { RankEmblemProps, getBadgeSizeClasses } from './badgeTypes';

export function LexMasterBadge({ size = 'medium', locked = false, className }: RankEmblemProps) {
  const uid = useId().replace(/:/g, '');
  const silverId = `g8-silver-${uid}`;
  const cyanId = `g8-cyan-${uid}`;
  const flags = getRankBadgeAnimationFlags(size, locked);
  const svgSizeClass = className ?? getBadgeSizeClasses(size);

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${
        locked ? 'opacity-60' : ''
      }`}
      data-rank-emblem="lex_master"
    >
      {flags.allowSimpleGlow && size !== 'small' && (
        <div
          aria-hidden="true"
          className="badge-glow pointer-events-none absolute w-[84%] h-[84%] rounded-full bg-sky-300/35 blur-2xl"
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
            ? { filter: 'drop-shadow(0 0 4px rgba(56, 189, 248, 0.65))' }
            : undefined
        }
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={silverId} x1="20" y1="10" x2="120" y2="125" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="45%" stopColor="#CBD5E1" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
          <radialGradient id={cyanId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
          </radialGradient>
        </defs>
        {size !== 'small' && (
          <ellipse cx="70" cy="130" rx="48" ry="7" fill="#38BDF8" fillOpacity="0.35" />
        )}
        {flags.allowHeavyEffects && (
          <g
            className="badge-rays"
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          >
            <line x1="70" y1="2" x2="70" y2="14" stroke="#F8FAFC" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="70" y1="126" x2="70" y2="138" stroke="#F8FAFC" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="2" y1="68" x2="14" y2="68" stroke="#22D3EE" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="126" y1="68" x2="138" y2="68" stroke="#22D3EE" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="20" y1="18" x2="28" y2="26" stroke="#38BDF8" strokeOpacity="0.65" strokeWidth="2" strokeLinecap="round" />
            <line x1="112" y1="110" x2="120" y2="118" stroke="#38BDF8" strokeOpacity="0.65" strokeWidth="2" strokeLinecap="round" />
          </g>
        )}
        <path
          d="M26 52 L6 42 L14 62 L26 68 Z"
          fill={`url(#${silverId})`}
          stroke="#F8FAFC"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M26 68 L10 66 L18 82 L28 84 Z"
          fill="#94A3B8"
          stroke="#E2E8F0"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M114 52 L134 42 L126 62 L114 68 Z"
          fill={`url(#${silverId})`}
          stroke="#F8FAFC"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M114 68 L130 66 L122 82 L112 84 Z"
          fill="#94A3B8"
          stroke="#E2E8F0"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <polygon
          points="70,14 116,40 116,92 70,118 24,92 24,40"
          fill="#0B1326"
          stroke={`url(#${silverId})`}
          strokeWidth="6.5"
          strokeLinejoin="round"
        />
        <polygon
          points="70,22 108,44 108,88 70,110 32,88 32,44"
          fill="#131B2E"
          stroke="#38BDF8"
          strokeWidth="2"
        />
        <circle cx="70" cy="66" r="30" fill="#060E20" stroke="#94A3B8" strokeWidth="1.5" strokeDasharray="3 3" />
        <circle cx="70" cy="66" r="24" fill={`url(#${cyanId})`} />
        <text
          x="70"
          y="75"
          textAnchor="middle"
          fill="#F1F5F9"
          fontFamily="Plus Jakarta Sans, sans-serif"
          fontWeight="800"
          fontSize="25"
          letterSpacing="1.5"
        >
          LEX
        </text>
        <polygon points="70,7 78,16 70,25 62,16" fill="#38BDF8" stroke="#E0F2FE" strokeWidth="1.8" />
        <polygon
          points="24,40 29,44 24,48 19,44"
          fill="#22D3EE"
          stroke="#ECFEFF"
          strokeWidth="1.2"
          className={flags.allowMediumEffects ? 'badge-sparkle' : undefined}
          style={flags.allowMediumEffects ? { transformBox: 'fill-box', transformOrigin: 'center' } : undefined}
        />
        <polygon
          points="116,40 121,44 116,48 111,44"
          fill="#22D3EE"
          stroke="#ECFEFF"
          strokeWidth="1.2"
          className={flags.allowMediumEffects ? 'badge-sparkle-delay' : undefined}
          style={flags.allowMediumEffects ? { transformBox: 'fill-box', transformOrigin: 'center' } : undefined}
        />
        <path d="M44 112 H96 L90 124 H50 Z" fill="#64748B" stroke="#E2E8F0" strokeWidth="2" strokeLinejoin="round" />
        <circle
          cx="22"
          cy="24"
          r="2"
          fill="#38BDF8"
          className={flags.allowMediumEffects ? 'badge-sparkle' : undefined}
          style={flags.allowMediumEffects ? { transformBox: 'fill-box', transformOrigin: 'center' } : undefined}
        />
      </svg>
    </div>
  );
}
