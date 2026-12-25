// UsageToast has one position, the top one, on every screen (FB757): no `bottom`, no `low` variant. It stands in the
// layout flow above the navigator and opens a slot of its own height, so it never covers a title or a button.

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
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

import * as fs from 'fs';
import * as path from 'path';
import { act, fireEvent, render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { getDb } from '@/lib/database';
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
    const { __fireMinute } = jest.requireMock('@/lib/usageTimer');
    await getDb().claimDailyGreeting();
    await getDb().setGrammarPalette('brand');
    const screen = render(wrap(<UsageToast />));
    await flush();
    expect(screen.queryByTestId('usage-toast-slot')).toBeNull();
    act(() => __fireMinute());
    const slotStyle = () => StyleSheet.flatten(screen.getByTestId('usage-toast-slot', { includeHiddenElements: true }).props.style);
    expect(slotStyle().height).toBe(0);
    fireEvent(screen.getByTestId('usage-toast', { includeHiddenElements: true }), 'layout', { nativeEvent: { layout: { height: 42 } } });
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(slotStyle().height).toBe(42);
    expect(slotStyle().position).toBeUndefined();
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(screen.queryByTestId('usage-toast-slot')).toBeNull();
    screen.unmount();
  });

  it('the root layout draws it between the status bar strip and the navigator', () => {
    expect(read('app/_layout.tsx')).toMatch(/<StatusBarStrip \/>\s*<UsageToast[^>]*\/>[\s\S]*<Stack\b/);
    expect(read('components/UsageToast.tsx')).not.toMatch(/position: 'absolute'/);
  });

  it('the source has no bottom key and no low prop', () => {
    const toast = read('components/UsageToast.tsx');
    expect(toast).not.toMatch(/\bbottom\s*:/);
    expect(toast).not.toMatch(/\blow\b/);
    expect(read('app/_layout.tsx')).not.toMatch(/<UsageToast[^>]*\blow=/);
  });
});
