// The start screens (how-to video, sign-in, onboarding) on a wide window: the look's picture fills the left side, the
// content stands on the right. On a phone and a narrow window there is only the content.
// The content's place in the tree is the same at every width, so a resize keeps the typed name and the current step.
import { useContext, type ReactNode } from 'react';
import { Image, StyleSheet, View, useWindowDimensions, type TextStyle, type ViewStyle } from 'react-native';

import { Text } from '@/components/KText';
import { lookArtFor } from '@/constants/lookArt';
import { useGrammarColors } from '@/lib/grammarColors';
import { useSkin } from '@/lib/useSkin';
import { ColumnContext, useWideLayout, wideZoom } from '@/lib/useWideLayout';

/** The content of a start screen on a wide window is at most this wide. */
export const STAGE_CONTENT = 480;

/** A start screen's title on a wide window: large and in sentence case. */
export const stageTitle: TextStyle = { fontSize: 34, lineHeight: 42, fontWeight: '700', textAlign: 'left', textTransform: 'none' };

// "Hello" in the four languages of the app: the same on every interface language.
const HELLOS = ['Hola', 'Hello', 'Szia', 'Hallo'];

function ArtSide() {
  const g = useGrammarColors();
  const { skin, mode } = useSkin();
  const look = skin.look ?? 'night';
  // Race day's side is black: the car of the night race shows on it
  const art = lookArtFor(look, look === 'race' ? 'dark' : mode);
  const onBar = g.extra.onTabBar ?? g.onA;
  const ink = look === 'radio' || look === 'race' || look === 'folk' ? onBar : g.ink;
  const accents = look === 'radio' || look === 'folk' ? [g.b, onBar] : look === 'race' ? [g.a, onBar] : look === 'line' ? [g.b, g.ink] : [g.a, look === 'night' ? g.b : g.ink];
  return (
    <View testID="stage-art" style={[styles.side, { backgroundColor: g.extra.tabBar ?? g.paper, borderRightColor: g.border }]}>
      <Text variant="title" style={[styles.name, { color: ink }]}>Kimacha</Text>
      <View style={styles.hellos}>
        {HELLOS.map((hello, i) => (
          <Text key={hello} variant="word" style={[styles.hello, { color: accents[i % 2], marginLeft: `${i * 9}%` }]}>{hello}</Text>
        ))}
      </View>
      <Image source={art.source} style={[styles.art, { aspectRatio: art.ratio }, look === 'night' && styles.scene]} resizeMode="contain" accessible={false} />
    </View>
  );
}

export default function StartStage({ children }: { children: ReactNode }) {
  const wide = useWideLayout();
  const { width, height } = useWindowDimensions();
  // Onboarding stands in a column that grows with the window already (components/WideColumn.tsx), the sign-in gate does not.
  const inColumn = useContext(ColumnContext) !== null;
  const zoom = wide && !inColumn ? ({ zoom: wideZoom(width, height, 'full') } as unknown as ViewStyle) : null;
  return (
    <View style={[styles.row, zoom]}>
      {wide ? <ArtSide /> : null}
      <View style={styles.fill}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row' },
  fill: { flex: 1 },
  side: { width: '44%', borderRightWidth: 1, padding: 40, justifyContent: 'space-between', overflow: 'hidden' },
  name: { fontSize: 28, fontWeight: '700' },
  hellos: { gap: 2, marginVertical: 16 },
  hello: { fontSize: 40, lineHeight: 50 },
  art: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  scene: { borderRadius: 20 },
});
