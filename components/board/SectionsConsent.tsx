import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, lineHeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { pushBoardNow } from '@/lib/cloud/boardSync';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';
import { loadSectionsConsent, saveSectionsConsent } from '@/lib/usageSectionsDb';

// Asks a player who joined before the join form mentioned it whether the minutes per part of the app may go to the server.
// Nothing shows once there is an answer, and nothing is sent before a yes (lib/cloud/boardSync.ts).
export default function SectionsConsent() {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const s = t().board;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let mounted = true;
    loadSectionsConsent()
      .then((consent) => mounted && setOpen(consent === null))
      .catch(() => {
        // unread means unanswered: nothing is sent, and the next visit asks
      });
    return () => {
      mounted = false;
    };
  }, []);

  if (!open) return null;

  const answer = async (yes: boolean) => {
    setOpen(false);
    try {
      await saveSectionsConsent(yes);
      if (yes) await pushBoardNow();
    } catch {
      setOpen(true);
    }
  };

  return (
    <View testID="board-sections-ask" style={[styles.box, { borderColor: colors.tint }]}>
      <Text style={[styles.text, { color: colors.text }]}>{s.sectionsAsk}</Text>
      <View style={styles.row}>
        <Pressable testID="board-sections-no" accessibilityRole="button" onPress={() => void answer(false)} style={[styles.button, { borderColor: colors.tint }]}>
          <Text style={[styles.label, { color: colors.text }]}>{s.sectionsNo}</Text>
        </Pressable>
        <Pressable testID="board-sections-yes" accessibilityRole="button" onPress={() => void answer(true)} style={[styles.button, { borderColor: colors.tint, backgroundColor: colors.tint }]}>
          <Text style={[styles.label, { color: colors.onTint }]}>{s.sectionsYes}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { margin: spacing.sm, padding: spacing.md, gap: spacing.md, borderWidth: 1, borderRadius: radius.md },
  text: { fontSize: fontSize.sm, lineHeight: lineHeight.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  button: { flex: 1, minHeight: tapTarget, borderWidth: 1, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: fontSize.sm, fontWeight: fontWeight.bold },
});
