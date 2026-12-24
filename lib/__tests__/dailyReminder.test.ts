import { AppState, Platform } from 'react-native';

import { REMINDER_KEY, REMIND_DAYS, reminderTimes, setDailyReminder, watchDailyReminder } from '@/lib/dailyReminder';
import { isFlagSet } from '@/lib/onceFlag';

const mockFlags = new Set<string>();
jest.mock('@/lib/onceFlag', () => ({
  isFlagSet: (k: string) => mockFlags.has(k),
  setFlag: (k: string) => void mockFlags.add(k),
  clearFlag: (k: string) => void mockFlags.delete(k),
}));
jest.mock('expo-notifications', () => require('@/test-utils/notifications').notificationsMock());

const n = require('expo-notifications') as ReturnType<typeof import('@/test-utils/notifications').notificationsMock>;
const settle = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => {
  jest.clearAllMocks();
  mockFlags.clear();
  n.__reset();
  Platform.OS = 'android';
});

it('plans from tomorrow on, at the hour of the last use, never at night', () => {
  const times = reminderTimes(new Date(2026, 11, 30, 18, 25));
  expect(times).toHaveLength(REMIND_DAYS);
  expect(times[0]).toEqual(new Date(2026, 11, 31, 18, 25));
  expect(times[1]).toEqual(new Date(2027, 0, 1, 18, 25));
  expect(reminderTimes(new Date(2026, 0, 1, 23, 50))[0]).toEqual(new Date(2026, 0, 2, 20, 0));
  expect(reminderTimes(new Date(2026, 0, 1, 0, 30))[0]).toEqual(new Date(2026, 0, 2, 9, 0));
});

it('turning it on plans the week, turning it off removes it', async () => {
  expect(await setDailyReminder(true)).toBe(true);
  expect(isFlagSet(REMINDER_KEY)).toBe(true);
  expect(n.__scheduled.size).toBe(REMIND_DAYS);
  expect(await setDailyReminder(false)).toBe(true);
  expect(isFlagSet(REMINDER_KEY)).toBe(false);
  expect(n.__scheduled.size).toBe(0);
});

it('a refused permission leaves it off', async () => {
  n.__grant(false);
  expect(await setDailyReminder(true)).toBe(false);
  expect(isFlagSet(REMINDER_KEY)).toBe(false);
  expect(n.scheduleNotificationAsync).not.toHaveBeenCalled();
});

it('leaving the app moves the plan on, but only while it is switched on', async () => {
  let leave: (state: string) => void = () => {};
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, l: typeof leave) => {
    leave = l;
    return { remove: () => {} };
  }) as never);
  watchDailyReminder();
  leave('background');
  await settle();
  expect(n.scheduleNotificationAsync).not.toHaveBeenCalled();
  await setDailyReminder(true);
  n.scheduleNotificationAsync.mockClear();
  leave('background');
  for (let i = 0; i < 10; i++) await settle();
  expect(n.scheduleNotificationAsync).toHaveBeenCalledTimes(REMIND_DAYS);
  expect(n.__scheduled.size).toBe(REMIND_DAYS);
});

it('watches nothing on the web', () => {
  Platform.OS = 'web' as never;
  const listen = jest.spyOn(AppState, 'addEventListener');
  listen.mockClear();
  watchDailyReminder()();
  expect(listen).not.toHaveBeenCalled();
});
