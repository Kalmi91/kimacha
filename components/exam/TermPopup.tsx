import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing } from '@/constants/Theme';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';
import { useModalInsets } from '@/lib/useModalInsets';

// A tap on a grammar word of a test question (Kálmán 2027-01-01): a window asks first, because looking at the meaning makes the
// task count as wrong. Yes shows the meaning in the same window, No closes it and nothing is lost.
export default function TermPopup({ definition, shown, onShow, onClose }: { definition: string; shown: boolean; onShow: () => void; onClose: () => void }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const modalInsets = useModalInsets();
  const s = t().grammar;
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      {/* a tap outside closes it */}
      <Pressable testID="exam-term-outside" accessible={false} onPress={onClose} style={[styles.backdrop, { backgroundColor: colors.overlay }, modalInsets.overlay(spacing.lg)]}>
        <View testID="exam-term-popup" accessibilityViewIsModal onStartShouldSetResponder={() => true} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {shown ? (
            <>
              <Text testID="exam-term-definition" style={[styles.text, { color: colors.text }]}>{definition}</Text>
              <Pressable testID="exam-term-ok" accessibilityRole="button" style={[styles.button, { backgroundColor: colors.tint }]} onPress={onClose}>
                <Text style={[styles.buttonText, { color: colors.onTint }]}>{s.termOk}</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text testID="exam-term-ask" style={[styles.text, { color: colors.text }]}>{s.termAsk}</Text>
              <Text style={[styles.sure, { color: colors.text }]}>{s.termAskSure}</Text>
              <View style={styles.row}>
                <Pressable testID="exam-term-no" accessibilityRole="button" style={[styles.button, styles.half, { borderColor: colors.border }]} onPress={onClose}>
                  <Text style={[styles.buttonText, { color: colors.text }]}>{s.termNo}</Text>
                </Pressable>
                <Pressable testID="exam-term-yes" accessibilityRole="button" style={[styles.button, styles.half, { backgroundColor: colors.tint, borderColor: colors.tint }]} onPress={onShow}>
                  <Text style={[styles.buttonText, { color: colors.onTint }]}>{s.termYes}</Text>
                </Pressable>
              </View>
            </>
          )}
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  card: { width: '100%', maxWidth: 420, padding: spacing.lg, gap: spacing.md, borderRadius: radius.lg, borderWidth: 1 },
  text: { fontSize: fontSize.md, textAlign: 'center' },
  sure: { fontSize: fontSize.lg, fontWeight: fontWeight.bold, textAlign: 'center' },
  row: { flexDirection: 'row', gap: spacing.md },
  half: { flex: 1, borderWidth: 1 },
  button: { paddingVertical: spacing.md, paddingHorizontal: spacing.md, borderRadius: radius.md, alignItems: 'center' },
  buttonText: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
});
