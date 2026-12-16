// The table deck of the conditional lesson (`verbChips` tables) asks all 75 cells: the screen says "0 / 75 done" and the first
// card is yo + hablar. Mock pattern: tableDeck.play.test.tsx.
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
  useLocalSearchParams: () => ({ topic: 'condicional-simple' }),
}));

import { render, screen } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import { GRAMMAR_PROGRESS_KEY } from '@/lib/grammar/syllabus';
import TableDeckScreen from '../[topic]';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(3);

describe('table deck screen, condicional-simple', () => {
  it('shows 0 / 75 done and the first cell', async () => {
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
    await db.setGameProgress(GRAMMAR_PROGRESS_KEY, 'condicional-simple:tabledeck', 'progress', { cells: [], resetCount: 0, shuffled: false });
    const view = render(<TableDeckScreen />);
    await flush();

    expect(screen.getByText('0 / 75 done')).toBeTruthy();
    expect(screen.getByText('I would speak')).toBeTruthy();
    view.unmount();
  });
});
