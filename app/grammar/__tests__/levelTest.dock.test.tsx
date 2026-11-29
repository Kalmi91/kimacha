// The level test's result card docks Next (tone next, the default label).
// Mock pattern: levelTest.play.test.tsx.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('@/lib/chime', () => ({ playChime: jest.fn((done?: () => void) => done?.()) }));
const mockBack = jest.fn();
const mockPush = jest.fn();
let mockParams: { level?: string } = { level: 'A1' };
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: mockPush, replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  useLocalSearchParams: () => mockParams,
}));
// the 💬 shows which part of the test it is about
jest.mock('@/components/FeedbackModal', () => {
  const { Text } = require('react-native');
  return {
    __esModule: true,
    default: (p: { currentCard: string; languagePair: string; level: string }) => (
      <Text testID="fb-card">{`${p.currentCard} | ${p.languagePair} | ${p.level}`}</Text>
    ),
  };
});

// lt-0 core+ (Alpha), lt-1 core (Beta), lt-2 exam (Gamma), lt-3 full (Delta), all A1; lt-4 core at A2; lt-5 core at B1 holds three typed
// form items (a table, a rule, a typed-mistake text); C1 has no topic.
jest.mock('@/lib/grammar/syllabus', () => {
  const actual = jest.requireActual('@/lib/grammar/syllabus');
  const base = require('@/lib/__tests__/fixtures/legacy-lesson.json');
  const defs = [
    { id: 'lt-0', level: 'A1', title: 'Alpha topic', tier: 'core-plus' },
    { id: 'lt-1', level: 'A1', title: 'Beta topic', tier: 'core' },
    { id: 'lt-2', level: 'A1', title: 'Gamma topic', tier: 'exam' },
    { id: 'lt-3', level: 'A1', title: 'Delta topic', tier: 'full' },
    { id: 'lt-4', level: 'A2', title: 'Epsilon topic', tier: 'core' },
    { id: 'lt-5', level: 'B1', title: 'Zeta topic', tier: 'core' },
  ];
  const lessons: Record<string, unknown> = {};
  for (const d of defs) {
    lessons[d.id] = {
      ...base,
      topic: d.id,
      level: d.level,
      items: base.items.map((it: { id: string; sentence: string }) => ({ ...it, id: `${d.id}-${it.id}`, sentence: `${d.id}: ${it.sentence}` })),
    };
  }
  const wrongLos = { 'los gustan': { en: 'Los is a direct object pronoun.', es: 'Los es un pronombre de objeto directo.' } };
  const formItem = (id: string, verb: string, person: string, answer: string) => ({ id, kind: 'form', verb, person, answer, table: 'lt5-table', wrong: wrongLos });
  lessons['lt-5'] = {
    ...base,
    topic: 'lt-5',
    level: 'B1',
    body: [
      { kind: 'text', text: { en: 'Gustar always takes an indirect pronoun: me, te, le, nos, les.', es: 'Gustar lleva siempre un pronombre indirecto.' } },
      {
        kind: 'table',
        id: 'lt5-table',
        title: { en: 'Gustar, present', es: 'Gustar, presente' },
        header: [
          { en: 'Person', es: 'Persona' },
          { en: 'one thing', es: 'una cosa' },
          { en: 'several things', es: 'varias cosas' },
        ],
        rows: [
          ['yo', 'me gusta', 'me gustan'],
          ['nosotros', 'nos gusta', 'nos gustan'],
          ['ellos/ellas/ustedes', 'les gusta', 'les gustan'],
        ],
      },
    ],
    items: [
      formItem('lt5-f1', 'una cosa', 'yo', 'me gusta'),
      formItem('lt5-f2', 'varias cosas', 'yo', 'me gustan'),
      formItem('lt5-f3', 'varias cosas', 'ellos/ellas/ustedes', 'les gustan'),
    ],
  };
  const topics = defs.map((d) => ({ id: d.id, level: d.level, unit: 'u', title: { en: d.title }, blurb: { en: '' } }));
  return {
    ...actual,
    syllabusLevels: () => ['A1', 'A2', 'B1', 'C1'],
    syllabusForLevel: (level: string) => topics.filter((tp) => tp.level === level),
    hasLesson: (_lang: string, id: string) => id in lessons,
    lessonFor: (_lang: string, id: string) => lessons[id],
    getGrammarTier: (id: string) => defs.find((d) => d.id === id)?.tier ?? 'full',
  };
});

const mockDocks: any[] = [];
jest.mock('@/components/learn/DockedAction', () => {
  const actual = jest.requireActual('@/components/learn/DockedAction');
  const React = require('react');
  return {
    ...actual,
    __esModule: true,
    default: (p: any) => {
      mockDocks.push(p);
      return React.createElement(actual.default, p);
    },
  };
});

import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import { lessonFor } from '@/lib/grammar/syllabus';
import { buildLessonTest, type LessonTestQuestion } from '@/lib/grammar/lessonTest';
import { levelRoundKey, levelShownKey } from '@/lib/grammar/levelTest';
import { GRAMMAR_RANDOM_KEY } from '@/lib/grammar/randomRound';
import { saveResumeValue } from '@/lib/resumeStore';
import { ThemeProvider } from '@/lib/ThemeContext';
import LevelTestScreen from '../level-test';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const NOW = 1700000000000;
const SEED = NOW % 2147483647;
const TOPICS = ['lt-0', 'lt-1', 'lt-2', 'lt-3', 'lt-4', 'lt-5'];
const flush = makeFlush(4);
const press = async (testID: string) => {
  fireEvent.press(screen.getByTestId(testID));
  await flush();
};
const text = (testID: string) => {
  const c = screen.getByTestId(testID).props.children;
  return Array.isArray(c) ? c.join('') : String(c);
};
const lastDock = () => mockDocks[mockDocks.length - 1];
let questions: { topic: string; q: LessonTestQuestion }[] = [];
const answer = async (ok: boolean) => {
  const sentence = text('exam-text');
  const found = questions.find((x) => x.q.view.card === 'choice' && x.q.view.text === sentence)!;
  const v = found.q.view;
  if (v.card !== 'choice') throw new Error('choice only');
  await press(`exam-option-${ok ? v.correctIndex : (v.correctIndex + 1) % v.options.length}`);
};

describe('grammar level test: the result card docks Next', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    mockDocks.length = 0;
    mockParams = { level: 'A1' };
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
    await db.resetGameProgress(GRAMMAR_RANDOM_KEY);
    for (const lvl of ['A1', 'A2', 'B1', 'C1']) {
      await saveResumeValue(db, levelRoundKey('en→es', lvl), null);
      await saveResumeValue(db, levelShownKey('en→es', lvl), null);
    }
    questions = TOPICS.flatMap((topic) =>
      buildLessonTest(lessonFor('es', topic)!, { seed: SEED, learnedLang: 'es', contentLang: 'en', size: 9999 }).map((q) => ({ topic, q }))
    );
    render(
      <ThemeProvider>
        <LevelTestScreen />
      </ThemeProvider>
    );
    await flush();
  });
  afterEach(() => (Date.now as jest.Mock).mockRestore());

  const expectDockedNext = () => {
    expect(screen.getAllByTestId('learn-dock')).toHaveLength(1);
    expect(lastDock()).toMatchObject({ tone: 'next', testID: 'level-test-next' });
    expect(lastDock().label).toBeUndefined();
    expect(lastDock().secondary).toBeUndefined();
    expect(screen.getAllByTestId('level-test-next')).toHaveLength(1);
    expect(within(screen.getByTestId('learn-dock')).getByTestId('level-test-next')).toBeTruthy();
  };

  it('T4 wrong answer: Next is docked (tone next, default label) and the lesson button stays; before the answer the dock is the Check (tone check)', async () => {
    expect(lastDock()).toBeUndefined(); // a choice card has no Check
    await answer(false);
    expectDockedNext();
    expect(screen.queryByTestId('level-test-accept')).toBeNull();
    expect(screen.getByTestId('level-test-rule')).toBeTruthy();
  });

  it('T4 right answer: Next is docked (tone next, default label)', async () => {
    await answer(true);
    expectDockedNext();
  });
});
