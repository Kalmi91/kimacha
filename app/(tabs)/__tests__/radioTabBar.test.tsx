// The tab bar of Kitchen radio: green ground, white icons, the active one ink on a yellow rounded square.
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

describe('tab bar in Kitchen radio', () => {
  it('green bar, white icons, the active one ink on a yellow rounded square', async () => {
    const { press, tabBar } = await bar('radio', '#1F5A4A');
    expect(tabBar.backgroundColor).toBe('#1F5A4A');
    const on = press(true);
    expect(style(on.getByTestId('tab-icon-active'))).toMatchObject({ backgroundColor: '#F2C14E', width: 48, height: 48, borderRadius: 10 });
    expect(on.getByTestId('sym-school').props.accessibilityHint).toBe('#17332C');
    expect(on.queryByTestId('tab-icon-gradient')).toBeNull();
    let node = on.getByTestId('sym-school').parent;
    while (node) {
      expect(style(node).overflow).not.toBe('hidden');
      node = node.parent;
    }
    on.unmount();
    expect(press(false).getByTestId('sym-school').props.accessibilityHint).toBe('#FFFFFF');
  });

  it('at night: a darker green bar, cream icons, the active one still dark on yellow', async () => {
    await getDb().setThemeMode('dark');
    const { press, tabBar } = await bar('radio', '#1A4A3D');
    expect(tabBar.backgroundColor).toBe('#1A4A3D');
    const on = press(true);
    expect(on.getByTestId('sym-school').props.accessibilityHint).toBe('#17332C');
    on.unmount();
    expect(press(false).getByTestId('sym-school').props.accessibilityHint).toBe('#F3EBD6');
  });
});
