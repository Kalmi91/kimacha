// A laptop window: the settings pages of the root stack keep the side menu (they cover the tab navigator's own), the
// practice chips fill whole rows, and a game's Check button stands under its content instead of at the window's bottom.
jest.mock('@/lib/buildFlavor', () => ({ IS_PLAY_BUILD: false, FEEDBACK_URL: 'https://example.test/feedback' }));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }) }));
let mockSession = true;
jest.mock('@/lib/cloud/useHasSession', () => ({ useHasSession: () => mockSession }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-symbols/androidWeights/light', () => ({ __esModule: true, default: { name: 'light', font: 0 } }));

type Tab = { name: string; title: string; hidden: boolean };
const captured: { tabs: Tab[] } = { tabs: [] };
const mockDismissTo = jest.fn();
jest.mock('expo-router', () => {
  const React = require('react');
  const Tabs = ({ children }: { children: React.ReactNode }) => {
    captured.tabs = React.Children.toArray(children).map((c: React.ReactElement<{ name: string; options: { title: string; href?: null } }>) => ({
      name: c.props.name,
      title: c.props.options.title,
      hidden: c.props.options.href === null,
    }));
    return null;
  };
  Tabs.Screen = function Screen() {
    return null;
  };
  return { ...require('@/test-utils/mocks').focusEffectRouterMock(), Tabs, useRouter: () => ({ dismissTo: mockDismissTo }) };
});

let mockWindow = { width: 1366, height: 768, scale: 1, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));

import { fireEvent, render } from '@testing-library/react-native';
import { Platform, StyleSheet, Text, type ViewStyle } from 'react-native';

import TabLayout from '@/app/(tabs)/_layout';
import GameFrame from '@/components/practice/GameFrame';
import ModeChips from '@/components/practice/ModeChips';
import { ColumnFrame } from '@/components/WideColumn';
import type { SkinId } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);
const flush = makeFlush(8);
const LOOKS: SkinId[] = ['night', 'vonal', 'edes', 'radio', 'verseny', 'nepi'];
const style = (n: { props: { style?: unknown } }) => (StyleSheet.flatten(n.props.style as ViewStyle) ?? {}) as ViewStyle;

(window as unknown as { location: unknown }).location = { search: '', hostname: 'localhost', pathname: '/' };
let os: { restore(): void };
beforeEach(() => {
  os = jest.replaceProperty(Platform, 'OS', 'web');
  mockWindow = { width: 1366, height: 768, scale: 1, fontScale: 1 };
  mockSession = true;
  mockDismissTo.mockClear();
});
afterEach(() => os.restore());

async function open(skin: SkinId, node: React.ReactElement) {
  await getDb().setSkin(skin);
  const view = render(<ThemeProvider>{node}</ThemeProvider>);
  await flush();
  return view;
}
const page = (route: string) => <ColumnFrame route={route}><Text>page</Text></ColumnFrame>;

describe('the side menu beside a settings page', () => {
  it.each(LOOKS)('%s: Themes has it, Settings is the active item, a press goes to the tab', async (skin) => {
    const view = await open(skin, page('themes'));
    expect(view.getByText('page')).toBeTruthy();
    expect(view.getByTestId('side-menu-settings').props.accessibilityState.selected).toBe(true);
    expect(view.getByTestId('side-menu-pcic').props.accessibilityState.selected).toBe(false);
    fireEvent.press(view.getByTestId('side-menu-practice'));
    expect(mockDismissTo).toHaveBeenCalledWith('/practice');
  });

  it.each([true, false])('it lists the same tabs in the same order as the tab bar (signed in: %s)', async (session) => {
    mockSession = session;
    const tabs = await open('night', <TabLayout />);
    const expected = captured.tabs.filter((tab) => !tab.hidden).map((tab) => tab.title);
    tabs.unmount();
    const view = await open('night', page('themes'));
    expect(view.getAllByRole('tab').map((n) => n.props.accessibilityLabel)).toEqual(expected);
  });

  it('an older theme has it, and Listening belongs to Speaking and Listening', async () => {
    const view = await open('brutal', page('listening'));
    expect(view.getByTestId('side-menu-speak').props.accessibilityState.selected).toBe(true);
    expect(view.getByTestId('side-menu-settings').props.accessibilityState.selected).toBe(false);
  });

  it('is not there on a phone or beside a lesson', async () => {
    const lesson = await open('night', page('grammar'));
    expect(lesson.queryByTestId('side-menu')).toBeNull();
    lesson.unmount();
    mockWindow = { ...mockWindow, width: 390 };
    expect((await open('night', page('themes'))).queryByTestId('side-menu')).toBeNull();
  });
});

it('the practice chips grow to fill their row on a laptop, a phone keeps their own width', async () => {
  const chips = <ModeChips chips={[{ id: 'reading', title: 'Reading' }]} activeId="reading" onSelect={() => {}} />;
  const wide = await open('night', chips);
  expect(style(wide.getByTestId('practice-mode-reading'))).toMatchObject({ flexGrow: 1, flexBasis: '22%' });
  wide.unmount();
  mockWindow = { ...mockWindow, width: 390 };
  expect(style((await open('night', chips)).getByTestId('practice-mode-reading')).flexGrow).toBeUndefined();
});

it('the footer of a game stands under the content on a laptop, docked at the bottom on a phone', async () => {
  const game = <GameFrame testID="frame" target="es" currentCard="test" hideLevelCounter footer={<Text testID="foot">Check</Text>}><Text>content</Text></GameFrame>;
  const positions = (view: Awaited<ReturnType<typeof open>>) => {
    let n = view.getByTestId('foot').parent;
    while (n && !style(n).position) n = n.parent;
    return n && style(n).position;
  };
  const wide = await open('night', game);
  expect(positions(wide)).toBe('relative');
  wide.unmount();
  mockWindow = { ...mockWindow, width: 390 };
  expect(positions(await open('night', game))).toBe('absolute');
});
