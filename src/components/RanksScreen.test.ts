import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function readComponent(relPath: string): string {
  return readFileSync(resolve(process.cwd(), relPath), 'utf-8');
}

test('TitleScreen keeps top rank badge tappable, removes Home XP bar and Rankings button, and makes Practice Mode full width', () => {
  const source = readComponent('src/components/TitleScreen.tsx');

  assert.match(source, /onOpenRanks\?:\s*\(\)\s*=>\s*void/);
  assert.match(source, /<button[\s\S]*?data-testid="title-rank"[\s\S]*?onClick=\{\(\)\s*=>\s*onOpenRanks\?\.\(\)\}/);
  assert.doesNotMatch(source, /data-testid="home-xp-section"/);
  assert.doesNotMatch(source, /data-testid="home-rank-name"/);
  assert.doesNotMatch(source, /data-testid="home-xp-bar"/);
  assert.match(source, /Next puzzle in/);
  assert.match(source, /-Day Milestone/);
  assert.doesNotMatch(source, />Rankings</);
  assert.match(source, /className="w-full inline-flex items-center justify-center[\s\S]*?<span>Play Practice Mode<\/span>/);
  assert.doesNotMatch(source, /Type or tap letters · Enter to submit · Backspace to delete/);
  assert.match(source, /data-testid="nav-leaderboard-tab"[\s\S]*?onClick=\{onOpenLeaderboard\}/);
});

test('ProfileScreen uses a centered 3-part top row with avatar left, name+UID middle, and larger stacked animated rank badge tile right', () => {
  const source = readComponent('src/components/ProfileScreen.tsx');

  assert.doesNotMatch(source, /profile-rank-card/);
  assert.doesNotMatch(source, /View Ranks/);

  const articleStart = source.indexOf('<article className="relative px-3.5 py-4 sm:px-4');
  const progressStart = source.indexOf('{/* Level XP Progress Bar */}');
  assert.ok(articleStart !== -1 && progressStart > articleStart);
  const topRow = source.slice(articleStart, progressStart);

  // Vertically centered row with rigid outer columns and flexible truncating center
  assert.match(topRow, /flex items-center gap-2\.5 sm:gap-3/);
  assert.match(topRow, /flex-1 min-w-0 flex flex-col justify-center gap-1/);
  assert.match(topRow, /\{displayName\}[\s\S]*?data-testid="profile-uid-row"/);
  assert.match(topRow, /font-home-headline[\s\S]*?truncate/);

  // Rank tile is a sibling AFTER the closed middle column (not nested below UID)
  const uidRowIdx = topRow.indexOf('data-testid="profile-uid-row"');
  const middleCloseIdx = topRow.indexOf('{/* 3. Larger Stacked Animated Rank Badge Tile */}');
  const rankBtnIdx = topRow.indexOf('data-testid="profile-rank-badge"');
  assert.ok(uidRowIdx !== -1 && middleCloseIdx > uidRowIdx && rankBtnIdx > middleCloseIdx);

  // Tappable rounded tile stacked vertically with ~48px animated medium emblem
  assert.match(source, /<button[\s\S]*?data-testid="profile-rank-badge"[\s\S]*?onOpenRanks\?\.\(\)/);
  assert.match(topRow, /shrink-0 relative overflow-hidden flex flex-col items-center justify-center/);
  assert.match(topRow, /<RankBadge[\s\S]*?level=\{levelInfo\.level\}[\s\S]*?size="medium"[\s\S]*?w-12 h-12/);
  assert.doesNotMatch(topRow, /size="small"/);
});

test('RanksScreen implements default player progress view and 11-tier View All grid', () => {
  const source = readComponent('src/components/RanksScreen.tsx');

  // Default overview view: large current badge, XP bar, next milestone / MAX state, View All CTA
  assert.match(source, /data-testid="ranks-current-hero"/);
  assert.match(source, /size="large"/);
  assert.match(source, /data-testid="ranks-xp-card"/);
  assert.match(source, /data-testid="ranks-next-milestone-card"/);
  assert.match(source, /data-testid="ranks-milestone-max"/);
  assert.match(source, /data-testid="ranks-view-all-btn"/);
  assert.match(source, /View All/);

  // View All grid: Back to overview, Home button, 2-col grid, current bigger + glow, Done tick, Lock badge, next-rank-only rewards
  assert.match(source, /data-testid="ranks-all-back-btn"/);
  assert.match(source, /data-testid="ranks-home-btn"/);
  assert.match(source, /data-testid="ranks-all-grid"/);
  assert.match(source, /grid-cols-2/);
  assert.match(source, /col-span-2/);
  assert.match(source, /done=\{isPassed\}/);
  assert.match(source, /locked=\{isLocked\}/);
  assert.match(source, /showLockBadge=\{isLocked\}/);
  assert.match(source, /isNext && !milestone\.isMaxRank/);
});

test('App.tsx wires Rank screen origin back to Title or Profile and handles View All back navigation', () => {
  const source = readComponent('src/App.tsx');

  assert.match(source, /const\s+\[ranksOrigin,\s*setRanksOrigin\]\s*=\s*useState<'title'\s*\|\s*'profile'>\('title'\)/);
  assert.match(source, /const\s+\[ranksSubView,\s*setRanksSubView\]\s*=\s*useState<RanksSubView>\('overview'\)/);
  assert.match(source, /onOpenRanks=\{\(\)\s*=>\s*openRanks\('title'\)\}/);
  assert.match(source, /onOpenRanks=\{\(\)\s*=>\s*openRanks\('profile'\)\}/);
  assert.match(source, /onBack=\{\(\)\s*=>\s*setGameStatus\(ranksOrigin\)\}/);
  assert.match(source, /onBackToHome=\{\(\)\s*=>\s*setGameStatus\('title'\)\}/);
});
