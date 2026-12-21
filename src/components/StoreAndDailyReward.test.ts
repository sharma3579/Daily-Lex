import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { sortStoreAvatars } from '../game/storeCatalog';

test('sortStoreAvatars places unowned coin avatars first, Star-locked second, and owned (including starters) last', () => {
  // Starter player owns only headset_boy + headset_girl
  const starterOrder = sortStoreAvatars(['headset_boy', 'headset_girl']).map((a) => a.id);
  assert.deepEqual(starterOrder, [
    'cyber_girl',
    'cyber_boy',
    'astronaut',
    'owl',
    'dragon_knight',
    'headset_boy',
    'headset_girl',
  ]);

  // Even if ownedAvatars omits starters, free starters always sit in the Owned group at bottom
  const emptyOrder = sortStoreAvatars([]).map((a) => a.id);
  assert.deepEqual(emptyOrder, [
    'cyber_girl',
    'cyber_boy',
    'astronaut',
    'owl',
    'dragon_knight',
    'headset_boy',
    'headset_girl',
  ]);

  // Immediately after buying cyber_girl, it moves from buy group to Owned group
  const afterBuyOrder = sortStoreAvatars(['headset_boy', 'headset_girl', 'cyber_girl']).map(
    (a) => a.id
  );
  assert.deepEqual(afterBuyOrder, [
    'cyber_boy',
    'astronaut',
    'owl',
    'dragon_knight',
    'headset_boy',
    'headset_girl',
    'cyber_girl',
  ]);
});

test('StoreScreen Avatars section is strictly buy-only with non-tappable Owned cards and no Active highlight', () => {
  const storeSource = readFileSync(resolve(process.cwd(), 'src/components/StoreScreen.tsx'), 'utf-8');

  assert.match(storeSource, /sortStoreAvatars\(profile\.ownedAvatars\)/);
  assert.match(storeSource, /aria-disabled="true"/);
  assert.match(storeSource, /canEquip:\s*false/);
  assert.doesNotMatch(storeSource, /onEquipAvatar\(avatar\.id\)/);
  assert.doesNotMatch(storeSource, /avatar equipped!/);

  const avatarsSectionStart = storeSource.indexOf('id="avatars-heading"');
  const avatarsSectionEnd = storeSource.indexOf('</section>', avatarsSectionStart);
  const avatarsSection = storeSource.slice(avatarsSectionStart, avatarsSectionEnd);
  assert.doesNotMatch(avatarsSection, /\bActive\b/);
  assert.doesNotMatch(avatarsSection, /profile\.activeAvatar/);
});

test('DailyRewardModal and TitleScreen derive displayed coin amounts from actual server result with ~1.2s confirmation hold', () => {
  const modalSource = readFileSync(
    resolve(process.cwd(), 'src/components/DailyRewardModal.tsx'),
    'utf-8'
  );
  const titleSource = readFileSync(
    resolve(process.cwd(), 'src/components/TitleScreen.tsx'),
    'utf-8'
  );

  // Modal stores and renders server-returned coinsAwarded
  assert.match(modalSource, /const \[creditedCoins, setCreditedCoins\] = useState<number \| null>\(null\)/);
  assert.match(modalSource, /setCreditedCoins\(result\.coinsAwarded\)/);
  assert.match(modalSource, /setCreditedCoins\(claimResult\.coinsAwarded\)/);
  assert.match(modalSource, /const displayedCoins = creditedCoins !== null \? creditedCoins : dayCoins/);
  assert.match(modalSource, /\+\{displayedCoins\}/);
  assert.match(modalSource, /Claimed \+\{displayedCoins\}/);
  assert.match(modalSource, /,\s*1200\)/);

  // TitleScreen returns actual server coinsAwarded and checks it for the 2x bonus toast
  assert.match(titleSource, /return \{ claimed: true, coinsAwarded: actualCoinsAwarded \}/);
  assert.match(titleSource, /actualCoinsAwarded > rewardCycle\.dayCoins/);
});
