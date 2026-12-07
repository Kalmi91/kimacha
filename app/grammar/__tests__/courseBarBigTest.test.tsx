// The course bar ("A1–C1 · 41%") at the top of the Grammar tab is a second way into the Big test: same decision as the
// Big test card's start button (continue a running test, otherwise a new one). Both skins.
// Mock pattern: courseBigTest.test.tsx.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: mockPush }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
}));

import { fireEvent, render, screen } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import { bigTestPool, bigTestResultKey, bigTestRunKey, answerBigTest, currentBigTestItem, newBigTestRun } from '@/lib/grammar/bigTest';
import { saveResumeValue } from '@/lib/resumeStore';
import GrammarSyllabusScreen from '@/app/(tabs)/course';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(6);
const PAIR = 'en→es';

describe.each([
  ['neo-brutalist', 'brand'],
  ['classic', 'classic'],
] as const)('grammar tab, course bar starts the Big test (%s list)', (_name, palette) => {
  beforeEach(async () => {
    mockPush.mockClear();
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
    await db.setGrammarPalette(palette);
    await saveResumeValue(db, bigTestRunKey(PAIR), null);
    await saveResumeValue(db, bigTestResultKey(PAIR), null);
  });
  afterAll(async () => {
    await getDb().setOnboarding('en', 'es');
    await saveResumeValue(getDb(), bigTestRunKey(PAIR), null);
    await saveResumeValue(getDb(), bigTestResultKey(PAIR), null);
  });

  const open = async () => {
    render(
      <ThemeProvider>
        <GrammarSyllabusScreen />
      </ThemeProvider>
    );
    await flush();
  };

  it('no test running, data ready: tapping the bar starts a new Big test; it is a named button', async () => {
    await open();
    const bar = screen.getByTestId('grammar-course-bar-start');
    expect(bar.props.accessibilityRole).toBe('button');
    expect(bar.props.accessibilityLabel).toBe('Start the Big test');
    fireEvent.press(bar);
    expect(mockPush).toHaveBeenCalledWith('/grammar/big-test?new=1');
  });

  it('a test running: tapping the bar continues it (no ?new=1)', async () => {
    const start = newBigTestRun(bigTestPool('es'), 7);
    const run = answerBigTest(start, currentBigTestItem(start, bigTestPool('es'))!, 0);
    await saveResumeValue(getDb(), bigTestRunKey(PAIR), run);
    await open();
    fireEvent.press(screen.getByTestId('grammar-course-bar-start'));
    expect(mockPush).toHaveBeenLastCalledWith('/grammar/big-test');
  });

  it('the bar and its percent text stay, and the card buttons still work', async () => {
    await open();
    expect(screen.getByTestId('grammar-overall')).toBeTruthy();
    expect(screen.getByTestId('grammar-overall-bar')).toBeTruthy();
    fireEvent.press(screen.getByTestId('big-test-start'));
    expect(mockPush).toHaveBeenLastCalledWith('/grammar/big-test?new=1');
  });

  it('a course without Big test data: the bar is not a button', async () => {
    await getDb().setOnboarding('en', 'de');
    await open();
    expect(screen.queryByTestId('grammar-course-bar-start')).toBeNull();
    expect(screen.getByTestId('grammar-overall')).toBeTruthy();
  });
});
