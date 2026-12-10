// Android's hardware Back in the random grammar round does what the ✕ does: on a question and on the answer's feedback
// box it asks before leaving, Back on the question keeps going exactly where the round stood, and only "Leave" leaves (the
// round stays saved). On the check result and the end of the round Back is left to the navigator.
// Pattern: app/__tests__/examHardwareBack.test.tsx; mock pattern: randomRound.play.test.tsx.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('@/lib/chime', () => ({ playChime: jest.fn((done?: () => void) => done?.()) }));
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  useLocalSearchParams: () => ({}),
}));

// Eight written topics, each with the choice items of the legacy fixture (as in randomRound.play.test.tsx).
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

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler } from 'react-native';

import { getDb } from '@/lib/database.web';
import { lessonFor } from '@/lib/grammar/syllabus';
import { buildLessonTest, type LessonTestQuestion } from '@/lib/grammar/lessonTest';
import { GRAMMAR_RANDOM_KEY, META_ITEM_ID, runFromRows } from '@/lib/grammar/randomRound';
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
const onScreen = () => {
  const sentence = text('exam-text');
  const found = questions.find((x) => x.q.view.card === 'choice' && x.q.view.text === sentence);
  if (!found) throw new Error(`no question for "${sentence}"`);
  return found.q;
};
// Taps the right (or a wrong) option of the question on screen; `next` also presses Next on the feedback box.
const answer = async (ok: boolean, next = true) => {
  const v = onScreen().view;
  if (v.card !== 'choice') throw new Error('choice only');
  await press(`exam-option-${ok ? v.correctIndex : (v.correctIndex + 1) % v.options.length}`);
  if (next) await press('level-test-next');
};

// The hardware Back listeners the screen registers (the latest one is the screen's).
const backHandlers: (() => boolean | null | undefined)[] = [];
const hardwareBack = async (): Promise<boolean | null | undefined> => {
  let handled: boolean | null | undefined = false;
  await act(async () => {
    handled = backHandlers.length ? backHandlers[backHandlers.length - 1]() : false;
  });
  await flush();
  return handled;
};

describe('random grammar round: hardware Back asks before leaving', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    backHandlers.length = 0;
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
      backHandlers.push(handler);
      return { remove: () => void backHandlers.splice(backHandlers.indexOf(handler), 1) };
    });
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
    await db.resetGameProgress(GRAMMAR_RANDOM_KEY);
    // a mixed round (the first round would be the full check)
    await db.setGameProgress(GRAMMAR_RANDOM_KEY, META_ITEM_ID, 'meta', { rounds: 1 });
    questions = TOPICS.flatMap((topic) =>
      buildLessonTest(lessonFor('es', topic)!, { seed: SEED, learnedLang: 'es', contentLang: 'en', size: 9999 }).map((q) => ({ topic, q }))
    );
  });
  afterEach(() => jest.restoreAllMocks());

  const open = async () => {
    const view = render(
      <ThemeProvider>
        <RandomRoundScreen />
      </ThemeProvider>
    );
    await flush();
    return view;
  };

  it('on a question Back asks, Back again keeps going on the same question, "Leave" leaves with the round saved', async () => {
    const view = await open();
    await answer(true);
    expect(text('random-counter')).toBe('Check 2/10');
    const sentence = text('exam-text');

    expect(await hardwareBack()).toBe(true);
    expect(mockBack).not.toHaveBeenCalled();
    expect(screen.getByTestId('random-leave-overlay')).toBeTruthy();

    expect(await hardwareBack()).toBe(true); // Back on the question = keep going
    expect(screen.queryByTestId('random-leave-overlay')).toBeNull();
    expect(text('random-counter')).toBe('Check 2/10');
    expect(text('exam-text')).toBe(sentence);
    expect(mockBack).not.toHaveBeenCalled();

    expect(await hardwareBack()).toBe(true);
    await press('random-leave');
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(runFromRows(await getDb().getGameProgress(GRAMMAR_RANDOM_KEY))?.steps).toHaveLength(1);
    view.unmount();
  });

  it('on the feedback box Back asks too, and keep going shows the same box, still waiting for Next', async () => {
    const view = await open();
    await answer(false, false);
    expect(screen.getByTestId('level-test-next')).toBeTruthy();

    expect(await hardwareBack()).toBe(true);
    expect(screen.getByTestId('random-leave-overlay')).toBeTruthy();
    expect(await hardwareBack()).toBe(true);
    expect(screen.queryByTestId('random-leave-overlay')).toBeNull();
    expect(screen.getByTestId('level-test-next')).toBeTruthy();
    expect(text('random-counter')).toBe('Check 1/10');
    expect(mockBack).not.toHaveBeenCalled();
    view.unmount();
  });

  it('on the check result Back is left to the navigator', async () => {
    const view = await open();
    for (let i = 0; i < 10; i++) await answer(i >= 4);
    expect(screen.getByTestId('random-practice-these')).toBeTruthy();
    expect(await hardwareBack()).toBe(false);
    expect(screen.queryByTestId('random-leave-overlay')).toBeNull();
    view.unmount();
  });
});
