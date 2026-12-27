import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { BrutalBox } from '@/components/grammar/Brutal';
import { ProgressBar } from '@/components/grammar/Themed';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import type { ExamLevelStatus } from '@/lib/exam/unlock';

type ColorScheme = (typeof Colors)['light'];

// the exam row of the level picker sheet, under the level's row. Locked: a padlock + how much is
// missing (words, lessons); tapping leads to what is missing (word practice / grammar lessons),
// so there is never a "no data" caption without a button. Open: "Ready" + the saved result
// (passed or not, best score); tapping starts the exam.
type Props = {
  status: ExamLevelStatus;
  colors: ColorScheme;
  onStart: () => void;
  onPractice: () => void;
  onGrammar: () => void;
};

export default function ExamLevelRow({ status, colors, onStart, onPractice, onGrammar }: Props) {
  const s = t();
  const g = useGrammarColors();
  const { level, unlocked, total, learned, needed, missing, lessonDone, result } = status;

  const onPress = unlocked ? onStart : missing > 0 ? onPractice : onGrammar;
  const action = unlocked ? s.exam.start : missing > 0 ? s.exam.practiceWords : s.exam.openGrammar;
  const pct = needed > 0 ? Math.min(100, (learned / needed) * 100) : 0;

  const content = (
    <>
      <View style={styles.main}>
        <Text style={[styles.title, { color: colors.text }]}>
          {unlocked ? '' : '🔒 '}
          {s.exam.rowTitle(level)}
        </Text>
        {!unlocked && missing > 0 && (
          <Text testID="exam-row-words" style={[styles.meta, { color: colors.textMuted }]}>
            {s.exam.rowLocked(learned, needed, missing)}
          </Text>
        )}
        {!unlocked && !lessonDone && (
          <Text testID="exam-row-lesson" style={[styles.meta, { color: colors.textMuted }]}>
            {s.exam.rowNeedLesson(level)}
          </Text>
        )}
        {!unlocked && total > 0 && <ProgressBar testID="exam-row-bar" pct={pct} trackColor={colors.border} fillStyle={styles.fill} fillColor={colors.tint} />}
        {unlocked && (
          <Text testID="exam-row-ready" style={[styles.meta, { color: colors.textMuted }]}>
            {s.exam.rowReady}
            {result ? ` · ${result.passed ? s.exam.rowPassed(result.best) : s.exam.rowBest(result.best)}` : ''}
          </Text>
        )}
      </View>
      <Text style={[styles.action, { color: g.brutal ? colors.text : colors.tintText }]}>{action} ›</Text>
    </>
  );

  if (g.brutal) {
    return (
      <BrutalBox testID={`exam-row-${level}`} offset={2} style={styles.outer} boxStyle={styles.brutalBox} onPress={onPress}>
        {content}
      </BrutalBox>
    );
  }
  return (
    <Pressable
      testID={`exam-row-${level}`}
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border }]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  outer: { marginBottom: spacing.md },
  // flexWrap: with too little room beside the text the link goes under it, or the text is squeezed into a narrow column (360 dp)
  brutalBox: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md, padding: spacing.md },
  row: {
    minHeight: tapTarget,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  main: { flexGrow: 1, flexShrink: 1, flexBasis: 220, gap: spacing.xs },
  title: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  meta: { fontSize: fontSize.sm },
  fill: { height: '100%', borderRadius: radius.xs },
  action: { marginLeft: 'auto', fontSize: fontSize.sm, fontWeight: fontWeight.semibold },
});
