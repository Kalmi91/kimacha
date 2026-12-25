import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { SymbolViewProps } from 'expo-symbols';

import { Text } from '@/components/KText';
import { lookTabIcon } from '@/components/lookTabIcon';
import { useHasSession } from '@/lib/cloud/useHasSession';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { SIDE_BAR } from '@/lib/useWideLayout';
import { useSkin } from '@/lib/useSkin';

// The side bar of a wide window on the settings pages of the root stack (Themes, Learning...): they lie over the tab
// navigator, so its own bar is covered there. Same items, order and look as app/(tabs)/_layout.tsx (sideMenu.test.tsx).
const ITEMS = [
  ['pcic', '/', 'school'],
  ['grammar', '/course', 'menu_book'],
  ['sentences', '/sentences', 'forum'],
  ['speak', '/speak', 'record_voice_over'],
  ['practice', '/practice', 'exercise'],
  ['board', '/board', 'trophy'],
  ['stats', '/stats', 'monitoring'],
  ['community', '/community', 'group'],
  ['settings', '/settings', 'tune'],
] as const;

/** The stack screens opened from Settings; Settings is their active item. */
export const SIDE_MENU_ROUTES = ['themes', 'theme-mix', 'settings-learning', 'settings-voice', 'settings-data'];

// A lighter green under the pointer on Kitchen radio's green side bar (translucent white over the bar).
export const RADIO_HOVER = 'rgba(255,255,255,0.14)';

export default function SideMenu() {
  const router = useRouter();
  const g = useGrammarColors();
  const { look } = useSkin().skin;
  const hasSession = useHasSession();
  const radio = look === 'radio';
  const big = radio || look === 'sweet';
  return (
    <View testID="side-menu" accessibilityRole="tablist" style={[styles.bar, { backgroundColor: look === 'line' ? g.bg : look === 'sweet' ? g.paper : g.extra.tabBar ?? g.bg, borderRightColor: g.border }]}>
      <Text variant="title" style={[sideMenuStyles.appName, { color: radio ? g.extra.onTabBar ?? g.onA : g.ink }]}>Kimacha</Text>
      {ITEMS.filter(([key]) => key !== 'board' || Platform.OS !== 'web' || hasSession).map(([key, href, icon]) => {
        const focused = key === 'settings';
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
              state.hovered && { backgroundColor: radio ? RADIO_HOVER : g.extra.feedbackPaper ?? g.bg },
              radio && focused && { backgroundColor: g.b },
            ]}
          >
            <View style={[styles.slot, big && styles.slotBig]}>{lookTabIcon({ ios: 'circle', android: icon, web: icon } as SymbolViewProps['name'], focused, look, g)}</View>
            <Text numberOfLines={1} style={[sideMenuStyles.sideLabel, { color: radio ? (focused ? g.onB : g.extra.onTabBar ?? g.onA) : focused ? (look === 'line' ? g.b : g.a) : g.mu, fontWeight: focused ? '700' : '400' }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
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
