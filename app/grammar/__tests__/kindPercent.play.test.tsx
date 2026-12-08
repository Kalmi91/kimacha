//  - the lesson % is the average over ALL task kinds, a kind not yet done counts as 0;
//    the lesson list and the lesson screen give the same number (lessonScore).
//  - matching gets partial credit (1 mistake out of 6 pairs = 5/6, not 0).
//  - an abandoned task is saved ("3/10 · 20%"), when reopened it continues
//    from there, and the better result overwrites the old one.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  useLocalSearchParams: () => ({ topic: 'ser-estar' }),
}));

import { fireEvent, render, screen } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import { hashString, shuffleNoFixedPoints } from '@/lib/shuffle';
import { buildGrammarRound } from '@/lib/games/grammarChoice';
import { getGrammarTopic, isFormItem } from '@/lib/games/content';
import { GRAMMAR_PROGRESS_KEY, lessonKinds } from '@/lib/grammar/syllabus';
import GrammarLessonScreen from '../[topic]';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(3);

// ser-estar's se-match-01 has 6 pairs; the right column order is a seeded
// shuffle (no pair in its own row) of the pair indices, keyed by the item's own id (GrammarDrill.tsx
// MatchDrillItem), so it is exactly reproducible here.
// +1: the unmatched extra on the right (taken from the lesson's other match item).
const RIGHT_ORDER = shuffleNoFixedPoints(7, hashString('se-match-01'));

// ser-estar's form items (the vosotros ones drop out): a round of 10. buildGrammarRound mixes the form block with the
// round seed (GrammarDrill: hashString(`${topic}:${Date.now()}`)), so the clock is fixed where the answers matter.
const NOW = 1700000000000;
const FORM_ANSWERS = buildGrammarRound(getGrammarTopic('es', 'ser-estar')!, hashString(`ser-estar:${NOW}`))
  .filter((r) => isFormItem(r.item as never))
  .map((r) => (r.item as { answer: string }).answer);

const KIND_COUNT = lessonKinds('es', 'ser-estar').length;

async function solveMatch(wrongFirst = false) {
  if (wrongFirst) {
    // the 1st left item (pair 0) with a wrong right one: that pair is lost
    const wrongPos = RIGHT_ORDER.findIndex((p) => p !== 0);
    fireEvent.press(screen.getByTestId('match-left-0'));
    fireEvent.press(screen.getByTestId(`match-right-${wrongPos}`));
  }
  for (let li = 0; li < 6; li++) {
    fireEvent.press(screen.getByTestId(`match-left-${li}`));
    fireEvent.press(screen.getByTestId(`match-right-${RIGHT_ORDER.indexOf(li)}`));
  }
  fireEvent.press(screen.getByTestId('grammar-next'));
  await flush(1);
}

async function answerForm(i: number, right: boolean) {
  fireEvent.changeText(screen.getByTestId('formInput'), right ? FORM_ANSWERS[i] : 'xxx');
  fireEvent.press(screen.getByTestId('formCheck'));
  await flush(1);
  fireEvent.press(screen.getByTestId('grammar-next'));
  await flush(1);
}

async function clearProgress() {
  const db = getDb();
  await db.setOnboarding('en', 'es');
  (db as any).__setLevelForTest('A1');
  // clean slate: the web DB lives in memory between the tests
  for (const kind of ['choice', 'match', 'form', 'why', 'transform']) {
    for (const suffix of ['best', 'run', 'answered', 'correct']) {
      await db.setGameProgress(GRAMMAR_PROGRESS_KEY, `ser-estar:${kind}:${suffix}`, 'cleared', null);
    }
  }
}

describe('grammar lesson screen: lesson % = average of ALL kinds', () => {
  beforeEach(clearProgress);

  it('one perfect kind out of several is NOT 100% for the lesson', async () => {
    expect(KIND_COUNT).toBeGreaterThan(1);
    render(<GrammarLessonScreen />);
    await flush(4);

    expect(screen.queryByTestId('grammar-kind-percent-match')).toBeNull();

    fireEvent.press(screen.getByTestId('grammar-start-match'));
    await flush(1);
    await solveMatch();

    // 6/6 pairs = 100% for the kind, but the lesson average is over all kinds: 100 / KIND_COUNT
    expect(screen.getByTestId('grammar-lesson-percent')).toHaveTextContent(`So far: ${Math.round(100 / KIND_COUNT)}% correct`);
    // the done page no longer has a way back to the lesson (E205); reopen the lesson screen, the progress is saved
    screen.unmount();
    render(<GrammarLessonScreen />);
    await flush(1);
    expect(screen.getByTestId('grammar-kind-percent-match')).toHaveTextContent('So far: 100% correct');
    expect(screen.queryByTestId('grammar-kind-percent-form')).toBeNull();
  });

  it('a match with one wrong pair out of six scores 5/6 = 83%, not 0', async () => {
    render(<GrammarLessonScreen />);
    await flush(4);

    fireEvent.press(screen.getByTestId('grammar-start-match'));
    await flush(1);
    await solveMatch(true);

    // the done page no longer has a way back to the lesson (E205); reopen the lesson screen, the progress is saved
    screen.unmount();
    render(<GrammarLessonScreen />);
    await flush(1);
    expect(screen.getByTestId('grammar-kind-percent-match')).toHaveTextContent('So far: 83% correct');
  });
});

describe('grammar lesson screen: a half-done round is saved and resumed', () => {
  beforeEach(clearProgress);
  beforeEach(() => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
  });
  afterEach(() => {
    (Date.now as jest.Mock).mockRestore();
  });

  it('shows "3/10 · 20%" for 2 right of 3 answered, resumes at item 4, and a weaker restart does not lower the best', async () => {
    render(<GrammarLessonScreen />);
    await flush(4);

    fireEvent.press(screen.getByTestId('grammar-start-form'));
    await flush(1);
    await answerForm(0, true);
    await answerForm(1, true);
    await answerForm(2, false);

    // ✕: back to the lesson, the round is left unfinished
    fireEvent.press(screen.getByText('✕'));
    await flush(1);
    expect(screen.getByTestId('grammar-kind-percent-form')).toHaveTextContent('3/10 · 20%');

    // reopened, it continues at the 4th item
    fireEvent.press(screen.getByTestId('grammar-start-form'));
    await flush(1);
    expect(screen.getByTestId('grammar-drill-progress')).toHaveTextContent('4 / 10');
    for (let i = 3; i < 10; i++) await answerForm(i, true);

    // 9/10 = 90%: the end of the round, the kind's best
    expect(screen.getByText('9/10')).toBeTruthy();
    // the done page no longer has a way back to the lesson (E205); reopen the lesson screen, the progress is saved
    screen.unmount();
    render(<GrammarLessonScreen />);
    await flush(1);
    expect(screen.getByTestId('grammar-kind-percent-form')).toHaveTextContent('So far: 90% correct');

    // a new, weaker half-finished round: the row shows its own standing, but the kind's best does not get worse
    fireEvent.press(screen.getByTestId('grammar-start-form'));
    await flush(1);
    await answerForm(0, false);
    fireEvent.press(screen.getByText('✕'));
    await flush(1);
    expect(screen.getByTestId('grammar-kind-percent-form')).toHaveTextContent('1/10 · 0%');
    const rows = await getDb().getGameProgress(GRAMMAR_PROGRESS_KEY);
    expect(rows.find((r) => r.itemId === 'ser-estar:form:best')?.data).toEqual({ correct: 9, total: 10 });
  });
});
