import React from 'react';
import { Check, Lock } from 'lucide-react';
import type { RankId } from '../game/coinEconomyConfig';
import {
  RankBadgeSize,
  resolveRankConfig,
} from '../game/rankBadgeHelpers';
import {
  LearnerBadge,
  LexChampionBadge,
  LexGrandmasterBadge,
  LexLegendBadge,
  LexMasterBadge,
  MastermindBadge,
  NewbieBadge,
  ScholarBadge,
  WordMasterBadge,
  WordWizardBadge,
  WordsmithBadge,
} from './rankBadges';

export interface RankBadgeProps {
  rank?: RankId;
  level?: number;
  size?: RankBadgeSize;
  locked?: boolean;
  done?: boolean;
  showLockBadge?: boolean;
  className?: string;
}

function renderBadgeByRankId(
  rankId: RankId,
  size: RankBadgeSize,
  locked: boolean,
  className?: string
) {
  switch (rankId) {
    case 'newbie':
      return <NewbieBadge size={size} locked={locked} className={className} />;
    case 'learner':
      return <LearnerBadge size={size} locked={locked} className={className} />;
    case 'scholar':
      return <ScholarBadge size={size} locked={locked} className={className} />;
    case 'wordsmith':
      return <WordsmithBadge size={size} locked={locked} className={className} />;
    case 'word_wizard':
      return <WordWizardBadge size={size} locked={locked} className={className} />;
    case 'word_master':
      return <WordMasterBadge size={size} locked={locked} className={className} />;
    case 'mastermind':
      return <MastermindBadge size={size} locked={locked} className={className} />;
    case 'lex_master':
      return <LexMasterBadge size={size} locked={locked} className={className} />;
    case 'lex_champion':
      return <LexChampionBadge size={size} locked={locked} className={className} />;
    case 'lex_legend':
      return <LexLegendBadge size={size} locked={locked} className={className} />;
    case 'lex_grandmaster':
      return <LexGrandmasterBadge size={size} locked={locked} className={className} />;
  }
}

export function RankBadge({
  rank,
  level,
  size = 'medium',
  locked = false,
  done = false,
  showLockBadge,
  className,
}: RankBadgeProps) {
  const resolved = resolveRankConfig({ rank, level });
  const renderLock = showLockBadge ?? (locked && size !== 'small');
  const renderDone = done && !locked && size !== 'small';

  return (
    <span
      className="relative inline-flex items-center justify-center shrink-0"
      data-testid={`rank-badge-${resolved.id}`}
      data-rank-id={resolved.id}
      data-rank-size={size}
      data-rank-locked={locked ? 'true' : 'false'}
      data-rank-done={renderDone ? 'true' : 'false'}
    >
      {renderBadgeByRankId(resolved.id, size, locked, className)}
      {locked && renderLock && (
        <span
          aria-label="Locked rank"
          className="absolute bottom-1 right-1 z-20 inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#0B1326]/90 border border-[#6F778E]/70 text-[#A3ABC4] shadow-md pointer-events-none"
        >
          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
        </span>
      )}
      {renderDone && (
        <span
          data-testid={`rank-done-${resolved.id}`}
          aria-label="Done"
          title="Done"
          className="absolute bottom-1 right-1 z-20 inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#0B1326]/95 border border-[#4EDEA3]/75 text-[#4EDEA3] shadow-md pointer-events-none"
        >
          <Check className="w-3.5 h-3.5 stroke-[2.75]" aria-hidden="true" />
        </span>
      )}
    </span>
  );
}
