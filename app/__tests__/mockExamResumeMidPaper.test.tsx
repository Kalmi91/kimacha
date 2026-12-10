// Feedback row 492 (the #344 emulator run): leaving the practice exam in the middle of a paper, or the app closing there,
// restarted that paper and its clock on return; a hardware Back on a writing task left the exam without asking.
// Here: the open paper resumes at the same task with the answers given and the time that was left (the time spent
// outside the exam is not taken off), and Back on every task kind asks like the ✕.
// Mock pattern: app/__tests__/mockExam.test.tsx.

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ level: 'A1' }),
  useRouter: () => ({ back: mockBack, push: jest.fn(), replace: jest.fn() }),
}));

jest.mock('@/lib/speech', () => ({
  speak: jest.fn(),
  speakSequence: jest.fn(),
  stop: jest.fn(),
  stopSpeaking: jest.fn(),
  loadVoices: jest.fn().mockResolvedValue(undefined),
  hasVoiceFor: jest.fn(() => true),
}));

import type { MockExam } from '@/lib/exam/mock/types';

// Like mockExam.test.tsx, with a writing paper of two tasks (so the open paper has a task to come back to).
const exam = (): MockExam => ({
  target: 'es',
  level: 'A1',
  seed: 1,
  official: true,
  skillNames: {
    reading: 'Comprensión de lectura',
    writing: 'Expresión e interacción escritas',
    listening: 'Comprensión auditiva',
    speaking: 'Expresión e interacción orales',
  },
  rule: {
    kind: 'groups',
    groups: [
      { skills: ['reading', 'writing'], needed: 30, of: 50 },
      { skills: ['listening', 'speaking'], needed: 30, of: 50 },
    ],
  },
  papers: [
    {
      id: 'reading',
      name: 'Comprensión de lectura',
      minutes: 45,
      points: 25,
      placeholder: false,
      tasks: [
        {
          id: 'reading-1',
          skill: 'reading',
          kind: 'read_mc',
          instruction: 'TAREA 1. Lea los textos y marque la opción correcta.',
          passages: [{ text: 'Tengo un perro. Es grande.', options: ['I have a dog. It is big.', 'I have a cat. It is big.', 'I have a dog. It is small.'], correct: 0 }],
        },
      ],
    },
    {
      id: 'writing',
      name: 'Expresión e interacción escritas',
      minutes: 25,
      points: 25,
      placeholder: false,
      tasks: [
        {
          id: 'writing-1',
          skill: 'writing',
          kind: 'short_message',
          instruction: 'TAREA 1. Escriba un texto.',
          prompt: 'Escriba un mensaje a un amigo.',
          minWords: 3,
          points: [{ id: 'name', label: 'Dice su nombre', keywords: ['me llamo'] }],
        },
        {
          id: 'writing-2',
          skill: 'writing',
          kind: 'short_message',
          instruction: 'TAREA 2. Escriba otro texto.',
          prompt: 'Escriba dónde vive.',
          minWords: 3,
          points: [{ id: 'city', label: 'Dice dónde vive', keywords: ['vivo'] }],
        },
      ],
    },
    {
      id: 'listening',
      name: 'Comprensión auditiva',
      minutes: 25,
      points: 25,
      placeholder: false,
      tasks: [
        {
          id: 'listening-1',
          skill: 'listening',
          kind: 'listen_mc',
          instruction: 'TAREA 1. Va a escuchar unas frases.',
          audio: ['Tengo un perro.'],
          questions: [{ options: ['I have a dog.', 'I have a cat.', 'I have a car.'], correct: 0 }],
        },
      ],
    },
    { id: 'speaking', name: 'Expresión e interacción orales', minutes: 10, points: 25, placeholder: true, tasks: [] },
  ],
});

jest.mock('@/lib/exam/mock/build', () => ({
  ...jest.requireActual('@/lib/exam/mock/build'),
  buildMockExam: (input: { seed: number }) => ({ ...exam(), seed: input.seed }),
}));

import { act, fireEvent, render } from '@testing-library/react-native';
import { AppState, BackHandler } from 'react-native';

import { setPcicTarget } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { MOCK_EXAM_PROGRESS_KEY, readMockOverview } from '@/lib/exam/mock/session';
import { ThemeProvider } from '@/lib/ThemeContext';
import MockExamScreen from '../mock-exam';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const flush = makeFlush(10);

type Screen = ReturnType<typeof render>;

const mount = async (): Promise<Screen> => {
  const view = render(
    <ThemeProvider>
      <MockExamScreen />
    </ThemeProvider>,
  );
  await flush();
  return view;
};

const press = async (screen: Screen, testID: string) => {
  fireEvent.press(screen.getByTestId(testID));
  await flush();
};

// The hardware Back and app-state listeners the screen registers (the latest one is the screen's).
const backHandlers: (() => boolean | null | undefined)[] = [];
const appStateHandlers: ((state: string) => void)[] = [];
const hardwareBack = async (): Promise<boolean | null | undefined> => {
  let handled: boolean | null | undefined = false;
  await act(async () => {
    handled = backHandlers.length ? backHandlers[backHandlers.length - 1]() : false;
  });
  await flush();
  return handled;
};
const sendAppTo = async (state: string) => {
  await act(async () => {
    for (const h of [...appStateHandlers]) h(state);
  });
  await flush();
};

beforeEach(async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  mockBack.mockClear();
  backHandlers.length = 0;
  appStateHandlers.length = 0;
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    backHandlers.push(handler);
    return { remove: () => void backHandlers.splice(backHandlers.indexOf(handler), 1) };
  });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((event, handler) => {
    if (event === 'change') appStateHandlers.push(handler as (state: string) => void);
    return { remove: () => void appStateHandlers.splice(appStateHandlers.indexOf(handler as (state: string) => void), 1) } as ReturnType<typeof AppState.addEventListener>;
  });
  setPcicTarget('es');
  await getDb().setOnboarding('en', 'es');
  await getDb().resetGameProgress(MOCK_EXAM_PROGRESS_KEY);
  await getDb().resetPcicCards();
});

afterEach(() => {
  jest.useRealTimers();
  (BackHandler.addEventListener as jest.Mock).mockRestore();
  (AppState.addEventListener as jest.Mock).mockRestore();
});

describe('Mock exam: a paper left midway resumes where it stood (row 492)', () => {
  it('leaving with the ✕ on task 2 of the writing paper: same task, the answers given, the time that was left', async () => {
    const first = await mount();
    await press(first, 'mock-begin');
    await press(first, 'mock-start-paper');
    await press(first, 'mock-option-r0-0');
    await press(first, 'mock-next-task'); // reading closed
    await press(first, 'mock-start-paper'); // writing, 25 minutes
    fireEvent.changeText(first.getByTestId('mock-message'), 'Me llamo Ana y estudio');
    await press(first, 'mock-next-task');
    fireEvent.changeText(first.getByTestId('mock-message'), 'Vivo en Madrid con Luis');
    await flush();
    // five minutes into the paper
    jest.setSystemTime(Date.now() + 299_000);
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    await flush();
    expect(first.getByText('⏱ 20:00')).toBeTruthy();
    await press(first, 'mock-close');
    await press(first, 'mock-leave');
    expect(mockBack).toHaveBeenCalledTimes(1);
    first.unmount();

    const session = (await readMockOverview(getDb(), 'es', ['A1'])).A1?.session;
    expect(session?.done).toEqual(['reading']);
    expect(session?.open).toEqual({ paper: 'writing', task: 1, secondsLeft: 20 * 60 });
    expect(session?.answers['writing-1']).toEqual({ text: 'Me llamo Ana y estudio' });
    expect(session?.answers['writing-2']).toEqual({ text: 'Vivo en Madrid con Luis' });

    // an hour outside the exam: the clock did not run there, so it is not taken off
    jest.setSystemTime(Date.now() + 60 * 60_000);
    const second = await mount();
    expect(second.getByText('Resume at paper 2 of 4')).toBeTruthy();
    await press(second, 'mock-resume');
    expect(second.getByText('Paper 2 of 4')).toBeTruthy();
    await press(second, 'mock-start-paper');
    expect(second.getByTestId('mock-task-counter').props.children).toBe('Task 2 / 2');
    expect(second.getByText('⏱ 20:00')).toBeTruthy();
    expect(second.getByTestId('mock-message').props.value).toBe('Vivo en Madrid con Luis');
    second.unmount();
  });

  it('the app sent to the background mid-paper and closed there: the answer given on the open paper counts after resuming', async () => {
    const first = await mount();
    await press(first, 'mock-begin');
    await press(first, 'mock-start-paper');
    await press(first, 'mock-option-r0-0');
    await sendAppTo('background');
    const session = (await readMockOverview(getDb(), 'es', ['A1'])).A1?.session;
    expect(session?.done).toEqual([]);
    expect(session?.open).toEqual({ paper: 'reading', task: 0, secondsLeft: 45 * 60 });
    expect(session?.answers['reading-1']).toBeDefined();
    first.unmount(); // the app is closed: no leave, no closing of the paper

    const second = await mount();
    expect(second.getByText('Resume at paper 1 of 4')).toBeTruthy();
    await press(second, 'mock-resume');
    await press(second, 'mock-start-paper');
    expect(second.getByTestId('mock-task-counter').props.children).toBe('Task 1 / 1');
    await press(second, 'mock-next-task'); // not answered again: the saved answer closes the paper
    await press(second, 'mock-start-paper');
    await press(second, 'mock-next-task');
    await press(second, 'mock-next-task'); // writing empty
    await press(second, 'mock-start-paper');
    await press(second, 'mock-next-task'); // listening empty
    await press(second, 'mock-start-paper');
    await press(second, 'mock-speaking-continue');
    expect(second.getByText('Comprensión de lectura: 25 / 25')).toBeTruthy();
    second.unmount();
  });

  it('a fresh start after "Start over" does not take the old open paper', async () => {
    const first = await mount();
    await press(first, 'mock-begin');
    await press(first, 'mock-start-paper');
    await press(first, 'mock-close');
    await press(first, 'mock-leave');
    first.unmount();

    const second = await mount();
    await press(second, 'mock-start-over');
    await press(second, 'mock-start-paper');
    expect(second.getByTestId('mock-task-counter').props.children).toBe('Task 1 / 1');
    expect(second.getByText('⏱ 45:00')).toBeTruthy();
    expect((await readMockOverview(getDb(), 'es', ['A1'])).A1?.session).toBeUndefined();
    second.unmount();
  });
});

describe('Mock exam: the hardware Back on a task does what the ✕ does (row 492)', () => {
  it('reading, writing and listening task: Back asks, Back again keeps going, Leave keeps the open paper', async () => {
    const s = await mount();
    await press(s, 'mock-begin');
    // the paper intro has no ✕: Back is left to the navigator there
    expect(await hardwareBack()).toBe(false);

    for (const paper of ['reading', 'writing']) {
      await press(s, 'mock-start-paper');
      expect(await hardwareBack()).toBe(true);
      expect(mockBack).not.toHaveBeenCalled();
      expect(s.getByTestId('mock-leave')).toBeTruthy();
      expect(await hardwareBack()).toBe(true); // Back on the question = keep going
      expect(s.queryByTestId('mock-leave')).toBeNull();
      expect(s.getByTestId('mock-close')).toBeTruthy();
      if (paper === 'reading') await press(s, 'mock-option-r0-0');
      else fireEvent.changeText(s.getByTestId('mock-message'), 'Me llamo Ana y estudio');
      await press(s, 'mock-next-task');
      if (paper === 'writing') await press(s, 'mock-next-task');
    }

    await press(s, 'mock-start-paper'); // listening
    await press(s, 'mock-option-l0-0');
    expect(await hardwareBack()).toBe(true);
    expect(s.getByTestId('mock-leave')).toBeTruthy();
    await press(s, 'mock-leave');
    expect(mockBack).toHaveBeenCalledTimes(1);
    s.unmount();

    const session = (await readMockOverview(getDb(), 'es', ['A1'])).A1?.session;
    expect(session?.done).toEqual(['reading', 'writing']);
    expect(session?.open).toEqual({ paper: 'listening', task: 0, secondsLeft: 25 * 60 });
    expect(session?.answers['listening-1']).toBeDefined();
  });
});
