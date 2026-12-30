// A laptop browser (web, 900 px and wider) in every skin: side bar, centered column that grows with the window, the
// new-word card beside its picture, the start screens beside the look's picture. Phones and narrow windows do not change.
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

import { act, fireEvent, render } from '@testing-library/react-native';
import { useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View, type ViewStyle } from 'react-native';

import TabLayout from '@/app/(tabs)/_layout';
import { OnboardingThemeStep } from '@/components/OnboardingSteps';
import ModeChips from '@/components/practice/ModeChips';
import BeginnerCard from '@/components/learn/BeginnerCard';
import LookHeader from '@/components/learn/LookHeader';
import HowtoIntro from '@/components/cloud/HowtoIntro';
import StartStage from '@/components/StartStage';
import { ColumnFrame, WideColumn } from '@/components/WideColumn';
import Colors from '@/constants/Colors';
import type { SkinId } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import en from '@/lib/i18n/en';
import { ThemeProvider } from '@/lib/ThemeContext';
import { COLUMN, PAGE, useContentWidth, useWideDialog, useWideLayout, wideZoom } from '@/lib/useWideLayout';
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

async function open(skin: SkinId, node: React.ReactElement) {
  await getDb().setSkin(skin);
  const view = render(<ThemeProvider>{node}</ThemeProvider>);
  await flush();
  return view;
}

describe('when the window is wide', () => {
  it.each([
    [1440, 900],
    [1280, 720],
    [1920, 1080],
    [900, 700],
  ])('web %i x %i in a new look', async (w, h) => {
    size(w, h);
    const view = await open('night', <Probe />);
    expect(view.getByTestId('wide')).toHaveTextContent('wide');
  });

  it('899 px is a phone', async () => {
    size(899);
    const view = await open('vonal', <Probe />);
    expect(view.getByTestId('wide')).toHaveTextContent('phone');
    expect(view.getByTestId('content')).toHaveTextContent('899');
  });

  it('native is never wide', async () => {
    os.restore();
    os = jest.replaceProperty(Platform, 'OS', 'android');
    const view = await open('edes', <Probe />);
    expect(view.getByTestId('wide')).toHaveTextContent('phone');
  });

  it.each(['csillampony', 'brutal', 'classic'] as const)('the older skin %s is wide too', async (skin) => {
    const view = await open(skin, <Probe />);
    expect(view.getByTestId('wide')).toHaveTextContent('wide');
  });

  it('a dialog is at most 560 px wide', async () => {
    const view = await open('edes', <Probe />);
    expect(style(view.getByTestId('probe')).maxWidth).toBe(560);
  });

  it('an old look has the same dialog, with its own corner and an edge all around', async () => {
    const view = await open('brutal', <Probe />);
    expect(style(view.getByTestId('probe'))).toMatchObject({ maxWidth: 560, alignSelf: 'center', borderTopLeftRadius: 0, borderBottomLeftRadius: 0, borderWidth: 2.5, borderTopWidth: 2.5 });
  });

  it('a phone keeps the bottom sheet in every look', async () => {
    size(899);
    const view = await open('brutal', <Probe />);
    expect(view.getByTestId('probe').props.style).toBeFalsy();
  });
});

describe('the centered column', () => {
  it.each(['night', 'vonal', 'edes'] as const)('%s: a stack screen and a tab screen get one, the background fills the window', async (skin) => {
    const view = await open(skin, <ColumnFrame route="grammar"><Probe /></ColumnFrame>);
    expect(style(view.getByTestId('wide-column'))).toMatchObject({ maxWidth: 720, alignSelf: 'center', width: '100%' });
    expect(style(view.getByTestId('wide-frame')).backgroundColor).toBeTruthy();
    expect(view.getByTestId('content')).toHaveTextContent('720');
  });

  it('the tab navigator itself gets none: the side bar is at the edge', async () => {
    const view = await open('night', <ColumnFrame route="(tabs)"><Probe /></ColumnFrame>);
    expect(view.queryByTestId('wide-column')).toBeNull();
  });

  it('a phone width has no column', async () => {
    size(390, 844);
    const view = await open('night', <WideColumn><Probe /></WideColumn>);
    expect(style(view.getByTestId('wide-column')).maxWidth).toBeUndefined();
  });

  it('a resize over the limit and back keeps the typed text', async () => {
    function Typing() {
      const [text, setText] = useState('');
      return <TextInput testID="answer" value={text} onChangeText={setText} />;
    }
    const tree = () => (
      <ThemeProvider>
        <WideColumn><Typing /></WideColumn>
      </ThemeProvider>
    );
    await getDb().setSkin('vonal');
    const view = render(tree());
    await flush();
    fireEvent.changeText(view.getByTestId('answer'), 'madre');
    size(600);
    view.rerender(tree());
    expect(style(view.getByTestId('wide-column')).maxWidth).toBeUndefined();
    expect(view.getByTestId('answer').props.value).toBe('madre');
    size(1280, 720);
    view.rerender(tree());
    expect(style(view.getByTestId('wide-column')).maxWidth).toBe(720);
    expect(view.getByTestId('answer').props.value).toBe('madre');
  });
});

describe('the side bar', () => {
  const TABS = ['index', 'course', 'sentences', 'listening', 'speak', 'practice', 'stats', 'settings'];
  const LABELS = [en.tabs.pcic, en.tabs.grammar, en.tabs.sentences, en.tabs.listening, en.tabs.speak, en.tabs.practice, en.tabs.stats, en.tabs.settings];
  const button = (name: string) => captured.screens.find((s) => s.name === name)!.options.tabBarButton as ((p: Record<string, unknown>) => React.ReactElement) | undefined;

  it.each(['night', 'vonal', 'edes'] as const)('%s: on the left, 220 px, the app name, every tab with its label, a press opens it', async (skin) => {
    await open(skin, <TabLayout />);
    expect(captured.screenOptions!.tabBarPosition).toBe('left');
    expect(captured.screenOptions!.tabBarStyle).toMatchObject({ width: 220, minWidth: 220 });
    // no default blue block behind the active item: the icon and the label colour mark it
    expect(captured.screenOptions!.tabBarActiveBackgroundColor).toBe('transparent');
    const Background = captured.screenOptions!.tabBarBackground as () => React.ReactElement;
    expect((await open(skin, <Background />)).getByText('Kimacha')).toBeTruthy();
    for (const [i, name] of TABS.entries()) {
      const Btn = button(name);
      if (!Btn) continue; // a guest on web has no board
      const onPress = jest.fn();
      const view = await open(skin, <Btn testID="item" onPress={onPress} />);
      expect(view.getByText(LABELS[i])).toBeTruthy();
      fireEvent.press(view.getByTestId('item'));
      expect(onPress).toHaveBeenCalled();
      view.unmount();
    }
    expect(TABS.filter(button).length).toBeGreaterThanOrEqual(7);
  });

  it('an older skin has it too', async () => {
    await open('gamer', <TabLayout />);
    expect(captured.screenOptions!.tabBarPosition).toBe('left');
    const Btn = button('course')!;
    expect((await open('gamer', <Btn />)).getByText(en.tabs.grammar)).toBeTruthy();
  });

  it('under 900 px it is the bottom bar, without labels', async () => {
    size(899);
    await open('night', <TabLayout />);
    expect(captured.screenOptions!.tabBarPosition).toBe('bottom');
    const Btn = button('course')!;
    expect((await open('night', <Btn />)).queryByText(en.tabs.grammar)).toBeNull();
    expect(captured.screenOptions!.tabBarBackground).toBeUndefined();
  });

  it('a tab screen is in the column', async () => {
    await open('edes', <TabLayout />);
    const screen = captured.screenLayout!({ children: <Probe />, navigation: { setOptions: jest.fn() } });
    const view = await open('edes', screen);
    expect(style(view.getByTestId('wide-column')).maxWidth).toBe(720);
  });
});

describe('the new-word card', () => {
  const sides = { word: 'madre', translation: 'mother', example: { text: 'Es la madre.', translation: 'This is the mother.' } };
  const card = (skin: SkinId, itemId = 'h20011') =>
    open(
      skin,
      <WideColumn>
        <BeginnerCard sides={sides} itemId={itemId} target="es" colors={Colors.light} onLearned={() => {}} onNotYet={() => {}} onDockHeight={() => {}} dockH={70} />
      </WideColumn>,
    );

  it('night: the picture left, the card right, also on a 720 px high window', async () => {
    size(1280, 720);
    const view = await card('night');
    expect(style(view.getByTestId('night-word')).flexDirection).toBe('row');
    expect(style(view.getByTestId('word-art')).width).toBe('100%');
    expect(style(view.getByTestId('wide-column')).maxWidth).toBe(960);
  });

  // h20011 (madre) has its own drawing; a card id without one shows the cup
  it.each([
    ['h20011', 'word-art', 'look-art'],
    ['no-drawing', 'look-art', 'word-art'],
  ])('sweet, %s: the %s beside the card', async (itemId, shown, absent) => {
    size(1280, 720);
    const view = await card('edes', itemId);
    expect(style(view.getByTestId('sweet-word')).flexDirection).toBe('row-reverse');
    expect(view.getByTestId(shown)).toBeTruthy();
    expect(view.queryByTestId(absent)).toBeNull();
  });

  it('line: the line runs across the whole content area', async () => {
    const view = await card('vonal');
    expect(style(view.getByTestId('wide-column')).maxWidth).toBe('100%');
    expect(view.getByTestId('word-art')).toBeTruthy();
  });

  it.each(['night', 'vonal', 'edes'] as const)('%s: both buttons are keyboard buttons', async (skin) => {
    const view = await card(skin);
    for (const id of ['intro-learned', 'intro-not-yet']) {
      expect(view.getByTestId(id).props.accessibilityRole).toBe('button');
      expect(view.getByTestId(id).props.focusable).not.toBe(false);
    }
  });

  it('phone: as before, one under the other', async () => {
    size(390, 844);
    const view = await card('night');
    expect(style(view.getByTestId('night-word')).flexDirection).toBeUndefined();
  });
});

describe('the numbers above the word card', () => {
  const header = () => (
    <LookHeader level="A1" onLevel={() => {}} showTired={false} tired={false} onTired={() => {}} counts={{ due: 512, fresh: 5, done: 0, xp: 0 }} showCounts />
  );

  it('share the whole row equally on a wide window, a phone keeps them as they were', async () => {
    const wide = await open('night', header());
    for (const id of ['due', 'new', 'done', 'xp']) expect(style(wide.getByTestId(`learn-count-${id}`)).flex).toBe(1);
    size(390, 844);
    const phone = await open('night', header());
    expect(style(phone.getByTestId('learn-count-due')).flex).toBeUndefined();
  });

  it('an older skin: the card is as wide as its buttons, a phone has no limit', async () => {
    size(1440, 900);
    const framed = async () => {
      const view = await open('classic', <BeginnerCard sides={{ word: 'yo', translation: 'I' }} itemId="h1" target="es" colors={Colors.light} onLearned={() => {}} onNotYet={() => {}} onDockHeight={() => {}} dockH={70} />);
      let node = view.getByTestId('intro-word').parent;
      while (node && style(node).maxWidth !== 440) node = node.parent;
      view.unmount();
      return node !== null;
    };
    expect(await framed()).toBe(true);
    size(390, 844);
    expect(await framed()).toBe(false);
  });
});

it('the practice chips wrap instead of a sideways scroll', async () => {
  const chips = <ModeChips chips={[{ id: 'reading', title: 'Reading' }]} activeId="reading" onSelect={() => {}} />;
  const wide = await open('edes', chips);
  expect(wide.getByTestId('practice-modes').props.horizontal).toBe(false);
  wide.unmount();
  size(390, 844);
  expect((await open('edes', chips)).getByTestId('practice-modes').props.horizontal).toBe(true);
});

describe('the content grows with the window', () => {
  it.each([
    [900, 600, COLUMN, 1],
    [1366, 650, COLUMN, 1.05],
    [1440, 900, COLUMN, 1.27],
    [1920, 1080, COLUMN, 1.6],
    [3840, 2160, COLUMN, 1.6],
    [3840, 2160, PAGE, 1.2],
    [3840, 2160, 'full', 1.6],
  ] as const)('%i x %i, column %s: %f', (w, h, column, zoom) => {
    expect(wideZoom(w, h, column)).toBe(zoom);
  });

  it('the column carries the zoom, a phone has none', async () => {
    size(1920, 1080);
    const wide = await open('night', <WideColumn><Probe /></WideColumn>);
    expect(style(wide.getByTestId('wide-column')).zoom).toBe(1.6);
    expect(wide.getByTestId('content')).toHaveTextContent('720');
    wide.unmount();
    size(390, 844);
    expect(style((await open('night', <WideColumn><Probe /></WideColumn>)).getByTestId('wide-column')).zoom).toBeUndefined();
  });
});

describe('a start screen', () => {
  const stage = <StartStage><TextInput testID="name" /></StartStage>;
  it.each(['night', 'vonal', 'edes', 'radio', 'verseny', 'nepi', 'brutal'] as const)('%s: the picture beside the content on a wide window only', async (skin) => {
    const wide = await open(skin, stage);
    expect(wide.getByTestId('stage-art')).toBeTruthy();
    wide.unmount();
    size(390, 844);
    const phone = await open(skin, stage);
    expect(phone.queryByTestId('stage-art')).toBeNull();
    expect(phone.getByTestId('name')).toBeTruthy();
  });

  it('the how-to video has the title and the buttons beside it, a phone has them in a column', async () => {
    const intro = <HowtoIntro onDone={() => {}} onSignIn={() => {}} onLanguage={() => {}} />;
    const wide = await open('night', intro);
    expect(style(wide.getByTestId('howto-video'))).toMatchObject({ gridColumn: 1 });
    wide.unmount();
    size(390, 844);
    expect(style((await open('night', intro)).getByTestId('howto-video')).gridColumn).toBeUndefined();
  });
});

describe('the first start', () => {
  const step = () => <OnboardingThemeStep titleStyle={{}} onNext={() => {}} />;
  it('the three looks side by side on a wide window, one under the other on a phone', async () => {
    const wide = await open('night', step());
    expect(style(wide.getByTestId('onboarding-looks-row')).flexDirection).toBe('row');
    for (const id of ['night', 'vonal', 'edes']) expect(wide.getByTestId(`onboarding-theme-${id}`)).toBeTruthy();
    wide.unmount();
    size(390, 844);
    const phone = await open('night', step());
    expect(style(phone.getByTestId('onboarding-looks-row')).flexDirection).not.toBe('row');
  });
});
