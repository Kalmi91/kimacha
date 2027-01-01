import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing } from '@/constants/Theme';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';
import { useModalInsets } from '@/lib/useModalInsets';

// A tap on a grammar word of a test question (Kálmán 2027-01-01): the meaning in a window, which also says that the task
// counts as wrong from now on.
export default function TermPopup({ definition, onClose }: { definition: string; onClose: () => void }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const modalInsets = useModalInsets();
  const s = t().grammar;
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: colors.overlay }, modalInsets.overlay(spacing.lg)]}>
        <View testID="exam-term-popup" accessibilityViewIsModal style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text testID="exam-term-counts" style={[styles.counts, { color: colors.dangerText }]}>{s.termCounts}</Text>
          <Text testID="exam-term-definition" style={[styles.definition, { color: colors.text }]}>{definition}</Text>
          <Pressable testID="exam-term-ok" accessibilityRole="button" style={[styles.button, { backgroundColor: colors.tint }]} onPress={onClose}>
            <Text style={[styles.buttonText, { color: colors.onTint }]}>{s.termOk}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  card: { width: '100%', maxWidth: 420, padding: spacing.lg, gap: spacing.md, borderRadius: radius.lg, borderWidth: 1 },
  counts: { fontSize: fontSize.lg, fontWeight: fontWeight.bold, textAlign: 'center' },
  definition: { fontSize: fontSize.md, textAlign: 'center' },
  button: { paddingVertical: spacing.md, paddingHorizontal: spacing.md, borderRadius: radius.md, alignItems: 'center' },
  buttonText: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
});
