import type { RankBadgeSize } from '../../game/rankBadgeHelpers';

export interface RankEmblemProps {
  size?: RankBadgeSize;
  locked?: boolean;
  className?: string;
}

export function getBadgeSizeClasses(size: RankBadgeSize, isWideGrandmaster = false): string {
  if (size === 'small') {
    return isWideGrandmaster ? 'w-7 h-5' : 'w-5 h-5';
  }
  if (size === 'large') {
    return isWideGrandmaster ? 'w-56 h-[168px]' : 'w-40 h-40';
  }
  return isWideGrandmaster ? 'w-32 h-24' : 'w-28 h-28';
}
