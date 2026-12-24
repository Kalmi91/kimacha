import type { DB } from '@/lib/database';
import { talkAvailable } from '@/lib/speech/talk/config';

import { askNotify, cancelMaria, scheduleMaria } from '../notify';
import { planAhead } from '../openers';
import { launchedByTap, resetTapsForTest, takeWanted, wantMaria, watchMariaTaps } from '../tap';

jest.mock('@/lib/speech/talk/config', () => ({ talkAvailable: jest.fn(() => true) }));
jest.mock('expo-notifications', () => require('@/test-utils/notifications').notificationsMock());

const n = require('expo-notifications') as ReturnType<typeof import('@/test-utils/notifications').notificationsMock>;
const NOW = new Date(2026, 4, 1, 18, 0).getTime();
const plan = planAhead(['uno'], 'A1', [], NOW).ahead;

beforeEach(() => {
  jest.clearAllMocks();
  resetTapsForTest();
  n.__reset();
  (talkAvailable as jest.Mock).mockReturnValue(true);
});

describe('one notification a day', () => {
  it('schedules 14, on fixed identifiers, so a new plan replaces the old one', async () => {
    await scheduleMaria(plan);
    await scheduleMaria(plan);
    expect([...n.__scheduled.keys()]).toEqual(Array.from({ length: 14 }, (_, i) => `maria-${i + 1}`));
    expect(n.__scheduled.get('maria-1')).toEqual({
      identifier: 'maria-1', content: { title: 'María', body: 'uno' }, trigger: { type: 'date', date: plan[0].at, channelId: 'maria' },
    });
    expect(n.setNotificationChannelAsync).toHaveBeenCalledWith('maria', expect.objectContaining({ name: 'María', enableVibrate: false }));
  });

  it('cancels them', async () => {
    await scheduleMaria(plan);
    await cancelMaria();
    expect(n.__scheduled.size).toBe(0);
  });

  it('schedules nothing without the permission', async () => {
    n.__grant(false);
    expect(await askNotify()).toBe(false);
    await scheduleMaria(plan);
    expect(n.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('does nothing where the talk does not exist (web, Play)', async () => {
    (talkAvailable as jest.Mock).mockReturnValue(false);
    await scheduleMaria(plan);
    await cancelMaria();
    expect(await askNotify()).toBe(false);
    expect(n.scheduleNotificationAsync).not.toHaveBeenCalled();
    expect(n.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
  });
});

describe('the tap', () => {
  const store = new Map<string, unknown>();
  const db = {
    getGameProgress: async () => [...store].map(([itemId, data]) => ({ itemId, data })),
    setGameProgress: async (_g: string, id: string, _s: string, data: unknown) => void store.set(id, data),
  } as unknown as DB;
  const tap = (id: string, date: number) => ({ notification: { date, request: { identifier: id } } });
  const settle = () => new Promise((r) => setTimeout(r, 0));

  it('opens once per notification, from a running app and from a cold start', async () => {
    const open = jest.fn();
    const stop = watchMariaTaps(db, open);
    await settle();
    n.__tap(tap('maria-1', 1));
    await settle();
    n.__tap(tap('maria-1', 1));
    n.__tap(tap('other', 2));
    await settle();
    expect(open).toHaveBeenCalledTimes(1);
    stop();

    resetTapsForTest();
    n.__launch(tap('maria-1', 1));
    expect(await launchedByTap(db)).toBe(false);
    resetTapsForTest();
    n.__launch(tap('maria-1', 90));
    expect(await launchedByTap(db)).toBe(true);
    const cold = jest.fn();
    watchMariaTaps(db, cold)();
    await settle();
    expect(cold).toHaveBeenCalledTimes(1);
  });

  it('keeps the wish until it is taken', () => {
    wantMaria();
    expect([takeWanted(), takeWanted()]).toEqual([true, false]);
  });
});
