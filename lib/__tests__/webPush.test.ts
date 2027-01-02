// The browser side of the daily reminder (lib/webPush.ts, and lib/dailyReminder.ts on the web).
import { Platform } from 'react-native';

import { reminderAvailable, REMINDER_KEY, setDailyReminder, watchDailyReminder } from '@/lib/dailyReminder';
import * as onceFlag from '@/lib/onceFlag';

const endpoint = 'https://fcm.googleapis.com/fcm/send/abc';
const g = globalThis as Record<string, any>;
const NAMES = ['window', 'navigator', 'Notification', 'caches', 'fetch', 'Response'];
let real: Record<string, PropertyDescriptor | undefined>;
let current: { endpoint: string; unsubscribe: jest.Mock } | null;
let flags: Set<string>;
const call = jest.fn();

beforeEach(() => {
  real = Object.fromEntries(NAMES.map((n) => [n, Object.getOwnPropertyDescriptor(globalThis, n)]));
  flags = new Set();
  jest.spyOn(onceFlag, 'isFlagSet').mockImplementation((k) => flags.has(k));
  jest.spyOn(onceFlag, 'setFlag').mockImplementation((k) => void flags.add(k));
  jest.spyOn(onceFlag, 'clearFlag').mockImplementation((k) => void flags.delete(k));
  jest.replaceProperty(Platform, 'OS', 'web');
  current = null;
  const pushManager = {
    getSubscription: async () => current,
    subscribe: jest.fn(async () => (current = { endpoint, unsubscribe: jest.fn(async () => { current = null; }) })),
  };
  const registration = { pushManager };
  const Notification: { permission: string; requestPermission: jest.Mock } = { permission: 'default', requestPermission: jest.fn(async () => (Notification.permission = 'granted')) };
  const put = (name: string, value: unknown) => Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  put('Notification', Notification);
  put('caches', { open: async () => ({ put: async () => {} }) });
  put('window', { PushManager: {}, Notification, caches: g.caches });
  put('navigator', { serviceWorker: { register: jest.fn(async () => registration), ready: Promise.resolve(registration), getRegistration: async () => registration } });
  put('Response', class {});
  call.mockReset().mockImplementation(async (path: string) => ({ ok: true, json: async () => (path === '/api/push/key' ? { key: 'AAAA' } : {}) }));
  put('fetch', call);
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  jest.restoreAllMocks();
  for (const n of NAMES) {
    const d = real[n];
    if (d) Object.defineProperty(globalThis, n, d);
    else delete g[n];
  }
});
const posts = () => call.mock.calls.filter(([, init]) => init.method === 'POST').map(([, init]) => JSON.parse(init.body));

it('on: asks, subscribes and sets tomorrow; off: takes it back', async () => {
  expect(reminderAvailable()).toBe(true);
  expect(await setDailyReminder(true)).toBe(true);
  expect(flags.has(REMINDER_KEY)).toBe(true);
  expect(posts()).toEqual([{ endpoint, at: expect.any(Number) }]);
  const ahead = posts()[0].at - Date.now();
  expect(ahead).toBeGreaterThan(0);
  expect(ahead).toBeLessThan(2 * 86_400_000);
  const sub = current!;
  expect(await setDailyReminder(false)).toBe(true);
  expect(sub.unsubscribe).toHaveBeenCalled();
  expect(call).toHaveBeenLastCalledWith('/api/push', expect.objectContaining({ method: 'DELETE' }));
  expect(flags.has(REMINDER_KEY)).toBe(false);
});

it('stays off when the learner says no, and when the server does not take it', async () => {
  g.Notification.requestPermission.mockResolvedValueOnce('denied');
  expect(await setDailyReminder(true)).toBe(false);
  expect(call).not.toHaveBeenCalled();
  call.mockResolvedValue({ ok: false, status: 500 });
  expect(await setDailyReminder(true)).toBe(false);
  expect(flags.has(REMINDER_KEY)).toBe(false);
});

it('a visit moves the reminder when it is on, and does nothing when it is off', async () => {
  watchDailyReminder()();
  expect(call).not.toHaveBeenCalled();
  await setDailyReminder(true);
  watchDailyReminder()();
  await setDailyReminder(false); // after the queue
  expect(posts()).toHaveLength(2);
});

it('is missing in a browser without push, such as an iPhone tab', () => {
  delete g.window.PushManager;
  expect(reminderAvailable()).toBe(false);
});
