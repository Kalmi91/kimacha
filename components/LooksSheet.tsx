import { useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter, useSegments } from 'expo-router';

import { Text } from '@/components/KText';
import { ActionButton, themedSheetStyle } from '@/components/grammar/Themed';
import { useWideDialog } from '@/lib/useWideLayout';
import Colors from '@/constants/Colors';
import { LOOK_ART } from '@/constants/lookArt';
import { SKINS } from '@/constants/Skins';
import { fontSize, fontWeight, lineHeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { grammarColorsFor, useGrammarColors } from '@/lib/grammarColors';
import { useHuAccentIntroOpen } from '@/lib/huAccentIntro';
import { t } from '@/lib/i18n';
import { useLearnTip } from '@/lib/learnTips';
import { isLooksSheetDue, markLooksSheetSeen } from '@/lib/looksSheet';
import { themeKeyFor } from '@/lib/skinTheme';
import { useTheme } from '@/lib/ThemeContext';
import { useModalInsets } from '@/lib/useModalInsets';
import { openVotePage } from '@/lib/voteLink';

// Each little picture with the skin it belongs to: its tile has that look's own ground, so a white drawing does not
// vanish on a light sheet.
const LOOKS = [['night', 'night'], ['line', 'vonal'], ['sweet', 'edes'], ['radio', 'radio']] as const;

// The one-time "Four new looks" sheet (lib/looksSheet.ts). Only over a tab screen, so never over a running lesson or
// exam, nor in the first start; `returning` is false for a new user, `waiting` while something else comes first.
// Every way of closing it marks it as seen. The pictures are mounted only while it is open.
export default function LooksSheet({ returning, waiting }: { returning: boolean; waiting: boolean }) {
  const [closed, setClosed] = useState(false);
  const segments = useSegments() as string[];
  const accentIntroOpen = useHuAccentIntroOpen();
  const tip = useLearnTip();
  if (closed || !returning || waiting || segments[0] !== '(tabs)' || accentIntroOpen || tip || !isLooksSheetDue()) return null;
  return (
    <Sheet
      onClose={() => {
        markLooksSheetSeen();
        setClosed(true);
      }}
    />
  );
}

function Sheet({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const dialog = useWideDialog();
  const modalInsets = useModalInsets();
  const s = t();
  const names = s.skins.names;
  const button = (testID: string, label: string, onPress: () => void) => (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress} style={styles.button}>
      <Text style={[styles.buttonText, { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <Pressable testID="looks-sheet-backdrop" accessible={false} style={[styles.overlay, dialog.overlay]} onPress={onClose}>
        {/* swallows the tap, so only the area around the sheet closes it */}
        <Pressable testID="looks-sheet" accessible={false} style={[styles.sheet, { backgroundColor: colors.card }, themedSheetStyle(g), modalInsets.sheet(spacing.xl), dialog.box]} onPress={() => {}}>
          <ScrollView showsVerticalScrollIndicator={false}>
            <Text variant="title" style={[styles.title, { color: colors.text }]}>{s.looksNews.title}</Text>
            <View style={styles.pictures}>
              {LOOKS.map(([look, skin]) => (
                <View
                  key={look}
                  testID={`looks-sheet-tile-${look}`}
                  style={[styles.picture, { backgroundColor: grammarColorsFor(themeKeyFor(skin, SKINS[skin].modes[0], 'brand')).bg }]}
                >
                  <Image testID={`looks-sheet-art-${look}`} source={LOOK_ART[look].source} resizeMode="contain" style={styles.art} accessible={false} />
                </View>
              ))}
            </View>
            <Text testID="looks-sheet-body" style={[styles.text, { color: colors.text }]}>{s.looksNews.body(names.night, names.vonal, names.edes, names.radio)}</Text>
            <Text style={[styles.text, { color: colors.text }]}>{s.looksNews.thanks}</Text>
          </ScrollView>
          {/* the main button is the app's push button: square and framed under Neo-brutal */}
          <ActionButton
            testID="looks-sheet-see"
            label={s.looksNews.see}
            fill="a"
            onPress={() => { onClose(); router.push('/themes'); }}
            brutalStyle={styles.brutalMain}
            classicStyle={[styles.button, { backgroundColor: colors.tint }]}
            classicTextStyle={[styles.buttonText, { color: colors.onTint }]}
          />
          {button('looks-sheet-vote', s.looksNews.tell, () => { onClose(); openVotePage(); })}
          {button('looks-sheet-close', s.looksNews.close, onClose)}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: spacing.lg, paddingBottom: spacing.xl, maxHeight: '90%' },
  title: { fontSize: fontSize.lg, lineHeight: lineHeight.lg, fontWeight: fontWeight.bold, textAlign: 'center', marginBottom: spacing.md },
  pictures: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  picture: { flex: 1, height: 64, padding: spacing.xs, borderRadius: radius.md },
  art: { width: '100%', height: '100%' },
  text: { fontSize: fontSize.md, lineHeight: lineHeight.md, textAlign: 'center', marginBottom: spacing.sm },
  button: { minHeight: tapTarget, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md, marginTop: spacing.xs },
  brutalMain: { marginTop: spacing.xs },
  buttonText: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
});
