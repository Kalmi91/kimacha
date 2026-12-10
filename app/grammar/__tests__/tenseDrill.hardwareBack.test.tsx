// Android's hardware Back in the German tense drill does what the ✕ does: on a task it asks before leaving, Back on the
// question keeps going on the same task with the typed answer and the round as they were, and only "Leave" leaves (to the
// setup). On the setup and the result Back is left to the navigator.
// Pattern: app/__tests__/examHardwareBack.test.tsx; mock pattern: tenseDrill.play.test.tsx.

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

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler } from 'react-native';

import { getDb } from '@/lib/database.web';
import { setLanguage } from '@/lib/i18n';
import { buildTenseRound } from '@/lib/games/deTenseDrill';
import TenseDrillScreen from '../tense-drill';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(3);
const NOW = 1_700_000_001_000;

// The hardware Back listeners the screen registers (the latest one is the screen's).
const backHandlers: (() => boolean | null | undefined)[] = [];
const hardwareBack = async (): Promise<boolean | null | undefined> => {
  let handled: boolean | null | undefined = false;
  await act(async () => {
    handled = backHandlers.length ? backHandlers[backHandlers.length - 1]() : false;
  });
  await flush();
  return handled;
};

const press = async (testID: string) => {
  fireEvent.press(screen.getByTestId(testID));
  await flush();
};

async function open() {
  const db = getDb();
  await db.setOnboarding('en', 'de');
  setLanguage('en');
  (db as any).__setLevelForTest('A1');
  render(<TenseDrillScreen />);
  await flush(4);
}

describe('tense drill: hardware Back asks before leaving', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    backHandlers.length = 0;
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
      backHandlers.push(handler);
      return { remove: () => void backHandlers.splice(backHandlers.indexOf(handler), 1) };
    });
  });
  afterEach(() => {
    jest.restoreAllMocks();
    setLanguage('en');
  });

  it('on a task Back asks, Back again keeps going on the same task with the typed answer, "Leave" goes to the setup', async () => {
    await open();
    // the setup has no ✕: Back is left to the navigator there
    expect(await hardwareBack()).toBe(false);

    await press('tensedrill-tense-praesens');
    await press('tensedrill-begin');
    const round = buildTenseRound({ level: 'A1', tense: 'praesens', seed: NOW % 2147483647 });
    fireEvent.changeText(screen.getByTestId('tensedrill-input'), round[0].answer);
    await press('tensedrill-dock');
    await press('tensedrill-dock');
    expect(screen.getByText('2 / 10')).toBeTruthy();
    const prompt = screen.getByTestId('tensedrill-prompt');
    fireEvent.changeText(screen.getByTestId('tensedrill-input'), 'du gehst');

    expect(await hardwareBack()).toBe(true);
    expect(mockBack).not.toHaveBeenCalled();
    expect(screen.getByTestId('tensedrill-leave-overlay')).toBeTruthy();

    expect(await hardwareBack()).toBe(true); // Back on the question = keep going
    expect(screen.queryByTestId('tensedrill-leave-overlay')).toBeNull();
    expect(screen.getByTestId('tensedrill-prompt')).toBe(prompt);
    expect(screen.getByText('2 / 10')).toBeTruthy();
    expect(screen.getByTestId('tensedrill-input').props.value).toBe('du gehst');
    expect(mockBack).not.toHaveBeenCalled();

    expect(await hardwareBack()).toBe(true);
    await press('tensedrill-leave');
    expect(screen.getByTestId('tensedrill-begin')).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();
    // back on the setup: Back is the navigator's again
    expect(await hardwareBack()).toBe(false);
  });

  it('on the result Back is left to the navigator', async () => {
    await open();
    await press('tensedrill-tense-praesens');
    await press('tensedrill-begin');
    const round = buildTenseRound({ level: 'A1', tense: 'praesens', seed: NOW % 2147483647 });
    for (const q of round) {
      fireEvent.changeText(screen.getByTestId('tensedrill-input'), q.answer);
      await press('tensedrill-dock');
      await press('tensedrill-dock');
    }
    expect(screen.getByTestId('tensedrill-again')).toBeTruthy();
    expect(await hardwareBack()).toBe(false);
    expect(screen.queryByTestId('tensedrill-leave-overlay')).toBeNull();
  });
});
