import { useEffect, type ComponentProps } from 'react';
import { Platform, Pressable, StyleSheet, View, useWindowDimensions, type ColorValue } from 'react-native';
import { Text } from '@/components/KText';
import { Tabs } from 'expo-router';
import { HeaderTitle, useRoute } from 'expo-router/react-navigation';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';

import { BetaSticker } from '@/components/BetaSticker';
import { WideColumn } from '@/components/WideColumn';
import { filledBar, lookTabIcon } from '@/components/lookTabIcon';
import { BAR_HOVER, sideLabelColor, sideMenuStyles } from '@/components/SideMenu';
import Colors from '@/constants/Colors';
import { radius, spacing } from '@/constants/Theme';

import { useTheme } from '@/lib/ThemeContext';
import { useGrammarColors } from '@/lib/grammarColors';
import { softTitleStyle } from '@/components/grammar/Brutal';
import { useSkin } from '@/lib/useSkin';
import { brutalHeaderOptions } from '@/lib/brutalHeader';
import { useSkinDecor } from '@/components/skins';
import { t } from '@/lib/i18n';
import { useHasSession } from '@/lib/cloud/useHasSession';
import { loadNews, useNewsUnseen } from '@/lib/cloud/news';
import { FeedbackHeaderProvider, type HeaderRow, type HeaderTitleProps } from '@/lib/feedbackHeader';
import { ScreenFeedbackFrame } from '@/lib/screenFeedback';
import { useWebKeyboardOpen } from '@/lib/webKeyboard';
import { SIDE_BAR, useWideLayout } from '@/lib/useWideLayout';

type TabOptions = Exclude<NonNullable<ComponentProps<typeof Tabs.Screen>['options']>, (...args: never[]) => unknown>;
type TabButtonProps = Parameters<NonNullable<TabOptions['tabBarButton']>>[0];

// `row`: what the screen draws around its own title (the Learn tab of the looks), see lib/feedbackHeader.tsx.
function TabHeaderTitle({ onLayout, row, ...props }: ComponentProps<typeof HeaderTitle> & { row?: HeaderRow }) {
  const { name } = useRoute();
  const beta = name === 'sentences' || name === 'speak' || name === 'exam-tab' || name === 'practice';
  const { theme } = useTheme();
  const g = useGrammarColors();
  const { HeaderOrnament } = useSkinDecor();
  // a skin with its own ornament around the title has no room for a bigger one
  const { width } = useWindowDimensions();
  const wide = useWideLayout();
  const big = wide && !HeaderOrnament && styles.wideTitle;
  // the longest title: on a phone it breaks into two lines in the older skins, whose ornament under it needs the rest of the height
  const twoLines = name === 'speak' && !wide && !g.soft && (HeaderOrnament ? styles.ornamentTitle : styles.twoLineTitle);
  const lines = name === 'speak' ? 2 : 1;
  const title = HeaderOrnament ? (
    <HeaderOrnament>
      <Text
        variant="title"
        numberOfLines={beta ? lines : undefined}
        style={[
          g.brutal
            ? { color: g.ink, fontSize: 17, fontWeight: '500', textTransform: 'uppercase' }
            : { color: Colors[theme].text, fontSize: 17, fontWeight: '600' },
          softTitleStyle(g),
          beta && styles.headerTitle,
          twoLines,
        ]}
      >
        {props.children}
      </Text>
    </HeaderOrnament>
  ) : (
    // with a row under it the title grows only a little with a large system font: the header's height is fixed
    <HeaderTitle {...props} maxFontSizeMultiplier={row ? 1.15 : undefined} numberOfLines={lines} style={[props.style, big, twoLines]} onLayout={beta || row ? undefined : onLayout} />
  );
  if (row) return <View onLayout={onLayout}>{row(title)}</View>;
  if (!beta) return title;
  return (
    <View onLayout={onLayout} style={[styles.headerRow, { maxWidth: width - HEADER_REST }]}>
      <View style={styles.headerTitle}>{title}</View>
      <BetaSticker testID={`beta-sticker-${name}`} />
    </View>
  );
}

// What a phone's header needs beside the title: the margins and the widest 💬 button (React Navigation counts on 52 for it, so a
// long title pushed the button off the screen). The title breaks into two lines instead.
const HEADER_REST = 100;

const tabTitle = (props: HeaderTitleProps, row?: HeaderRow) => <TabHeaderTitle {...props} row={row} />;

export default function TabLayout() {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const { skin } = useSkin();
  const s = t();
  // the weekly leaderboard needs a cloud account on web; the tab follows login and logout
  const hasSession = useHasSession();
  const webKeyboardOpen = useWebKeyboardOpen();
  // the red dot of the Community tab: one request once the tab bar is there (web only, loadNews does nothing on native)
  const newsUnseen = useNewsUnseen();
  useEffect(() => {
    void loadNews();
  }, []);
  // A laptop browser: a side bar with labels instead of the bottom bar.
  const wide = useWideLayout();
  // The bar pads its icons by this much (Android's three buttons: 48 dp). Its default height grows with it, a height set
  // here does not: without the addition Sweet's and Kitchen radio's icons ran under the buttons.
  const navigationBar = useSafeAreaInsets().bottom;

  // On the brutalist palette the active icon sits on a filled square with an ink border.
  // The three looks (skin.tabIcons 'alt'): Light-weight alternative icons. The active one: night in a pink-cyan capsule,
  // One line in red, Sweet white in a filled circle, Kitchen radio, Race day and Folk night ink on their own colour (filledBar).
  const alt = skin.tabIcons === 'alt' && !!g.soft;
  const bar = filledBar(skin.look, g);
  const tabIcon = (name: SymbolViewProps['name'], color: ColorValue, focused: boolean) => {
    if (alt) {
      return lookTabIcon(name, focused, skin.look, g);
    }
    const symbol = <SymbolView name={name} tintColor={g.brutal && focused ? g.onFill : color} size={28} />;
    if (!g.brutal) return symbol;
    return (
      <View
        testID={focused ? 'tab-icon-active' : undefined}
        style={{ padding: 2, borderWidth: 2, borderColor: focused ? g.ink : 'transparent', backgroundColor: focused ? g.a : 'transparent' }}
      >
        {symbol}
      </View>
    );
  };

  // The bar's own button with ONE icon. React Navigation draws every icon twice and fades between them (opacity 1 <-> 0);
  // Fabric flattens and rebuilds those wrappers on each tab switch, and a switch during a busy render crashed the app
  // ("Unable to find viewState for tag", emulator 2026-10-22: 3 of 8 switches, 0 of 12 without the wrappers).
  // React Navigation calls it as a function (button(props)), so it is not a component of its own.
  const tabButton = (baseName: SymbolViewProps['name'], altName: string | undefined, label: string, dotTestID?: string) =>
    function TabBarButton({ children: _drawnTwice, style, href: _href, ref: _ref, ...rest }: TabButtonProps) {
      const focused = rest['aria-selected'] === true;
      const name: SymbolViewProps['name'] = alt && altName && typeof baseName === 'object' ? { ...baseName, android: altName, web: altName } as SymbolViewProps['name'] : baseName;
      const icon = (
        <View key={skin.look ?? 'plain'} collapsable={false} style={[styles.iconSlot, alt && styles.iconSlotAlt, (skin.look === 'sweet' || bar) && styles.iconSlotSweet, skin.look === 'sweet' && styles.iconSlotCircle]}>
          {tabIcon(name, focused ? colors.tint : colors.tabIconDefault, focused)}
          {dotTestID ? <View testID={dotTestID} style={[styles.dot, (skin.look === 'sweet' || bar) && styles.dotSweet, { backgroundColor: colors.danger }]} /> : null}
        </View>
      );
      if (!wide) {
        return (
          <Pressable {...rest} style={style}>
            {icon}
          </Pressable>
        );
      }
      // hovered: react-native-web. Keyboard focus is the browser's own ring (none after a mouse click).
      // Kitchen radio, Race day: the whole active item is filled.
      const sideStyle = (state: { pressed: boolean; hovered?: boolean }) => [
        style,
        sideMenuStyles.sideItem,
        state.hovered && { backgroundColor: bar ? BAR_HOVER : g.extra.feedbackPaper ?? g.bg },
        bar && { borderRadius: bar.radius },
        bar && focused && { backgroundColor: bar.active },
      ];
      const labelColor = sideLabelColor(focused, skin.look, g);
      return (
        <Pressable {...rest} style={sideStyle}>
          {icon}
          <Text numberOfLines={2} style={[sideMenuStyles.sideLabel, { color: labelColor, fontWeight: focused ? '700' : '400' }]}>{label}</Text>
        </Pressable>
      );
    };

  return (
    <Tabs
      // every screen can put its 💬 button into its header (headerRight), see lib/feedbackHeader.tsx; the frame draws it
      // from the card the screen names (lib/screenFeedback.tsx)
      screenLayout={({ navigation, children }) => (
        <FeedbackHeaderProvider navigation={navigation} title={tabTitle}>
          <WideColumn>
            <ScreenFeedbackFrame>{children}</ScreenFeedbackFrame>
          </WideColumn>
        </FeedbackHeaderProvider>
      )}
      screenOptions={{
        tabBarPosition: wide ? 'left' : 'bottom',
        // the app's name on top of the side bar (the bar's padding leaves room for it)
        tabBarBackground: wide ? () => <Text variant="title" style={[sideMenuStyles.appName, { color: bar?.rest ?? g.ink }]}>Kimacha</Text> : undefined,
        // The three looks on a phone: the header's feedback button keeps the margin of the Learn tab.
        ...(skin.look && !wide ? { headerRightContainerStyle: { paddingRight: 20 } } : null),
        ...(wide ? { headerTitleAlign: 'left' as const, headerTitleContainerStyle: { marginHorizontal: 28 }, tabBarActiveBackgroundColor: 'transparent', headerRightContainerStyle: { paddingRight: 16 } } : null),
        tabBarActiveTintColor: colors.tint,
        tabBarInactiveTintColor: colors.tabIconDefault,
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.card,
          // On the brutalist palette a 2.5 px ink line at the top.
          ...(g.brutal ? { borderTopColor: g.ink, borderTopWidth: 2.5 } : null),
          // Night: its own bar colour, a 1 px border line and rounded top corners.
          ...(alt ? { backgroundColor: g.extra.tabBar ?? colors.background, borderTopColor: g.border, borderTopWidth: 1, borderTopLeftRadius: 20, borderTopRightRadius: 20 } : null),
          ...(skin.look === 'line' ? { backgroundColor: g.bg, borderTopLeftRadius: 0, borderTopRightRadius: 0 } : null),
          ...(skin.look === 'sweet' ? { backgroundColor: g.paper, borderTopWidth: 0, borderTopLeftRadius: 30, borderTopRightRadius: 30, height: 70 + navigationBar, paddingTop: 8, ...(wide ? null : { paddingHorizontal: 10 }) } : null),
          ...(skin.look === 'radio' ? { borderTopWidth: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0, height: 74 + navigationBar, paddingTop: 10 } : null),
          ...(skin.look === 'race' || skin.look === 'folk' ? { borderTopWidth: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0, height: 74 + navigationBar, paddingTop: 10 } : null),
          // tabBarHideOnKeyboard listens for Keyboard events, which the web build never gets.
          ...(wide ? { width: SIDE_BAR, minWidth: SIDE_BAR, height: '100%', paddingTop: 72, borderTopWidth: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0, borderRightWidth: 1, borderRightColor: g.border } : null),
          ...(webKeyboardOpen ? { display: 'none' } : null),
        },
        // with the window resizing for the keyboard, a visible tab bar would
        // sit between the learn card's docked Check and the keys. It steps aside
        // while typing and comes back when the keyboard closes.
        tabBarHideOnKeyboard: true,
        tabBarLabelStyle: {
          fontSize: 10,
          // the tab label takes the theme's title font.
          ...(skin.fonts.title ? { fontFamily: skin.fonts.title } : null),
        },
        // The bar is icon-only; the labels (s.tabs.*) are in the screens' headers.
        tabBarShowLabel: false,
        headerStyle: {
          backgroundColor: colors.background,
        },
        headerTintColor: colors.text,
        // StatusBarStrip (app/_layout.tsx) already fills the status bar above the navigator, so the header must not add
        // the status bar inset a second time: it showed as an empty band above the title of every tab with this header.
        headerStatusBarHeight: 0,
        // On the brutalist palette an ink-lined, uppercase header (classic: empty).
        ...brutalHeaderOptions(g, skin),
        // One shared header on every tab, no tab draws its own (tabsUnified.test.tsx); its route decides whether the title needs a beta sticker.
        headerTitle: (props) => tabTitle(props),
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: s.tabs.pcic,
          tabBarAccessibilityLabel: s.tabs.pcic,
          tabBarButton: tabButton({ ios: 'list.bullet', android: 'list', web: 'list' }, 'school', s.tabs.pcic),
        }}
      />
      <Tabs.Screen
        name="course"
        options={{
          title: s.tabs.grammar,
          tabBarAccessibilityLabel: s.tabs.grammar,
          tabBarButton: tabButton({ ios: 'book.fill', android: 'book', web: 'book' }, 'menu_book', s.tabs.grammar),
        }}
      />
      <Tabs.Screen
        name="sentences"
        options={{
          title: s.tabs.sentences,
          tabBarAccessibilityLabel: s.tabs.sentences,
          tabBarButton: tabButton({ ios: 'text.bubble.fill', android: 'chat', web: 'chat' }, 'forum', s.tabs.sentences),
        }}
      />
      <Tabs.Screen
        name="speak"
        options={{
          title: s.tabs.speak,
          tabBarAccessibilityLabel: s.tabs.speak,
          tabBarButton: tabButton({ ios: 'mic.fill', android: 'mic', web: 'mic' }, 'record_voice_over', s.tabs.speak),
        }}
      />
      <Tabs.Screen
        name="exam-tab"
        // hidden from the tab bar (2026-11-18); Level exam / mock exam open from Learn and Stats.
        // No tabBarButton: expo-router throws when `href` and `tabBarButton` are set together.
        options={{
          href: null,
          title: s.tabs.exam,
        }}
      />
      <Tabs.Screen
        name="practice"
        options={{
          title: s.tabs.practice,
          tabBarAccessibilityLabel: s.tabs.practice,
          tabBarButton: tabButton({ ios: 'dumbbell.fill', android: 'fitness_center', web: 'fitness_center' }, 'exercise', s.tabs.practice),
        }}
      />
      <Tabs.Screen
        name="board"
        options={{
          title: s.tabs.board,
          tabBarAccessibilityLabel: s.tabs.board,
          // a guest on web has no cloud account, so no board (the same condition the old Stats card hid itself with)
          ...(Platform.OS === 'web' && !hasSession ? { href: null } : { tabBarButton: tabButton({ ios: 'trophy.fill', android: 'emoji_events', web: 'emoji_events' }, 'trophy', s.tabs.board) }),
        }}
      />
      <Tabs.Screen
        name="stats"
        options={{
          title: s.tabs.stats,
          tabBarAccessibilityLabel: s.tabs.stats,
          tabBarButton: tabButton({ ios: 'chart.bar.fill', android: 'bar_chart', web: 'bar_chart' }, 'monitoring', s.tabs.stats),
        }}
      />
      <Tabs.Screen
        name="community"
        options={{
          title: s.tabs.community,
          tabBarAccessibilityLabel: newsUnseen ? `${s.tabs.community}, ${s.community.unread}` : s.tabs.community,
          // web only (the news comes from the web cloud); guests see it too
          ...(Platform.OS === 'web'
            ? { tabBarButton: tabButton({ ios: 'person.3.fill', android: 'groups', web: 'groups' }, 'group', s.tabs.community, newsUnseen ? 'tab-dot-community' : undefined) }
            : { href: null }),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: s.tabs.settings,
          tabBarAccessibilityLabel: s.tabs.settings,
          tabBarButton: tabButton({ ios: 'gearshape.fill', android: 'settings', web: 'settings' }, 'tune', s.tabs.settings),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wideTitle: { fontSize: 22 },
  twoLineTitle: { fontSize: 14 },
  ornamentTitle: { fontSize: 12 },
  headerTitle: { flexShrink: 1, minWidth: 0 },
  // the place React Navigation gives the icon (uikit variant, 31 x 28), so the icon sits where it did before
  iconSlot: { width: 31, height: 28, alignItems: 'center', justifyContent: 'center' },
  // maxWidth: nine tabs on a 360 px phone are 40 px wide each, the capsule must not reach over its neighbours or the screen edge
  iconSlotAlt: { width: 54, maxWidth: '100%', height: 34 },
  // from the middle of the slot, so it sits on the icon's corner in the wide Night slot too
  dot: { position: 'absolute', top: 0, left: '50%', marginLeft: spacing.sm, width: spacing.sm, height: spacing.sm, borderRadius: radius.full },
  iconSlotSweet: { width: 48, height: 48 },
  // nine tabs on a 360 px phone are 37 px apart in Sweet's bar (10 px kept at both ends): the circle stays off its neighbours
  iconSlotCircle: { width: 44 },
  // the 48 px slot is 14 px taller than Night's: half of it down, so the dot stays on the icon's corner
  dotSweet: { top: 7 },
});
