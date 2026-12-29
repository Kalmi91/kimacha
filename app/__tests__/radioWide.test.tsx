// A laptop browser in Kitchen radio: column, green side bar, the shelf beside the card, four looks side by side.
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }) }));
jest.mock('expo-symbols', () => {
  const { View } = require('react-native');
  return { SymbolView: () => <View /> };
});
jest.mock('expo-symbols/androidWeights/light', () => ({ __esModule: true, default: { name: 'light', font: 0 } }));

type Opts = Record<string, unknown>;
type LayoutFn = (p: { children: React.ReactNode; navigation: unknown }) => React.ReactElement;
const captured: { screenOptions?: Opts; screenLayout?: LayoutFn; screens: { name: string; options: Opts }[] } = { screens: [] };
jest.mock('expo-router', () => {
  const React = require('react');
  const Tabs = (props: { screenOptions: Opts; screenLayout: LayoutFn; children: React.ReactNode }) => {
    captured.screenOptions = props.screenOptions;
    captured.screenLayout = props.screenLayout;
    captured.screens = React.Children.toArray(props.children).map((c: React.ReactElement<{ name: string; options: Opts }>) => ({ name: c.props.name, options: c.props.options }));
    return null;
  };
  Tabs.Screen = function Screen() {
    return null;
  };
  return { ...require('@/test-utils/mocks').focusEffectRouterMock(), Tabs };
});

let mockWindow = { width: 1440, height: 900, scale: 1, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));

import { render } from '@testing-library/react-native';
import { Platform, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import TabLayout from '@/app/(tabs)/_layout';
import { OnboardingThemeStep } from '@/components/OnboardingSteps';
import BeginnerCard from '@/components/learn/BeginnerCard';
import { ColumnFrame, WideColumn } from '@/components/WideColumn';
import Colors from '@/constants/Colors';
import { getDb } from '@/lib/database';
import en from '@/lib/i18n/en';
import { ThemeProvider } from '@/lib/ThemeContext';
import { useContentWidth, useWideDialog, useWideLayout } from '@/lib/useWideLayout';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);
const flush = makeFlush(6);
const style = (n: { props: { style?: unknown } }) => (StyleSheet.flatten(n.props.style as ViewStyle) ?? {}) as ViewStyle & Record<string, unknown>;
const size = (width: number, height = 900) => {
  mockWindow = { width, height, scale: 1, fontScale: 1 };
};

(window as unknown as { location: unknown }).location = { search: '', hostname: 'localhost', pathname: '/' };
let os: { restore(): void };
beforeEach(() => {
  os = jest.replaceProperty(Platform, 'OS', 'web');
  size(1440);
});
afterEach(() => os.restore());

function Probe() {
  const wide = useWideLayout();
  const width = useContentWidth();
  const dialog = useWideDialog();
  return (
    <View testID="probe" style={dialog.box}>
      <Text testID="wide">{wide ? 'wide' : 'phone'}</Text>
      <Text testID="content">{width}</Text>
    </View>
  );
}

async function open(node: React.ReactElement) {
  await getDb().setSkin('radio');
  const view = render(<ThemeProvider>{node}</ThemeProvider>);
  await flush();
  return view;
}

describe('Kitchen radio on a laptop', () => {
  it('is wide, and a screen gets the centered column', async () => {
    const view = await open(<ColumnFrame route="grammar"><Probe /></ColumnFrame>);
    expect(view.getByTestId('wide')).toHaveTextContent('wide');
    expect(style(view.getByTestId('wide-column'))).toMatchObject({ maxWidth: 720, alignSelf: 'center' });
  });

  it('green side bar with white labels, the active item ink on yellow', async () => {
    await open(<TabLayout />);
    expect(captured.screenOptions!.tabBarPosition).toBe('left');
    expect(captured.screenOptions!.tabBarStyle).toMatchObject({ width: 220, backgroundColor: '#1F5A4A' });
    const Background = captured.screenOptions!.tabBarBackground as () => React.ReactElement;
    expect(style((await open(<Background />)).getByText('Kimacha')).color).toBe('#FFFFFF');
    const Btn = captured.screens.find((s) => s.name === 'course')!.options.tabBarButton as (p: Record<string, unknown>) => React.ReactElement;
    const off = await open(<Btn testID="item" />);
    expect(style(off.getByText(en.tabs.grammar)).color).toBe('#FFFFFF');
    off.unmount();
    const on = await open(<Btn testID="item" aria-selected />);
    expect(style(on.getByText(en.tabs.grammar)).color).toBe('#17332C');
    expect(JSON.stringify(on.toJSON())).toContain('#F2C14E');
  });

  // h20011 (madre) has its own drawing; a card id without one shows the look's shelf
  it.each([
    [1440, 900, 'h20011', 'word-art', 'look-art'],
    [1280, 720, 'h20011', 'word-art', 'look-art'],
    [1440, 900, 'no-drawing', 'look-art', 'word-art'],
    [1280, 720, 'no-drawing', 'look-art', 'word-art'],
  ])('%i x %i, %s: the %s stands beside the card, the buttons under them', async (w, h, itemId, shown, absent) => {
    size(w, h);
    const sides = { word: 'madre', translation: 'mother', example: { text: 'Es la madre.', translation: 'This is the mother.' } };
    const view = await open(<BeginnerCard sides={sides} itemId={itemId} target="es" colors={Colors.light} onLearned={() => {}} onNotYet={() => {}} onDockHeight={() => {}} dockH={0} />);
    expect(style(view.getByTestId('radio-word')).flexDirection).toBe('row-reverse');
    expect(view.getByTestId(shown)).toBeTruthy();
    expect(view.queryByTestId(absent)).toBeNull();
    expect(style(view.getByTestId('learn-dock')).position).toBe('relative');
  });

  it('the five looks stand side by side at the first start', async () => {
    const view = await open(<OnboardingThemeStep titleStyle={{}} onNext={() => {}} />);
    expect(style(view.getByTestId('onboarding-looks-row')).flexDirection).toBe('row');
    expect(view.getByTestId('onboarding-theme-radio')).toBeTruthy();
  });
});
