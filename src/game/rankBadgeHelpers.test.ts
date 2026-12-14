import test from 'node:test';
import assert from 'node:assert/strict';
import { RANKS_CONFIG } from './coinEconomyConfig';
import {
  formatRankLevelRange,
  getNextRankMilestone,
  getRankBadgeAnimationFlags,
  getRankOverviewItems,
  resolveRankConfig,
} from './rankBadgeHelpers';

test('resolveRankConfig maps all 11 level boundaries accurately', () => {
  const boundaryExpectations: [number, string][] = [
    [1, 'newbie'],
    [5, 'newbie'],
    [6, 'learner'],
    [10, 'learner'],
    [11, 'scholar'],
    [15, 'scholar'],
    [16, 'wordsmith'],
    [20, 'wordsmith'],
    [21, 'word_wizard'],
    [30, 'word_wizard'],
    [31, 'word_master'],
    [40, 'word_master'],
    [41, 'mastermind'],
    [50, 'mastermind'],
    [51, 'lex_master'],
    [60, 'lex_master'],
    [61, 'lex_champion'],
    [70, 'lex_champion'],
    [71, 'lex_legend'],
    [85, 'lex_legend'],
    [86, 'lex_grandmaster'],
    [100, 'lex_grandmaster'],
  ];

  for (const [level, expectedId] of boundaryExpectations) {
    assert.equal(resolveRankConfig({ level }).id, expectedId, `Level ${level} should map to ${expectedId}`);
  }
});

test('resolveRankConfig clamps invalid levels and supports explicit rank override', () => {
  assert.equal(resolveRankConfig({ level: -5 }).id, 'newbie');
  assert.equal(resolveRankConfig({ level: 999 }).id, 'lex_grandmaster');
  assert.equal(resolveRankConfig({ rank: 'lex_champion', level: 1 }).id, 'lex_champion');
});

test('getRankOverviewItems marks unlocked, current, locked, and isNext across all 11 ranks', () => {
  const scholarView = getRankOverviewItems(12);
  assert.equal(scholarView.length, RANKS_CONFIG.length);
  assert.equal(scholarView[0].status, 'unlocked'); // Newbie
  assert.equal(scholarView[0].isNext, false);
  assert.equal(scholarView[1].status, 'unlocked'); // Learner
  assert.equal(scholarView[1].isNext, false);
  assert.equal(scholarView[2].status, 'current');  // Scholar (L11-15)
  assert.equal(scholarView[2].isNext, false);
  assert.equal(scholarView[3].status, 'locked');   // Wordsmith (next rank)
  assert.equal(scholarView[3].isNext, true);
  assert.equal(scholarView[4].status, 'locked');   // Word Wizard (later rank)
  assert.equal(scholarView[4].isNext, false);
  assert.equal(scholarView[10].status, 'locked');  // Lex Grandmaster
  assert.equal(scholarView[10].isNext, false);
  assert.equal(scholarView[2].levelRangeLabel, 'L11–15');

  const maxView = getRankOverviewItems(100);
  assert.equal(maxView.filter((i) => i.status === 'unlocked').length, 10);
  assert.equal(maxView[10].status, 'current');
  assert.equal(maxView.every((i) => !i.isNext), true);
  assert.equal(maxView[10].levelRangeLabel, 'L86–100');
  assert.equal(formatRankLevelRange(RANKS_CONFIG[0]), 'L1–5');
});

test('getNextRankMilestone returns next rank unlock level and completion rewards or MAX at Lex Grandmaster', () => {
  const newbie = getNextRankMilestone(1);
  assert.equal(newbie.isMaxRank, false);
  assert.equal(newbie.currentRank.id, 'newbie');
  assert.equal(newbie.nextRank?.id, 'learner');
  assert.equal(newbie.unlockLevel, 6);
  assert.equal(newbie.bonusXp, 75);
  assert.equal(newbie.bonusCoins, 50);

  const wordsmith = getNextRankMilestone(18);
  assert.equal(wordsmith.isMaxRank, false);
  assert.equal(wordsmith.currentRank.id, 'wordsmith');
  assert.equal(wordsmith.nextRank?.id, 'word_wizard');
  assert.equal(wordsmith.unlockLevel, 21);
  assert.equal(wordsmith.bonusXp, 125);
  assert.equal(wordsmith.bonusCoins, 150);

  const grandmaster = getNextRankMilestone(86);
  assert.equal(grandmaster.isMaxRank, true);
  assert.equal(grandmaster.currentRank.id, 'lex_grandmaster');
  assert.equal(grandmaster.nextRank, null);
  assert.equal(grandmaster.unlockLevel, null);
});

test('getRankBadgeAnimationFlags disables heavy effects at small size and all effects when locked', () => {
  const smallActive = getRankBadgeAnimationFlags('small', false);
  assert.equal(smallActive.allowSimpleGlow, true);
  assert.equal(smallActive.allowMediumEffects, false);
  assert.equal(smallActive.allowHeavyEffects, false);

  const medActive = getRankBadgeAnimationFlags('medium', false);
  assert.equal(medActive.allowSimpleGlow, true);
  assert.equal(medActive.allowMediumEffects, true);
  assert.equal(medActive.allowHeavyEffects, true);

  const lockedLarge = getRankBadgeAnimationFlags('large', true);
  assert.equal(lockedLarge.allowSimpleGlow, false);
  assert.equal(lockedLarge.allowMediumEffects, false);
  assert.equal(lockedLarge.allowHeavyEffects, false);
});
