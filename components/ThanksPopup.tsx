import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, radius, spacing } from '@/constants/Theme';
import { t } from '@/lib/i18n';
import { markThanksSeen, thanksDue, thanksFor } from '@/lib/thanksPopup';
import { useTheme } from '@/lib/ThemeContext';
import { useModalInsets } from '@/lib/useModalInsets';

// One-time thank-you for the feedback of this version's testers (lib/thanksPopup.ts). `waiting` is true while another
// first-run screen (onboarding, placement) is on top: the popup comes after it, never over it.
export default function ThanksPopup({ waiting, onClose }: { waiting: boolean; onClose?: () => void }) {
  const [closed, setClosed] = useState(false);
  const { theme } = useTheme();
  const modalInsets = useModalInsets();
  const s = t();
  const entry = thanksFor();
  if (closed || waiting || !entry || !thanksDue()) return null;
  const colors = Colors[theme];
  const close = () => {
    markThanksSeen();
    setClosed(true);
    onClose?.();
  };
  return (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <View style={[styles.backdrop, { backgroundColor: colors.overlay }, modalInsets.overlay(spacing.lg)]}>
        <View testID="thanks-popup" style={[styles.card, { backgroundColor: colors.card }]}>
          <ScrollView>
            <Text style={[styles.title, { color: colors.text }]}>{s.thanksPopup.title}</Text>
            <Text style={[styles.heading, { color: colors.text }]}>{s.thanksPopup.update}</Text>
            <Text testID="thanks-update" style={[styles.names, { color: colors.text }]}>{entry.update.join(', ')}</Text>
            <Text style={[styles.heading, { color: colors.text }]}>{s.thanksPopup.earlier}</Text>
            <Text testID="thanks-earlier" style={[styles.names, { color: colors.text }]}>{entry.earlier.join(', ')}</Text>
          </ScrollView>
          <Pressable testID="thanks-popup-close" accessibilityRole="button" style={[styles.button, { backgroundColor: colors.tint }]} onPress={close}>
            <Text style={[styles.buttonText, { color: colors.onTint }]}>{s.thanksPopup.close}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  card: { width: '100%', maxWidth: 420, maxHeight: '90%', padding: spacing.lg, borderRadius: radius.md },
  title: { fontSize: fontSize.lg, fontWeight: '700', marginBottom: spacing.sm },
  heading: { fontSize: fontSize.md, fontWeight: '600', marginTop: spacing.sm, marginBottom: spacing.xs },
  names: { fontSize: fontSize.md, marginBottom: spacing.sm },
  button: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.sm, alignItems: 'center', marginTop: spacing.md },
  buttonText: { fontSize: fontSize.md, fontWeight: '600' },
});
