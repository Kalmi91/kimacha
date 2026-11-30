// The tense drill round has the shared round header (exit, bar, XP chip, feedback) and its ✕ asks first (the owner's Q8/Q9).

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
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  useLocalSearchParams: () => ({}),
}));

import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import { setLanguage, t } from '@/lib/i18n';
import TenseDrillScreen from '../tense-drill';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(3);

async function startRound() {
  const db = getDb();
  await db.setOnboarding('en', 'de');
  setLanguage('en');
  (db as any).__setLevelForTest('A1');
  render(<TenseDrillScreen />);
  await flush(4);
  fireEvent.press(screen.getByTestId('tensedrill-tense-praesens'));
  fireEvent.press(screen.getByTestId('tensedrill-begin'));
  await flush(4);
}

describe('tense drill round header and leave-confirm', () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => setLanguage('en'));

  it('the round header holds the exit, the bar, the XP chip and the feedback button', async () => {
    await startRound();
    const header = screen.getByTestId('round-header');
    expect(within(header).getByTestId('tensedrill-back')).toBeTruthy();
    expect(within(header).getByText('✕')).toBeTruthy();
    expect(within(header).getByTestId('tensedrill-segments')).toBeTruthy();
    expect(within(header).getByText(/XP/)).toBeTruthy();
    expect(within(header).getByLabelText(t().feedback.button)).toBeTruthy();
    expect(screen.queryByText('←')).toBeNull();
  });

  it('the ✕ asks first, keep-going returns to the same task, leave goes to the setup', async () => {
    await startRound();
    const prompt = screen.getByTestId('tensedrill-prompt');
    fireEvent.press(screen.getByTestId('tensedrill-back'));
    expect(screen.getByTestId('tensedrill-leave-overlay')).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('tensedrill-keep-going'));
    expect(screen.queryByTestId('tensedrill-leave-overlay')).toBeNull();
    expect(screen.getByTestId('tensedrill-prompt')).toBe(prompt);

    fireEvent.press(screen.getByTestId('tensedrill-back'));
    fireEvent.press(screen.getByTestId('tensedrill-leave'));
    await flush();
    expect(screen.getByTestId('tensedrill-begin')).toBeTruthy();
    expect(screen.queryByTestId('round-header')).toBeNull();
  });
});
