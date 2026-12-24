// A stand-in for expo-notifications: what was scheduled, and taps to play back.
export function notificationsMock() {
  const scheduled = new Map<string, unknown>();
  const listeners = new Set<(r: unknown) => void>();
  let granted = true;
  let launch: unknown = null;
  return {
    AndroidImportance: { DEFAULT: 3 },
    SchedulableTriggerInputTypes: { DATE: 'date' },
    getPermissionsAsync: jest.fn(async () => ({ granted })),
    requestPermissionsAsync: jest.fn(async () => ({ granted })),
    setNotificationChannelAsync: jest.fn(async () => null),
    scheduleNotificationAsync: jest.fn(async (r: { identifier: string }) => {
      scheduled.set(r.identifier, r);
      return r.identifier;
    }),
    cancelScheduledNotificationAsync: jest.fn(async (id: string) => void scheduled.delete(id)),
    getLastNotificationResponse: jest.fn(() => launch),
    addNotificationResponseReceivedListener: jest.fn((l: (r: unknown) => void) => {
      listeners.add(l);
      return { remove: () => listeners.delete(l) };
    }),
    __scheduled: scheduled,
    __grant: (v: boolean) => {
      granted = v;
    },
    __tap: (r: unknown) => listeners.forEach((l) => l(r)),
    __launch: (r: unknown) => {
      launch = r;
    },
    __reset: () => {
      scheduled.clear();
      listeners.clear();
      granted = true;
      launch = null;
    },
  };
}
