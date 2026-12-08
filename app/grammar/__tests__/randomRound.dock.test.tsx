// The random round's practice explanation card docks its Next above the keyboard like the other grammar rounds: the
// bar is `learn-dock`, the card's scroller holds no Next, and the press goes on to the next question (the rule button stays in the card).
// Setup copied from randomRound.play.test.tsx.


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

import { getDb } from '@/lib/database.web';
import { lessonFor } from '@/lib/grammar/syllabus';
import { buildLessonTest, type LessonTestQuestion } from '@/lib/grammar/lessonTest';
import { GRAMMAR_RANDOM_KEY, META_ITEM_ID } from '@/lib/grammar/randomRound';
import { ThemeProvider } from '@/lib/ThemeContext';
import RandomRoundScreen from '../random';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const NOW = 1700000000000;
const SEED = NOW % 2147483647;
const TOPICS = Array.from({ length: 8 }, (_, i) => `rr-${i}`);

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
const answer = async (ok: boolean, instant = false) => {
  const sentence = text('exam-text');
  const found = questions.find((x) => x.q.view.card === 'choice' && x.q.view.text === sentence);
  if (!found || found.q.view.card !== 'choice') throw new Error(`no question for "${sentence}"`);
  const v = found.q.view;
  await press(`exam-option-${ok ? v.correctIndex : (v.correctIndex + 1) % v.options.length}`);
  if (!ok && !instant) await press('exam-next');
  return found;
};

describe('random round: the practice Next docks above the keyboard', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
    await db.resetGameProgress(GRAMMAR_RANDOM_KEY);
    // the next rounds are mixed ones: 10 check questions, then the check result, then the practice
    await db.setGameProgress(GRAMMAR_RANDOM_KEY, META_ITEM_ID, 'meta', { rounds: 1 });
    questions = buildAll();
    render(
      <ThemeProvider>
        <RandomRoundScreen />
      </ThemeProvider>
    );
    await flush();
    for (let i = 0; i < 10; i++) await answer(i >= 4);
    await press('random-practice-these');
  });
  afterEach(() => (Date.now as jest.Mock).mockRestore());

  it.each([true, false])('the explanation card (answer right = %s): Next is on the docked bar only, and moves on to the next question', async (ok) => {
    await answer(ok, true);
    expect(within(screen.getByTestId('learn-dock')).getByTestId('random-next')).toBeTruthy();
    expect(screen.getAllByTestId('random-next')).toHaveLength(1);
    expect(screen.getByTestId('random-rule')).toBeTruthy();
    await press('random-next');
    expect(screen.queryByTestId('learn-dock')).toBeNull();
    expect(screen.queryByTestId('random-feedback-box')).toBeNull();
    expect(screen.getByTestId('exam-text')).toBeTruthy();
  });
});
