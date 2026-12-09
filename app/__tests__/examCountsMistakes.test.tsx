// Level exam: every word answer counts toward "My mistakes" (misses on a wrong one, streak on a right one).
// Mock pattern: app/__tests__/exam.test.tsx.

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ level: 'A1' }),
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
}));

const mockWords: { a: string; b: string } = { a: '', b: '' };
const mockItems = () => [
  { kind: 'word_type', skill: 'words', itemId: mockWords.a, prompt: 'the window', answer: 'la ventana' },
  { kind: 'word_type', skill: 'words', itemId: mockWords.b, prompt: 'the window', answer: 'la ventana' },
];
jest.mock('@/lib/exam/builder', () => ({ buildExam: () => mockItems() }));

import { fireEvent, render } from '@testing-library/react-native';

import { pcicItemsForLevel, setPcicTarget } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { GRAMMAR_PROGRESS_KEY } from '@/lib/grammar/syllabus';
import { EXAM_PROGRESS_KEY } from '@/lib/exam/result';
import { seedA1ExamState } from '@/lib/exam/devSeed';
import { MISSED_GAME_ID, recordWordAnswer, resetMissedSeedCache } from '@/lib/missedWords';
import ExamScreen from '../exam';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);

const flush = makeFlush(8);
const words = pcicItemsForLevel('A1').filter((i) => i.kind === 'word' && i.es && i.en);

const row = async (id: string) => {
  const r = (await getDb().getGameProgress(MISSED_GAME_ID)).find((x) => x.itemId === id);
  return r ? (r.data as { misses: number; streak: number }) : null;
};

describe('level exam: word answers count toward My mistakes', () => {
  beforeEach(async () => {
    setPcicTarget('es');
    mockWords.a = words[0].id;
    mockWords.b = words[1].id;
    await getDb().setOnboarding('en', 'es');
    await getDb().resetPcicCards();
    await getDb().resetGameProgress(GRAMMAR_PROGRESS_KEY);
    await getDb().resetGameProgress(EXAM_PROGRESS_KEY);
    await getDb().setPcicLevel('A1');
    resetMissedSeedCache();
    await getDb().resetGameProgress(MISSED_GAME_ID);
    await getDb().setGameProgress(MISSED_GAME_ID, '__seeded', 'done');
    await seedA1ExamState(getDb(), 'es', '2026-10-01');
  });

  it('a wrong word adds 1 miss, a right answer to a missed word adds 1 to its streak', async () => {
    await recordWordAnswer(mockWords.b, false, 'en→es');
    const screen = render(<ExamScreen />);
    await flush();
    fireEvent.press(screen.getByTestId('exam-start'));
    await flush();
    const answer = async (text: string) => {
      fireEvent.changeText(screen.getByTestId('exam-input'), text);
      fireEvent.press(screen.getByTestId('exam-check'));
      await flush();
    };
    await answer('el coche');
    fireEvent.press(screen.getByTestId('exam-next'));
    await flush();
    await answer('la ventana');
    expect(await row(mockWords.a)).toMatchObject({ misses: 1, streak: 0 });
    expect(await row(mockWords.b)).toMatchObject({ misses: 1, streak: 1 });
  });
});
