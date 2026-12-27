// The Community tab (web only) in the four looks: line icon, active state, red dot, on a phone and in the laptop side bar.
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-symbols', () => {
  const { View } = require('react-native');
  return { SymbolView: ({ name }: { name: string | { web: string } }) => <View testID={`sym-${typeof name === 'string' ? name : name.web}`} /> };
});
jest.mock('expo-symbols/androidWeights/light', () => ({ __esModule: true, default: { name: 'light', font: 0 } }));

type Opts = Record<string, unknown>;
const captured: { screenOptions?: Opts; screens: { name: string; options: Opts }[] } = { screens: [] };
jest.mock('expo-router', () => {
  const React = require('react');
  const Tabs = (props: { screenOptions: Opts; children: React.ReactNode }) => {
    captured.screenOptions = props.screenOptions;
    captured.screens = React.Children.toArray(props.children).map((c: React.ReactElement<{ name: string; options: Opts }>) => ({ name: c.props.name, options: c.props.options }));
    return null;
  };
  Tabs.Screen = function Screen() {
    return null;
  };
  return { Tabs, router: { replace: jest.fn(), push: jest.fn() } };
});

let mockWindow = { width: 1440, height: 900, scale: 1, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));

import { render, waitFor } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';

import TabLayout from '@/app/(tabs)/_layout';
import type { SkinId } from '@/constants/Skins';
import { resetNewsForTests } from '@/lib/cloud/news';
import { getDb } from '@/lib/database';
import en from '@/lib/i18n/en';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);
const flush = makeFlush(8);
const realFetch = global.fetch;

(window as unknown as { location: unknown }).location = { search: '', hostname: 'localhost', pathname: '/' };
let os: { restore(): void };
beforeEach(() => {
  os = jest.replaceProperty(Platform, 'OS', 'web');
  resetNewsForTests();
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ items: [{ id: 1, createdAt: 1, texts: { en: { title: 'T', body: 'B' } } }] }) })) as unknown as typeof fetch;
});
afterEach(() => {
  os.restore();
  global.fetch = realFetch;
});

async function community(skin: SkinId, width: number) {
  mockWindow = { width, height: 900, scale: 1, fontScale: 1 };
  await getDb().setSkin(skin);
  captured.screens = [];
  render(<ThemeProvider><TabLayout /></ThemeProvider>);
  await flush();
  await waitFor(() => expect(captured.screenOptions!.tabBarPosition).toBe(width >= 900 ? 'left' : 'bottom'));
  const Btn = captured.screens.find((s) => s.name === 'community')!.options.tabBarButton as (p: Record<string, unknown>) => React.ReactElement;
  return (focused: boolean) => render(<Btn aria-selected={focused} />);
}

describe.each<SkinId>(['night', 'vonal', 'edes', 'radio', 'verseny', 'nepi'])('Community tab in %s', (skin) => {
  it('laptop side bar: line icon, label, red dot, active mark', async () => {
    const press = await community(skin, 1440);
    const on = press(true);
    expect(on.getByText(en.tabs.community)).toBeTruthy();
    expect(on.getByTestId('sym-group')).toBeTruthy();
    expect(on.getByTestId('tab-dot-community')).toBeTruthy();
    expect(on.getByTestId('tab-icon-active')).toBeTruthy();
    on.unmount();
    const off = press(false);
    expect(off.getByText(en.tabs.community)).toBeTruthy();
    expect(off.getByTestId('tab-dot-community')).toBeTruthy();
    expect(off.queryByTestId('tab-icon-active')).toBeNull();
  });

  it('phone bottom bar: line icon, red dot, no label, active mark', async () => {
    const press = await community(skin, 390);
    const on = press(true);
    expect(on.queryByText(en.tabs.community)).toBeNull();
    expect(on.getByTestId('sym-group')).toBeTruthy();
    expect(on.getByTestId('tab-dot-community')).toBeTruthy();
    expect(on.getByTestId('tab-icon-active')).toBeTruthy();
    on.unmount();
    expect(press(false).queryByTestId('tab-icon-active')).toBeNull();
  });

  it('the red dot sits on the corner of the icon, not above it (Sweet and Kitchen radio have a taller slot)', async () => {
    const press = await community(skin, 390);
    const top = StyleSheet.flatten(press(false).getByTestId('tab-dot-community').props.style).top;
    expect(top).toBe(skin === 'edes' || skin === 'radio' || skin === 'verseny' || skin === 'nepi' ? 7 : 0);
  });
});
