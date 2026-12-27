import { StyleSheet, View } from 'react-native';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import lightWeight from 'expo-symbols/androidWeights/light';

import GradientFill from '@/components/GradientFill';
import type { useGrammarColors } from '@/lib/grammarColors';
import { gradientStyle } from '@/lib/gradientStyle';
import SlantFill from '@/components/SlantFill';
import type { Skin } from '@/constants/Skins';

/** Kitchen radio, Race day and Folk night: a filled bar in a dark colour, the active item on a shape of its own colour. null = the other looks. */
export function filledBar(look: Skin['look'], g: ReturnType<typeof useGrammarColors>) {
  if (look === 'radio') return { active: g.b, onActive: g.onB, rest: g.extra.onTabBar ?? g.onA, radius: 16 };
  if (look === 'race') return { active: g.a, onActive: g.onA, rest: g.extra.onTabBar, radius: 0 };
  if (look === 'folk') return { active: g.b, onActive: g.onB, rest: g.extra.onTabBar, radius: 26 };
  return null;
}

// A tab's icon in the looks with light icons (skin.tabIcons 'alt'), for the tab bar and the side menu alike.
// A plain function, not a component: the tab bar's view tree stays as it is.
export function lookTabIcon(name: SymbolViewProps['name'], focused: boolean, look: Skin['look'], g: ReturnType<typeof useGrammarColors>) {
  const light = { ios: 'light', android: lightWeight } as const;
  const bar = filledBar(look, g);
  if (!focused) return <SymbolView name={name} tintColor={bar?.rest ?? g.mu} size={28} weight={light} />;
  if (bar) {
    const slanted = look === 'race';
    return (
      <View testID="tab-icon-active" collapsable={false} style={[styles.square, slanted ? null : { backgroundColor: bar.active }, look === 'folk' && styles.round]}>
        {slanted ? <SlantFill color={bar.active} cut={10} /> : null}
        <SymbolView name={name} tintColor={bar.onActive} size={28} weight={light} />
      </View>
    );
  }
  if (look === 'line') {
    return (
      <View testID="tab-icon-active" collapsable={false}>
        <SymbolView name={name} tintColor={g.b} size={28} weight={light} />
      </View>
    );
  }
  // Android after a cold start: the icon was missing from the capsule, a native view reused from the previous look
  // with overflow hidden. So the icon is never a child of a clipping view (only the gradient beside it is), and the
  // view is not reused (collapsable, the key on the slot below).
  const sweet = look === 'sweet';
  return (
    <View testID="tab-icon-active" collapsable={false} style={sweet ? [styles.circle, { backgroundColor: g.a }] : [styles.capsule, gradientStyle(g.a, g.b)]}>
      {sweet ? null : (
        <View pointerEvents="none" style={styles.capsuleClip}>
          <GradientFill from={g.a} to={g.b} testID="tab-icon-gradient" />
        </View>
      )}
      <SymbolView name={name} tintColor={g.onA} size={28} weight={light} />
    </View>
  );
}

const styles = StyleSheet.create({
  capsule: { width: 54, maxWidth: '100%', height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  capsuleClip: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 17, overflow: 'hidden' },
  circle: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  square: { width: 48, height: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  round: { borderRadius: 24 },
});
