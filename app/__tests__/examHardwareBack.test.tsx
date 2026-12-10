// Android's hardware Back on a level exam question does what the ✕ does: it asks before leaving, Back on the question
// keeps going with the answers given so far, and only "Leave" leaves. Outside the questions Back is left to the navigator.
// Mock pattern: examFinishError.test.tsx; the Back listener: mockExamResumeMidPaper.test.tsx.

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ level: 'A1' }),
  useRouter: () => ({ back: mockBack, push: jest.fn(), replace: jest.fn() }),
}));

const mockExam = [
  { kind: 'word_type', skill: 'words', itemId: 'o1', prompt: 'the window', answer: 'la ventana' },
  { kind: 'gap_mc', skill: 'grammar', itemId: 'g1', topicId: 'presente-regular', sentence: 'Yo ___ español.', options: ['hablo', 'hablas', 'habla'], correctIndex: 0 },
];
jest.mock('@/lib/exam/builder', () => ({ buildExam: () => mockExam }));

import { act, fireEvent, render } from '@testing-library/react-native';
import { BackHandler } from 'react-native';

import { getDb } from '@/lib/database';
import { GRAMMAR_PROGRESS_KEY } from '@/lib/grammar/syllabus';
import { EXAM_PROGRESS_KEY } from '@/lib/exam/result';
import { seedA1ExamState } from '@/lib/exam/devSeed';
import ExamScreen from '../exam';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);

const flush = makeFlush(8);

type Screen = ReturnType<typeof render>;

const press = async (screen: Screen, testID: string) => {
  fireEvent.press(screen.getByTestId(testID));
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

beforeEach(async () => {
  mockBack.mockClear();
  backHandlers.length = 0;
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    backHandlers.push(handler);
    return { remove: () => void backHandlers.splice(backHandlers.indexOf(handler), 1) };
  });
  await getDb().resetPcicCards();
  await getDb().resetGameProgress(GRAMMAR_PROGRESS_KEY);
  await getDb().resetGameProgress(EXAM_PROGRESS_KEY);
  await getDb().setPcicLevel('A1');
  await getDb().setOnboarding('en', 'es');
  await seedA1ExamState(getDb(), 'es', '2026-10-01');
});

afterEach(() => jest.restoreAllMocks());

describe('Level exam: hardware Back asks before leaving', () => {
  it('on a question Back asks, Back again keeps going on the same question, "Leave" leaves', async () => {
    const s = render(<ExamScreen />);
    await flush();
    // the intro has no ✕: Back is left to the navigator there
    expect(await hardwareBack()).toBe(false);

    await press(s, 'exam-start');
    fireEvent.changeText(s.getByTestId('exam-input'), 'la ventana');
    await press(s, 'exam-check');
    expect(s.getByTestId('exam-counter').props.children).toBe('Question 2 / 2');

    expect(await hardwareBack()).toBe(true);
    expect(mockBack).not.toHaveBeenCalled();
    expect(s.getByTestId('exam-leave')).toBeTruthy();

    expect(await hardwareBack()).toBe(true); // Back on the question = keep going
    expect(s.queryByTestId('exam-leave')).toBeNull();
    expect(s.getByTestId('exam-counter').props.children).toBe('Question 2 / 2');
    expect(mockBack).not.toHaveBeenCalled();

    expect(await hardwareBack()).toBe(true);
    await press(s, 'exam-leave');
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(await getDb().getExamResults()).toEqual({});
    s.unmount();
  });

  it('the answers given before Back still count: the result after keep going has both answers', async () => {
    const s = render(<ExamScreen />);
    await flush();
    await press(s, 'exam-start');
    fireEvent.changeText(s.getByTestId('exam-input'), 'la ventana');
    await press(s, 'exam-check');

    expect(await hardwareBack()).toBe(true);
    expect(await hardwareBack()).toBe(true);
    await press(s, 'exam-option-0');

    expect(s.getByTestId('exam-verdict')).toBeTruthy();
    expect((await getDb().getExamResults()).A1).toMatchObject({ last: 100 });
    // on the result Back is left to the navigator
    expect(await hardwareBack()).toBe(false);
    s.unmount();
  });
});
