import { act, renderHook } from '@testing-library/react-native';

import {
  VISITED_KEY,
  hasVisited,
  markVisited,
  noteCardGraded,
  requestCloudSignIn,
  requestGate,
  resetGuestStateForTests,
  setCloudGuest,
  subscribeCardsGraded,
  subscribeGateRequests,
  useIsCloudGuest,
} from '../guest';

function setStorage(value: unknown) {
  Object.defineProperty(globalThis, 'localStorage', { value, configurable: true, writable: true });
}

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

const THROWING = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
  removeItem: () => {
    throw new Error('blocked');
  },
};

afterEach(() => {
  delete (globalThis as any).localStorage;
  resetGuestStateForTests();
});

describe('guest flags', () => {
  it('a first visit has not visited; after markVisited every later one has (under the agreed key)', () => {
    const store = memoryStorage();
    setStorage(store);
    expect(hasVisited()).toBe(false);
    markVisited();
    expect(VISITED_KEY).toBe('kimacha.cloud.visited');
    expect(store.map.has(VISITED_KEY)).toBe(true);
    expect(hasVisited()).toBe(true);
  });

  it.each([
    ['does not exist', undefined],
    ['throws', THROWING],
  ])('acts as nothing stored (and does not crash) where localStorage %s', (_label, storage) => {
    if (storage) setStorage(storage);
    expect(() => {
      markVisited();
    }).not.toThrow();
    expect(hasVisited()).toBe(false);
  });
});

describe('graded-card counter', () => {
  it('tells every subscriber the running count, until it unsubscribes', () => {
    const seen: number[] = [];
    const off = subscribeCardsGraded((n) => seen.push(n));
    noteCardGraded();
    noteCardGraded();
    off();
    noteCardGraded();
    expect(seen).toEqual([1, 2]);
  });

  it('counts with nobody listening (native) and keeps counting for a later subscriber', () => {
    for (let i = 0; i < 4; i++) noteCardGraded();
    const seen: number[] = [];
    subscribeCardsGraded((n) => seen.push(n));
    noteCardGraded();
    expect(seen).toEqual([5]);
  });

  it('starts again from 1 after the test reset', () => {
    noteCardGraded();
    resetGuestStateForTests();
    const seen: number[] = [];
    subscribeCardsGraded((n) => seen.push(n));
    noteCardGraded();
    expect(seen).toEqual([1]);
  });
});

describe('guest state and sign-in requests', () => {
  it('useIsCloudGuest follows setCloudGuest', () => {
    const { result } = renderHook(() => useIsCloudGuest());
    expect(result.current).toBe(false);
    act(() => setCloudGuest(true));
    expect(result.current).toBe(true);
    act(() => setCloudGuest(true));
    expect(result.current).toBe(true);
    act(() => setCloudGuest(false));
    expect(result.current).toBe(false);
  });

  it('a request reaches the subscribers until they unsubscribe, and says whether anybody listens', () => {
    const cb = jest.fn();
    const off = subscribeGateRequests(cb);
    expect(requestGate('create')).toBe(true);
    expect(requestCloudSignIn()).toBe(true);
    off();
    expect(requestGate('howto')).toBe(false);
    expect(cb.mock.calls).toEqual([['create'], ['choose']]);
  });
});
