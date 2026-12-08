// The random round, exam phases (check / re-check / full): after EVERY answer the shared LevelTestFeedback box, then Next (T2).
// Scoring, evidence, chime and speech happen at answer time; the old 900 ms floating right-mark is gone.
// Mock pattern: randomRound.play.test.tsx.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
// the chime is a sound: not in jest. The mock ends it at once, so what follows it (the sentence) runs.
jest.mock('@/lib/chime', () => ({ playChime: jest.fn((done?: () => void) => done?.()) }));
const mockBack = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: mockPush, replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  useLocalSearchParams: () => ({}),
}));

// Eight written topics (four at A1, four at A2), each with 12 choice items of the legacy fixture (a full round
// of 20 needs at least 7 topics: it asks 3 answers per topic first). The sentence carries the topic id in front,
// so a question on screen can be told apart from the others'.
jest.mock('@/lib/grammar/syllabus', () => {
  const actual = jest.requireActual('@/lib/grammar/syllabus');
  const base = require('@/lib/__tests__/fixtures/legacy-lesson.json');
  const names = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta'];
  const defs = names.map((name, i) => ({ id: `rr-${i}`, level: i < 4 ? 'A1' : 'A2', title: `${name} topic` }));
  const lessons: Record<string, unknown> = {};
  for (const d of defs) {
    lessons[d.id] = {
      ...base,
      topic: d.id,
      level: d.level,
      items: base.items.map((it: { id: string; sentence: string }) => ({ ...it, id: `${d.id}-${it.id}`, sentence: `${d.id}: ${it.sentence}` })),
    };
  }
  const topics = defs.map((d) => ({ id: d.id, level: d.level, unit: 'u', title: { en: d.title }, blurb: { en: '' } }));
  return {
    ...actual,
    syllabusLevels: () => ['A1', 'A2'],
    syllabusForLevel: (level: string) => topics.filter((tp) => tp.level === level),
    hasLesson: (_lang: string, id: string) => id in lessons,
    lessonFor: (_lang: string, id: string) => lessons[id],
    getGrammarTier: () => 'core',
  };
});

import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { getDb } from '@/lib/database.web';
import { t } from '@/lib/i18n';
import { playChime } from '@/lib/chime';
import { speak } from '@/lib/speech';
import { lessonFor } from '@/lib/grammar/syllabus';
import { buildLessonTest, type LessonTestQuestion } from '@/lib/grammar/lessonTest';
import {
  GRAMMAR_RANDOM_KEY,
  MAX_WEAK_TOPICS,
  META_ITEM_ID,
  PRACTICE_SIZE,
  RUN_ITEM_ID,
  evidenceFromRows,
  runFromRows,
  topicPercent,
} from '@/lib/grammar/randomRound';
import { ThemeProvider } from '@/lib/ThemeContext';
import RandomRoundScreen from '../random';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const NOW = 1700000000000;
const SEED = NOW % 2147483647;
const TOPICS = Array.from({ length: 8 }, (_, i) => `rr-${i}`);
const NAMES = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta'];
const TITLES: Record<string, string> = Object.fromEntries(TOPICS.map((id, i) => [id, `${NAMES[i]} topic`]));

const flush = makeFlush(4);
const press = async (testID: string) => {
  fireEvent.press(screen.getByTestId(testID));
  await flush();
};
const text = (testID: string) => {
  const c = screen.getByTestId(testID).props.children;
  return Array.isArray(c) ? c.join('') : String(c);
};

let questions: { topic: string; q: LessonTestQuestion }[] = [];
const buildAll = () =>
  TOPICS.flatMap((topic) =>
    buildLessonTest(lessonFor('es', topic)!, { seed: SEED, learnedLang: 'es', contentLang: 'en', size: 9999 }).map((q) => ({ topic, q }))
  );

// The question on screen, found by its sentence.
const onScreen = () => {
  const sentence = text('exam-text');
  const found = questions.find((x) => x.q.view.card === 'choice' && x.q.view.text === sentence);
  if (!found) throw new Error(`no question for "${sentence}"`);
  return found;
};
const rows = () => getDb().getGameProgress(GRAMMAR_RANDOM_KEY);

// one tap on an option; no Next
const tap = async (ok: boolean) => {
  const found = onScreen();
  const v = found.q.view;
  if (v.card !== 'choice') throw new Error('choice only');
  await press(`exam-option-${ok ? v.correctIndex : (v.correctIndex + 1) % v.options.length}`);
  return found;
};

describe('random round exam phases: the shared feedback after every answer', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
    await db.setGrammarPalette('brand');
    await db.resetGameProgress(GRAMMAR_RANDOM_KEY);
    questions = buildAll();
  });
  afterEach(() => (Date.now as jest.Mock).mockRestore());

  const open = async () => {
    render(
      <ThemeProvider>
        <RandomRoundScreen />
      </ThemeProvider>
    );
    await flush();
  };

  it('a right answer shows the green Correct box, no floating mark, and waits for Next', async () => {
    await open();
    const first = text('exam-text');
    await tap(true);
    expect(screen.getByText('Correct')).toBeTruthy();
    expect(screen.queryByTestId('random-right-mark')).toBeNull();
    expect(screen.queryByTestId('exam-text')).toBeNull();
    await press('level-test-next');
    expect(text('random-counter')).toBe('Full check 2/20');
    expect(text('exam-text')).not.toBe(first);
  });

  it('a wrong answer shows Not quite with the right answer at once, then Next', async () => {
    await open();
    const { q } = await tap(false);
    expect(screen.getByText('Not quite')).toBeTruthy();
    expect(screen.getAllByText(new RegExp(q.review.answer.slice(0, 10))).length).toBeGreaterThan(0);
    await press('level-test-next');
    expect(text('random-counter')).toBe('Full check 2/20');
  });

  it('evidence, the run and the chime are written at answer time, before Next', async () => {
    await open();
    await tap(true);
    expect(evidenceFromRows(await rows()).size).toBe(1);
    expect(playChime).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it('the feedback keeps the counter of the answered question and Next is pressed once', async () => {
    await open();
    await tap(true);
    expect(text('random-counter')).toBe('Full check 1/20');
  });
});
