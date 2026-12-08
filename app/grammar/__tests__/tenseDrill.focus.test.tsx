// The tense drill's typed field takes the focus on every new item (the keyboard opens for each person / verb).
// Mock pattern: app/grammar/__tests__/tenseDrill.play.test.tsx.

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
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  useLocalSearchParams: () => ({}),
}));

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Keyboard, TextInput } from 'react-native';

import { getDb } from '@/lib/database.web';
import { setLanguage } from '@/lib/i18n';
import TenseDrillScreen from '../tense-drill';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(3);
const focusSpy = jest.spyOn(TextInput.prototype as unknown as { focus: () => void }, 'focus').mockImplementation(() => {});
jest.spyOn(Keyboard, 'isVisible').mockReturnValue(true); // the retry stops once the keyboard is up

it('the tense drill field gets the focus on the first item and again on the next item', async () => {
  const db = getDb();
  await db.setOnboarding('en', 'de');
  setLanguage('en');
  (db as any).__setLevelForTest('A1');
  render(<TenseDrillScreen />);
  await flush(4);
  fireEvent.press(screen.getByTestId('tensedrill-tense-praesens'));
  fireEvent.press(screen.getByTestId('tensedrill-begin'));
  await flush(4);
  await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
  expect(focusSpy).toHaveBeenCalledTimes(1);

  fireEvent.changeText(screen.getByTestId('tensedrill-input'), 'xyz');
  fireEvent.press(screen.getByTestId('tensedrill-dock'));
  await flush();
  fireEvent.press(screen.getByTestId('tensedrill-dock'));
  await flush();
  await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
  expect(focusSpy).toHaveBeenCalledTimes(2);
});
