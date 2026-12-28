// "+1 minute" (lib/minuteNote.ts): the 💬 button of the screen says it in the place of its icon, so nothing on the screen moves.
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/lib/usageTimer', () => {
  const listeners: (() => void)[] = [];
  return {
    onActiveMinute: (cb: () => void) => {
      listeners.push(cb);
      return () => {
        listeners.splice(listeners.indexOf(cb), 1);
      };
    },
    onUsageMilestone: () => () => {},
    onDayRollover: () => () => {},
    __fireMinute: () => listeners.forEach((cb) => cb()),
  };
});

import { act, fireEvent, render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { getDb } from '@/lib/database';
import { setLanguage } from '@/lib/i18n';
import FeedbackButton from '../FeedbackModal';
import UsageToast from '../UsageToast';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(6);
const button = (card: string) => <FeedbackButton key={card} level="A2" languagePair="hu-es" currentCard={card} />;
const app = (card: string) => (
  <>
    <UsageToast route="grammar/deck/[topic]" />
    {button(card)}
  </>
);

afterEach(() => {
  jest.useRealTimers();
  setLanguage('en');
});

it('a full minute shows on the button, stays with the next card, and gives the icon back', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  await getDb().claimDailyGreeting();
  setLanguage('hu');
  const screen = render(app('one'));
  await flush();
  const size = () => {
    const { width, height } = StyleSheet.flatten(screen.getByRole('button').props.style);
    return [width, height];
  };
  const before = size();
  act(() => jest.requireMock('@/lib/usageTimer').__fireMinute());
  expect(screen.getByTestId('minute-note')).toHaveTextContent(/^\+1 ?perc$/);
  expect(screen.queryByText('💬')).toBeNull();
  expect(screen.queryByTestId('usage-toast-slot', { includeHiddenElements: true })).toBeNull(); // no slot opens
  expect(size()).toEqual(before);

  screen.rerender(app('two'));
  expect(screen.getByTestId('minute-note')).toBeTruthy();
  act(() => {
    jest.advanceTimersByTime(2600);
  });
  expect(screen.queryByTestId('minute-note')).toBeNull();
  expect(screen.getByText('💬')).toBeTruthy();
  screen.unmount();
});

it('the button still opens the form while it says it', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  const screen = render(app('one'));
  await flush();
  act(() => jest.requireMock('@/lib/usageTimer').__fireMinute());
  fireEvent.press(screen.getByRole('button'));
  expect(screen.getByPlaceholderText('Share your thoughts...')).toBeTruthy();
  screen.unmount();
});

it.each(['en', 'hu', 'es', 'de'] as const)('%s: a count and one word, one for each line', (lang) => {
  setLanguage(lang);
  expect((require('@/lib/i18n') as typeof import('@/lib/i18n')).t().usage.plusOneMinute).toMatch(/^\+1 \S{3,4}$/);
});
