import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import { LineIcon } from '@/components/SpeakButton';
import { Card } from '@/components/grammar/Brutal';
import { ProgressBar, themedEdgeStyle } from '@/components/grammar/Themed';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { setGoal, type ListeningState } from '@/lib/listening/player';
import { GOAL_CHOICES, GOAL_MAX, GOAL_MIN, GOAL_STEP, secondsToday } from '@/lib/listening/progress';
import { useTheme } from '@/lib/ThemeContext';
import { useModalInsets } from '@/lib/useModalInsets';

// What was listened to today, out of the learner's own daily goal. A tap sets the goal (Kálmán 2027-01-02).
export default function GoalCard({ player }: { player: ListeningState }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const s = t().listening;
  const [open, setOpen] = useState(false);
  const seconds = secondsToday(player.day, new Date());
  const goal = player.goalMin;
  const reached = seconds >= goal * 60;
  const text = s.goal(Math.floor(seconds / 60), goal);
  return (
    <>
      <Pressable testID="listening-goal-card" accessibilityRole="button" accessibilityLabel={`${s.today}: ${text}. ${s.goalSet}`} onPress={() => setOpen(true)}>
        <Card classicStyle={styles.card} boxStyle={styles.box}>
          <View style={styles.row}>
            <Text style={[styles.label, styles.grow, { color: colors.text }]}>{reached ? `✓ ${s.goalDone}` : s.today}</Text>
            <Text testID="listening-goal" style={[styles.label, { color: colors.text }]}>{text}</Text>
            <LineIcon name={{ ios: 'pencil', android: 'edit', web: 'edit' }} color={colors.text} size={18} />
          </View>
          <ProgressBar testID="listening-goal-bar" pct={Math.min(100, (seconds / (goal * 60)) * 100)} trackColor={colors.border} fillColor={colors.tint} fillStyle={styles.fill} />
        </Card>
      </Pressable>
      {open && <GoalPopup goal={goal} onClose={() => setOpen(false)} />}
    </>
  );
}

function GoalPopup({ goal, onClose }: { goal: number; onClose: () => void }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const modalInsets = useModalInsets();
  const s = t().listening;
  const button = (id: string, face: string, label: string, on: boolean, disabled: boolean, onPress: () => void, wide = false) => (
    <Pressable
      key={id}
      testID={`listening-goal-${id}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, wide && styles.choice, themedEdgeStyle(g), { backgroundColor: on ? colors.tint : colors.card, borderColor: on ? colors.tint : colors.border }, disabled && styles.disabled]}
    >
      <Text style={[styles.face, { color: on ? colors.onTint : colors.text }]}>{face}</Text>
    </Pressable>
  );
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      {/* a tap outside closes it */}
      <Pressable testID="listening-goal-outside" accessible={false} onPress={onClose} style={[styles.backdrop, { backgroundColor: colors.overlay }, modalInsets.overlay(spacing.lg)]}>
        <View testID="listening-goal-popup" accessibilityViewIsModal onStartShouldSetResponder={() => true} style={[styles.popup, themedEdgeStyle(g), { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{s.goalSet}</Text>
          <View style={styles.stepper}>
            {button('less', `−${GOAL_STEP}`, s.goalMinutes(goal - GOAL_STEP), false, goal <= GOAL_MIN, () => setGoal(goal - GOAL_STEP))}
            <Text testID="listening-goal-value" style={[styles.value, { color: colors.text }]}>{s.goalMinutes(goal)}</Text>
            {button('more', `+${GOAL_STEP}`, s.goalMinutes(goal + GOAL_STEP), false, goal >= GOAL_MAX, () => setGoal(goal + GOAL_STEP))}
          </View>
          <View style={styles.choices}>{GOAL_CHOICES.map((n) => button(String(n), String(n), s.goalMinutes(n), n === goal, false, () => setGoal(n), true))}</View>
          <Pressable testID="listening-goal-ok" accessibilityRole="button" style={[styles.ok, themedEdgeStyle(g), { backgroundColor: colors.tint, borderColor: colors.tint }]} onPress={onClose}>
            <Text style={[styles.face, { color: colors.onTint }]}>{s.goalOk}</Text>
          </Pressable>
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
  // no radius: a boxed look brings its own corner
  box: { padding: spacing.lg, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  grow: { flex: 1 },
  label: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  fill: { height: '100%' },
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  popup: { width: '100%', maxWidth: 420, padding: spacing.lg, gap: spacing.lg, borderRadius: radius.lg, borderWidth: 1 },
  title: { fontSize: fontSize.lg, fontWeight: fontWeight.bold, textAlign: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  value: { flex: 1, fontSize: fontSize.xl, fontWeight: fontWeight.bold, textAlign: 'center' },
  choices: { flexDirection: 'row', gap: spacing.sm },
  choice: { flex: 1, minWidth: 0 },
  button: { minWidth: tapTarget + spacing.lg, minHeight: tapTarget, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  ok: { minHeight: tapTarget, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  face: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  disabled: { opacity: 0.4 },
});
