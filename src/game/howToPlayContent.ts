import type { TileColorCategory } from '../services/settings/settingsPreferences';

export type HowToPlayTopicId =
  | 'how-to-play'
  | 'tile-colors'
  | 'hints'
  | 'practice-rewards'
  | 'coins'
  | 'streak';

export type HowToPlayView = 'closed' | 'list' | HowToPlayTopicId;

export interface HowToPlayExampleTile {
  letter: string;
  state: TileColorCategory;
}

export interface HowToPlayTileMeaning {
  state: TileColorCategory;
  label: 'Correct' | 'Misplaced' | 'Absent';
  letter: string;
  description: string;
}

export interface HowToPlayTopic {
  id: HowToPlayTopicId;
  number: number;
  title: string;
}

export const HOW_TO_PLAY_TOPICS: readonly HowToPlayTopic[] = [
  { id: 'how-to-play', number: 1, title: 'How to Play' },
  { id: 'tile-colors', number: 2, title: 'Tile Colors' },
  { id: 'hints', number: 3, title: 'Hints' },
  { id: 'practice-rewards', number: 4, title: 'Practice Mode and Rewards' },
  { id: 'coins', number: 5, title: 'Coins' },
  { id: 'streak', number: 6, title: 'Streak' },
];

export const HOW_TO_PLAY_SAMPLE_WORD_TILES: readonly HowToPlayExampleTile[] = [
  { letter: 'P', state: 'correct' },
  { letter: 'L', state: 'correct' },
  { letter: 'A', state: 'misplaced' },
  { letter: 'N', state: 'absent' },
  { letter: 'T', state: 'absent' },
];

export const HOW_TO_PLAY_TILE_MEANINGS: readonly HowToPlayTileMeaning[] = [
  {
    state: 'correct',
    label: 'Correct',
    letter: 'P',
    description: 'the letter is in the word and in the right spot.',
  },
  {
    state: 'misplaced',
    label: 'Misplaced',
    letter: 'A',
    description: 'the letter is in the word but in a different spot.',
  },
  {
    state: 'absent',
    label: 'Absent',
    letter: 'N',
    description: 'the letter is not in the word.',
  },
];

export const HOW_TO_PLAY_TOPIC_1_BULLETS: readonly string[] = [
  'A new secret 5-letter English word is waiting every day.',
  'You have 6 tries to guess it.',
  'Each guess must be a real 5-letter English word. Type it and press Enter.',
  'After each guess, the tiles change color to show how close you are.',
];

export const HOW_TO_PLAY_HINTS_BULLETS: readonly string[] = [
  'A hint reveals one random letter of the secret word.',
  'The revealed letter appears in its correct position in the Correct tile color and stays locked there for the next tries.',
  'Daily Challenge: only 1 hint per day, costs 75 coins.',
  'Practice Mode: 2 hints in every practice set, each one by paying 75 coins or by watching an ad.',
];

export const HOW_TO_PLAY_PRACTICE_BULLETS: readonly string[] = [
  'You can play Practice Mode as much as you like.',
  'Winning a practice game gives you coins and XP, for the first 30 practice games every day.',
  'After 30 games you can still play, but no rewards. Rewards return the next day (the count resets at India midnight).',
];

export const HOW_TO_PLAY_COINS_EARN: readonly string[] = [
  'Claiming your Daily Reward',
  'Winning games (Daily Challenge and Practice)',
  'Leveling up',
  'Reaching streak milestones',
  'Watching ads',
];

export const HOW_TO_PLAY_COINS_SPEND: readonly string[] = [
  'Hints',
  'Avatars and board themes in the Store',
  'Streak Freeze',
];

export const HOW_TO_PLAY_STREAK_BULLETS: readonly string[] = [
  'Your streak grows every day you claim your Daily Reward or play the Daily Challenge (win or lose, either one is enough).',
  'A day is counted in India time (midnight to midnight).',
  'If you miss one day, a Streak Freeze can save your streak. If you miss two or more days, the streak goes back to zero.',
  'You get bonus coins at streak milestones.',
];

export function getHowToPlayTopic(id: HowToPlayTopicId): HowToPlayTopic {
  return HOW_TO_PLAY_TOPICS.find((t) => t.id === id) ?? HOW_TO_PLAY_TOPICS[0];
}
