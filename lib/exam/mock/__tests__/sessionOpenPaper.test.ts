// Feedback row 492: the paper left midway is saved with its task and remaining time, and its clock goes on from there.

import { readMockOverview, resumedStart, saveMockSession, secondsLeft, type MockSession } from '../session';

function memoryStore() {
  const rows = new Map<string, { itemId: string; state: string; data: unknown }>();
  return {
    async getGameProgress(gameId: string) {
      return [...rows.entries()].filter(([k]) => k.startsWith(`${gameId}|`)).map(([, v]) => v);
    },
    async setGameProgress(gameId: string, itemId: string, state: string, data?: unknown) {
      rows.set(`${gameId}|${itemId}`, { itemId, state, data: data === undefined ? undefined : JSON.parse(JSON.stringify(data)) });
    },
  };
}

describe('the clock of a resumed paper', () => {
  it('goes on from the seconds that were left, whenever it is resumed', () => {
    for (const now of [1_000_000, 9_999_999_000]) {
      expect(secondsLeft(resumedStart(25, 20 * 60, now), 25, now)).toBe(20 * 60);
      expect(secondsLeft(resumedStart(25, 20 * 60, now), 25, now + 1000)).toBe(20 * 60 - 1);
      expect(secondsLeft(resumedStart(45, 0, now), 45, now)).toBe(0);
    }
  });

  it('never gives more than the paper time', () => {
    expect(secondsLeft(resumedStart(25, 99 * 60, 5_000), 25, 5_000)).toBe(25 * 60);
  });
});

describe('the open paper in the save', () => {
  const base: MockSession = { seed: 3, sig: 'x', done: ['reading'], answers: { 'writing-1': { text: 'Me llamo Ana' } } };

  it('is read back with the session', async () => {
    const store = memoryStore();
    const session: MockSession = { ...base, open: { paper: 'writing', task: 1, secondsLeft: 1200 } };
    await saveMockSession(store, 'es', 'A1', session);
    expect((await readMockOverview(store, 'es', ['A1'])).A1?.session).toEqual(session);
  });

  it('a malformed open paper is dropped, the finished papers stay', async () => {
    const store = memoryStore();
    await saveMockSession(store, 'es', 'A1', { ...base, open: { paper: 'writing', task: -1, secondsLeft: 'x' } as unknown as MockSession['open'] });
    expect((await readMockOverview(store, 'es', ['A1'])).A1?.session).toEqual(base);
  });
});
