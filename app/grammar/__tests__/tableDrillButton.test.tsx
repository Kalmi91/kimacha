// the per-group "practice these tables" buttons of a tableDrill body block (indefinido-irregular has three);
// the bottom full-lesson deck button stays as it was.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
// this lesson has a new practice page (data/grammar/practice), which draws no body: here it is shown as a lesson without one
jest.mock('@/lib/grammar/lessonPractice', () => ({ ...jest.requireActual('@/lib/grammar/lessonPractice'), practiceFor: () => undefined }));

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: mockPush, replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  useLocalSearchParams: () => ({ topic: 'indefinido-irregular' }),
}));

import { fireEvent, render, screen } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import { lessonFor } from '@/lib/grammar/syllabus';
import { askedTableCellsForLesson, tableDrillCells } from '@/lib/grammar/tableDeck';
import GrammarLessonScreen from '../[topic]';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(4);

const lesson = lessonFor('es', 'indefinido-irregular')!;
const drills = lesson.body.flatMap((b, i) => (b.kind === 'tableDrill' ? [{ at: i, tables: b.tables }] : []));

describe('grammar lesson screen: table group buttons', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
  });

  it('shows one button per group with its own cell count, pressing it opens the deck with only those tables', async () => {
    const view = render(<GrammarLessonScreen />);
    await flush();

    expect(drills.map((d) => d.at)).toEqual([6, 15, 25]);
    const all = askedTableCellsForLesson(lesson);
    for (const d of drills) {
      const n = tableDrillCells(all, d.tables).length;
      const btn = screen.getByTestId(`grammar-start-tabledrill-${d.at}`);
      expect(screen.getByText(`Practice these tables · ${n} cells`)).toBeTruthy();
      fireEvent.press(btn);
      expect(mockPush).toHaveBeenLastCalledWith(`/grammar/deck/indefinido-irregular?tables=${d.tables.join(',')}`);
    }

    // the bottom button: the whole lesson, unchanged
    expect(screen.getByText('Practice the table · 66 cells')).toBeTruthy();
    fireEvent.press(screen.getByTestId('grammar-start-tabledeck'));
    expect(mockPush).toHaveBeenLastCalledWith('/grammar/deck/indefinido-irregular');

    view.unmount();
  });
});
