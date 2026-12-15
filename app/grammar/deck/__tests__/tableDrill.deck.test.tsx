// the deck screen with a `tables` param (a tableDrill group button) holds only those tables' cells and keeps its
// progress under its own key, so the full-lesson deck's progress is not touched.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));

const mockParams: { topic: string; tables?: string } = { topic: 'indefinido-irregular' };
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));

import { render, screen } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import { GRAMMAR_PROGRESS_KEY, lessonFor } from '@/lib/grammar/syllabus';
import { askedTableCellsForLesson, tableDrillCells } from '@/lib/grammar/tableDeck';
import TableDeckScreen from '../[topic]';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(3);

const lesson = lessonFor('es', 'indefinido-irregular')!;
const spelling = lesson.body.flatMap((b) => (b.kind === 'tableDrill' ? [b.tables] : [])).pop()!;
const groupCells = tableDrillCells(askedTableCellsForLesson(lesson), spelling);

describe('table-deck screen: a table group', () => {
  beforeEach(async () => {
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
  });

  it('asks only the group cells, progress under its own key', async () => {
    mockParams.tables = spelling.join(',');
    const persisted = {
      cells: groupCells.map((c, i) => ({ id: c.id, done: i === 0, dueAt: null })),
      resetCount: 0,
      shuffled: false,
    };
    await getDb().setGameProgress(GRAMMAR_PROGRESS_KEY, `indefinido-irregular:tabledeck:${spelling.join('+')}`, 'progress', persisted);
    const view = render(<TableDeckScreen />);
    await flush();
    expect(screen.getByText(new RegExp(`^1 / ${groupCells.length}\\b`))).toBeTruthy();
    view.unmount();
  });

  it('without the param the whole lesson deck, its own progress untouched by the group', async () => {
    delete mockParams.tables;
    const view = render(<TableDeckScreen />);
    await flush();
    expect(screen.getByText(new RegExp(`^0 / ${askedTableCellsForLesson(lesson).length}\\b`))).toBeTruthy();
    view.unmount();
  });
});
