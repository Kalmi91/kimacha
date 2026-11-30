import { act, fireEvent, render } from '@testing-library/react-native';
import HuAccentIntro from '../HuAccentIntro';
import { noteHuAccentForgiven, resetHuAccentIntroForTests } from '@/lib/huAccentIntro';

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

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));

describe('HuAccentIntro', () => {
  beforeEach(() => {
    useMemoryStorage();
    resetHuAccentIntroForTests();
    mockPush.mockClear();
  });

  it('shows nothing until a forgiven Hungarian accent is noted', () => {
    const { queryByTestId } = render(<HuAccentIntro />);
    expect(queryByTestId('hu-accent-intro')).toBeNull();
  });

  it('the lesson button closes the popup and opens the letters lesson', () => {
    const { getByTestId, queryByTestId } = render(<HuAccentIntro />);
    act(() => noteHuAccentForgiven());
    fireEvent.press(getByTestId('hu-accent-intro-lesson'));
    expect(mockPush).toHaveBeenCalledWith('/grammar/kiejtes-abc');
    expect(queryByTestId('hu-accent-intro')).toBeNull();
  });

  it('the OK button only closes it', () => {
    const { getByTestId, queryByTestId } = render(<HuAccentIntro />);
    act(() => noteHuAccentForgiven());
    fireEvent.press(getByTestId('hu-accent-intro-close'));
    expect(mockPush).not.toHaveBeenCalled();
    expect(queryByTestId('hu-accent-intro')).toBeNull();
  });
});
