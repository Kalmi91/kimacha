import { useState } from 'react';
import { Linking, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSegments } from 'expo-router';

import { Text } from '@/components/KText';
import { themedSheetStyle } from '@/components/grammar/Themed';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, lineHeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { useGrammarColors } from '@/lib/grammarColors';
import { useHuAccentIntroOpen } from '@/lib/huAccentIntro';
import { t } from '@/lib/i18n';
import { useLearnTip } from '@/lib/learnTips';
import { setTrail, trailAsked } from '@/lib/steps';
import { useTheme } from '@/lib/ThemeContext';
import { useModalInsets } from '@/lib/useModalInsets';
import { useWideDialog } from '@/lib/useWideLayout';

// Asks once whether the learner's steps may go to the developer in order (lib/steps.ts). Only over a tab screen and never in the first
// start. The two answers look the same; the back button is no answer, so the next start asks again.
export default function StepsSheet({ returning, waiting }: { returning: boolean; waiting: boolean }) {
  const [closed, setClosed] = useState(false);
  const segments = useSegments() as string[];
  const accentIntroOpen = useHuAccentIntroOpen();
  const tip = useLearnTip();
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const dialog = useWideDialog();
  const modalInsets = useModalInsets();
  if (closed || !returning || waiting || segments[0] !== '(tabs)' || accentIntroOpen || tip || trailAsked()) return null;
  const s = t().steps;
  const answer = (yes: boolean) => {
    setTrail(yes);
    setClosed(true);
  };
  return (
    <Modal transparent animationType="slide" onRequestClose={() => setClosed(true)}>
      <View style={[styles.overlay, dialog.overlay]}>
        <View testID="steps-sheet" style={[styles.sheet, { backgroundColor: colors.card }, themedSheetStyle(g), modalInsets.sheet(spacing.xl), dialog.box]}>
          <Text variant="title" style={[styles.title, { color: colors.text }]}>{s.title}</Text>
          <Text style={[styles.text, { color: colors.text }]}>{s.text}</Text>
          <Pressable testID="steps-more" accessibilityRole="link" onPress={() => void Linking.openURL(t().credits.privacyUrl)} style={styles.more}>
            <Text style={[styles.moreText, { color: colors.text }]}>{s.more}</Text>
          </Pressable>
          <View style={styles.row}>
            {([false, true] as const).map((yes) => (
              <Pressable key={String(yes)} testID={yes ? 'steps-yes' : 'steps-no'} accessibilityRole="button" onPress={() => answer(yes)} style={[styles.button, { borderColor: colors.tint }]}>
                <Text style={[styles.buttonText, { color: colors.text }]}>{yes ? s.yes : s.no}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: spacing.lg, paddingBottom: spacing.xl },
  title: { fontSize: fontSize.lg, lineHeight: lineHeight.lg, fontWeight: fontWeight.bold, textAlign: 'center', marginBottom: spacing.md },
  text: { fontSize: fontSize.md, lineHeight: lineHeight.md, textAlign: 'center' },
  more: { minHeight: tapTarget, alignItems: 'center', justifyContent: 'center' },
  moreText: { fontSize: fontSize.sm, textDecorationLine: 'underline' },
  row: { flexDirection: 'row', gap: spacing.sm },
  button: { flex: 1, minHeight: tapTarget, borderWidth: 1, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  buttonText: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
});
