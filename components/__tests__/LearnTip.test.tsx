import { act, fireEvent, render } from '@testing-library/react-native';
import LearnTip from '../learn/LearnTip';
import { noteFirstCard, noteWrongAnswer, resetLearnTipsForTests } from '@/lib/learnTips';
import { resetHuAccentIntroForTests } from '@/lib/huAccentIntro';
import { t } from '@/lib/i18n';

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

describe('LearnTip', () => {
  beforeEach(() => {
    useMemoryStorage();
    resetLearnTipsForTests();
    resetHuAccentIntroForTests();
  });

  it('renders nothing while closed', () => {
    const { queryByTestId } = render(<LearnTip />);
    expect(queryByTestId('learn-tip')).toBeNull();
  });

  it('shows the first-card tip with the real Check label and both buttons', () => {
    const s = t();
    const { getByTestId, getByText } = render(<LearnTip />);
    act(() => noteFirstCard());
    expect(getByText(s.learnTips.firstCard.title)).toBeTruthy();
    expect(getByText(s.learnTips.firstCard.body(s.card.check))).toBeTruthy();
    expect(getByTestId('learn-tip-ok')).toBeTruthy();
    expect(getByTestId('learn-tip-off')).toBeTruthy();
  });

  it('shows the wrong-answer tip with the real Next label', () => {
    const s = t();
    const { getByText } = render(<LearnTip />);
    act(() => noteWrongAnswer());
    expect(getByText(s.learnTips.afterWrong.body(s.pcic.next(s.pcic.again)))).toBeTruthy();
  });

  it('"Got it" closes the tip', () => {
    const { getByTestId, queryByTestId } = render(<LearnTip />);
    act(() => noteFirstCard());
    fireEvent.press(getByTestId('learn-tip-ok'));
    expect(queryByTestId('learn-tip')).toBeNull();
  });

  it('"No more tips" closes the tip and blocks the next one', () => {
    const { getByTestId, queryByTestId } = render(<LearnTip />);
    act(() => noteFirstCard());
    fireEvent.press(getByTestId('learn-tip-off'));
    expect(queryByTestId('learn-tip')).toBeNull();
    act(() => noteWrongAnswer());
    expect(queryByTestId('learn-tip')).toBeNull();
  });
});
