import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import { FLAG_DOT, FLAG_EDGE, FLAG_STRIPES } from '@/constants/Flags';
import { useGrammarColors } from '@/lib/grammarColors';
import type { Country } from '@/lib/grammar/a2Markup';
import { t } from '@/lib/i18n';

// A country flag drawn with Views (Windows shows the flag emoji as two letters), 20 x 14, with the country name as its
// accessibility label in the app language. `la` is not a flag but the label "Latin America".

const W = 20;
const H = 14;

function Stripes({ colors, vertical, parts }: { colors: string[]; vertical?: boolean; parts: number[] }) {
  return (
    <View style={[styles.fill, { flexDirection: vertical ? 'row' : 'column' }]}>
      {colors.map((c, i) => (
        <View key={i} style={{ flex: parts[i], backgroundColor: c }} />
      ))}
    </View>
  );
}

const Dot = ({ color }: { color: string }) => <View style={[styles.dot, { backgroundColor: color }]} />;

export default function Flag({ country }: { country: Country }) {
  const g = useGrammarColors();
  const names = t().grammar.a2.countries;
  if (country === 'la') {
    const label = t().grammar.a2.latam;
    return (
      <View testID="flag-la" accessible accessibilityLabel={label} style={[styles.pill, { backgroundColor: g.ink }]}>
        <Text style={[styles.pillText, { color: g.bg }]}>{label}</Text>
      </View>
    );
  }
  const f = FLAG_STRIPES[country];
  return (
    <View testID={`flag-${country}`} accessible accessibilityRole="image" accessibilityLabel={names[country]} style={styles.flag}>
      <Stripes colors={[...f.colors]} parts={[...f.parts]} vertical={f.vertical} />
      {country === 'mx' || country === 'ar' ? <Dot color={FLAG_DOT[country]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flag: { width: W, height: H, borderRadius: 2, overflow: 'hidden', marginHorizontal: 1, borderWidth: StyleSheet.hairlineWidth, borderColor: FLAG_EDGE },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  dot: { position: 'absolute', width: 4, height: 4, borderRadius: 2, left: W / 2 - 2, top: H / 2 - 2 },
  pill: { paddingHorizontal: 7, paddingVertical: 1, borderRadius: 8, marginHorizontal: 1 },
  pillText: { fontSize: 12, fontWeight: '600' },
});
