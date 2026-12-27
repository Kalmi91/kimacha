import { StyleSheet, View, Pressable } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { t } from '@/lib/i18n';
import { useGrammarColors } from '@/lib/grammarColors';
import { BrutalBox, softTitleStyle } from '@/components/grammar/Brutal';
import { ProgressBar } from '@/components/grammar/Themed';
import { useSkin } from '@/lib/useSkin';
import { ON_FILL } from '@/constants/GrammarPalettes';
import { legibleOn } from '@/constants/Skins';
import type { PcicLevel } from '@/data/pcic';

type ColorScheme = (typeof Colors)['light'];

// One row of the level-picker sheet: on the sheet that slides up from the PCIC header chip
// AND on the onboarding level step too.
type Props = {
  level: PcicLevel;
  // The shown level name when it is not the level itself: "A1+" (lib/pcicBands.ts).
  name?: string;
  label: string;
  introduced: number;
  total: number;
  active: boolean;
  // FB547: the level is started and has nothing due; the whole row turns green with a bigger check.
  done?: boolean;
  colors: ColorScheme;
  onPress: () => void;
};

export default function LevelRow({ level, name = level, label, introduced, total, active, done = false, colors, onPress }: Props) {
  const pct = total > 0 ? (introduced / total) * 100 : 0;
  // The row used to show these two texts hardcoded in English, so they
  // stayed English on a Spanish UI too.
  const s = t();
  const g = useGrammarColors();
  const { look } = useSkin().skin;
  // brutalist palette: a box (active = the fill) + the progress bar.
  if (g.brutal) {
    // Night, Kitchen radio, Race day: their bar has the colour of the filled row and vanished on it, so the active and the done
    // row stay on paper, and the frame, the name, the check and the bar carry the colour.
    const outlined = look === 'night' || look === 'radio' || look === 'race' || look === 'folk';
    const tone = !outlined ? undefined : done ? (look === 'night' ? colors.successFill : colors.success) : active ? g.a : undefined;
    const ink = outlined ? (tone && legibleOn(tone, g.paper)) ?? g.ink : done ? ON_FILL : active ? g.onFill : g.ink;
    const muted = outlined ? g.mu : done ? ON_FILL : active ? g.onFill : g.mu;
    return (
      <BrutalBox
        testID={`level-row-${name}`}
        fill={active && !outlined ? 'a' : 'paper'}
        offset={2}
        style={styles.brutalRow}
        boxStyle={[
          styles.brutalBox,
          done && !outlined && { backgroundColor: colors.successFill },
          tone ? { borderColor: tone, borderWidth: look === 'radio' || look === 'race' ? 3 : 2 } : null,
        ]}
        onPress={onPress}
      >
        <View style={styles.topLine}>
          <Text style={[styles.label, { color: ink, fontWeight: '500', textTransform: 'uppercase' }, softTitleStyle(g)]}>{`${name} · ${label}`}</Text>
          {(active || done) && <Text testID={done ? `level-row-done-${name}` : undefined} style={[styles.check, done && styles.doneCheck, { color: ink }]}>✓</Text>}
        </View>
        <ProgressBar testID={`level-row-bar-${name}`} pct={pct} brutalStyle={styles.bar} brutalTone={tone} trackStyle={styles.bar} trackColor={colors.background} fillStyle={styles.fill} fillColor={colors.tint} />
        <Text style={[styles.progress, { color: muted }]}>
          {introduced > 0 ? s.pcic.levelRowIntroduced(introduced, total) : s.pcic.levelNotStarted}
        </Text>
      </BrutalBox>
    );
  }
  return (
    <Pressable
      style={[styles.row, done
        ? { backgroundColor: colors.successFill, borderColor: colors.successFill }
        : { backgroundColor: colors.card, borderColor: active ? colors.tint : 'transparent' }]}
      onPress={onPress}
    >
      <View style={styles.topLine}>
        <View style={[styles.badge, { backgroundColor: colors.tint }]}>
          <Text style={styles.badgeText}>{name}</Text>
        </View>
        <Text style={[styles.label, { color: done ? ON_FILL : colors.text }]}>{label}</Text>
        {(active || done) && <Text testID={done ? `level-row-done-${name}` : undefined} style={[styles.check, done && styles.doneCheck, { color: done ? ON_FILL : colors.tintText }]}>✓</Text>}
      </View>
      <ProgressBar testID={`level-row-bar-${name}`} pct={pct} brutalStyle={styles.bar} trackStyle={styles.bar} trackColor={colors.background} fillStyle={styles.fill} fillColor={colors.tint} />
      <Text style={[styles.progress, { color: done ? ON_FILL : colors.tabIconDefault }]}>
        {introduced > 0 ? s.pcic.levelRowIntroduced(introduced, total) : s.pcic.levelNotStarted}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    borderRadius: 14,
    borderWidth: 2,
    padding: 14,
    marginBottom: 10,
  },
  brutalRow: { marginBottom: 10 },
  brutalBox: { padding: 12 },
  bar: { marginBottom: 6 },
  topLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  label: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
  },
  check: {
    fontSize: 18,
    fontWeight: '700',
  },
  doneCheck: {
    fontSize: 28,
    lineHeight: 30,
  },
  fill: {
    height: '100%',
    borderRadius: 3,
  },
  progress: {
    fontSize: 12,
  },
});
