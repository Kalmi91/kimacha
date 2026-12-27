import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';

import { Text } from '@/components/KText';
import { filledBar, lookTabIcon } from '@/components/lookTabIcon';
import Colors from '@/constants/Colors';
import type { Skin } from '@/constants/Skins';
import { useTheme } from '@/lib/ThemeContext';
import { useHasSession } from '@/lib/cloud/useHasSession';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { SIDE_BAR } from '@/lib/useWideLayout';
import { useSkin } from '@/lib/useSkin';

// The side bar of a wide window on the settings pages of the root stack (Themes, Learning...): they lie over the tab
// navigator, so its own bar is covered there. Same items, order and look as app/(tabs)/_layout.tsx (sideMenu.test.tsx).
const ITEMS = [
  // the last two: the icon of the four looks, and of every other skin
  ['pcic', '/', 'school', 'list'],
  ['grammar', '/course', 'menu_book', 'book'],
  ['sentences', '/sentences', 'forum', 'chat'],
  ['speak', '/speak', 'record_voice_over', 'mic'],
  ['practice', '/practice', 'exercise', 'fitness_center'],
  ['board', '/board', 'trophy', 'emoji_events'],
  ['stats', '/stats', 'monitoring', 'bar_chart'],
  ['community', '/community', 'group', 'groups'],
  ['settings', '/settings', 'tune', 'settings'],
] as const;

type Item = (typeof ITEMS)[number][0];
/** The stack screens that keep the side bar, with the item they belong to. */
export const SIDE_MENU_ROUTES: Record<string, Item> = {
  themes: 'settings',
  'theme-mix': 'settings',
  'settings-learning': 'settings',
  'settings-voice': 'settings',
  'settings-data': 'settings',
  credits: 'settings',
  listening: 'practice',
};

// A lighter shade under the pointer on a filled side bar (Kitchen radio's green, Race day's black) (translucent white over the bar).
export const BAR_HOVER = 'rgba(255,255,255,0.14)';

export default function SideMenu({ active }: { active: Item }) {
  const router = useRouter();
  const g = useGrammarColors();
  const { look } = useSkin().skin;
  const hasSession = useHasSession();
  const { theme } = useTheme();
  const bar = filledBar(look, g);
  const big = !!bar || look === 'sweet';
  return (
    <View testID="side-menu" accessibilityRole="tablist" style={[styles.bar, { backgroundColor: look === 'line' ? g.bg : look === 'sweet' ? g.paper : look ? g.extra.tabBar ?? g.bg : Colors[theme].background, borderRightColor: g.border }]}>
      <Text variant="title" style={[sideMenuStyles.appName, { color: bar?.rest ?? g.ink }]}>Kimacha</Text>
      {ITEMS.filter(([key]) => key !== 'board' || Platform.OS !== 'web' || hasSession).map(([key, href, lookIcon, plainIcon]) => {
        const focused = key === active;
        const icon = look ? lookIcon : plainIcon;
        const symbol = { ios: 'circle', android: icon, web: icon } as SymbolViewProps['name'];
        const label = t().tabs[key];
        return (
          <Pressable
            key={key}
            testID={`side-menu-${key}`}
            accessibilityRole="tab"
            accessibilityLabel={label}
            aria-selected={focused}
            onPress={() => router.dismissTo(href as never)}
            style={(state: { pressed: boolean; hovered?: boolean }) => [
              sideMenuStyles.sideItem,
              styles.item,
              big && styles.itemBig,
              state.hovered && { backgroundColor: bar ? BAR_HOVER : g.extra.feedbackPaper ?? g.bg },
              bar && { borderRadius: bar.radius },
              bar && focused && { backgroundColor: bar.active },
            ]}
          >
            <View style={[styles.slot, big && styles.slotBig]}>{look ? lookTabIcon(symbol, focused, look, g) : <SymbolView name={symbol} tintColor={sideLabelColor(focused, look, g)} size={28} />}</View>
            <Text numberOfLines={1} style={[sideMenuStyles.sideLabel, { color: sideLabelColor(focused, look, g), fontWeight: focused ? '700' : '400' }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A side bar label's colour. The older skins have no picked-out accent for text, so theirs is the accent only where it reads. */
export function sideLabelColor(focused: boolean, look: Skin['look'], g: ReturnType<typeof useGrammarColors>): string {
  const bar = filledBar(look, g);
  if (bar) return focused ? bar.onActive : bar.rest;
  if (!focused) return g.mu;
  return look === 'line' ? g.b : look ? g.a : g.ink;
}

/** Shared with the tab navigator's own side bar. */
export const sideMenuStyles = StyleSheet.create({
  appName: { position: 'absolute', top: 22, left: 24, fontSize: 24, fontWeight: '700' },
  sideItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 12, minHeight: 52, paddingHorizontal: 14, borderRadius: 16, flexGrow: 0 },
  sideLabel: { fontSize: 16, flexShrink: 1 },
});

const styles = StyleSheet.create({
  bar: { width: SIDE_BAR, minWidth: SIDE_BAR, height: '100%', paddingTop: 72, borderRightWidth: 1 },
  item: { marginHorizontal: 15, marginVertical: 1 },
  itemBig: { minHeight: 62 },
  slot: { width: 54, height: 34, alignItems: 'center', justifyContent: 'center' },
  slotBig: { width: 48, height: 48 },
});
