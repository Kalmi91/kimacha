import { useRouter } from 'expo-router';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, spacing } from '@/constants/Theme';
import { useHuAccentIntroOpen } from '@/lib/huAccentIntro';
import { t } from '@/lib/i18n';
import { learnTipBody } from '@/lib/learnTipText';
import { closeLearnTip, turnOffLearnTips, useLearnTip } from '@/lib/learnTips';
import { useTheme } from '@/lib/ThemeContext';
import { useModalInsets } from '@/lib/useModalInsets';

// The one-time tips of the Words screen for Hungarian learners (lib/learnTips.ts). The texts name the buttons
// with the labels the learner really sees on the typing card.
export default function LearnTip() {
  const tip = useLearnTip();
  const accentIntroOpen = useHuAccentIntroOpen();
  const { theme } = useTheme();
  const modalInsets = useModalInsets();
  const router = useRouter();
  const s = t();
  if (!tip || accentIntroOpen) return null;
  const colors = Colors[theme];
  const text = s.learnTips[tip];
  const body = learnTipBody(tip);
  return (
    <Modal transparent animationType="fade" onRequestClose={closeLearnTip}>
      <View style={[styles.backdrop, modalInsets.overlay(spacing.lg)]}>
        <View testID="learn-tip" style={[styles.card, { backgroundColor: colors.card }]}>
          <Text style={[styles.title, { color: colors.text }]}>{text.title}</Text>
          <Text style={[styles.body, { color: colors.text }]}>{body}</Text>
          {tip === 'abc' ? (
            <Pressable
              testID="learn-tip-abc-lesson"
              accessibilityRole="button"
              style={[styles.button, { backgroundColor: colors.tint }]}
              onPress={() => {
                closeLearnTip();
                router.push('/grammar/kiejtes-abc' as never);
              }}
            >
              <Text style={[styles.buttonText, { color: colors.onTint }]}>{s.learnTips.abc.button}</Text>
            </Pressable>
          ) : null}
          <Pressable
            testID="learn-tip-ok"
            accessibilityRole="button"
            style={tip === 'abc' ? styles.button : [styles.button, { backgroundColor: colors.tint }]}
            onPress={closeLearnTip}
          >
            <Text style={[styles.buttonText, { color: tip === 'abc' ? colors.text : colors.onTint }]}>{s.learnTips.ok}</Text>
          </Pressable>
          <Pressable testID="learn-tip-off" accessibilityRole="button" style={styles.button} onPress={turnOffLearnTips}>
            <Text style={[styles.buttonText, { color: colors.text }]}>{s.learnTips.off}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.5)', padding: spacing.lg },
  card: { width: '100%', maxWidth: 420, padding: spacing.lg, borderRadius: 12 },
  title: { fontSize: fontSize.lg, fontWeight: '700', marginBottom: spacing.sm },
  body: { fontSize: fontSize.md, marginBottom: spacing.md },
  button: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: 8, alignItems: 'center', marginTop: spacing.xs },
  buttonText: { fontSize: fontSize.md, fontWeight: '600' },
});
