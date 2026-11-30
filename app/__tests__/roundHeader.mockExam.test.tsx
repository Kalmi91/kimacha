// The mock exam task screen has the shared round header: the ✕ (mock-close), the bar (mock-progress), the clock and the
// feedback button, and no XP chip; the ✕ still asks before leaving (the owner's Q8/Q9).
// Mock pattern: mockExamFeedback.test.tsx (the real FeedbackModal here: the button is found by its label).

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ level: 'A1' }),
  useRouter: () => ({ back: mockBack, push: jest.fn(), replace: jest.fn() }),
}));

jest.mock('@/lib/speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  stopSpeaking: jest.fn(),
  loadVoices: jest.fn().mockResolvedValue(undefined),
  hasVoiceFor: jest.fn(() => true),
}));

import type { MockExam } from '@/lib/exam/mock/types';

const exam = (): MockExam => ({
  target: 'es',
  level: 'A1',
  seed: 1,
  official: true,
  skillNames: { reading: 'Lectura', writing: 'Escritura', listening: 'Audición', speaking: 'Oral' },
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
      name: 'Lectura',
      minutes: 45,
      points: 25,
      placeholder: false,
      tasks: [
        {
          id: 'reading-1',
          skill: 'reading',
          kind: 'read_mc',
          instruction: 'TAREA 1.',
          passages: [{ text: 'Tengo un perro.', options: ['I have a dog.', 'I have a cat.', 'I have a car.'], correct: 0 }],
        },
      ],
    },
    { id: 'speaking', name: 'Oral', minutes: 10, points: 25, placeholder: true, tasks: [] },
  ],
});

jest.mock('@/lib/exam/mock/build', () => ({
  ...jest.requireActual('@/lib/exam/mock/build'),
  buildMockExam: (input: { seed: number }) => ({ ...mockExamRef.current, seed: input.seed }),
}));
const mockExamRef: { current: MockExam } = { current: exam() };

import { fireEvent, render, within } from '@testing-library/react-native';

import { setPcicTarget } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { MOCK_EXAM_PROGRESS_KEY } from '@/lib/exam/mock/session';
import { t } from '@/lib/i18n';
import { ThemeProvider } from '@/lib/ThemeContext';
import MockExamScreen from '../mock-exam';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const flush = makeFlush(10);

describe.each(['brand', 'classic'] as const)('mock exam round header, palette %s', (palette) => {
  beforeEach(async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    jest.clearAllMocks();
    mockExamRef.current = exam();
    setPcicTarget('es');
    await getDb().setOnboarding('en', 'es');
    await getDb().setGrammarPalette(palette);
    await getDb().resetGameProgress(MOCK_EXAM_PROGRESS_KEY);
    await getDb().resetPcicCards();
  });
  afterEach(() => jest.useRealTimers());

  const toTask = async () => {
    const s = render(
      <ThemeProvider>
        <MockExamScreen />
      </ThemeProvider>,
    );
    await flush();
    for (const id of ['mock-begin', 'mock-start-paper']) {
      fireEvent.press(s.getByTestId(id));
      await flush();
    }
    return s;
  };

  it('the round header holds the ✕, the bar, the clock and the feedback button, and no XP chip', async () => {
    const s = await toTask();
    const header = s.getByTestId('round-header');
    expect(within(header).getByTestId('mock-close')).toBeTruthy();
    expect(within(header).getByText('✕')).toBeTruthy();
    expect(within(header).getByTestId('mock-progress')).toBeTruthy();
    expect(within(header).getByTestId('mock-clock')).toBeTruthy();
    expect(within(header).getByLabelText(t().feedback.button)).toBeTruthy();
    expect(s.queryByText(/XP/)).toBeNull();
    s.unmount();
  });

  it('the ✕ still asks: keep going stays, leave goes back', async () => {
    const s = await toTask();
    fireEvent.press(s.getByTestId('mock-close'));
    await flush();
    expect(mockBack).not.toHaveBeenCalled();
    expect(s.getByTestId('mock-leave')).toBeTruthy();
    fireEvent.press(s.getByTestId('mock-keep-going'));
    await flush();
    expect(s.queryByTestId('mock-leave')).toBeNull();
    expect(s.getByTestId('mock-close')).toBeTruthy();
    fireEvent.press(s.getByTestId('mock-close'));
    await flush();
    fireEvent.press(s.getByTestId('mock-leave'));
    await flush();
    expect(mockBack).toHaveBeenCalledTimes(1);
    s.unmount();
  });
});
