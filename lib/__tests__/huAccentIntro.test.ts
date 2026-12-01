import { act, renderHook } from '@testing-library/react-native';
import {
  closeHuAccentIntro,
  noteHuAccentForgiven,
  resetHuAccentIntroForTests,
  useHuAccentIntroOpen,
} from '@/lib/huAccentIntro';

const KEY = 'kimacha.huAccentIntroSeen';

// The jest env has no localStorage: a tiny in-memory one stands in for the browser's.
function useMemoryStorage() {
  const map = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
      setItem: (k: string, v: string) => void map.set(k, v),
      clear: () => map.clear(),
    },
    configurable: true,
    writable: true,
  });
}

describe('huAccentIntro', () => {
  beforeEach(() => {
    useMemoryStorage();
    resetHuAccentIntroForTests();
  });

  it('opens once; a second note after close does not reopen', () => {
    const { result } = renderHook(() => useHuAccentIntroOpen());
    expect(result.current).toBe(false);
    act(() => noteHuAccentForgiven());
    expect(result.current).toBe(true);
    expect(localStorage.getItem(KEY)).not.toBeNull();
    act(() => closeHuAccentIntro());
    expect(result.current).toBe(false);
    act(() => noteHuAccentForgiven());
    expect(result.current).toBe(false);
  });

  it('the flag survives an app restart (in-memory state reset, localStorage kept)', () => {
    act(() => noteHuAccentForgiven());
    resetHuAccentIntroForTests();
    const { result } = renderHook(() => useHuAccentIntroOpen());
    act(() => noteHuAccentForgiven());
    expect(result.current).toBe(false);
  });
});
