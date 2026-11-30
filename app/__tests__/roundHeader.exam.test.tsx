// The level exam question screen has the shared round header: the ✕ (exam-close), the bar (exam-progress), the counter
// and the feedback button, and the ✕ still asks before leaving (the owner's Q4/Q8/Q9).
// Mock pattern: exam.test.tsx.


const mockBack = jest.fn();
const mockPush = jest.fn();
let mockLevel = 'A1';
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ level: mockLevel }),
  useRouter: () => ({ back: mockBack, push: (...args: unknown[]) => mockPush(...args), replace: jest.fn() }),
}));

// One item of each kind: 5 / 6 correct = 83% (pass), 4 / 6 = 66% (fail).
const mockExam = [
  { kind: 'word_type', skill: 'words', itemId: 'o1', prompt: 'the window', answer: 'la ventana' },
  {
    kind: 'match',
    skill: 'words',
    itemIds: ['o2', 'o3', 'o4', 'o5'],
    pairs: [
      { left: 'la casa', right: 'the house' },
      { left: 'el libro', right: 'the book' },
      { left: 'la mesa', right: 'the table' },
      { left: 'el agua', right: 'the water' },
    ],
  },
  { kind: 'sent_order', skill: 'words', itemId: 'o6', prompt: 'I eat at home.', answerTokens: ['yo', 'como', 'en', 'casa'], sentence: 'Yo como en casa.', distractors: ['tú', 'comes'] },
  { kind: 'sent_type', skill: 'words', itemId: 'o7', prompt: 'We live here.', answer: 'Vivimos aquí.' },
  { kind: 'gap_mc', skill: 'grammar', itemId: 'g1', topicId: 'presente-regular', sentence: 'Yo ___ español.', options: ['hablo', 'hablas', 'habla'], correctIndex: 0 },
  {
    kind: 'reading_mc',
    skill: 'reading',
    itemIds: ['o8', 'o9'],
    text: 'Tengo un perro. Es grande.',
    options: ['I have a dog. It is big.', 'I have a cat. It is big.', 'I have a dog. It is small.'],
    correctIndex: 0,
  },
];
const mockBuildExam = jest.fn(() => mockExam);
jest.mock('@/lib/exam/builder', () => ({ buildExam: (...args: unknown[]) => mockBuildExam(...(args as [])) }));

import { fireEvent, render, within } from '@testing-library/react-native';

import { getDb } from '@/lib/database';
import { GRAMMAR_PROGRESS_KEY } from '@/lib/grammar/syllabus';
import { EXAM_PROGRESS_KEY } from '@/lib/exam/result';
import { seedA1ExamState } from '@/lib/exam/devSeed';
import { t } from '@/lib/i18n';
import { ThemeProvider } from '@/lib/ThemeContext';
import ExamScreen from '../exam';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);

const flush = makeFlush(8);

type Screen = ReturnType<typeof render>;

const press = async (screen: Screen, testID: string) => {
  fireEvent.press(screen.getByTestId(testID));
  await flush();
};

describe.each(['brand', 'classic'] as const)('level exam round header, palette %s', (palette) => {
  beforeEach(async () => {
    mockBack.mockClear();
    mockLevel = 'A1';
    await getDb().resetPcicCards();
    await getDb().resetGameProgress(GRAMMAR_PROGRESS_KEY);
    await getDb().resetGameProgress(EXAM_PROGRESS_KEY);
    await getDb().setPcicLevel('A1');
    await getDb().setOnboarding('en', 'es');
    await seedA1ExamState(getDb(), 'es', '2026-10-01');
    await getDb().setGrammarPalette(palette);
  });

  const toQuestion = async () => {
    const screen = render(
      <ThemeProvider>
        <ExamScreen />
      </ThemeProvider>,
    );
    await flush();
    await press(screen, 'exam-start');
    return screen;
  };

  it('the round header holds the ✕, the bar, the counter, the XP chip and the feedback button', async () => {
    const screen = await toQuestion();
    const header = screen.getByTestId('round-header');
    expect(within(header).getByTestId('exam-close')).toBeTruthy();
    expect(within(header).getByText('✕')).toBeTruthy();
    expect(within(header).getByTestId('exam-progress')).toBeTruthy();
    expect(within(header).getByTestId('exam-counter')).toBeTruthy();
    expect(within(header).getByText(/XP/)).toBeTruthy();
    expect(within(header).getByLabelText(t().feedback.button)).toBeTruthy();
    screen.unmount();
  });

  it('the ✕ still asks: keep going stays, leave goes back', async () => {
    const screen = await toQuestion();
    await press(screen, 'exam-close');
    expect(mockBack).not.toHaveBeenCalled();
    await press(screen, 'exam-keep-going');
    expect(screen.queryByTestId('exam-leave')).toBeNull();
    await press(screen, 'exam-close');
    await press(screen, 'exam-leave');
    expect(mockBack).toHaveBeenCalledTimes(1);
    screen.unmount();
  });
});
