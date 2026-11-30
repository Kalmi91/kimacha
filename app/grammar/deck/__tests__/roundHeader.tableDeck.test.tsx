// The table deck has the shared round header in the brutal and the classic skin (the owner's Q8/Q9): ✕ instead of ←,
// the XP as the chip in the header (no separate "XP n/50" text); the ✕ leaves without a question and a re-entry
// keeps the progress. Mock pattern: tableDeck.play.test.tsx.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({ topic: 'ser-estar' }),
}));

import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import { t } from '@/lib/i18n';
import { GRAMMAR_PROGRESS_KEY, lessonFor } from '@/lib/grammar/syllabus';
import { tableCellsForLesson } from '@/lib/grammar/tableDeck';
import { ThemeProvider } from '@/lib/ThemeContext';
import TableDeckScreen from '../[topic]';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(3);

const cells = tableCellsForLesson(lessonFor('es', 'ser-estar')!);

const mountDeck = () =>
  render(
    <ThemeProvider>
      <TableDeckScreen />
    </ThemeProvider>
  );

const answerCell = async (i: number) => {
  fireEvent.changeText(screen.getByTestId('tabledeck-input'), cells[i].answer);
  fireEvent.press(screen.getByText('✓ Check'));
  await flush();
  fireEvent.press(screen.getByText('Next →'));
  await flush();
};

describe.each(['brand', 'classic'] as const)('table deck round header, palette %s', (palette) => {
  beforeEach(async () => {
    jest.clearAllMocks();
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
    await db.setGrammarPalette(palette);
    await db.setGameProgress(GRAMMAR_PROGRESS_KEY, 'ser-estar:tabledeck', 'progress', { cells: [], resetCount: 0, shuffled: false });
  });

  it('the round header holds the ✕, the bar, the XP chip and the feedback button; the XP is not a second text', async () => {
    const view = mountDeck();
    await flush();
    const header = screen.getByTestId('round-header');
    expect(within(header).getByTestId('tabledeck-back')).toBeTruthy();
    expect(within(header).getByText('✕')).toBeTruthy();
    expect(within(header).getByTestId('tabledeck-segments')).toBeTruthy();
    expect(within(header).getByText(/^XP \d+\/\d+/)).toBeTruthy();
    expect(within(header).getByLabelText(t().feedback.button)).toBeTruthy();
    expect(screen.getAllByText(/^XP \d+/)).toHaveLength(1);
    expect(screen.queryByText('←')).toBeNull();
    view.unmount();
  });

  it('the ✕ leaves at once, without a leave question', async () => {
    const view = mountDeck();
    await flush();
    fireEvent.press(screen.getByTestId('tabledeck-back'));
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(t().exam.leave)).toBeNull();
    expect(screen.queryByText(t().exam.keepGoing)).toBeNull();
    view.unmount();
  });

  it('two answered cells, unmount, mount again: the progress is still 2 / 10', async () => {
    const first = mountDeck();
    await flush();
    expect(screen.getByText('0 / 10 done')).toBeTruthy();
    await answerCell(0);
    await answerCell(1);
    expect(screen.getByText('2 / 10 done')).toBeTruthy();
    first.unmount();
    await flush();

    const second = mountDeck();
    await flush();
    expect(screen.getByText('2 / 10 done')).toBeTruthy();
    second.unmount();
  });
});
