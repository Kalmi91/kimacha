// Android's hardware Back in a grammar lesson's end test does what the ✕ does: on a question and on the answer's feedback
// box it asks before leaving, Back on the question keeps going where the test stood (the answers given so far count), and
// only "Leave" leaves (back to the lesson, without saving). On the result Back is left to the navigator.
// Pattern: app/__tests__/examHardwareBack.test.tsx; mock pattern: lessonTest.feedback.test.tsx.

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
  useLocalSearchParams: () => ({ topic: 'indefinido-regular' }),
}));

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler } from 'react-native';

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

const onSave = jest.fn();
const onLeave = jest.fn();
const mount = async () => {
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
        onLeave={onLeave}
      />
    </ThemeProvider>
  );
  await flush();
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

describe('lesson test: hardware Back asks before leaving', () => {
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
  });
  afterEach(() => jest.restoreAllMocks());

  it('on a question Back asks, Back again keeps going on the same question, "Leave" leaves without saving', async () => {
    const list = qs();
    await mount();
    await playRight(list, 2);
    expect(screen.getByTestId('lesson-test-counter')).toHaveTextContent(`Question 3 / ${list.length}`);

    expect(await hardwareBack()).toBe(true);
    expect(screen.getByTestId('lesson-test-leave')).toBeTruthy();
    expect(onLeave).not.toHaveBeenCalled();

    expect(await hardwareBack()).toBe(true); // Back on the question = keep going
    expect(screen.queryByTestId('lesson-test-leave')).toBeNull();
    expect(screen.getByTestId('lesson-test-counter')).toHaveTextContent(`Question 3 / ${list.length}`);
    expect(onLeave).not.toHaveBeenCalled();

    expect(await hardwareBack()).toBe(true);
    await press('lesson-test-leave');
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('the answers given before Back still count: the result after keep going has all of them', async () => {
    const list = qs();
    await mount();
    await playRight(list, 2);
    await answer(list[2], true);
    expect(screen.getByTestId('level-test-next')).toBeTruthy();

    // on the feedback box Back asks too, and keep going shows the same box, still waiting for Next
    expect(await hardwareBack()).toBe(true);
    expect(screen.getByTestId('lesson-test-leave')).toBeTruthy();
    expect(await hardwareBack()).toBe(true);
    expect(screen.getByTestId('level-test-next')).toBeTruthy();
    await press('level-test-next');

    for (let i = 3; i < list.length; i++) {
      await answer(list[i], true);
      await press('level-test-next');
    }
    expect(screen.getByTestId('lesson-test-score')).toHaveTextContent(new RegExp(`^${list.length}/${list.length}`));
    expect(onSave).toHaveBeenCalledTimes(1);
    // on the result Back is left to the navigator
    expect(await hardwareBack()).toBe(false);
    expect(onLeave).not.toHaveBeenCalled();
  });
});
