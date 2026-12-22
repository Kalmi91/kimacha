// The table deck in tens on the screen (Kálmán 2026-12-22): a wrong cell and a cell whose verb was shown are back in the next ten.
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
import { GRAMMAR_PROGRESS_KEY, lessonFor } from '@/lib/grammar/syllabus';
import { askedTableCellsForLesson } from '@/lib/grammar/tableDeck';
import TableDeckScreen from '../[topic]';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(3);
const cells = askedTableCellsForLesson(lessonFor('es', 'indefinido-irregular')!, 'es');

const isShown = (i: number) => expect(screen.getByText(cells[i].enPrompt!)).toBeTruthy();
async function answer(text: string, button = 'learn-docked-action') {
  fireEvent.changeText(screen.getByTestId('tabledeck-input'), text);
  fireEvent.press(screen.getByTestId('learn-docked-action'));
  await flush();
  fireEvent.press(screen.getByTestId(button));
  await flush();
}

it('a wrong cell and the helped ones come back at the end of the next ten, the hint closed again', async () => {
  const db = getDb();
  await db.setOnboarding('en', 'es');
  await db.resetGameProgress(GRAMMAR_PROGRESS_KEY);
  const view = render(<TableDeckScreen />);
  await flush();
  isShown(0);
  await answer('zzz');
  isShown(1);
  fireEvent.press(screen.getByTestId('tabledeck-hint'));
  await answer(cells[1].answer); // right, but with help
  expect(screen.getByText(`0 / ${cells.length} done`)).toBeTruthy();
  isShown(2);
  fireEvent.press(screen.getByTestId('tabledeck-hint'));
  await answer('zzz', 'grammar-mistyped'); // "I mistyped" does not undo the help
  expect(screen.getByText(`0 / ${cells.length} done`)).toBeTruthy();
  for (let i = 3; i < 17; i++) {
    isShown(i);
    await answer(cells[i].answer);
  }
  for (const i of [0, 1, 2]) {
    isShown(i);
    expect(screen.getByTestId('tabledeck-hint')).toBeTruthy();
    await answer(cells[i].answer);
  }
  expect(screen.getByText(`17 / ${cells.length} done`)).toBeTruthy();
  isShown(17);
  view.unmount();
});
