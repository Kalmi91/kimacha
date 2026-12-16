// Closing the app inside a table group's practice and starting it again leads back to that group, at the same cell count,
// not to the whole lesson deck. Runs the real resume hook and the real deck screen on a small stand-in router.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));

// The stand-in router: the last href is the open screen; its query is what both param hooks return.
const mockNav: { stack: string[]; listeners: Set<() => void> } = { stack: ['/'], listeners: new Set() };
const mockGo = (href: string, replace: boolean) => {
  mockNav.stack = [...(replace ? mockNav.stack.slice(0, -1) : mockNav.stack), href.replace('/(tabs)', '')];
  mockNav.listeners.forEach((l) => l());
};
jest.mock('expo-router', () => {
  const { useSyncExternalStore } = require('react');
  const useHref = (): string =>
    useSyncExternalStore(
      (l: () => void) => {
        mockNav.listeners.add(l);
        return () => mockNav.listeners.delete(l);
      },
      () => mockNav.stack[mockNav.stack.length - 1],
    );
  const useParams = () => {
    const [path, query] = useHref().split('?');
    return { topic: path.split('/').pop(), ...Object.fromEntries(new URLSearchParams(query ?? '')) };
  };
  const router = {
    push: (h: string) => mockGo(h, false),
    replace: (h: string) => mockGo(h, true),
    back: () => {},
  };
  return {
    router,
    useRouter: () => router,
    usePathname: () => useHref().split('?')[0],
    useGlobalSearchParams: useParams,
    useLocalSearchParams: useParams,
  };
});

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { usePathname } from 'expo-router';

import { getDb } from '@/lib/database';
import { GRAMMAR_PROGRESS_KEY, lessonFor } from '@/lib/grammar/syllabus';
import { askedTableCellsForLesson, tableDrillCells } from '@/lib/grammar/tableDeck';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';
import { useAppResume } from '@/lib/useAppResume';
import TableDeckScreen from '../[topic]';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(8);

const TOPIC = 'indefinido-irregular';
const DECK = `/grammar/deck/${TOPIC}`;
const lesson = lessonFor('es', TOPIC)!;
const allCells = askedTableCellsForLesson(lesson);
const groups = lesson.body.flatMap((b) => (b.kind === 'tableDrill' ? [b.tables] : []));

function App() {
  useAppResume(true);
  return usePathname().startsWith('/grammar/deck/') ? <TableDeckScreen /> : null;
}

async function coldStart() {
  mockNav.stack = ['/'];
  const view = render(<App />);
  await flush();
  return view;
}

async function open(href: string) {
  act(() => mockGo(href, false));
  await flush();
}

const counter = (done: number, total: number) => screen.getByText(new RegExp(`^${done} / ${total}\\b`));

async function answerRight(cells: { id: string; answer: string }[]) {
  fireEvent.changeText(screen.getByTestId('tabledeck-input'), cells[0].answer);
  fireEvent.press(screen.getByText('✓ Check'));
  await flush();
  fireEvent.press(screen.getByText('Next →'));
  await flush();
}

describe('restart inside a table group practice', () => {
  beforeEach(async () => {
    const db = getDb();
    await db.setOnboarding('en', 'es');
    await db.resetGameProgress(RESUME_GAME_ID);
    await db.resetGameProgress(GRAMMAR_PROGRESS_KEY);
  });

  it('the lesson has the 30, 27 and 9 cell groups and the whole 66', () => {
    expect(groups.map((g) => tableDrillCells(allCells, g).length)).toEqual([30, 27, 9]);
    expect(allCells).toHaveLength(66);
  });

  it.each([0, 1, 2])('group %i: the restart reopens it with its own progress', async (i) => {
    const cells = tableDrillCells(allCells, groups[i]);
    const first = await coldStart();
    await open(`${DECK}?tables=${groups[i].join(',')}`);
    counter(0, cells.length);
    await answerRight(cells);
    counter(1, cells.length);
    first.unmount();

    const second = await coldStart();
    counter(1, cells.length);
    // Back still leads to the lesson, then to the Grammar list
    expect(mockNav.stack).toEqual(['/course', `/grammar/${TOPIC}`, `${DECK}?tables=${groups[i].join(',')}`]);
    second.unmount();

    // and once more: the restore itself must not lose the group
    const third = await coldStart();
    counter(1, cells.length);
    third.unmount();
  });

  it('the whole deck opened after a group is what the restart reopens', async () => {
    const first = await coldStart();
    await open(`${DECK}?tables=${groups[1].join(',')}`);
    await answerRight(tableDrillCells(allCells, groups[1]));
    await open(DECK);
    first.unmount();

    const second = await coldStart();
    expect(mockNav.stack[mockNav.stack.length - 1]).toBe(DECK);
    counter(0, 66);
    second.unmount();
  });

  it('moving from one group to another remembers the later one', async () => {
    const first = await coldStart();
    await open(`${DECK}?tables=${groups[1].join(',')}`);
    await open(`${DECK}?tables=${groups[2].join(',')}`);
    first.unmount();

    const second = await coldStart();
    counter(0, 9);
    second.unmount();
  });
});
