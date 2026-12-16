// On web the last place lives in localStorage (the web database is lost on reload): a table group practice keeps its tables there too.

import { Platform } from 'react-native';

import { getDb } from '@/lib/database';
import { loadResumePath, resumablePath, resumeSteps, saveResumePath, RESUME_GAME_ID } from '../resumeRoute';

const DECK = '/grammar/deck/indefinido-irregular';

describe('the saved place on web', () => {
  const realOS = Platform.OS;
  const realStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    Platform.OS = 'web';
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) },
    });
  });
  afterEach(() => {
    Platform.OS = realOS;
    if (realStorage) Object.defineProperty(globalThis, 'localStorage', realStorage);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  });

  it('a group practice is read back from localStorage with its tables and reopened', async () => {
    const path = resumablePath(DECK, undefined, 'ind-cr-e-i,ind-cr-e-i-2')!;
    await saveResumePath(getDb(), path);
    expect([...store.values()]).toEqual([`${DECK}?tables=ind-cr-e-i,ind-cr-e-i-2`]);
    expect((await getDb().getGameProgress(RESUME_GAME_ID)).filter((r) => r.itemId === 'route')).toEqual([]);
    expect(resumeSteps(await loadResumePath(getDb()), 'es').pop()).toBe(`${DECK}?tables=ind-cr-e-i,ind-cr-e-i-2`);
  });
});
