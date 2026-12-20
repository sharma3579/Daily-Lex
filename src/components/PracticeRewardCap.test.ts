import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function readProjectFile(relPath: string): string {
  return readFileSync(resolve(process.cwd(), relPath), 'utf-8');
}

test('practice_reward_cap_schema.sql enforces IST 30/day cap safely with zero DROP/TRUNCATE/DELETE and non-blocking 5s gap', () => {
  const sql = readProjectFile('supabase/practice_reward_cap_schema.sql');
  const executableSql = sql
    .replace(/--.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');

  // Safety rules
  assert.doesNotMatch(executableSql, /\bDROP\s+TABLE\b/i);
  assert.doesNotMatch(executableSql, /\bDROP\s+COLUMN\b/i);
  assert.doesNotMatch(executableSql, /\bDROP\s+FUNCTION\b/i);
  assert.doesNotMatch(executableSql, /\bTRUNCATE\b/i);
  assert.doesNotMatch(executableSql, /\bDELETE\s+FROM\b/i);
  assert.match(executableSql, /CREATE OR REPLACE FUNCTION public\.record_practice_action/i);
  assert.match(executableSql, /NOTIFY pgrst, 'reload schema';/);

  // Single cap constant + IST midnight reset
  assert.match(executableSql, /c_daily_reward_cap\s+constant\s+integer\s*:=\s*30;/);
  assert.match(executableSql, /AT TIME ZONE 'Asia\/Kolkata'/);
  assert.doesNotMatch(executableSql, /interval '24 hours'/i);

  // Non-blocking 5s reward gap (no exception raised)
  assert.doesNotMatch(executableSql, /RAISE EXCEPTION 'practice_rate_limited'/i);
  assert.match(executableSql, /'rateLimited',\s*true/);

  // Explicit reward status fields returned
  assert.match(executableSql, /'rewarded',\s*true/);
  assert.match(executableSql, /'rewarded',\s*false/);
  assert.match(executableSql, /'capReached',\s*true/);
  assert.match(executableSql, /'rewardsRemainingToday'/);
  assert.match(executableSql, /'dailyCap',\s*c_daily_reward_cap/);
});

test('OutcomeModal displays exact post-cap message only after Practice cap and shows no pre-cap counter', () => {
  const modalSource = readProjectFile('src/components/GameModals.tsx');
  assert.match(modalSource, /mode === 'practice' && practiceRewardCapReached/);
  assert.match(modalSource, /data-testid="practice-reward-cap-message"/);
  assert.match(modalSource, /Keep practicing, rewards return tomorrow/);
  assert.doesNotMatch(modalSource, /rewardsRemainingToday/);
});

test('useDailyLexState and App.tsx trust server rewarded/capReached response before showing rewards or popups', () => {
  const hookSource = readProjectFile('src/hooks/useDailyLexState.ts');
  const appSource = readProjectFile('src/App.tsx');

  assert.match(hookSource, /if \(res\.rewarded !== false\)/);
  assert.match(hookSource, /const merged = mergeRemotePlayerProfile\(res\.player, current\);/);
  assert.match(hookSource, /capReached:\s*res\.capReached/);
  assert.match(hookSource, /rewarded:\s*res\.rewarded/);

  assert.match(
    appSource,
    /const capReached = Boolean\(remoteRewards\?\.capReached && remoteRewards\.rewarded === false\);/
  );
  assert.match(
    appSource,
    /practiceRewardCapReached=\{mode === 'practice' && Boolean\(lastOutcomeReward\.capReached\)\}/
  );
});
