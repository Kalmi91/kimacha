import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { existsSync } from 'node:fs';

import SoundsScreen from '@/app/grammar/sounds';
import SoundBackLinks from '@/components/grammar/sounds/SoundBackLinks';
import SoundBoard from '@/components/grammar/sounds/SoundBoard';
import { ownWordArtFor, wordArtFor } from '@/data/wordArt';
import { lessonFor } from '@/lib/grammar/syllabus';
import { BUILD_QUESTIONS, consonantsOf, letterOf, letterState, likeLetter, PAIR_QUESTIONS, soundCourse, soundRound, soundSign, soundWord } from '@/lib/grammar/sounds';
import type { Lang } from '@/lib/languagePair';
import { letterKey, wordKey } from '@/lib/letterSound';
import { makeLetterSoundPlayer, SOUND_FILES } from '@/lib/letterSoundPlayer';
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
  ...jest.requireActual('@/lib/letterSoundPlayer'),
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

const HU = soundCourse('hu');
// how many letters the board has, and the languages that the course can be learned from
const COURSES: [Lang, number, Lang[]][] = [
  ['hu', 40, ['en', 'es']],
  ['es', 46, ['en', 'hu', 'de']],
  ['de', 50, ['en', 'es', 'hu']],
  ['en', 52, ['es', 'hu', 'de']],
];

describe.each(COURSES)('the data of %s', (lang, count, sources) => {
  const course = soundCourse(lang);
  const { words, lessons, spellings = {} } = course;
  const letters = Object.keys(course.letters);

  it('every letter and word has its recording, and no recording is left over', () => {
    const steps = lessons.flatMap((l) => l.blend.flatMap((s) => s.slice(1)));
    const keys = [...letters.filter((l) => !course.letters[l].say).map(letterKey), ...[...Object.keys(words), ...steps].map(wordKey)];
    expect(Object.keys(SOUND_FILES[lang]).sort()).toEqual([...new Set(keys)].sort());
    const folder = lang === 'hu' ? 'assets/letter-sounds' : `assets/letter-sounds/${lang}`;
    expect(keys.filter((key) => !existsSync(`${folder}/${key}.mp3`))).toEqual([]);
    // two words never share a file
    expect(new Set(Object.keys(words).map(wordKey)).size).toBe(Object.keys(words).length);
  });

  it('the board has every letter once', () => {
    expect([...course.vowels.flat(), ...consonantsOf(course)].sort()).toEqual([...letters].sort());
    expect(letters).toHaveLength(count);
  });

  it('every word that a letter or a lesson names is in the word list', () => {
    const named = [
      ...letters.flatMap((l) => [...course.letters[l].words, course.letters[l].say ?? []].flat()),
      ...Object.values(spellings).flatMap((spelling) => spelling.words),
      ...lessons.flatMap((l) => [...l.pairs.flatMap((p) => p.words), ...l.blend.map((steps) => steps[steps.length - 1]), ...l.build.map(soundWord)]),
    ];
    expect([...new Set(named)].sort()).toEqual(Object.keys(words).sort());
    expect(letters.filter((l) => !course.letters[l].words.every((w) => new RegExp(l.replace('_', '.'), 'i').test(w)))).toEqual([]);
    expect(letters.flatMap((l) => [...course.letters[l].mix, ...(course.letters[l].same ?? [])]).filter((l) => !letters.includes(l))).toEqual([]);
  });

  it('the lessons teach the whole board', () => {
    const taught = lessons.flatMap((l) => l.letters);
    expect([...new Set(taught)].sort()).toEqual([...letters, ...Object.keys(spellings)].sort());
    expect(Object.values(spellings).filter((spelling) => !letters.includes(spelling.like))).toEqual([]);
  });

  it('a word to build has the letter its spelling sounds like as a wrong tile, and never two tiles with one sound', () => {
    for (const lesson of lessons) {
      for (const step of Array.from({ length: 20 }, () => soundRound(course, lesson)).flat()) {
        if (step.kind !== 'build') continue;
        const parts = step.parts.map(letterOf);
        parts.filter((part) => part in spellings).slice(0, 2).forEach((part) => expect(step.tiles).toContain(likeLetter(course, part)));
        const wrong = step.tiles.map(letterOf);
        parts.forEach((part) => wrong.splice(wrong.indexOf(part), 1));
        const sameAs = (tile: string, part: string) => soundSign(course, part).ipa === soundSign(course, tile).ipa || course.letters[tile]?.same?.includes(part);
        expect(wrong.filter((tile) => parts.some((part) => sameAs(tile, part)))).toEqual([]);
      }
    }
  });

  it('every text is there in each language the course is learned from', () => {
    const texts = [...Object.values(words), ...Object.values(course.letters).map((l) => l.hint), ...lessons.flatMap((l) => [l.title, l.tip, l.grammar.text])];
    expect(texts.filter((text) => !sources.every((source) => text[source]))).toEqual([]);
  });

  it('a lesson asks only letters that it or a lesson before it taught, and leads to a grammar lesson', () => {
    const taught = new Set<string>();
    for (const lesson of lessons) {
      lesson.letters.forEach((l) => taught.add(l));
      const used = [...lesson.build.flat(), ...lesson.pairs.flatMap((p) => p.letters), ...lesson.blend.map((steps) => steps[0])];
      expect(used.filter((l) => !taught.has(letterOf(l)))).toEqual([]);
      expect(lesson.pairs.length).toBeGreaterThanOrEqual(PAIR_QUESTIONS);
      expect(lesson.build.length).toBeGreaterThanOrEqual(BUILD_QUESTIONS);
      expect(lessonFor(lang, lesson.grammar.topic)).toBeTruthy();
    }
  });

  it('a picture is drawn in the own style of every look', () => {
    const arts = Object.values(words).flatMap((w) => w.art ?? []);
    expect(Object.keys(words).filter((w) => !words[w].art)).toEqual([]); // every word of the lessons has a picture
    expect(arts.filter((id) => !wordArtFor(id))).toEqual([]);
    expect(arts.filter((id) => !(['line', 'sweet', 'radio', 'race', 'folk'] as const).every((look) => ownWordArtFor(id, look)))).toEqual([]);
  });
});

it('a build question never adds a letter that sounds like one of the word', () => {
  const course = soundCourse('es');
  const lesson = { ...course.lessons[6], build: [['v', 'i', 'n', 'o']] };
  for (let i = 0; i < 20; i++) {
    const [step] = soundRound(course, lesson).filter((s) => s.kind === 'build');
    expect(step.tiles).not.toContain('b');
  }
});

it('a word is made of its letters, the split a_e of English too', () => {
  expect([['kn', 'i_e', 'f'], ['sch', 'ö', 'n']].map(soundWord)).toEqual(['knife', 'schön']);
});

describe('the board', () => {
  it('opens without a letter or a lesson, in the language of the address', async () => {
    await open({ lang: 'es' });
    expect(screen.getByTestId('sound-board-count')).toHaveTextContent('0 / 46');
    expect(mockDb.getGameProgress).toHaveBeenCalledWith('grammar-sounds-es');
    tap('sound-board-ñ');
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/grammar/sounds', params: { lang: 'es', letter: 'ñ' } });
  });

  it('colours the letters of a finished lesson, and leads to the next one', async () => {
    mockDb.getGameProgress.mockResolvedValueOnce([{ itemId: '1', state: 'done', data: { right: 9, mixed: ['o', 'ó'] } }]);
    render(<SoundBoard lang="hu" contentLang="en" />);
    await settle();
    expect(screen.getByTestId('sound-board-count')).toHaveTextContent('17 / 40');
    expect(screen.getByTestId('sound-board-a').props.accessibilityLabel).toBe('a, I know it');
    expect(screen.getByTestId('sound-board-ó').props.accessibilityLabel).toBe('ó, still mixing up');
    expect(screen.getByTestId('sound-board-gy').props.accessibilityLabel).toBe('gy');
    tap('sound-board-gy');
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/grammar/sounds', params: { lang: 'hu', letter: 'gy' } });
    tap('sound-board-next');
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/grammar/sounds', params: { lang: 'hu', lesson: '2' } });
    expect(screen.getByTestId('sound-lesson-1').props.accessibilityLabel).toBe('Lesson 1: Familiar letters, still mixing up');
    tap('sound-lesson-8');
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/grammar/sounds', params: { lang: 'hu', lesson: '8' } });
  });

  it('a letter mixed up in one lesson stays so when another lesson went well', () => {
    const results = new Map([['1', { right: 9, mixed: ['o'] }], ['3', { right: 10, mixed: [] }]]);
    expect(['o', 'ú', 'sz'].map((l) => letterState(HU, l, results))).toEqual(['mixed', 'known', 'new']);
  });
});

it('a grammar lesson leads back to its sound lessons, and one without them shows nothing', () => {
  render(<SoundBackLinks lang="hu" topic="val-vel" contentLang="en" />);
  expect(screen.getAllByTestId(/^sound-back-\d$/).map((chip) => chip.props.testID)).toEqual(['sound-back-5', 'sound-back-6', 'sound-back-7']);
  tap('sound-back-5');
  expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/grammar/sounds', params: { lang: 'hu', lesson: '5' } });
  screen.rerender(<SoundBackLinks lang="hu" topic="nevelok" contentLang="en" />);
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
  expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/grammar/sounds', params: { lang: 'hu', lesson: '2' } });
});

it('a silent letter plays a word with it', async () => {
  await open({ lang: 'es', letter: 'h' });
  expect(heard()).toEqual(['w-hola']);
});

// lesson 1 of each language, and the one with the split a_e of English
const ROUNDS: [Lang, number][] = [['hu', 0], ['es', 0], ['de', 0], ['en', 0], ['en', 1]];

it.each(ROUNDS)('a lesson from listening to the score (%s, %i): a wrong pair and a mended word count as missed', async (lang, index) => {
  const course = soundCourse(lang);
  const lesson = course.lessons[index];
  await open({ lang, lesson: lesson.id });
  expect(soundRound(course, lesson)).toHaveLength(1 + PAIR_QUESTIONS + lesson.blend.length + BUILD_QUESTIONS);
  tap(`sound-letter-${lesson.letters[1]}`);
  expect(heard()).toEqual([letterKey(lesson.letters[1])]);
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
    const parts = lesson.build.find((p) => wordKey(soundWord(p)) === heard().at(-1))!;
    // the same letter can stand in a word twice: take a tile that is still there
    const put = (letter: string) => fireEvent.press(screen.getAllByTestId(`sound-tile-${letter}`).find((tile) => !tile.props.accessibilityState.disabled)!);
    if (i === 0) {
      [...parts.slice(1), parts[0]].forEach(put);
      expect(screen.getByTestId('sound-result')).toHaveTextContent(/^✗/);
      parts.forEach(() => tap('sound-slot-0'));
    }
    parts.forEach(put);
    expect(screen.getByTestId('sound-result')).toHaveTextContent(`✓ ${soundWord(parts)}`);
    tap('sound-next');
  }

  expect(screen.getByTestId('sound-score')).toHaveTextContent('8 of 10 right');
  expect(awardXp).toHaveBeenCalledTimes(8);
  missed.forEach((letter) => expect(screen.getByTestId(`sound-mixed-${letter}`)).toBeTruthy());
  expect(mockDb.setGameProgress).toHaveBeenCalledWith(lang === 'hu' ? 'grammar-sounds' : `grammar-sounds-${lang}`, lesson.id, 'done', { right: 8, mixed: expect.arrayContaining(missed) });
  tap('sound-grammar');
  expect(mockRouter.push).toHaveBeenCalledWith(`/grammar/${lesson.grammar.topic}`);
  tap('sound-following');
  expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/grammar/sounds', params: { lang, lesson: String(index + 2) } });
});

it('the whole Hungarian course is in German too', () => {
  const { words, letters, spellings, lessons } = soundCourse('hu');
  const signs = [...Object.values(letters), ...Object.values(spellings!)];
  const texts = [...Object.values(words), ...signs.map((sign) => sign.hint), ...lessons.flatMap((l) => [l.title, l.tip, l.grammar.text])];
  expect(texts.filter((text) => !text.de)).toEqual([]);
});
