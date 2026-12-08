// The lesson test shows the shared right / wrong feedback (AnswerFeedbackBox through LevelTestFeedback)
// after EVERY answer, then Next moves on (owner's feedback rows 799-801). Mock pattern: lessonTest.typedDiff.test.tsx.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('@/lib/xpAward', () => ({ ...jest.requireActual('@/lib/xpAward'), awardXpThen: jest.fn() }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  useLocalSearchParams: () => ({ topic: 'indefinido-regular' }),
}));

import { fireEvent, render, screen } from '@testing-library/react-native';

import { awardXpThen } from '@/lib/xpAward';
import LessonTest from '@/components/grammar/LessonTest';
import { getDb } from '@/lib/database.web';
import { buildLessonTest, type LessonTestQuestion } from '@/lib/grammar/lessonTest';
import { lessonFor } from '@/lib/grammar/syllabus';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const TOPIC = 'indefinido-regular';
const NOW = 1700000000000;
const flush = makeFlush(4);
const press = async (testID: string) => {
  fireEvent.press(screen.getByTestId(testID));
  await flush();
};

const lesson = lessonFor('es', TOPIC)!;
const qs = (): LessonTestQuestion[] => buildLessonTest(lesson, { seed: NOW, learnedLang: 'es', contentLang: 'en' });
const counter = () => screen.getByTestId('lesson-test-counter').props.children;

const answer = async (q: LessonTestQuestion, ok: boolean) => {
  const v = q.view;
  if (v.card === 'choice') {
    await press(`exam-option-${ok ? v.correctIndex : (v.correctIndex + 1) % v.options.length}`);
  } else if (v.card === 'type') {
    fireEvent.changeText(screen.getByTestId('exam-input'), ok ? v.answer : 'zzz');
    await press('exam-check');
  } else if (v.card === 'match') {
    const order = v.pairs.map((_, i) => i);
    if (!ok) [order[0], order[1]] = [order[1], order[0]];
    for (const i of order) await press(`exam-right-${i}`);
    await press('exam-check');
  } else {
    throw new Error('unexpected card');
  }
};

// plays the first `n` questions rightly (each with its Next)
const playRight = async (list: LessonTestQuestion[], n: number) => {
  for (let i = 0; i < n; i++) {
    await answer(list[i], true);
    await press('level-test-next');
  }
};

const mount = async (onSave = jest.fn()) => {
  render(
    <ThemeProvider>
      <LessonTest
        lesson={lesson}
        topicId={TOPIC}
        learnedLang="es"
        contentLang="en"
        level="A1"
        previous={null}
        onSave={onSave}
        onBackToSyllabus={jest.fn()}
        onLeave={jest.fn()}
      />
    </ThemeProvider>
  );
  await flush();
  return onSave;
};

describe('lesson test: the shared feedback after every answer', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
  });
  afterEach(() => (Date.now as jest.Mock).mockRestore());

  const first = (card: string) => qs().findIndex((q) => q.view.card === card);

  it('choice, right: "Correct" box, the next question waits for Next', async () => {
    const list = qs();
    const at = first('choice');
    expect(at).toBeGreaterThanOrEqual(0);
    await mount();
    await playRight(list, at);
    expect(counter()).toBe(`Question ${at + 1} / ${list.length}`);
    await answer(list[at], true);
    expect(screen.getByTestId('level-test-feedback-box')).toBeTruthy();
    expect(screen.getByTestId('level-test-feedback-badge')).toHaveTextContent(/Correct/);
    expect(counter()).toBe(`Question ${at + 1} / ${list.length}`);
    expect(screen.queryByTestId('exam-option-0')).toBeNull();
    await press('level-test-next');
    expect(counter()).toBe(`Question ${at + 2} / ${list.length}`);
    expect(screen.queryByTestId('level-test-feedback-box')).toBeNull();
  });

  it('choice, wrong: "Not quite" box with the right answer, one badge only', async () => {
    const list = qs();
    const at = first('choice');
    await mount();
    await playRight(list, at);
    await answer(list[at], false);
    expect(screen.getByTestId('level-test-feedback-badge')).toHaveTextContent(/Not quite/);
    expect(screen.getAllByText('Not quite')).toHaveLength(1);
    expect(screen.getByTestId('level-test-feedback-answer')).toHaveTextContent(list[at].review.answer);
    expect(screen.queryByTestId('exam-next')).toBeNull();
  });

  it('typed, wrong: the shared box and the letter diff', async () => {
    const list = qs();
    const at = first('type');
    expect(at).toBeGreaterThanOrEqual(0);
    const v = list[at].view;
    if (v.card !== 'type') throw new Error('unreachable');
    await mount();
    await playRight(list, at);
    await answer(list[at], false);
    expect(screen.getByTestId('level-test-feedback-badge')).toHaveTextContent(/Not quite/);
    expect(screen.getAllByText('Not quite')).toHaveLength(1);
    expect(screen.getByTestId('answer-compare-typed')).toHaveTextContent('zzz');
    expect(screen.getByTestId('answer-compare-correct')).toHaveTextContent(v.answer);
  });

  it('typed, right: "Correct" visible', async () => {
    const list = qs();
    const at = first('type');
    await mount();
    await playRight(list, at);
    await answer(list[at], true);
    expect(screen.getByTestId('level-test-feedback-badge')).toHaveTextContent(/Correct/);
    expect(counter()).toBe(`Question ${at + 1} / ${list.length}`);
    expect(screen.queryByTestId('exam-input')).toBeNull();
    await press('level-test-next');
    expect(counter()).toBe(`Question ${at + 2} / ${list.length}`);
  });

  it('match, right: "Correct" box, then Next', async () => {
    const list = qs();
    const at = first('match');
    expect(at).toBeGreaterThanOrEqual(0);
    await mount();
    await playRight(list, at);
    await answer(list[at], true);
    expect(screen.getByTestId('level-test-feedback-badge')).toHaveTextContent(/Correct/);
    await press('level-test-next');
    if (at + 1 < list.length) expect(counter()).toBe(`Question ${at + 2} / ${list.length}`);
    else expect(screen.getByTestId('lesson-test-score')).toBeTruthy();
  });

  it('match, wrong: one "Not quite" box that lists the right pairs, then Next', async () => {
    const list = qs();
    const at = first('match');
    const v = list[at].view;
    if (v.card !== 'match') throw new Error('unreachable');
    await mount();
    await playRight(list, at);
    await answer(list[at], false);
    expect(screen.getByTestId('level-test-feedback-badge')).toHaveTextContent(/Not quite/);
    expect(screen.getAllByText('Not quite')).toHaveLength(1);
    expect(screen.queryByTestId('exam-next')).toBeNull();
    for (const p of v.pairs) expect(screen.getByTestId('level-test-feedback-question')).toHaveTextContent(new RegExp(`${p.left} = ${p.right}`));
    await press('level-test-next');
    if (at + 1 < list.length) expect(counter()).toBe(`Question ${at + 2} / ${list.length}`);
    else expect(screen.getByTestId('lesson-test-score')).toBeTruthy();
  });

  it('the XP of a right answer is awarded at answer time, also if the learner leaves before Next', async () => {
    const list = qs();
    await mount();
    await answer(list[0], true);
    expect(awardXpThen).toHaveBeenCalledTimes(1);
    expect(awardXpThen).toHaveBeenCalledWith('grammar', list[0].id, expect.any(Function));
    await press('lesson-test-close');
    await press('lesson-test-keep-going');
    await press('level-test-next');
    expect(awardXpThen).toHaveBeenCalledTimes(1);
  });

  it('a double tap on Next on the last question saves and awards once', async () => {
    const list = qs();
    const onSave = await mount();
    await playRight(list, list.length - 1);
    await answer(list[list.length - 1], true);
    expect(awardXpThen).toHaveBeenCalledTimes(list.length);
    const next = screen.getByTestId('level-test-next');
    fireEvent.press(next);
    fireEvent.press(next);
    await flush();
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(awardXpThen).toHaveBeenCalledTimes(list.length);
    expect(screen.getByTestId('lesson-test-score')).toHaveTextContent(new RegExp(`^${list.length}/${list.length}`));
  });

  it('the score is the number of right answers (one right, one wrong)', async () => {
    const list = qs();
    const onSave = await mount();
    await answer(list[0], true);
    await press('level-test-next');
    await answer(list[1], false);
    await press('level-test-next');
    for (let i = 2; i < list.length; i++) {
      await answer(list[i], true);
      await press('level-test-next');
    }
    expect(screen.getByTestId('lesson-test-score')).toHaveTextContent(new RegExp(`^${list.length - 1}/${list.length}`));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0]).toMatchObject({ last: Math.round(((list.length - 1) / list.length) * 100) });
  });

  it('leaving in the middle of a feedback and coming back: the answer counts once, the test goes on', async () => {
    const list = qs();
    await mount();
    await answer(list[0], true);
    await press('lesson-test-close');
    await press('lesson-test-keep-going');
    expect(screen.getByTestId('level-test-feedback-badge')).toHaveTextContent(/Correct/);
    await press('level-test-next');
    expect(counter()).toBe(`Question 2 / ${list.length}`);
    for (let i = 1; i < list.length; i++) {
      await answer(list[i], false);
      await press('level-test-next');
    }
    expect(screen.getByTestId('lesson-test-score')).toHaveTextContent(new RegExp(`^1/${list.length}`));
  });
});
