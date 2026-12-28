// The short usage message (lib/usageNote.ts): over the progress bar of the round in front, or, only "+1 minute", on the 💬
// button of a screen with no bar. Nothing on the screen moves for it.
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/lib/usageTimer', () => {
  const minute: (() => void)[] = [];
  const milestone: ((m: unknown) => void)[] = [];
  const on = (list: unknown[]) => (cb: unknown) => {
    list.push(cb);
    return () => {
      list.splice(list.indexOf(cb), 1);
    };
  };
  return {
    onActiveMinute: on(minute),
    onUsageMilestone: on(milestone),
    onDayRollover: () => () => {},
    __fireMinute: () => minute.forEach((cb) => cb()),
    __fireMilestone: (minutes: number) => milestone.forEach((cb) => cb({ scope: 'daily', minutes })),
  };
});

import { act, fireEvent, render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { getDb } from '@/lib/database';
import { setLanguage } from '@/lib/i18n';
import FeedbackButton from '../FeedbackModal';
import RoundHeader from '../RoundHeader';
import UsageToast from '../UsageToast';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(6);
const timer = () => jest.requireMock('@/lib/usageTimer');
const toast = <UsageToast route="grammar/deck/[topic]" />;
const button = <FeedbackButton level="A2" languagePair="hu-es" currentCard="one" />;
const round = (card: string) => <RoundHeader key={card} progress={{ done: 1, total: 4 }} progressTestID="bar" currentCard={card} />;
const start = async (ui: React.ReactElement) => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  await getDb().claimDailyGreeting();
  setLanguage('hu');
  const screen = render(<>{toast}{ui}</>);
  await flush();
  return screen;
};
const wait = (ms: number) =>
  act(() => {
    jest.advanceTimersByTime(ms);
  });

afterEach(() => {
  act(() => {
    jest.runOnlyPendingTimers();
  });
  jest.useRealTimers();
  setLanguage('en');
});

it('a full minute stands over the progress bar, out of the flow, and the button keeps its icon', async () => {
  const screen = await start(round('one'));
  act(() => timer().__fireMinute());
  const note = screen.getByTestId('bar-note');
  expect(note).toHaveTextContent('+1 perc');
  expect(StyleSheet.flatten(screen.getByTestId('bar-note-place', { includeHiddenElements: true }).props.style)).toMatchObject({ position: 'absolute', top: -20, height: 20 });
  expect(screen.queryByTestId('minute-note')).toBeNull();
  screen.rerender(<>{toast}{round('two')}</>); // the next card mounts the header again
  expect(screen.getByTestId('bar-note')).toBeTruthy();
  wait(2600);
  expect(screen.queryByTestId('bar-note')).toBeNull();
  screen.unmount();
});

it('30 minutes shows over the bar too, in place of the "+1" of the same moment; a narrow bar has the short form', async () => {
  const screen = await start(round('one'));
  act(() => {
    timer().__fireMilestone(30);
    timer().__fireMinute();
  });
  wait(100);
  expect(screen.getByTestId('bar-note')).toHaveTextContent('🎉 30 perc');
  act(() => timer().__fireMinute());
  expect(screen.getByTestId('bar-note')).toHaveTextContent('🎉 30 perc');
  fireEvent(screen.getByTestId('bar-note-place'), 'layout', { nativeEvent: { layout: { width: 200, height: 17 } } });
  expect(screen.getByTestId('bar-note')).toHaveTextContent('🎉 Ma már 30 perc!');
  wait(4100);
  expect(screen.queryByTestId('bar-note')).toBeNull();
  expect(screen.queryByTestId('usage-toast', { includeHiddenElements: true })).toBeNull(); // shown once, not again in the header
  screen.unmount();
});

it('a bar with no room leaves the minute to the button', async () => {
  const screen = await start(round('one'));
  fireEvent(screen.getByTestId('bar-note-place'), 'layout', { nativeEvent: { layout: { width: 9, height: 0 } } });
  act(() => timer().__fireMinute());
  expect(screen.queryByTestId('bar-note')).toBeNull();
  expect(screen.getByTestId('minute-note')).toBeTruthy();
  screen.unmount();
});

it('with no bar the button says the minute, in the same size, and still opens the form', async () => {
  const screen = await start(button);
  const size = () => {
    const { width, height } = StyleSheet.flatten(screen.getByRole('button').props.style);
    return [width, height];
  };
  const before = size();
  act(() => timer().__fireMinute());
  expect(screen.getByTestId('minute-note')).toHaveTextContent(/^\+1 ?perc$/);
  expect(screen.queryByText('💬')).toBeNull();
  expect(size()).toEqual(before);
  fireEvent.press(screen.getByRole('button'));
  expect(screen.getByPlaceholderText(/./)).toBeTruthy();
  wait(2600);
  expect(screen.queryByTestId('minute-note')).toBeNull();
  expect(screen.getByText('💬')).toBeTruthy();
  screen.unmount();
});
