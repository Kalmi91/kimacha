// The tier 2 rounds (random, small test, level test, Big test, exam round) have the shared round header: the feedback
// button sits in it and the exit shows a ✕ (the owner's Q8/Q9). Real screens and real data.
// Mock pattern: bigTest.play.test.tsx / smallTest.dock.test.tsx.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/chime', () => ({ playChime: jest.fn((done?: () => void) => done?.()), playWrongSound: jest.fn() }));
let mockParams: { level?: string; new?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  useLocalSearchParams: () => mockParams,
}));

import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import { GRAMMAR_RANDOM_KEY } from '@/lib/grammar/randomRound';
import { smallKey } from '@/lib/grammar/smallTest';
import { t } from '@/lib/i18n';
import { saveResumeValue } from '@/lib/resumeStore';
import { ThemeProvider } from '@/lib/ThemeContext';
import BigTestScreen from '../big-test';
import ExamRoundScreen from '../exam-round';
import LevelTestScreen from '../level-test';
import RandomRoundScreen from '../random';
import SmallTestScreen from '../small-test';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const flush = makeFlush(6);

// [name, screen, params, the button that starts the round (none: it opens on a question), the exit testID]
const SCREENS = [
  ['random', RandomRoundScreen, {}, undefined, 'random-close'],
  ['small test', SmallTestScreen, { level: 'a1' }, 'small-test-start', 'small-test-close'],
  ['level test', LevelTestScreen, { level: 'A1' }, undefined, 'level-test-close'],
  ['big test', BigTestScreen, {}, undefined, 'big-test-close'],
  ['exam round', ExamRoundScreen, { level: 'A1' }, undefined, 'exam-round-close'],
] as const;

describe.each(['brand', 'classic'] as const)('tier 2 round header (%s palette)', (palette) => {
  beforeEach(async () => {
    jest.clearAllMocks();
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
    await db.setGrammarPalette(palette);
    await db.resetGameProgress(GRAMMAR_RANDOM_KEY);
    await saveResumeValue(db, smallKey('en→es', 'A1'), null);
  });

  it.each(SCREENS)('%s: the round header holds the feedback button and the ✕', async (_name, Screen, params, start, exitID) => {
    mockParams = { ...params };
    const view = render(
      <ThemeProvider>
        <Screen />
      </ThemeProvider>
    );
    await flush();
    if (start) {
      fireEvent.press(screen.getByTestId(start));
      await flush();
    }
    const header = screen.getByTestId('round-header');
    expect(within(header).getByLabelText(t().feedback.button)).toBeTruthy();
    expect(within(header).getByTestId(exitID)).toBeTruthy();
    expect(within(header).getByText('✕')).toBeTruthy();
    expect(screen.queryByText('←')).toBeNull();
    view.unmount();
  });

  it('random: the ✕ still asks before leaving', async () => {
    mockParams = {};
    const view = render(
      <ThemeProvider>
        <RandomRoundScreen />
      </ThemeProvider>
    );
    await flush();
    fireEvent.press(screen.getByTestId('random-close'));
    await flush();
    expect(screen.getByTestId('random-leave-overlay')).toBeTruthy();
    expect(screen.getByTestId('random-leave')).toBeTruthy();
    fireEvent.press(screen.getByTestId('random-keep-going'));
    await flush();
    expect(screen.queryByTestId('random-leave-overlay')).toBeNull();
    view.unmount();
  });
});
