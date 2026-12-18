import React from 'react';

interface DailyLexLogoProps {
  className?: string;
}

export function DailyLexLogo({ className = '' }: DailyLexLogoProps) {
  return (
    <div
      data-testid="dailylex-logo"
      aria-hidden="true"
      className={`w-12 h-12 rounded-[16px] bg-[#131B2E]/95 border border-[#283044] p-1.5 grid grid-cols-2 gap-1 shadow-lg shrink-0 ${className}`.trim()}
    >
      <div className="rounded-[6px] bg-[#10B981] border border-[#4EDEA3]/50 flex items-center justify-center font-home-headline font-extrabold text-[11px] leading-none text-[#002113]">
        D
      </div>
      <div className="rounded-[6px] bg-[#2D3449] border border-[#6F778E]/30" />
      <div className="rounded-[6px] bg-[#2D3449] border border-[#6F778E]/30" />
      <div className="rounded-[6px] bg-[#F59E0B] border border-[#FFB95F]/50 flex items-center justify-center font-home-headline font-extrabold text-[11px] leading-none text-[#2A1700]">
        L
      </div>
    </div>
  );
}
