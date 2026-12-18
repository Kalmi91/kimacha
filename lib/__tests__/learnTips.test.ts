import { act, renderHook } from '@testing-library/react-native';
import { closeHuAccentIntro, noteHuAccentForgiven, resetHuAccentIntroForTests } from '@/lib/huAccentIntro';
import {
  closeLearnTip,
  noteAbcTip,
  noteFirstCard,
  noteLevelChip,
  noteWrongAnswer,
  resetLearnTipsForTests,
  turnOffLearnTips,
  useLearnTip,
} from '@/lib/learnTips';

const FIRST = 'kimacha.tip.firstCard';
const WRONG = 'kimacha.tip.afterWrong';
const LEVEL = 'kimacha.tip.levelChip';
const ABC = 'kimacha.tip.abc';
const OFF = 'kimacha.tipsOff';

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

describe('learnTips', () => {
  beforeEach(() => {
    useMemoryStorage();
    resetLearnTipsForTests();
    resetHuAccentIntroForTests();
  });

  it('the first-card tip opens once and sets its flag at once', () => {
    const { result } = renderHook(() => useLearnTip());
    expect(result.current).toBeNull();
    act(() => noteFirstCard());
    expect(result.current).toBe('firstCard');
    expect(localStorage.getItem(FIRST)).not.toBeNull();
    act(() => closeLearnTip());
    expect(result.current).toBeNull();
    act(() => noteFirstCard());
    expect(result.current).toBeNull();
  });

  it('the wrong-answer tip opens once and sets its flag at once', () => {
    const { result } = renderHook(() => useLearnTip());
    act(() => noteWrongAnswer());
    expect(result.current).toBe('afterWrong');
    expect(localStorage.getItem(WRONG)).not.toBeNull();
    act(() => closeLearnTip());
    act(() => noteWrongAnswer());
    expect(result.current).toBeNull();
  });

  it('a second note while one is open neither replaces it nor burns the other flag', () => {
    const { result } = renderHook(() => useLearnTip());
    act(() => noteFirstCard());
    act(() => noteWrongAnswer());
    expect(result.current).toBe('firstCard');
    expect(localStorage.getItem(WRONG)).toBeNull();
    act(() => closeLearnTip());
    act(() => noteWrongAnswer());
    expect(result.current).toBe('afterWrong');
  });

  it('turning tips off closes the open tip and blocks both', () => {
    const { result } = renderHook(() => useLearnTip());
    act(() => noteFirstCard());
    act(() => turnOffLearnTips());
    expect(result.current).toBeNull();
    expect(localStorage.getItem(OFF)).not.toBeNull();
    act(() => noteWrongAnswer());
    act(() => noteFirstCard());
    expect(result.current).toBeNull();
    expect(localStorage.getItem(WRONG)).toBeNull();
  });

  it('a tip does not open while the accent popup is open, and keeps its flag for the next chance', () => {
    const { result } = renderHook(() => useLearnTip());
    act(() => noteHuAccentForgiven());
    act(() => noteWrongAnswer());
    expect(result.current).toBeNull();
    expect(localStorage.getItem(WRONG)).toBeNull();
    act(() => closeHuAccentIntro());
    act(() => noteWrongAnswer());
    expect(result.current).toBe('afterWrong');
  });

  it('the level tip opens once and sets its flag at once', () => {
    const { result } = renderHook(() => useLearnTip());
    act(() => noteLevelChip());
    expect(result.current).toBe('levelChip');
    expect(localStorage.getItem(LEVEL)).not.toBeNull();
    act(() => closeLearnTip());
    act(() => noteLevelChip());
    expect(result.current).toBeNull();
  });

  it('"No more tips" blocks the level tip', () => {
    const { result } = renderHook(() => useLearnTip());
    act(() => turnOffLearnTips());
    act(() => noteLevelChip());
    expect(result.current).toBeNull();
    expect(localStorage.getItem(LEVEL)).toBeNull();
  });

  it('the level tip waits while another tip is open and opens at the next call', () => {
    const { result } = renderHook(() => useLearnTip());
    act(() => noteFirstCard());
    act(() => noteLevelChip());
    expect(result.current).toBe('firstCard');
    expect(localStorage.getItem(LEVEL)).toBeNull();
    act(() => closeLearnTip());
    act(() => noteLevelChip());
    expect(result.current).toBe('levelChip');
  });

  it('the level tip does not open while the accent popup is open', () => {
    const { result } = renderHook(() => useLearnTip());
    act(() => noteHuAccentForgiven());
    act(() => noteLevelChip());
    expect(result.current).toBeNull();
    expect(localStorage.getItem(LEVEL)).toBeNull();
    act(() => closeHuAccentIntro());
    act(() => noteLevelChip());
    expect(result.current).toBe('levelChip');
  });
});

describe('abc tip', () => {
  beforeEach(() => {
    useMemoryStorage();
    resetLearnTipsForTests();
    resetHuAccentIntroForTests();
  });

  it('does not open before the 10th learned word', () => {
    const { result } = renderHook(() => useLearnTip());
    act(() => noteAbcTip(9));
    expect(result.current).toBeNull();
    expect(localStorage.getItem(ABC)).toBeNull();
  });

  it('opens at the 10th learned word and never again after it was seen', () => {
    const { result } = renderHook(() => useLearnTip());
    act(() => noteAbcTip(10));
    expect(result.current).toBe('abc');
    expect(localStorage.getItem(ABC)).not.toBeNull();
    act(() => closeLearnTip());
    act(() => noteAbcTip(11));
    expect(result.current).toBeNull();
  });

  it('"No more tips" blocks it', () => {
    const { result } = renderHook(() => useLearnTip());
    act(() => turnOffLearnTips());
    act(() => noteAbcTip(12));
    expect(result.current).toBeNull();
  });
});
