import {
  COIN_ECONOMY_CONFIG,
  getLevelUpCoinsForLevel,
  getXpForLevelStep,
} from './coinEconomyConfig';

/**
 * Level Up popup & progression reward constants sourced from COIN_ECONOMY_CONFIG.
 */
export const LEVEL_UP_CONFIG = {
  nextLevelXpTarget: getXpForLevelStep(COIN_ECONOMY_CONFIG.levelUp.previewLevel),
  levelUpCoinReward: getLevelUpCoinsForLevel(COIN_ECONOMY_CONFIG.levelUp.previewLevel),
  previewLevel: COIN_ECONOMY_CONFIG.levelUp.previewLevel,
  previewCurrentXp: COIN_ECONOMY_CONFIG.levelUp.previewCurrentXp,
} as const;
