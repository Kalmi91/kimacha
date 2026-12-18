const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));

import { act, fireEvent, render } from '@testing-library/react-native';
import LearnTip from '../learn/LearnTip';
import { noteAbcTip, noteFirstCard, noteLevelChip, noteWrongAnswer, resetLearnTipsForTests } from '@/lib/learnTips';
import { resetHuAccentIntroForTests } from '@/lib/huAccentIntro';
import { t } from '@/lib/i18n';
import { learnTipBody } from '@/lib/learnTipText';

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

  it('shows the level tip with its plain title and body, and "Got it" closes it', () => {
    const s = t();
    const { getByTestId, getByText, queryByTestId } = render(<LearnTip />);
    act(() => noteLevelChip());
    expect(getByTestId('learn-tip')).toBeTruthy();
    expect(getByText(s.learnTips.levelChip.title)).toBeTruthy();
    expect(getByText(s.learnTips.levelChip.body)).toBeTruthy();
    fireEvent.press(getByTestId('learn-tip-ok'));
    expect(queryByTestId('learn-tip')).toBeNull();
    expect(localStorage.getItem('kimacha.tipsOff')).toBeNull();
  });

  it('"No more tips" on the level tip turns tips off', () => {
    const { getByTestId } = render(<LearnTip />);
    act(() => noteLevelChip());
    fireEvent.press(getByTestId('learn-tip-off'));
    expect(localStorage.getItem('kimacha.tipsOff')).not.toBeNull();
  });

  it('the ABC tip opens the pronunciation lesson and is gone for good', () => {
    const s = t();
    const { getByTestId, getByText, queryByTestId } = render(<LearnTip />);
    act(() => noteAbcTip(10));
    expect(getByText(s.learnTips.abc.title)).toBeTruthy();
    fireEvent.press(getByTestId('learn-tip-abc-lesson'));
    expect(mockPush).toHaveBeenCalledWith('/grammar/kiejtes-abc');
    expect(queryByTestId('learn-tip')).toBeNull();
    act(() => noteAbcTip(10));
    expect(queryByTestId('learn-tip')).toBeNull();
  });

  it('learnTipBody keeps the two button-label bodies and returns the level body as plain text', () => {
    const s = t();
    expect(learnTipBody('firstCard')).toBe(s.learnTips.firstCard.body(s.card.check));
    expect(learnTipBody('afterWrong')).toBe(s.learnTips.afterWrong.body(s.pcic.next(s.pcic.again)));
    expect(learnTipBody('levelChip')).toBe(s.learnTips.levelChip.body);
  });
});
