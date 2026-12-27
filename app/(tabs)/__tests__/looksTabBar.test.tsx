// The tab bar in the three looks, and the Android bug where the active icon was missing after a cold start:
// the icon must not be a child of a clipping view, and its view must be a fresh native view per look.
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

describe('tab bar in the three looks', () => {
  it('One line: no capsule, the active icon in red', async () => {
    const { press, tabBar } = await bar('vonal', '#FFFFFF');
    expect(tabBar.borderTopLeftRadius).toBeFalsy();
    const on = press(true);
    const icon = on.getByTestId('sym-school');
    expect(on.queryByTestId('tab-icon-gradient')).toBeNull();
    expect(style(on.getByTestId('tab-icon-active')).backgroundColor).toBeUndefined();
    expect(icon.props.accessibilityHint).toBe('#D73D28');
    on.unmount();
    expect(press(false).getByTestId('sym-school').props.accessibilityHint).toBe('#5B6069');
  });

  it('Sweet: white bar with a rounded top, the active icon white in a filled circle', async () => {
    const { press, tabBar } = await bar('edes', '#FFFFFF');
    expect(tabBar.borderTopLeftRadius).toBe(30);
    // the first tab's circle does not touch the screen edge, under the bar's rounded corner
    expect(tabBar.paddingHorizontal).toBe(10);
    const on = press(true);
    expect(style(on.getByTestId('tab-icon-active'))).toMatchObject({ backgroundColor: '#B5135B', width: 44, height: 44, borderRadius: 22 });
    expect(on.getByTestId('sym-school').props.accessibilityHint).toBe('#FFFFFF');
  });

  it.each([
    ['night', '#172033'],
    ['vonal', '#FFFFFF'],
    ['edes', '#FFFFFF'],
  ] as const)('%s: the active icon is not inside a clipping view (Android cold start)', async (skin, background) => {
    const { press } = await bar(skin, background);
    const on = press(true);
    let node = on.getByTestId('sym-school').parent;
    while (node) {
      expect(style(node).overflow).not.toBe('hidden');
      node = node.parent;
    }
    expect(on.getByTestId('tab-icon-active').props.collapsable).toBe(false);
  });
});
