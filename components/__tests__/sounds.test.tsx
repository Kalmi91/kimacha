import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { existsSync } from 'node:fs';

import SoundsScreen from '@/app/grammar/sounds';
import SoundBackLinks from '@/components/grammar/sounds/SoundBackLinks';
import SoundBoard from '@/components/grammar/sounds/SoundBoard';
import { ownWordArtFor, wordArtFor } from '@/data/wordArt';
import { lessonFor } from '@/lib/grammar/syllabus';
import { BUILD_QUESTIONS, CONSONANTS, letterState, PAIR_QUESTIONS, SOUND_LESSONS, SOUND_LETTERS, SOUND_SPELLINGS, SOUND_WORDS, soundRound, soundSign, VOWEL_ROWS } from '@/lib/grammar/sounds';
import { letterKey, wordKey } from '@/lib/letterSound';
import { LETTER_SOUND_FILES } from '@/lib/letterSoundFiles';
import { makeLetterSoundPlayer } from '@/lib/letterSoundPlayer';
import { awardXp } from '@/lib/xpAward';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), setParams: jest.fn(), canGoBack: () => true };
let mockParams: Record<string, string> = {};
const mockDb = { getGameProgress: jest.fn(async () => [] as unknown[]), setGameProgress: jest.fn(async () => undefined) };

jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => mockParams }));
jest.mock('@/lib/database', () => ({ getDb: () => mockDb }));
jest.mock('@/lib/learner', () => {
  const refresh = async () => ({ source: 'en' });
  return { useLearner: () => ({ refresh }) };
});
jest.mock('@/lib/learningDay', () => ({ countLearningToday: jest.fn(async () => undefined) }));
jest.mock('@/components/RoundHeader', () => () => null);
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('@/lib/xpAward', () => ({ awardXp: jest.fn(async () => 2) }));
jest.mock('@/lib/letterSoundPlayer', () => ({
  makeLetterSoundPlayer: jest.fn(() => ({ addListener: () => ({ remove: () => undefined }), play: () => undefined, pause: () => undefined, remove: () => undefined })),
}));

const heard = () => (makeLetterSoundPlayer as jest.Mock).mock.calls.map(([key]) => key as string);
const tap = (id: string) => fireEvent.press(screen.getByTestId(id));
const settle = () => act(async () => undefined);
const open = async (params: Record<string, string>) => {
  mockParams = params;
  render(<SoundsScreen />);
  await settle();
};

beforeEach(() => jest.clearAllMocks());

describe('the data', () => {
  const letters = Object.keys(SOUND_LETTERS);

  it('every letter and word has its recording, and no recording is left over', () => {
    const keys = [...letters.map(letterKey), ...Object.keys(SOUND_WORDS).map(wordKey), ...SOUND_LESSONS.flatMap((l) => l.blend.flatMap((steps) => steps.slice(1))).map(wordKey)];
    expect(Object.keys(LETTER_SOUND_FILES).sort()).toEqual([...new Set(keys)].sort());
    expect(keys.filter((key) => !existsSync(`assets/letter-sounds/${key}.mp3`))).toEqual([]);
  });

  it('the board has the 40 letters once', () => {
    expect([...VOWEL_ROWS.flat(), ...CONSONANTS].sort()).toEqual([...letters].sort());
    expect(letters).toHaveLength(40);
  });

  it('every word that a letter or a lesson names is in the word list', () => {
    const named = [
      ...letters.flatMap((l) => SOUND_LETTERS[l].words),
      ...Object.values(SOUND_SPELLINGS).flatMap((spelling) => spelling.words),
      ...SOUND_LESSONS.flatMap((l) => [...l.pairs.flatMap((p) => p.words), ...l.blend.map((steps) => steps[steps.length - 1]), ...l.build.map((parts) => parts.join(''))]),
    ];
    expect([...new Set(named)].sort()).toEqual(Object.keys(SOUND_WORDS).sort());
    expect(letters.filter((l) => !SOUND_LETTERS[l].words.every((w) => w.includes(l)))).toEqual([]);
    expect(letters.flatMap((l) => SOUND_LETTERS[l].mix).filter((l) => !letters.includes(l))).toEqual([]);
  });

  it('the lessons teach the whole board', () => {
    const taught = SOUND_LESSONS.flatMap((l) => l.letters);
    expect(new Set(taught).size).toBe(taught.length);
    expect([...taught].sort()).toEqual([...letters, ...Object.keys(SOUND_SPELLINGS)].sort());
    expect(Object.values(SOUND_SPELLINGS).filter((spelling) => !letters.includes(spelling.like))).toEqual([]);
  });

  it('a word to build has the letter its spelling sounds like as a wrong tile, and never two tiles with one sound', () => {
    for (const lesson of SOUND_LESSONS) {
      for (const step of Array.from({ length: 20 }, () => soundRound(lesson)).flat()) {
        if (step.kind !== 'build') continue;
        step.parts.filter((part) => part in SOUND_SPELLINGS).slice(0, 2).forEach((part) => expect(step.tiles).toContain(SOUND_SPELLINGS[part].like));
        const wrong = [...step.tiles];
        step.parts.forEach((part) => wrong.splice(wrong.indexOf(part), 1));
        expect(wrong.filter((tile) => step.parts.some((part) => soundSign(part).ipa === soundSign(tile).ipa))).toEqual([]);
      }
    }
  });

  it('a lesson asks only letters that it or a lesson before it taught, and leads to a grammar lesson', () => {
    const taught = new Set<string>();
    for (const lesson of SOUND_LESSONS) {
      lesson.letters.forEach((l) => taught.add(l));
      const used = [...lesson.build.flat(), ...lesson.pairs.flatMap((p) => p.letters), ...lesson.blend.map((steps) => steps[0])];
      expect(used.filter((l) => !taught.has(l))).toEqual([]);
      expect(lesson.pairs.length).toBeGreaterThanOrEqual(PAIR_QUESTIONS);
      expect(lesson.build.length).toBeGreaterThanOrEqual(BUILD_QUESTIONS);
      expect(lessonFor('hu', lesson.grammar.topic)).toBeTruthy();
    }
  });

  it('a picture is drawn in the own style of every look', () => {
    const arts = Object.values(SOUND_WORDS).flatMap((w) => w.art ?? []);
    expect(arts.length).toBeGreaterThan(50);
    expect(arts.filter((id) => !wordArtFor(id))).toEqual([]);
    expect(arts.filter((id) => !(['line', 'sweet', 'radio'] as const).every((look) => ownWordArtFor(id, look)))).toEqual([]);
  });
});

describe('the board', () => {
  it('colours the letters of a finished lesson, and leads to the next one', async () => {
    mockDb.getGameProgress.mockResolvedValueOnce([{ itemId: '1', state: 'done', data: { right: 9, mixed: ['o', 'ó'] } }]);
    render(<SoundBoard contentLang="en" />);
    await settle();
    expect(screen.getByTestId('sound-board-count')).toHaveTextContent('17 / 40');
    expect(screen.getByTestId('sound-board-a').props.accessibilityLabel).toBe('a, I know it');
    expect(screen.getByTestId('sound-board-ó').props.accessibilityLabel).toBe('ó, still mixing up');
    expect(screen.getByTestId('sound-board-gy').props.accessibilityLabel).toBe('gy');
    tap('sound-board-gy');
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/grammar/sounds', params: { letter: 'gy' } });
    tap('sound-board-next');
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/grammar/sounds', params: { lesson: '2' } });
    expect(screen.getByTestId('sound-lesson-1').props.accessibilityLabel).toBe('Lesson 1: Familiar letters, still mixing up');
    tap('sound-lesson-8');
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/grammar/sounds', params: { lesson: '8' } });
  });

  it('a letter mixed up in one lesson stays so when another lesson went well', () => {
    const results = new Map([['1', { right: 9, mixed: ['o'] }], ['3', { right: 10, mixed: [] }]]);
    expect([letterState('o', results), letterState('ú', results), letterState('sz', results)]).toEqual(['mixed', 'known', 'new']);
  });
});

it('a grammar lesson leads back to its sound lessons, and one without them shows nothing', () => {
  render(<SoundBackLinks topic="val-vel" contentLang="en" />);
  expect(screen.getAllByTestId(/^sound-back-\d$/).map((chip) => chip.props.testID)).toEqual(['sound-back-5', 'sound-back-6', 'sound-back-7']);
  tap('sound-back-5');
  expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/grammar/sounds', params: { lesson: '5' } });
  screen.rerender(<SoundBackLinks topic="nevelok" contentLang="en" />);
  expect(screen.queryByTestId('sound-back-links')).toBeNull();
});

it('a letter: its sound at once, its words, and the letters it is mixed up with', async () => {
  await open({ letter: 'sz' });
  expect(heard()).toEqual(['l-sz']);
  tap('sound-word-szép');
  expect(heard().at(-1)).toBe('w-sze1p');
  tap('sound-similar-s');
  expect(mockRouter.setParams).toHaveBeenCalledWith({ letter: 's' });
  tap('sound-practise');
  expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/grammar/sounds', params: { lesson: '2' } });
});

it('a lesson from listening to the score: a wrong pair and a mended word count as missed', async () => {
  const lesson = SOUND_LESSONS[0];
  await open({ lesson: '1' });
  expect(soundRound(lesson)).toHaveLength(1 + PAIR_QUESTIONS + lesson.blend.length + BUILD_QUESTIONS);
  tap('sound-letter-á');
  expect(heard()).toEqual(['l-a1']);
  tap('sound-next');

  let missed: string[] = [];
  for (let i = 0; i < PAIR_QUESTIONS; i++) {
    const pair = lesson.pairs.find((p) => p.words.every((w) => screen.queryByTestId(`sound-option-${w}`)))!;
    const said = pair.words.find((w) => wordKey(w) === heard().at(-1))!;
    const other = pair.words.find((w) => w !== said)!;
    if (i === 0) missed = pair.letters;
    tap(`sound-option-${i === 0 ? other : said}`);
    expect(screen.getByTestId('sound-result')).toHaveTextContent(`${i === 0 ? '✗' : '✓'} ${said}`);
    // after the answer both words can be heard
    tap(`sound-option-${other}`);
    expect(heard().at(-1)).toBe(wordKey(other));
    tap('sound-next');
  }

  for (const steps of lesson.blend) {
    expect(screen.queryByTestId('sound-next')).toBeNull();
    steps.forEach((step) => tap(`sound-blend-${step}`));
    expect(heard().slice(-steps.length)).toEqual([letterKey(steps[0]), ...steps.slice(1).map(wordKey)]);
    tap('sound-next');
  }

  for (let i = 0; i < BUILD_QUESTIONS; i++) {
    const parts = lesson.build.find((p) => wordKey(p.join('')) === heard().at(-1))!;
    // the same letter can stand in a word twice: take a tile that is still there
    const put = (letter: string) => fireEvent.press(screen.getAllByTestId(`sound-tile-${letter}`).find((tile) => !tile.props.accessibilityState.disabled)!);
    if (i === 0) {
      [...parts].reverse().forEach(put);
      expect(screen.getByTestId('sound-result')).toHaveTextContent(/^✗/);
      parts.forEach(() => tap('sound-slot-0'));
    }
    parts.forEach(put);
    expect(screen.getByTestId('sound-result')).toHaveTextContent(`✓ ${parts.join('')}`);
    tap('sound-next');
  }

  expect(screen.getByTestId('sound-score')).toHaveTextContent('8 of 10 right');
  expect(awardXp).toHaveBeenCalledTimes(8);
  missed.forEach((letter) => expect(screen.getByTestId(`sound-mixed-${letter}`)).toBeTruthy());
  expect(mockDb.setGameProgress).toHaveBeenCalledWith('grammar-sounds', '1', 'done', { right: 8, mixed: expect.arrayContaining(missed) });
  tap('sound-grammar');
  expect(mockRouter.push).toHaveBeenCalledWith('/grammar/targyrag');
  tap('sound-following');
  expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/grammar/sounds', params: { lesson: '2' } });
});
