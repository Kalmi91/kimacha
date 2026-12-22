// Frozen guard (append-only): Kálmán reported on 2026-12-02 that "llegué" was judged wrong in the A2 Preterite
// regular verbs "Practice the table" deck (the 37-cell deck). The deck is played from the start until the
// "I arrived" cell comes up, then the reported answer is typed there, as on the phone.
// Mock pattern from tableDeckEnPrompt.play.test.tsx.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({ topic: 'indefinido-irregular' }),
}));

import { fireEvent, render, screen } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import { lessonFor } from '@/lib/grammar/syllabus';
import { askedTableCellsForLesson } from '@/lib/grammar/tableDeck';
import TableDeckScreen from '../[topic]';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(3);

const cells = askedTableCellsForLesson(lessonFor('es', 'indefinido-irregular')!, 'es');

// Answers every other cell correctly until "I arrived" is shown, types `typed` there and returns the verdict.
async function verdictForIArrived(typed: string, strictAccents: boolean): Promise<'Correct' | 'Wrong'> {
  await getDb().setStrictAccents(strictAccents);
  render(<TableDeckScreen />);
  await flush();
  for (let i = 0; i <= cells.length * 2; i++) {
    const shown = cells.find((c) => screen.queryByText(c.enPrompt!) !== null);
    if (!shown) throw new Error('no deck cell on screen');
    const isTarget = shown.enPrompt === 'I arrived';
    fireEvent.changeText(screen.getByTestId('tabledeck-input'), isTarget ? typed : shown.answer);
    fireEvent.press(screen.getByTestId('learn-docked-action'));
    await flush();
    if (isTarget) return screen.queryByText('Correct') ? 'Correct' : 'Wrong';
    fireEvent.press(screen.getByTestId('learn-docked-action'));
    await flush();
  }
  throw new Error('the "I arrived" cell never came up');
}

describe('table deck, Preterite irregular: "I arrived" = llegué (frozen)', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
  });

  it('the deck asks "I arrived" with the answer "llegué"', () => {
    const cell = cells.find((c) => c.enPrompt === 'I arrived');
    expect(cell?.answer).toBe('llegué');
  });

  for (const strict of [false, true]) {
    for (const typed of ['llegué', 'Llegué', 'yo llegué', 'Yo llegué', 'llegué'.normalize('NFD')]) {
      it(`accepts ${JSON.stringify(typed)} with strict accents ${strict ? 'on' : 'off'}`, async () => {
        expect(await verdictForIArrived(typed, strict)).toBe('Correct');
      });
    }
  }

  it('accepts "llegue" without the accent when strict accents are off', async () => {
    expect(await verdictForIArrived('llegue', false)).toBe('Correct');
  });

  it('rejects "llegue" without the accent when strict accents are on', async () => {
    expect(await verdictForIArrived('llegue', true)).toBe('Wrong');
  });
});
