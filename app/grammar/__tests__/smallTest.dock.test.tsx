// The small test's result cards dock Next (tone next, the default label) and show the one "I mistyped" button under the
// answer box, on both task paths (the question path with LevelTestFeedback, the item path with the small-test-miss box).
// Mock pattern: smallTest.play.test.tsx.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('@/lib/chime', () => ({ playChime: jest.fn((done?: () => void) => done?.()) }));
const mockBack = jest.fn();
const mockPush = jest.fn();
const mockReplace = jest.fn();
// which typed task kind the B1 topic lt-5 holds (the resume test below plays each of them)
let mockB1Kind = 'opencloze';
let mockParams: { level?: string } = { level: 'a1' };
// the levels the course offers (the next-level button of the end card reads them)
let mockLevels = ['A1', 'A2', 'B1', 'C1'];
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: mockPush, replace: mockReplace }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void | (() => void)) => {
    const { useEffect } = require('react');
    useEffect(() => {
      cb();
    }, []);
  },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('@/components/FeedbackModal', () => {
  const { Text } = require('react-native');
  return {
    __esModule: true,
    default: (p: { currentCard: string; languagePair: string; level: string }) => (
      <Text testID="fb-card">{`${p.currentCard} | ${p.languagePair} | ${p.level}`}</Text>
    ),
  };
});

// lt-0 core+ (Alpha), lt-1 core (Beta), lt-2 exam (Gamma), lt-3 full (Delta), all A1 with 12 choice items; lt-4 core at A2 with 8 word-bank items.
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
  lessons['lt-4'] = {
    ...base,
    topic: 'lt-4',
    level: 'A2',
    items: Array.from({ length: 8 }, (_, i) => ({
      kind: 'bank',
      id: `lt-4-b${i}`,
      bank: ['rojo', 'alto'],
      es: `Los coches ${i} son ___.`,
      word: 'rojo',
      answer: 'rojos',
      tr: { en: 'The cars are red.' },
      why: { en: 'Agrees in number.' },
    })),
  };
  const topics = defs.map((d) => ({ id: d.id, level: d.level, unit: 'u', title: { en: d.title }, blurb: { en: '' } }));
  return {
    ...actual,
    syllabusLevels: () => mockLevels,
    syllabusForLevel: (level: string) => topics.filter((tp) => tp.level === level),
    hasLesson: (_lang: string, id: string) => id in lessons,
    lessonFor: (_lang: string, id: string) => {
      if (id !== 'lt-5') return lessons[id];
      const tr = { en: 'tr' };
      const why = { en: 'why' };
      const make: Record<string, (i: number) => object> = {
        opencloze: (i) => ({ kind: 'opencloze', text: `Mi hermano está aquí ${i}. ___ veo todos los días.`, answers: ['Lo'], tr, why }),
        fix: (i) => ({ kind: 'fix', es: `Los casa ${i} son rojas.`, wrongIndex: 1, answer: 'casas', tr, explain: why }),
        bank: (i) => ({ kind: 'bank', bank: ['rojo', 'alto'], es: `Los coches ${i} son ___.`, word: 'rojo', answer: 'rojos', tr, why }),
        noun: (i) => ({ kind: 'noun', base: `la ciudad ${i}`, ask: { en: 'plural' }, answer: 'las ciudades', why }),
      };
      return { ...base, topic: id, level: 'B1', items: Array.from({ length: 8 }, (_, i) => ({ ...make[mockB1Kind](i), id: `lt-5-x${i}` })) };
    },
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
import { GRAMMAR_RANDOM_KEY, evidenceFromRows } from '@/lib/grammar/randomRound';
import { loadSmallState, smallKey } from '@/lib/grammar/smallTest';
import { saveResumeValue } from '@/lib/resumeStore';
import { ThemeProvider } from '@/lib/ThemeContext';
import SmallTestScreen from '../small-test';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const NOW = 1700000000000;
const SEED = NOW % 2147483647;
const TOPICS = ['lt-0', 'lt-1', 'lt-2', 'lt-3'];
const flush = makeFlush(4);
let mockNow = NOW;
const press = async (testID: string) => {
  mockNow += 600;
  fireEvent.press(screen.getByTestId(testID));
  await flush();
};
const text = (testID: string) => {
  const c = screen.getByTestId(testID).props.children;
  return Array.isArray(c) ? c.join('') : String(c);
};
const has = (testID: string) => screen.queryByTestId(testID) !== null;
const lastDock = () => mockDocks[mockDocks.length - 1];

let questions: { topic: string; q: LessonTestQuestion }[] = [];
const buildAll = () =>
  TOPICS.flatMap((topic) =>
    buildLessonTest(lessonFor('es', topic)!, { seed: SEED, learnedLang: 'es', contentLang: 'en', size: 9999 }).map((q) => ({ topic, q }))
  );
const answer = async (ok: boolean) => {
  const sentence = text('exam-text');
  const found = questions.find((x) => x.q.view.card === 'choice' && x.q.view.text === sentence)!;
  const v = found.q.view;
  if (v.card !== 'choice') throw new Error('choice only');
  await press(`exam-option-${ok ? v.correctIndex : (v.correctIndex + 1) % v.options.length}`);
  return found;
};

// one docked action, tone next, the default label (no own label), and it is the only Next on the screen
const expectDockedNext = (nextID: string) => {
  expect(screen.getAllByTestId('learn-dock')).toHaveLength(1);
  expect(lastDock()).toMatchObject({ tone: 'next', testID: nextID });
  expect(lastDock().label).toBeUndefined();
  expect(lastDock().secondary).toBeUndefined();
  expect(screen.getAllByTestId(nextID)).toHaveLength(1);
  expect(within(screen.getByTestId('learn-dock')).getByTestId(nextID)).toBeTruthy();
};

describe('grammar small test: docked Next and "I mistyped" under the answer box', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    mockDocks.length = 0;
    mockParams = { level: 'a1' };
    mockNow = NOW;
    jest.spyOn(Date, 'now').mockImplementation(() => mockNow);
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
    await db.resetGameProgress(GRAMMAR_RANDOM_KEY);
    for (const lvl of ['A1', 'A2']) await saveResumeValue(db, smallKey('en→es', lvl), null);
    questions = buildAll();
  });
  afterEach(() => (Date.now as jest.Mock).mockRestore());

  const open = async () => {
    const view = render(
      <ThemeProvider>
        <SmallTestScreen />
      </ThemeProvider>
    );
    await flush();
    return view;
  };
  const start = async () => {
    const view = await open();
    await press('small-test-start');
    return view;
  };

  it('T1 question path, wrong answer: Next is docked (tone next, default label), "I mistyped" is under the box, not in it, the lesson button stays', async () => {
    await start();
    await answer(false);
    expectDockedNext('level-test-next');
    expect(screen.getByTestId('small-test-mistyped')).toHaveTextContent('I mistyped');
    expect(within(screen.getByTestId('level-test-feedback-box')).queryByTestId('small-test-mistyped')).toBeNull();
    expect(has('level-test-rule')).toBe(true);
  });

  it('T1 item path, wrong typed answer: Next is docked (tone next, default label), "I mistyped" is under the box, not in it, the lesson button stays', async () => {
    mockParams = { level: 'a2' };
    await open();
    await press('small-test-start');
    fireEvent.changeText(screen.getByTestId('bank-input'), 'rojo');
    await press('bank-check');
    expect(has('small-test-miss')).toBe(true);
    expectDockedNext('small-test-miss-next');
    expect(screen.getByTestId('small-test-mistyped')).toHaveTextContent('I mistyped');
    expect(within(screen.getByTestId('small-test-miss')).queryByTestId('small-test-mistyped')).toBeNull();
    expect(has('small-test-miss-lesson')).toBe(true);
  });

  it('T2 "I mistyped" does what "Accept as correct" did: the answer counts as right and mistyped, no follow-up', async () => {
    await start();
    const { q, topic } = await answer(false);
    await press('small-test-mistyped');
    expect(text('small-test-header')).toBe('A1 topic test · 2/10');
    const st = await loadSmallState(getDb(), 'en→es', 'A1');
    expect(st.run!.answers[0]).toMatchObject({ qid: q.id, ok: true, mistyped: true });
    expect(st.run!.pending).toHaveLength(0);
    const ev = evidenceFromRows(await getDb().getGameProgress(GRAMMAR_RANDOM_KEY));
    expect(ev.get(topic)?.answers).toEqual([{ id: q.id, kind: q.kind, ok: true, at: expect.any(String) }]);
  });

  it('T2 item path: pressing it counts the typed answer as right and mistyped', async () => {
    mockParams = { level: 'a2' };
    await open();
    await press('small-test-start');
    fireEvent.changeText(screen.getByTestId('bank-input'), 'rojo');
    await press('bank-check');
    await press('small-test-mistyped');
    const st = await loadSmallState(getDb(), 'en→es', 'A2');
    expect(st.run!.answers[0]).toMatchObject({ ok: true, mistyped: true, type: 'bank' });
  });

  it('T3 right answer: Next is docked (tone next, default label), no "I mistyped"', async () => {
    await start();
    await answer(true);
    expectDockedNext('level-test-next');
    expect(has('small-test-mistyped')).toBe(false);
  });

  it('T5 two answers, leave, come back: the progress is kept', async () => {
    const first = await start();
    for (let i = 0; i < 2; i++) {
      await answer(true);
      await press('level-test-next');
    }
    await press('small-test-close');
    first.unmount();
    await open();
    expect(has('small-test-intro')).toBe(false);
    expect(text('small-test-header')).toBe('A1 topic test · 3/10');
    expect((await loadSmallState(getDb(), 'en→es', 'A1')).run!.answers).toHaveLength(2);
  });
});
