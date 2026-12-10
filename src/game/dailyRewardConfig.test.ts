import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DAILY_REWARD_COINS,
  DAILY_REWARD_DAYS,
  TODAY_DAILY_REWARD_COINS,
  TODAY_DAILY_REWARD_DOUBLE_COINS,
  getDailyRewardAmount,
  resolveDailyRewardCycle,
} from './dailyRewardConfig';

test('Today-only daily reward yields 30 coins 1x, 60 coins 2x with ad, and 0 XP', () => {
  assert.equal(TODAY_DAILY_REWARD_COINS, 30);
  assert.equal(TODAY_DAILY_REWARD_DOUBLE_COINS, 60);
  assert.equal(getDailyRewardAmount(1, false), 30);
  assert.equal(getDailyRewardAmount(1, true), 60);

  for (const day of DAILY_REWARD_DAYS) {
    assert.equal(DAILY_REWARD_COINS[day], 30);
    assert.equal(getDailyRewardAmount(day, false), 30);
    assert.equal(getDailyRewardAmount(day, true), 60);
  }
});

test('resolveDailyRewardCycle always resolves Today card without multi-day escalation', () => {
  const unclaimed = resolveDailyRewardCycle(
    { lastClaimDateKey: null, lastClaimedDay: 0 },
    '2026-12-07'
  );
  assert.equal(unclaimed.activeDay, 1);
  assert.equal(unclaimed.claimedToday, false);
  assert.deepEqual(unclaimed.completedDays, []);
  assert.equal(unclaimed.dayCoins, 30);
  assert.equal(unclaimed.doubleCoins, 60);
  assert.equal(unclaimed.xpReward, 0);

  // Previous day claim still offers Today's unified 30c/60c reward
  const nextCalendarDay = resolveDailyRewardCycle(
    { lastClaimDateKey: '2026-12-06', lastClaimedDay: 5 },
    '2026-12-07'
  );
  assert.equal(nextCalendarDay.activeDay, 1);
  assert.equal(nextCalendarDay.claimedToday, false);
  assert.deepEqual(nextCalendarDay.completedDays, []);
  assert.equal(nextCalendarDay.dayCoins, 30);
  assert.equal(nextCalendarDay.doubleCoins, 60);
});

test('resolveDailyRewardCycle marks Today claimed when already claimed today or via external flag', () => {
  const claimedViaRecord = resolveDailyRewardCycle(
    { lastClaimDateKey: '2026-12-07', lastClaimedDay: 1 },
    '2026-12-07'
  );
  assert.equal(claimedViaRecord.activeDay, 1);
  assert.equal(claimedViaRecord.claimedToday, true);
  assert.deepEqual(claimedViaRecord.completedDays, [1]);

  const claimedExternally = resolveDailyRewardCycle(
    { lastClaimDateKey: null, lastClaimedDay: 0 },
    '2026-12-07',
    true
  );
  assert.equal(claimedExternally.claimedToday, true);
  assert.deepEqual(claimedExternally.completedDays, [1]);
});
