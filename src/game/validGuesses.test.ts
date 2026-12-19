import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { VALID_GUESS_WORDS } from './validGuesses';
import { CLEAN_TARGETS } from './words';
import {
  ensureValidGuessesLoaded,
  isExpandedValidGuessesLoaded,
  isValidGuessWord,
} from './lexEngine';

test('VALID_GUESS_WORDS contains 12,000-13,000 strictly formatted 5-letter uppercase English words', () => {
  assert.ok(VALID_GUESS_WORDS instanceof Set);
  assert.ok(
    VALID_GUESS_WORDS.size >= 12000 && VALID_GUESS_WORDS.size <= 13500,
    `Expected 12,000-13,500 valid guesses, got ${VALID_GUESS_WORDS.size}`
  );
  assert.equal(VALID_GUESS_WORDS.size, 12972);

  for (const word of VALID_GUESS_WORDS) {
    assert.match(word, /^[A-Z]{5}$/, `Invalid dictionary entry: ${word}`);
  }
});

test('VALID_GUESS_WORDS includes common words, plurals, inflections, and all Practice target words', () => {
  const requiredWords = [
    'CHAMP',
    'CRAMP',
    'POUND',
    'SERVE',
    'DRIVE',
    'BRICK',
    'SLATE',
    'CRANE',
    'WORDS',
    'GAMES',
    'PLAYS',
    'TREES',
    'STARS',
    'LOVED',
    'MOVED',
    'TRIED',
    'TRIES',
    'CARDS',
    'BOOKS',
  ];

  for (const word of requiredWords) {
    assert.equal(VALID_GUESS_WORDS.has(word), true, `Missing valid word: ${word}`);
  }

  for (const target of CLEAN_TARGETS) {
    assert.equal(
      VALID_GUESS_WORDS.has(target),
      true,
      `Missing Practice target word in valid guesses: ${target}`
    );
  }
});

test('VALID_GUESS_WORDS rejects nonsense strings, proper names, and abbreviations', () => {
  const rejectedWords = [
    'QZXVW',
    'ZZZZZ',
    'XQZJK',
    'DAVID',
    'SARAH',
    'CHRIS',
    'KEVIN',
    'APRIL',
    'COVID',
    'USAF',
    'NASA',
  ];

  for (const word of rejectedWords) {
    assert.equal(VALID_GUESS_WORDS.has(word), false, `Should reject word: ${word}`);
  }
});

test('ensureValidGuessesLoaded enables case-insensitive validation in Daily Challenge and Practice Mode', async () => {
  const loaded = await ensureValidGuessesLoaded();
  assert.equal(isExpandedValidGuessesLoaded(), true);
  assert.equal(loaded.size, 12972);

  // Daily Challenge (targetWord omitted because Daily answer lives only in Supabase)
  for (const input of ['CHAMP', 'champ', 'CrAmP', '  cramp  ', 'POUND', 'serve', 'Drive', 'brick', 'SLATE', 'cRaNe']) {
    assert.equal(isValidGuessWord(input), true, `Daily Challenge should accept "${input}"`);
  }

  // Practice Mode (targetWord passed)
  for (const input of ['CHAMP', 'champ', 'CRAMP', 'cramp', 'words', 'loved', 'plant']) {
    assert.equal(isValidGuessWord(input, 'PLANT'), true, `Practice Mode should accept "${input}"`);
  }

  // All Practice answer words accepted regardless of targetWord
  for (const target of CLEAN_TARGETS) {
    assert.equal(isValidGuessWord(target.toLowerCase(), 'ZEBRA'), true);
  }

  // Nonsense & invalid length rejected in both modes
  for (const bad of ['QZXVW', 'qzxvw', 'XQZJK', 'CAT', 'ABC12', 'PLANTSX']) {
    assert.equal(isValidGuessWord(bad), false, `Daily Challenge should reject "${bad}"`);
    assert.equal(isValidGuessWord(bad, 'PLANT'), false, `Practice Mode should reject "${bad}"`);
  }
});

test('validGuesses is lazy-loaded after Home screen mounts and stays isolated from Supabase', () => {
  const validGuessesSource = readFileSync(resolve(process.cwd(), 'src/game/validGuesses.ts'), 'utf-8');
  const lexEngineSource = readFileSync(resolve(process.cwd(), 'src/game/lexEngine.ts'), 'utf-8');
  const appSource = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf-8');

  assert.doesNotMatch(validGuessesSource, /supabase/i);
  assert.doesNotMatch(lexEngineSource, /^import\s+.*from\s+['"]\.\/validGuesses['"]/m);
  assert.match(lexEngineSource, /import\(['"]\.\/validGuesses['"]\)/);
  assert.match(appSource, /preloadValidGuesses\(\)/);
  assert.match(appSource, /await ensureValidGuessesLoaded\(\)/);
});
