import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { legibleOn } from '@/constants/Skins';
import { fontSize, fontWeight, lineHeight, radius, spacing } from '@/constants/Theme';
import { Card } from '@/components/grammar/Brutal';
import { Badge } from '@/components/grammar/Themed';
import ExamButton from '@/components/exam/ExamButton';
import type { PcicLevel } from '@/data/pcic';
import { t } from '@/lib/i18n';
import { LEVEL_PCT, type ProgressLevel } from '@/lib/progressLevel';
import { useTheme } from '@/lib/ThemeContext';

// The Progress tab's level card (lib/progressLevel.ts): the learner's level and the three things the next one needs, each ticked when done.
type Props = {
  progress: ProgressLevel;
  /** Opens the exam of the next level. */
  onExam: (level: PcicLevel) => void;
};

export default function LevelCard({ progress, onExam }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const s = t().levelCard;
  const { level, next } = progress;

  const need = (testID: string, label: string, done: boolean, value: string, button?: ReactNode) => (
    <View key={testID} style={styles.need}>
      <View testID={testID} accessible accessibilityLabel={`${label}: ${done ? s.done : value}`} style={styles.what}>
        <Text style={[styles.tick, { color: done ? colors.successText : colors.textMuted }]}>{done ? '✓' : '○'}</Text>
        <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
        {value !== '' && <Text style={[styles.value, { color: colors.text }]}>{value}</Text>}
      </View>
      {button}
    </View>
  );

  return (
    <Card testID="level-card" classicStyle={styles.card} boxStyle={styles.box} style={styles.outer}>
      <View style={styles.head}>
        <Badge
          testID="level-card-badge"
          label={level ?? '0'}
          rotate={-4}
          brutalTextStyle={styles.stickerText}
          classicStyle={[styles.badge, { backgroundColor: legibleOn('#38BDF8', '#FFFFFF') }]}
          classicTextStyle={styles.badgeText}
        />
        <Text testID="level-card-headline" style={[styles.headline, { color: colors.text }]}>{next ? s.upNext(next.level) : s.top}</Text>
      </View>
      {next && (
        <>
          {need(
            'level-card-words',
            s.words(LEVEL_PCT) + (next.wordsMet ? ` · ${s.met(next.wordsMet)}` : ''),
            next.wordsNeeded > 0 && next.wordsKnown >= next.wordsNeeded,
            `${Math.min(next.wordsKnown, next.wordsNeeded)} / ${next.wordsNeeded}`,
          )}
          {need(
            'level-card-grammar',
            s.grammar(LEVEL_PCT),
            next.grammarNeeded > 0 && next.grammarDone >= next.grammarNeeded,
            `${Math.min(next.grammarDone, next.grammarNeeded)} / ${next.grammarNeeded}`,
          )}
          {need(
            'level-card-test', s.test, !!next.examPassed, '',
            next.examPassed ? null : <View><ExamButton testID="level-card-exam" label={s.takeTest(next.level)} onPress={() => onExam(next.level)} /></View>,
          )}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  outer: { marginBottom: spacing.lg },
  card: { borderRadius: radius.lg, padding: spacing.md, gap: spacing.xs },
  box: { padding: spacing.md, gap: spacing.xs },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.xs },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.sm },
  badgeText: { color: '#FFFFFF', fontSize: fontSize.sm, fontWeight: '800' },
  // the Sticker sets its own text colour for the palette's fill; only the size is ours.
  stickerText: { fontSize: fontSize.sm },
  headline: { fontSize: fontSize.md, lineHeight: lineHeight.md, fontWeight: fontWeight.bold, flexShrink: 1 },
  need: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  what: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  tick: { width: 18, fontSize: fontSize.md, lineHeight: lineHeight.md, fontWeight: fontWeight.bold },
  label: { flex: 1, fontSize: fontSize.sm, lineHeight: lineHeight.sm },
  value: { fontSize: fontSize.sm, lineHeight: lineHeight.sm, fontWeight: fontWeight.bold },
});
