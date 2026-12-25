import { Pressable, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';

import { Text } from '@/components/KText';
import { BrutalBox } from '@/components/grammar/Brutal';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import type { Lang } from '@/lib/languagePair';
import { useTheme } from '@/lib/ThemeContext';

// The way to the board of letters from the Grammar tab, in the courses that have no lesson on the letters to hold it.
export default function SoundsEntry({ lang }: { lang: Lang }) {
  const colors = Colors[useTheme().theme];
  const g = useGrammarColors();
  const router = useRouter();
  const s = t().grammar;
  const open = () => router.push({ pathname: '/grammar/sounds', params: { lang } });
  const inner = (
    <>
      <Text variant="title" style={[styles.title, { color: colors.text }]}>{s.soundsTitle}</Text>
      <Text style={[styles.text, { color: colors.textMuted }]}>{s.soundsBlurb}</Text>
    </>
  );
  if (g.brutal) return <BrutalBox testID="grammar-sounds" fill="paper" accessibilityLabel={s.soundsTitle} boxStyle={styles.box} onPress={open}>{inner}</BrutalBox>;
  return (
    <Pressable testID="grammar-sounds" accessibilityRole="button" accessibilityLabel={s.soundsTitle} style={[styles.box, styles.classic, { backgroundColor: colors.card, borderColor: colors.border }]} onPress={open}>
      {inner}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { minHeight: tapTarget, padding: spacing.md, gap: spacing.xs },
  classic: { borderRadius: radius.lg, borderWidth: 1 },
  title: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
  text: { fontSize: fontSize.sm },
});
