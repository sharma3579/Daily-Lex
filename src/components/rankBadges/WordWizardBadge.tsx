import React from 'react';
import { getRankBadgeAnimationFlags } from '../../game/rankBadgeHelpers';
import { RankEmblemProps, getBadgeSizeClasses } from './badgeTypes';

export function WordWizardBadge({ size = 'medium', locked = false, className }: RankEmblemProps) {
  const flags = getRankBadgeAnimationFlags(size, locked);
  const svgSizeClass = className ?? getBadgeSizeClasses(size);

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${
        locked ? 'opacity-60' : ''
      }`}
      data-rank-emblem="word_wizard"
    >
      {flags.allowSimpleGlow && size !== 'small' && (
        <div
          aria-hidden="true"
          className="badge-glow pointer-events-none absolute w-[78%] h-[78%] rounded-full bg-purple-500/35 blur-2xl"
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
            ? { filter: 'drop-shadow(0 0 4px rgba(168, 85, 247, 0.6))' }
            : undefined
        }
        fill="none"
        aria-hidden="true"
      >
        {size !== 'small' && (
          <ellipse cx="70" cy="128" rx="46" ry="7" fill="#A855F7" fillOpacity="0.35" />
        )}
        <polygon
          points="70,8 84,31 110,24 104,50 128,66 104,82 110,108 84,101 70,124 56,101 30,108 36,82 12,66 36,50 30,24 56,31"
          fill="#1E1B4B"
          stroke="#C084FC"
          strokeWidth="4.5"
          strokeLinejoin="round"
        />
        <circle cx="70" cy="66" r="38" fill="#0B1326" stroke="#60A5FA" strokeWidth="3" />
        <circle cx="70" cy="66" r="32" stroke="#A855F7" strokeOpacity="0.6" strokeWidth="1.5" strokeDasharray="4 5" />
        <path d="M70 28 L90 76 H50 Z" fill="#7C3AED" stroke="#DDD6FE" strokeWidth="2.5" strokeLinejoin="round" />
        <ellipse cx="70" cy="78" rx="30" ry="7" fill="#312E81" stroke="#60A5FA" strokeWidth="2.5" />
        <path d="M56 64 H84" stroke="#FFB95F" strokeWidth="3.5" />
        <circle cx="70" cy="52" r="5" fill="#60A5FA" />
        <g
          className={flags.allowHeavyEffects ? 'badge-orbit' : undefined}
          style={flags.allowHeavyEffects ? { transformBox: 'fill-box', transformOrigin: 'center' } : undefined}
        >
          <circle cx="24" cy="24" r="3" fill="#60A5FA" />
          <circle cx="116" cy="108" r="3" fill="#C084FC" />
        </g>
        {flags.allowMediumEffects && (
          <circle
            cx="114"
            cy="24"
            r="2.2"
            fill="#DDD6FE"
            className="badge-sparkle"
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          />
        )}
      </svg>
    </div>
  );
}
