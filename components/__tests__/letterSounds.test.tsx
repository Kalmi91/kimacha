import { fireEvent, render, screen } from '@testing-library/react-native';

import LetterSounds, { type SoundsBlock } from '@/components/grammar/LetterSounds';
import { BUILD_ROUND, PAIR_ROUND } from '@/components/grammar/SoundRounds';
import lesson from '@/data/games/grammar/hu/kiejtes-abc.json';
import { letterKey, wordKey } from '@/lib/letterSound';
import { LETTER_SOUND_FILES } from '@/lib/letterSoundFiles';
import { makeLetterSoundPlayer } from '@/lib/letterSoundPlayer';
import { awardXp } from '@/lib/xpAward';

jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('@/lib/xpAward', () => ({ awardXp: jest.fn(async () => 2) }));
jest.mock('@/lib/letterSoundPlayer', () => ({
  makeLetterSoundPlayer: jest.fn(() => ({ addListener: () => ({ remove: () => undefined }), play: () => undefined, pause: () => undefined, remove: () => undefined })),
}));

const block = lesson.body.find((b) => b.kind === 'sounds') as unknown as SoundsBlock;
const heard = () => (makeLetterSoundPlayer as jest.Mock).mock.calls.map(([key]) => key as string);
const tap = (id: string) => fireEvent.press(screen.getByTestId(id));

beforeEach(() => {
  jest.clearAllMocks();
  render(<LetterSounds block={block} contentLang="en" />);
});

it('every letter and word of the lesson has its sound file', () => {
  const words = [...block.words, ...block.groups.flat(), ...block.duels.flat()].map((w) => wordKey(w.word));
  const letters = [...block.words.flatMap((w) => w.parts), ...block.groups.flat().map((l) => l.letter)].map(letterKey);
  expect([...words, ...letters].filter((key) => !LETTER_SOUND_FILES[key])).toEqual([]);
  expect(block.duels.length).toBeGreaterThanOrEqual(PAIR_ROUND);
  expect(block.words.length).toBeGreaterThanOrEqual(BUILD_ROUND);
});

it('1. a word in letters: each one sounds, with its sign above, then the word', () => {
  expect(screen.getByText('/iː/')).toBeTruthy();
  for (const id of ['sound-letter-sz', 'sound-letter-í', 'sound-letter-v', 'sound-word']) tap(id);
  expect(heard()).toEqual(['l-sz', 'l-i1', 'l-v', 'w-szi1v']);
  tap('sound-next');
  expect(screen.getByTestId('sound-letter-h')).toBeTruthy();
});

it('2. the hard letters: a tap plays the sound and shows its word', () => {
  tap('sound-part-2');
  for (const id of ['sound-letter-gy', 'sound-word']) tap(id);
  expect(heard()).toEqual(['l-gy', 'w-gyerek']);
  expect(screen.getByText('child')).toBeTruthy();
});

it('3. similar pairs: hear, pick, see the answer, and the score at the end', () => {
  tap('sound-part-3');
  for (let i = 0; i < PAIR_ROUND; i++) {
    const duel = block.duels.find((d) => d.every((w) => screen.queryByTestId(`sound-option-${w.word}`)))!;
    const word = duel.find((w) => wordKey(w.word) === heard().at(-1))!.word;
    const other = duel.find((w) => w.word !== word)!.word;
    expect(screen.queryByTestId('sound-result')).toBeNull();
    // the first answer is wrong, and a second tap does not change it
    tap(`sound-option-${i === 0 ? other : word}`);
    tap(`sound-option-${word}`);
    expect(screen.getByTestId('sound-result')).toHaveTextContent(new RegExp(`^${i === 0 ? '✗' : '✓'} ${word}: `));
    tap('sound-next');
  }
  expect(heard()).toHaveLength(PAIR_ROUND);
  expect(screen.getByTestId('sound-score')).toHaveTextContent('9 of 10 right');
  expect(awardXp).toHaveBeenCalledTimes(9);
  tap('sound-again');
  expect(heard()).toHaveLength(PAIR_ROUND + 1);
});

it('4. building: a wrong word can be mended, and only the first try counts', () => {
  tap('sound-part-4');
  for (let i = 0; i < BUILD_ROUND; i++) {
    const { word, parts } = block.words.find((w) => wordKey(w.word) === heard().at(-1))!;
    if (i === 0) {
      for (const letter of [...parts].reverse()) tap(`sound-tile-${letter}`);
      expect(screen.getByTestId('sound-result')).toHaveTextContent(/^✗/);
      parts.forEach(() => tap('sound-slot-0'));
      expect(screen.queryByTestId('sound-result')).toBeNull();
    }
    for (const letter of parts) tap(`sound-tile-${letter}`);
    expect(screen.getByTestId('sound-result')).toHaveTextContent(new RegExp(`^✓ ${word}: `));
    tap('sound-next');
  }
  expect(screen.getByTestId('sound-score')).toHaveTextContent('5 of 6 right');
  expect(awardXp).toHaveBeenCalledTimes(5);
});
