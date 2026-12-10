// Mock exam: the gap words (they carry the card id of their word) count toward "My mistakes" when the paper set is closed.
// Mock pattern: mockExamCloseError.test.tsx.

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ level: 'A1' }),
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
}));

jest.mock('@/lib/speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  stopSpeaking: jest.fn(),
  loadVoices: jest.fn().mockResolvedValue(undefined),
  hasVoiceFor: jest.fn(() => true),
}));

jest.mock('@/components/FeedbackModal', () => ({ __esModule: true, default: () => null }));

import type { MockExam } from '@/lib/exam/mock/types';

const mockWords: { a: string; b: string } = { a: '', b: '' };
const exam = (): MockExam => ({
  target: 'es',
  level: 'A1',
  seed: 1,
  official: true,
  skillNames: { reading: 'Lectura', writing: 'Escritura', listening: 'Audición', speaking: 'Oral' },
  rule: { kind: 'total', needed: 1, of: 2 },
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
          kind: 'gap_mc',
          instruction: 'TAREA 1.',
          gaps: [
            { text: 'Yo ___ pan.', options: ['como', 'bebo', 'leo'], correct: 0, itemId: mockWords.a },
            { text: 'Yo ___ agua.', options: ['como', 'bebo', 'leo'], correct: 1, itemId: mockWords.b },
          ],
        },
      ],
    },
  ],
});

jest.mock('@/lib/exam/mock/build', () => ({
  ...jest.requireActual('@/lib/exam/mock/build'),
  buildMockExam: (input: { seed: number }) => ({ ...mockExam(), seed: input.seed }),
}));
const mockExam = () => exam();

import { fireEvent, render } from '@testing-library/react-native';

import { pcicItemsForLevel, setPcicTarget } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { MOCK_EXAM_PROGRESS_KEY } from '@/lib/exam/mock/session';
import { MISSED_GAME_ID, recordWordAnswer, resetMissedSeedCache } from '@/lib/missedWords';
import { ThemeProvider } from '@/lib/ThemeContext';
import MockExamScreen from '../mock-exam';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const flush = makeFlush(10);
const words = pcicItemsForLevel('A1').filter((i) => i.kind === 'word' && i.es && i.en);

const row = async (id: string) => {
  const r = (await getDb().getGameProgress(MISSED_GAME_ID)).find((x) => x.itemId === id);
  return r ? (r.data as { misses: number; streak: number }) : null;
};

describe('Mock exam: gap words count toward My mistakes', () => {
  beforeEach(async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    setPcicTarget('es');
    mockWords.a = words[0].id;
    mockWords.b = words[1].id;
    await getDb().setOnboarding('en', 'es');
    await getDb().resetGameProgress(MOCK_EXAM_PROGRESS_KEY);
    await getDb().resetPcicCards();
    resetMissedSeedCache();
    await getDb().resetGameProgress(MISSED_GAME_ID);
    await getDb().setGameProgress(MISSED_GAME_ID, '__seeded', 'done');
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('a wrong gap adds 1 miss, a right gap of a missed word adds 1 to its streak', async () => {
    await recordWordAnswer(mockWords.b, false, 'en→es');
    const s = render(
      <ThemeProvider>
        <MockExamScreen />
      </ThemeProvider>,
    );
    await flush();
    const press = async (id: string) => {
      fireEvent.press(s.getByTestId(id));
      await flush();
    };
    await press('mock-begin');
    await press('mock-start-paper');
    await press('mock-option-g0-1');
    await press('mock-option-g1-1');
    await press('mock-next-task');
    expect(await row(mockWords.a)).toMatchObject({ misses: 1, streak: 0 });
    expect(await row(mockWords.b)).toMatchObject({ misses: 1, streak: 1 });
    s.unmount();
  });
});
