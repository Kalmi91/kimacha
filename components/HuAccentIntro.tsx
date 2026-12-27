import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, spacing } from '@/constants/Theme';
import { closeHuAccentIntro, useHuAccentIntroOpen } from '@/lib/huAccentIntro';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';
import { useModalInsets } from '@/lib/useModalInsets';

// One-time explanation of the "Accents count" switch for Hungarian learners (lib/huAccentIntro.ts).
export default function HuAccentIntro() {
  const open = useHuAccentIntroOpen();
  const { theme } = useTheme();
  const modalInsets = useModalInsets();
  const router = useRouter();
  const s = t();
  if (!open) return null;
  const colors = Colors[theme];
  const where = `${s.settings.folders.learning} › ${s.settings.strictAccents}`;
  return (
    <Modal transparent animationType="fade" onRequestClose={closeHuAccentIntro}>
      <View style={[styles.backdrop, modalInsets.overlay(spacing.lg)]}>
        <View testID="hu-accent-intro" style={[styles.card, { backgroundColor: colors.card }]}>
          <Text style={[styles.title, { color: colors.text }]}>{s.huAccentIntro.title}</Text>
          <Text style={[styles.body, { color: colors.text }]}>{s.huAccentIntro.body(where)}</Text>
          <Pressable
            testID="hu-accent-intro-lesson"
            accessibilityRole="button"
            style={[styles.button, { backgroundColor: colors.tint }]}
            onPress={() => {
              closeHuAccentIntro();
              router.push('/grammar/kiejtes-abc' as never);
            }}
          >
            <Text style={[styles.buttonText, { color: colors.onTint }]}>{s.huAccentIntro.lesson}</Text>
          </Pressable>
          <Pressable testID="hu-accent-intro-close" accessibilityRole="button" style={styles.button} onPress={closeHuAccentIntro}>
            <Text style={[styles.buttonText, { color: colors.text }]}>{s.huAccentIntro.close}</Text>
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
