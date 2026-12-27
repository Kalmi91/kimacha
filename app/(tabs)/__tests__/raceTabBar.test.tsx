// The tab bar of Race day: black ground, the active icon ink on an orange parallelogram, clear of the phone's own buttons.
let mockBottom = 0;
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: mockBottom }),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-symbols', () => {
  const { View } = require('react-native');
  return {
    SymbolView: ({ name, tintColor }: { name: string | { android: string }; tintColor?: string }) => (
      <View testID={`sym-${typeof name === 'string' ? name : name.android}`} accessibilityHint={tintColor} />
    ),
  };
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

import { render, waitFor } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import TabLayout from '@/app/(tabs)/_layout';
import type { SkinId } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);
const flush = makeFlush(6);
const style = (n: { props: { style?: unknown } }) => (StyleSheet.flatten(n.props.style as ViewStyle) ?? {}) as ViewStyle;

async function bar(skin: SkinId, background: string) {
  await getDb().setSkin(skin);
  captured.screens = [];
  const layout = render(<ThemeProvider><TabLayout /></ThemeProvider>);
  await flush();
  await waitFor(() => expect((captured.screenOptions!.tabBarStyle as ViewStyle).backgroundColor).toBe(background));
  const Btn = captured.screens[0].options.tabBarButton as (p: Record<string, unknown>) => React.ReactElement;
  return { layout, press: (focused: boolean) => render(<Btn aria-selected={focused} />), tabBar: captured.screenOptions!.tabBarStyle as ViewStyle };
}

describe('tab bar in Race day', () => {
  it('black bar, the active icon is ink on the slanted orange, the others are steel', async () => {
    const { press } = await bar('verseny', '#0E1116');
    const on = press(true);
    expect(on.getByTestId('sym-school').props.accessibilityHint).toBe('#0E1116');
    expect(JSON.stringify(on.toJSON())).toContain('#FF5A1F');
    on.unmount();
    expect(press(false).getByTestId('sym-school').props.accessibilityHint).toBe('#C9CED6');
  });

  it.each([0, 24, 48])('a system bar of %i px comes under the 74 px of the tab bar', async (bottom) => {
    mockBottom = bottom;
    const { tabBar } = await bar('verseny', '#0E1116');
    expect(tabBar.height).toBe(74 + bottom);
  });
});
