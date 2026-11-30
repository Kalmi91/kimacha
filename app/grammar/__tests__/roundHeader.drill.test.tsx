// The drill (lesson exercise) has the shared round header in the brutal and the classic skin (the owner's Q8/Q9);
// its ✕ leaves without a question (each answer is saved) and a re-entry keeps the progress.
// Mock pattern: drillResume.test.tsx.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  useLocalSearchParams: () => ({ topic: 'ser-estar' }),
}));

import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { getDb } from '@/lib/database';
import { t } from '@/lib/i18n';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';
import { ThemeProvider } from '@/lib/ThemeContext';
import GrammarLessonScreen from '../[topic]';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(8);

const mountLesson = () =>
  render(
    <ThemeProvider>
      <GrammarLessonScreen />
    </ThemeProvider>
  );

const startForm = async () => {
  await flush();
  fireEvent.press(screen.getByTestId('grammar-start-form'));
  await flush();
};

// a wrong answer, checked, then on to the next task
const answerTask = async () => {
  fireEvent.changeText(screen.getByTestId('formInput'), 'zzz');
  fireEvent.press(screen.getByTestId('formCheck'));
  await flush();
  fireEvent.press(screen.getByTestId('grammar-next'));
  await flush();
};

describe.each(['brand', 'classic'] as const)('drill round header, palette %s', (palette) => {
  beforeEach(async () => {
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
    await db.setGrammarPalette(palette);
    await db.resetGameProgress(RESUME_GAME_ID);
  });

  it('the round header holds the exit, the bar, the XP chip and the feedback button, and it is the only header', async () => {
    const view = mountLesson();
    await startForm();
    const header = screen.getByTestId('round-header');
    expect(within(header).getByTestId('grammar-back')).toBeTruthy();
    expect(within(header).getByText('✕')).toBeTruthy();
    expect(within(header).getByTestId('grammar-drill-segments')).toBeTruthy();
    expect(within(header).getByText(/XP/)).toBeTruthy();
    expect(within(header).getByLabelText(t().feedback.button)).toBeTruthy();
    expect(screen.getAllByTestId('grammar-back')).toHaveLength(1);
    expect(screen.getAllByTestId('round-header')).toHaveLength(1);
    view.unmount();
  });

  it('the ✕ leaves the drill without a leave question', async () => {
    const view = mountLesson();
    await startForm();
    fireEvent.press(screen.getByTestId('grammar-back'));
    await flush();
    expect(screen.queryByText(t().exam.leave)).toBeNull();
    expect(screen.queryByText(t().exam.keepGoing)).toBeNull();
    expect(screen.queryByTestId('formInput')).toBeNull();
    view.unmount();
  });

  it('two answered tasks, unmount, mount again: the round continues at the third task', async () => {
    const first = mountLesson();
    await startForm();
    const initial = String(screen.getByTestId('grammar-drill-progress').props.children);
    await answerTask();
    await answerTask();
    const before = String(screen.getByTestId('grammar-drill-progress').props.children);
    expect(before).not.toBe(initial);
    first.unmount();
    await flush();

    const second = mountLesson();
    await startForm();
    const after = String(screen.getByTestId('grammar-drill-progress').props.children);
    expect(after).toBe(before);
    second.unmount();
  });
});
