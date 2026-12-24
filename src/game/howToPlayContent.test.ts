import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  HOW_TO_PLAY_COINS_EARN,
  HOW_TO_PLAY_COINS_SPEND,
  HOW_TO_PLAY_HINTS_BULLETS,
  HOW_TO_PLAY_PRACTICE_BULLETS,
  HOW_TO_PLAY_SAMPLE_WORD_TILES,
  HOW_TO_PLAY_STREAK_BULLETS,
  HOW_TO_PLAY_TILE_MEANINGS,
  HOW_TO_PLAY_TOPICS,
  HOW_TO_PLAY_TOPIC_1_BULLETS,
  getHowToPlayTopic,
} from './howToPlayContent';
import { resolveTilePalette } from '../services/settings/settingsPreferences';

function readProjectFile(relPath: string): string {
  return readFileSync(resolve(process.cwd(), relPath), 'utf-8');
}

const FORBIDDEN_COLOR_NAMES =
  /\b(green|amber|slate|teal|blue|lime|mint|gold|orange|coral|violet|charcoal|navy|graphite)\b/i;

test('How to Play topic list has the exact 6 numbered topics in order', () => {
  assert.deepEqual(
    HOW_TO_PLAY_TOPICS.map((t) => ({ number: t.number, id: t.id, title: t.title })),
    [
      { number: 1, id: 'how-to-play', title: 'How to Play' },
      { number: 2, id: 'tile-colors', title: 'Tile Colors' },
      { number: 3, id: 'hints', title: 'Hints' },
      { number: 4, id: 'practice-rewards', title: 'Practice Mode and Rewards' },
      { number: 5, id: 'coins', title: 'Coins' },
      { number: 6, id: 'streak', title: 'Streak' },
    ]
  );

  assert.equal(getHowToPlayTopic('hints').title, 'Hints');
  assert.equal(getHowToPlayTopic('streak').number, 6);
});

test('Topic 1 uses PLANT example word with P/L correct, A misplaced, N/T absent', () => {
  assert.equal(
    HOW_TO_PLAY_SAMPLE_WORD_TILES.map((t) => t.letter).join(''),
    'PLANT'
  );
  assert.deepEqual(
    HOW_TO_PLAY_SAMPLE_WORD_TILES.map((t) => t.state),
    ['correct', 'correct', 'misplaced', 'absent', 'absent']
  );

  const joined = HOW_TO_PLAY_TOPIC_1_BULLETS.join(' ');
  assert.match(joined, /5-letter English word/);
  assert.match(joined, /6 tries/);
  assert.match(joined, /Enter/);
  assert.doesNotMatch(joined, FORBIDDEN_COLOR_NAMES);
});

test('Topic 2 uses only Correct, Misplaced, Absent with no color names', () => {
  assert.deepEqual(
    HOW_TO_PLAY_TILE_MEANINGS.map((m) => m.label),
    ['Correct', 'Misplaced', 'Absent']
  );
  assert.deepEqual(
    HOW_TO_PLAY_TILE_MEANINGS.map((m) => m.state),
    ['correct', 'misplaced', 'absent']
  );

  for (const item of HOW_TO_PLAY_TILE_MEANINGS) {
    assert.doesNotMatch(`${item.label} ${item.description}`, FORBIDDEN_COLOR_NAMES);
  }
});

test('Topics 3, 4, 5, and 6 match exact rules with no forbidden amounts, ad doubling, or rank info', () => {
  const hintsText = HOW_TO_PLAY_HINTS_BULLETS.join(' ');
  assert.match(hintsText, /1 hint per day, costs 75 coins/);
  assert.match(hintsText, /2 hints in every practice set/);
  assert.match(hintsText, /75 coins or by watching an ad/);
  assert.match(hintsText, /Correct tile color/);
  assert.doesNotMatch(hintsText, FORBIDDEN_COLOR_NAMES);

  const practiceText = HOW_TO_PLAY_PRACTICE_BULLETS.join(' ');
  assert.match(practiceText, /first 30 practice games every day/);
  assert.match(practiceText, /India midnight/);
  const practiceNumbers = practiceText.match(/\d+/g) ?? [];
  assert.deepEqual(practiceNumbers, ['30', '30']);

  const coinsEarnText = HOW_TO_PLAY_COINS_EARN.join(' ');
  const coinsSpendText = HOW_TO_PLAY_COINS_SPEND.join(' ');
  const coinsText = `${coinsEarnText} ${coinsSpendText}`;
  assert.match(coinsEarnText, /Daily Reward/);
  assert.match(coinsEarnText, /Daily Challenge and Practice/);
  assert.match(coinsEarnText, /Leveling up/);
  assert.match(coinsEarnText, /streak milestones/);
  assert.match(coinsEarnText, /Watching ads/);
  assert.match(coinsSpendText, /Hints/);
  assert.match(coinsSpendText, /avatars and board themes in the Store/i);
  assert.match(coinsSpendText, /Streak Freeze/);
  assert.doesNotMatch(coinsText, /\d/);
  assert.doesNotMatch(coinsText, /double|2x|doubling/i);

  const streakText = HOW_TO_PLAY_STREAK_BULLETS.join(' ');
  assert.match(streakText, /Daily Reward or play the Daily Challenge/);
  assert.match(streakText, /India time \(midnight to midnight\)/);
  assert.match(streakText, /Streak Freeze can save your streak/);
  assert.match(streakText, /two or more days/);
  assert.match(streakText, /bonus coins at streak milestones/);

  const allGuideText = [
    ...HOW_TO_PLAY_TOPIC_1_BULLETS,
    ...HOW_TO_PLAY_HINTS_BULLETS,
    ...HOW_TO_PLAY_PRACTICE_BULLETS,
    ...HOW_TO_PLAY_COINS_EARN,
    ...HOW_TO_PLAY_COINS_SPEND,
    ...HOW_TO_PLAY_STREAK_BULLETS,
  ].join(' ');
  assert.doesNotMatch(allGuideText, FORBIDDEN_COLOR_NAMES);
  assert.doesNotMatch(allGuideText, /\brank\b/i);
});

test('HowToPlayGuide and SettingsScreen bind dynamic player tile colors and support full-screen back navigation', () => {
  const customPalette = resolveTilePalette({
    correct: 'blue',
    misplaced: 'violet',
    absent: 'navy',
  });
  assert.equal(customPalette.correct.bgHex, '#3B82F6');
  assert.equal(customPalette.misplaced.bgHex, '#A855F7');
  assert.equal(customPalette.absent.bgHex, '#172554');

  const guideSource = readProjectFile('src/components/HowToPlayGuide.tsx');
  assert.match(guideSource, /HOW_TO_PLAY_TOPICS\.map/);
  assert.match(guideSource, /HOW_TO_PLAY_SAMPLE_WORD_TILES\.map/);
  assert.match(guideSource, /HOW_TO_PLAY_TILE_MEANINGS\.map/);
  assert.match(guideSource, /backgroundColor:\s*swatch\.bgHex/);
  assert.match(guideSource, /borderColor:\s*swatch\.borderHex/);
  assert.match(guideSource, /color:\s*swatch\.textHex/);
  assert.match(guideSource, /data-testid="how-to-play-back-button"/);
  assert.doesNotMatch(guideSource, FORBIDDEN_COLOR_NAMES);

  const settingsSource = readProjectFile('src/components/SettingsScreen.tsx');
  assert.match(settingsSource, /if \(howToPlayView !== 'closed'\)/);
  assert.match(settingsSource, /<HowToPlayGuide/);
  assert.match(settingsSource, /tilePalette=\{resolvedPalette\}/);
  assert.match(settingsSource, /onChangeHowToPlayView\('list'\)/);
  assert.doesNotMatch(settingsSource, /How to Play — Coming soon/);
});

test('In-game HelpModal uses dynamic tile colors, omits color names, shows practice 30 cap, and links to full guide', () => {
  const modalsSource = readProjectFile('src/components/GameModals.tsx');
  const helpStart = modalsSource.indexOf('export function HelpModal(');
  assert.ok(helpStart !== -1);
  const helpSection = modalsSource.slice(helpStart);

  assert.match(helpSection, /tilePalette:\s*ResolvedTilePalette/);
  assert.match(helpSection, /onOpenFullGuide:\s*\(\) => void/);
  assert.match(helpSection, /HOW_TO_PLAY_TILE_MEANINGS\.map/);
  assert.match(helpSection, /backgroundColor:\s*swatch\.bgHex/);
  assert.match(helpSection, /borderColor:\s*swatch\.borderHex/);
  assert.match(helpSection, /color:\s*swatch\.textHex/);
  assert.match(helpSection, /Practice rewards are for the first 30 games every day\./);
  assert.match(helpSection, /See full guide/);
  assert.match(helpSection, /Got It/);
  assert.doesNotMatch(helpSection, /Green \(Correct\)|Amber \(Misplaced\)|Slate \(Absent\)/);
  assert.doesNotMatch(helpSection, /#E59B09|#6F7C91/);

  const appSource = readProjectFile('src/App.tsx');
  assert.match(appSource, /const openHowToPlayGuide = useCallback/);
  assert.match(appSource, /setHowToPlayView\('list'\)/);
  assert.match(appSource, /tilePalette=\{tilePalette\}/);
  assert.match(appSource, /onOpenFullGuide=\{openHowToPlayGuide\}/);
  assert.match(appSource, /if \(howToPlayView === 'list'\)/);
});
