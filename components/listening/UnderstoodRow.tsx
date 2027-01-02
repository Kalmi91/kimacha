import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import { themedEdgeStyle } from '@/components/grammar/Themed';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { rateUnderstood } from '@/lib/listening/player';
import { UNDERSTOOD_STEPS, type Understood } from '@/lib/listening/progress';
import { useTheme } from '@/lib/ThemeContext';

/** The detail of a recording's row ("5:29 · 75%"), with what the learner said about it. Short: on a phone it stands beside the title. */
export const withUnderstood = (detail: string, percent: number | undefined): string =>
  percent === undefined ? detail : [detail, `${percent}%`].filter(Boolean).join(' · ');

// "How much did you understand?" (Kálmán 2027-01-02), for audiobooks only: the other recordings have questions. It always stands at the bottom of the player's card, so nothing moves when a
// part ends and the next one goes on, with the phone locked too: it then asks about the one that ended, until it is answered
// there or the learner picks another recording. Before that it is about what is playing.
export default function UnderstoodRow({ understood, track }: { understood: Understood; track: { id: string; title: string } }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const { id, title } = understood.heard ?? track;
  const given = understood.percents[id];
  const asks = understood.heard !== null && given === undefined;
  return (
    <View testID="listening-understood" style={styles.all}>
      <View>
        <Text style={[styles.ask, { color: colors.text }]}>{t().listening.understoodAsk}</Text>
        <Text testID="listening-understood-of" numberOfLines={1} style={[styles.of, { color: colors.textMuted }]}>{title}</Text>
      </View>
      <View style={styles.steps}>
        {UNDERSTOOD_STEPS.map((step) => {
          const on = step === given;
          return (
            <Pressable
              key={step}
              testID={`listening-understood-${step}`}
              accessibilityRole="button"
              accessibilityLabel={t().listening.understood(step)}
              accessibilityState={{ selected: on }}
              onPress={() => rateUnderstood(id, step)}
              style={[styles.step, themedEdgeStyle(g), { backgroundColor: on ? colors.tint : colors.card, borderColor: on || asks ? colors.tint : colors.border }]}
            >
              <Text numberOfLines={1} style={[styles.stepText, { color: on ? colors.onTint : colors.text }]}>{`${step}%`}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: spacing.sm },
  ask: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  of: { fontSize: fontSize.sm },
  steps: { flexDirection: 'row', gap: spacing.xs },
  step: { flex: 1, minHeight: tapTarget, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: fontSize.sm, fontWeight: fontWeight.semibold },
});
