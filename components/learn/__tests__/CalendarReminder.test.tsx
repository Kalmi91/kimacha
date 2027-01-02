import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking, Platform } from 'react-native';

import { calendarReminderOffered } from '@/lib/calendarReminder';
import CalendarReminder from '../CalendarReminder';

const store = new Map<string, string>();
const realStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

beforeEach(() => {
  store.clear();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } });
  jest.replaceProperty(Platform, 'OS', 'web');
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
});
afterEach(() => {
  jest.restoreAllMocks();
  if (realStorage) Object.defineProperty(globalThis, 'localStorage', realStorage);
  else delete (globalThis as { localStorage?: unknown }).localStorage;
});

it('opens the choice, then Google Calendar, and is not offered again in the next thirty days', () => {
  const { unmount } = render(<CalendarReminder />);
  fireEvent.press(screen.getByTestId('learn-calendar'));
  expect(screen.getByTestId('learn-calendar-note')).toBeTruthy();
  fireEvent.press(screen.getByTestId('learn-calendar-google'));
  expect(Linking.openURL).toHaveBeenCalledWith(expect.stringContaining('calendar.google.com'));
  unmount();
  render(<CalendarReminder />);
  expect(screen.queryByTestId('learn-calendar')).toBeNull();
});

it('"No thanks" takes it away at once, and it never comes back', () => {
  const { unmount } = render(<CalendarReminder />);
  fireEvent.press(screen.getByTestId('learn-calendar-never'));
  expect(screen.queryByTestId('learn-calendar')).toBeNull();
  unmount();
  expect(calendarReminderOffered(new Date(2040, 0, 1))).toBe(false);
  render(<CalendarReminder />);
  expect(screen.queryByTestId('learn-calendar')).toBeNull();
});

it('is only for the web: Android has its own reminder', () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  render(<CalendarReminder />);
  expect(screen.queryByTestId('learn-calendar')).toBeNull();
});
