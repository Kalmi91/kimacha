// Slice 5 of the looks: the tab bar draws the active icon in its colour, and the header's feedback button keeps off the edge.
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

import { render, within } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import TabLayout from '@/app/(tabs)/_layout';
import type { SkinId } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);
const flush = makeFlush(6);

async function layout(skin: SkinId) {
  await getDb().setSkin(skin);
  render(<ThemeProvider><TabLayout /></ThemeProvider>);
  await flush();
  return captured;
}

describe('R8: the active tab draws its icon', () => {
  it.each([
    ['night', '#1F0A16'],
    ['vonal', '#D73D28'],
    ['edes', '#FFFFFF'],
    ['radio', '#17332C'],
  ] as const)('%s: the glyph is there, in the active colour', async (skin, color) => {
    const { screens } = await layout(skin);
    const Btn = screens[0].options.tabBarButton as (p: Record<string, unknown>) => React.ReactElement;
    const on = render(<Btn aria-selected />);
    const icon = within(on.getByTestId('tab-icon-active')).getByTestId('sym-school');
    expect(icon.props.accessibilityHint).toBe(color);
  });
});

describe('R13: the feedback button of the other tabs', () => {
  it.each(['night', 'vonal', 'edes', 'radio', 'verseny', 'nepi'] as const)('%s: keeps the margin of the Learn tab on a phone', async (skin) => {
    const { screenOptions } = await layout(skin);
    expect(StyleSheet.flatten(screenOptions!.headerRightContainerStyle as ViewStyle)).toMatchObject({ paddingRight: 20 });
  });

  it('an old look is as before', async () => {
    const { screenOptions } = await layout('brutal');
    expect(screenOptions!.headerRightContainerStyle).toBeUndefined();
  });
});
