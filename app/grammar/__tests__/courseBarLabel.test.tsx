// The course bar's accessibility label follows the Big test state: start wording, or the card's continue wording while a
// test is running. Both skins. Mock pattern: courseBarBigTest.test.tsx.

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
import en from '@/lib/i18n/en';
import GrammarSyllabusScreen from '@/app/(tabs)/course';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(6);
const PAIR = 'en→es';

describe.each([
  ['neo-brutalist', 'brand'],
  ['classic', 'classic'],
] as const)('grammar tab, course bar label (%s list)', (_name, palette) => {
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

  it('no test running: the label says start', async () => {
    await open();
    expect(screen.getByTestId('grammar-course-bar-start').props.accessibilityLabel).toBe('Start the Big test');
  });

  it('a test running: the label is the Big test card continue wording', async () => {
    const start = newBigTestRun(bigTestPool('es'), 7);
    const run = answerBigTest(start, currentBigTestItem(start, bigTestPool('es'))!, 0);
    await saveResumeValue(getDb(), bigTestRunKey(PAIR), run);
    await open();
    expect(screen.getByTestId('grammar-course-bar-start').props.accessibilityLabel).toBe(en.bigTest.continue);
    expect(screen.getByTestId('big-test-start').props.accessibilityLabel).toBe(en.bigTest.continue);
  });
});
