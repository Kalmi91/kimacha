// Android's hardware Back on a placement question (multiple choice or the typing round) does what the ✕ does: it asks
// before leaving, Back on the question keeps going where the test stood, and only "Leave" leaves. On the result Back is
// left to the navigator. Mock pattern: placementTyping.test.tsx; the Back listener: mockExamResumeMidPaper.test.tsx.

const mockBack = jest.fn();
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, replace: mockReplace, push: jest.fn() }),
}));

jest.mock('@/lib/exam/placementQuestions', () => ({
  ...jest.requireActual('@/lib/exam/placementQuestions'),
  buildPlacementQuestion: (input: { level: string; position: number; used: Set<string> }) =>
    input.position % 2 === 1
      ? { kind: 'gap', level: input.level, topicId: 'presente-regular', itemId: `g${input.used.size}`, sentence: 'Yo ___ español.', options: ['hablo', 'hablas', 'habla'], correctIndex: 0 }
      : { kind: 'word', level: input.level, itemId: `o${100 + input.used.size}`, word: 'la ventana', options: ['the window', 'the door', 'the wall', 'the roof'], correctIndex: 0 },
}));

jest.mock('@/lib/exam/placementTyping', () => ({
  ...jest.requireActual('@/lib/exam/placementTyping'),
  buildTypingQuestions: () => ['gyönyörű', 'bögre', 'szék', 'víz', 'kávé'].map((answer, i) => ({ itemId: `t${i}`, prompt: `meaning ${i}`, answer })),
}));

import { act, fireEvent, render } from '@testing-library/react-native';
import { BackHandler } from 'react-native';

import { setPcicTarget } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { LearnerProvider, LearnerStore } from '@/lib/learner';
import PlacementScreen from '../placement';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);

const flush = makeFlush(8);

type Screen = ReturnType<typeof render>;

const press = async (screen: Screen, testID: string) => {
  fireEvent.press(screen.getByTestId(testID));
  await flush();
};

/** Mounts the screen for a learner of `target`. */
const mount = async (target: 'hu' | 'es'): Promise<Screen> => {
  setPcicTarget(target, 'en');
  await getDb().setOnboarding('en', target);
  const store = new LearnerStore();
  await store.refresh(['direction']);
  const screen = render(
    <LearnerProvider store={store}>
      <PlacementScreen />
    </LearnerProvider>,
  );
  await flush();
  return screen;
};

/** Answers the multiple-choice questions: the first `right` ones correctly, the rest "I don't know". */
const playChoice = async (screen: Screen, right: number) => {
  for (let n = 0; n < 40 && screen.queryByTestId('placement-dont-know'); n++) await press(screen, n < right ? 'placement-option-0' : 'placement-dont-know');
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

beforeEach(() => {
  mockBack.mockClear();
  mockReplace.mockClear();
  backHandlers.length = 0;
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    backHandlers.push(handler);
    return { remove: () => void backHandlers.splice(backHandlers.indexOf(handler), 1) };
  });
});

afterEach(() => jest.restoreAllMocks());

afterAll(() => setPcicTarget('es'));

describe('Placement test: hardware Back asks before leaving', () => {
  it('on a question Back asks, Back again keeps going on the same question, "Leave" leaves', async () => {
    const s = await mount('es');
    await press(s, 'placement-option-0');
    await press(s, 'placement-option-0');
    expect(s.getByTestId('placement-counter').props.children).toBe('Question 3');

    expect(await hardwareBack()).toBe(true);
    expect(mockBack).not.toHaveBeenCalled();
    expect(s.getByTestId('placement-leave')).toBeTruthy();

    expect(await hardwareBack()).toBe(true); // Back on the question = keep going
    expect(s.queryByTestId('placement-leave')).toBeNull();
    expect(s.getByTestId('placement-counter').props.children).toBe('Question 3');
    expect(mockBack).not.toHaveBeenCalled();

    expect(await hardwareBack()).toBe(true);
    await press(s, 'placement-leave');
    expect(mockBack).toHaveBeenCalledTimes(1);
    s.unmount();
  });

  it('in the typing round Back asks too and keeps the words typed so far', async () => {
    const s = await mount('hu');
    await playChoice(s, 18);
    fireEvent.changeText(s.getByTestId('exam-input'), 'gyönyörű');
    await press(s, 'exam-check');
    const counter = s.getByTestId('placement-counter').props.children;

    expect(await hardwareBack()).toBe(true);
    expect(s.getByTestId('placement-leave')).toBeTruthy();
    expect(await hardwareBack()).toBe(true);
    expect(s.queryByTestId('placement-leave')).toBeNull();
    expect(s.getByTestId('placement-counter').props.children).toBe(counter);
    expect(mockBack).not.toHaveBeenCalled();
    s.unmount();
  });

  it('on the result Back is left to the navigator', async () => {
    const s = await mount('es');
    await playChoice(s, 40);
    expect(s.getByTestId('placement-result')).toBeTruthy();
    expect(await hardwareBack()).toBe(false);
    s.unmount();
  });
});
