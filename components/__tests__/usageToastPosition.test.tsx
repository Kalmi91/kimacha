// No usage message moves the screen or covers its content (Kálmán, 2026-12-28): it stands in the tab's header, in the place
// of the title, up to the feedback button. A lesson or an exercise shows none, the message waits.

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

jest.mock('@/lib/headerGap', () => ({ addHeaderGap: () => () => {}, measureHeaderRow: jest.fn() }));

import * as fs from 'fs';
import * as path from 'path';
import { act, render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { getDb } from '@/lib/database';
import { measureHeaderRow } from '@/lib/headerGap';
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
  const measure = measureHeaderRow as jest.Mock;
  const hidden = { includeHiddenElements: true };
  const start = async (route: string) => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    await getDb().claimDailyGreeting();
    await getDb().setGrammarPalette('brand');
    const screen = render(wrap(<UsageToast route={route} />));
    await flush();
    act(() => jest.requireMock('@/lib/usageTimer').__fireMilestone());
    return screen;
  };
  const wait = (ms: number) =>
    act(() => {
      jest.advanceTimersByTime(ms);
    });
  beforeEach(() => {
    measure.mockReset();
    measure.mockImplementation((_origin, done) => done({ end: 344, y: 8, height: 48 }));
  });

  it('stands in the header, out of the flow, with a size of its own, and goes', async () => {
    const screen = await start('(tabs)/course');
    wait(500);
    const style = StyleSheet.flatten(screen.getByTestId('usage-toast-header', hidden).props.style);
    // 8 px from the window's edge and from the button; the height is given, not measured: measured in a closed slot the text had none on Android
    expect(style).toMatchObject({ position: 'absolute', left: 8, top: 8, width: 328, height: 48, zIndex: 1 });
    expect(style.elevation).toBeUndefined(); // its shadow would show as a grey bar on Android
    expect(screen.getByText(/30/, hidden)).toBeTruthy();
    wait(5000);
    expect(screen.queryByTestId('usage-toast', hidden)).toBeNull();
    screen.unmount();
  });

  it('on a wide window it is next to the button, not over the side bar', async () => {
    measure.mockImplementation((_origin, done) => done({ end: 1302, y: 8, height: 48 }));
    const screen = await start('(tabs)/course');
    wait(500);
    expect(StyleSheet.flatten(screen.getByTestId('usage-toast-header', hidden).props.style)).toMatchObject({ left: 834, width: 460 });
    screen.unmount();
  });

  it.each([
    ['a lesson', 'grammar/deck/[topic]', null],
    ['a tab screen with no header', '(tabs)/practice', null],
  ])('%s shows none: it waits for the next header', async (_name, route, row) => {
    measure.mockImplementation((_origin, done) => done(row));
    const screen = await start(route);
    wait(60000);
    expect(screen.queryByTestId('usage-toast', hidden)).toBeNull();
    measure.mockImplementation((_origin, done) => done({ end: 344, y: 8, height: 48 }));
    screen.rerender(wrap(<UsageToast route="(tabs)/course" />));
    wait(500);
    expect(screen.getByTestId('usage-toast', hidden)).toBeTruthy();
    wait(5000);
    expect(screen.queryByTestId('usage-toast', hidden)).toBeNull();
    screen.unmount();
  });

  it('nothing it draws takes room in the layout', () => {
    const toast = read('components/UsageToast.tsx');
    expect(toast).not.toMatch(/onLayout/);
    expect(toast.match(/position: 'absolute'/g)).toHaveLength(2);
    expect(read('app/_layout.tsx')).toMatch(/<StatusBarStrip \/>\s*<UsageToast[^>]*\/>[\s\S]*<Stack\b/);
  });
});
