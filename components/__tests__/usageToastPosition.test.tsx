// UsageToast has one position, the top one, on every screen (FB757): no `bottom`, no `low` variant. It stands in the
// layout flow above the navigator and opens a slot of its own height, so it never covers a title or a button.
// A lesson never moves for it. On a phone, on a tab, it goes between the header's title and the feedback button when it fits there.

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('@/lib/usageTimer', () => {
  const listeners: ((m: unknown) => void)[] = [];
  return {
    onActiveMinute: () => () => {},
    onUsageMilestone: (cb: (m: unknown) => void) => {
      listeners.push(cb);
      return () => {
        listeners.splice(listeners.indexOf(cb), 1);
      };
    },
    onDayRollover: () => () => {},
    __fireMilestone: () => listeners.forEach((cb) => cb({ scope: 'session', minutes: 30 })),
  };
});

const mockWindow = { width: 1280, height: 800, scale: 1, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));
jest.mock('@/lib/headerGap', () => ({ addHeaderGap: () => () => {}, measureHeaderGap: jest.fn((_origin, done) => done(null)) }));

import * as fs from 'fs';
import * as path from 'path';
import { act, fireEvent, render } from '@testing-library/react-native';
import { Animated, StyleSheet } from 'react-native';

import { getDb } from '@/lib/database';
import { measureHeaderGap } from '@/lib/headerGap';
import { ThemeProvider } from '@/lib/ThemeContext';
import UsageToast from '../UsageToast';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);

const flush = makeFlush(6);

const wrap = (ui: React.ReactElement) => <ThemeProvider>{ui}</ThemeProvider>;

const root = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

afterEach(() => {
  jest.useRealTimers();
});

describe('UsageToast position', () => {
  it('opens a slot as high as its content in the flow, and closes it again', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    const { __fireMilestone } = jest.requireMock('@/lib/usageTimer');
    await getDb().claimDailyGreeting();
    await getDb().setGrammarPalette('brand');
    const screen = render(wrap(<UsageToast />));
    await flush();
    expect(screen.queryByTestId('usage-toast-slot')).toBeNull();
    act(() => __fireMilestone());
    const slotStyle = () => StyleSheet.flatten(screen.getByTestId('usage-toast-slot', { includeHiddenElements: true }).props.style);
    expect(slotStyle().height).toBe(0);
    const boxStyle = () => StyleSheet.flatten(screen.getByTestId('usage-toast-content', { includeHiddenElements: true }).props.style);
    expect(boxStyle().opacity).toBe(0);
    // measured without the closed slot's height: in the flow Android gave the text a height of 0, an empty strip on the phone
    expect(boxStyle()).toMatchObject({ position: 'absolute', top: 0 });
    expect(boxStyle().bottom).toBeUndefined();
    const slides = jest.spyOn(Animated, 'timing');
    fireEvent(screen.getByTestId('usage-toast', { includeHiddenElements: true }), 'layout', { nativeEvent: { layout: { width: 160, height: 42 } } });
    // the whole slot at once: a height that changes in every frame lays out the whole screen each time (stuttered on a phone's long lessons)
    expect(slotStyle().height).toBe(50);
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(slotStyle().height).toBe(50); // the box and 4 px above and below
    expect(slotStyle().position).toBeUndefined();
    expect(slides.mock.calls.map(([, c]) => [c.toValue, c.useNativeDriver])).toEqual([[1, true]]); // the box slides in on the native side
    slides.mockRestore();
    act(() => {
      jest.advanceTimersByTime(4000);
    });
    expect(screen.queryByTestId('usage-toast-slot')).toBeNull();
    screen.unmount();
  });

  describe('on a phone', () => {
    const measure = measureHeaderGap as jest.Mock;
    const GAP = { x: 80, y: 30, width: 200, height: 64 };
    const hidden = { includeHiddenElements: true };
    const start = async (route: string) => {
      jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
      mockWindow.width = 390;
      measure.mockClear();
      measure.mockImplementation((_origin, done) => done(GAP));
      await getDb().claimDailyGreeting();
      await getDb().setGrammarPalette('brand');
      const screen = render(wrap(<UsageToast route={route} />));
      await flush();
      act(() => jest.requireMock('@/lib/usageTimer').__fireMilestone());
      return screen;
    };
    const layout = (screen: ReturnType<typeof render>, width: number) =>
      fireEvent(screen.getByTestId('usage-toast', hidden), 'layout', { nativeEvent: { layout: { width, height: 30 } } });
    afterEach(() => {
      mockWindow.width = 1280;
      measure.mockImplementation((_origin, done) => done(null));
    });

    it('stands in the middle of the gap, and goes when the learner leaves that header', async () => {
      const screen = await start('(tabs)');
      layout(screen, 160);
      const style = StyleSheet.flatten(screen.getByTestId('usage-toast-header', hidden).props.style);
      expect(style.top).toBe(43); // 30 + (64 - 30) / 2, less the 4 px above the box
      expect(style.transform).toEqual([{ translateX: -15 }]); // 80 + 200 / 2, from the window's middle (195)
      expect(style.height).toBe(38);
      expect(style.zIndex).toBe(1);
      expect(style.elevation).toBeUndefined(); // its shadow would show as a grey bar on Android
      screen.rerender(wrap(<UsageToast route="(tabs)/sentences" />));
      expect(screen.queryByTestId('usage-toast', hidden)).toBeNull();
      screen.unmount();
    });

    // A changed zIndex re-sorts the native siblings: Android detaches the navigator for a moment and an open keyboard closes.
    it.each([
      ['the header', '(tabs)', 160, 'usage-toast-header'],
      ['the slot', '(tabs)', 195, 'usage-toast-slot'],
    ])('keeps its zIndex from the first frame to %s, so the keyboard stays open', async (_place, route, width, placed) => {
      const screen = await start(route);
      const zIndex = (id: string) => StyleSheet.flatten(screen.getByTestId(id, hidden).props.style).zIndex;
      const first = zIndex('usage-toast-slot');
      layout(screen, width);
      expect(first).toBe(1);
      expect(zIndex(placed)).toBe(first);
      screen.unmount();
    });

    it('takes the slot when it does not fit in the gap', async () => {
      const screen = await start('(tabs)/sentences');
      layout(screen, 190);
      expect(StyleSheet.flatten(screen.getByTestId('usage-toast-slot', hidden).props.style).height).toBe(38);
      screen.unmount();
    });

    it('never moves a lesson: a message that comes there waits for the next tab', async () => {
      const screen = await start('grammar/deck/[topic]');
      expect(screen.queryByTestId('usage-toast', hidden)).toBeNull();
      act(() => {
        jest.advanceTimersByTime(60000);
      });
      screen.rerender(wrap(<UsageToast route="(tabs)/course" />));
      expect(screen.getByTestId('usage-toast', hidden)).toBeTruthy();
      act(() => {
        jest.advanceTimersByTime(5000);
      });
      expect(screen.queryByTestId('usage-toast', hidden)).toBeNull();
      screen.unmount();
    });
  });

  it('the root layout draws it between the status bar strip and the navigator', () => {
    expect(read('app/_layout.tsx')).toMatch(/<StatusBarStrip \/>\s*<UsageToast[^>]*\/>[\s\S]*<Stack\b/);
  });

  it('the source has no bottom key and no low prop', () => {
    const toast = read('components/UsageToast.tsx');
    expect(toast).not.toMatch(/\bbottom\s*:/);
    expect(toast).not.toMatch(/\blow\b/);
    expect(read('app/_layout.tsx')).not.toMatch(/<UsageToast[^>]*\blow=/);
  });
});
