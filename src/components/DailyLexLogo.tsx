import React from 'react';

interface DailyLexLogoProps {
  className?: string;
  size?: 'default' | 'sm';
}

export function DailyLexLogo({ className = '', size = 'default' }: DailyLexLogoProps) {
  const isSmall = size === 'sm';
  const outerSize = isSmall
    ? 'w-8 h-8 rounded-[10px] p-1 gap-0.5 shadow-sm'
    : 'w-12 h-12 rounded-[16px] p-1.5 gap-1 shadow-lg';
  const tileRadius = isSmall ? 'rounded-[4px]' : 'rounded-[6px]';
  const letterText = isSmall ? 'text-[8px]' : 'text-[11px]';

  return (
    <div
      data-testid="dailylex-logo"
      aria-hidden="true"
      className={`${outerSize} bg-[#131B2E]/95 border border-[#283044] grid grid-cols-2 shrink-0 ${className}`.trim()}
    >
      <div
        className={`${tileRadius} bg-[#10B981] border border-[#4EDEA3]/50 flex items-center justify-center font-home-headline font-extrabold ${letterText} leading-none text-[#002113]`}
      >
        D
      </div>
      <div className={`${tileRadius} bg-[#2D3449] border border-[#6F778E]/30`} />
      <div className={`${tileRadius} bg-[#2D3449] border border-[#6F778E]/30`} />
      <div
        className={`${tileRadius} bg-[#F59E0B] border border-[#FFB95F]/50 flex items-center justify-center font-home-headline font-extrabold ${letterText} leading-none text-[#2A1700]`}
      >
        L
      </div>
    </div>
  );
}
