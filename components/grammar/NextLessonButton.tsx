import { Pressable, StyleSheet } from 'react-native';

import { Text } from '@/components/KText';
import { BrutalBox, softTitleStyle } from '@/components/grammar/Brutal';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';

// The way on from the Grammar tab (both skins): one button that opens the next lesson of the selected level.
export default function NextLessonButton({ title, resume, onPress }: { title: string; resume: boolean; onPress: () => void }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const s = t().grammar;
  const label = resume ? s.resumeLesson(title) : s.nextLesson(title);
  if (g.brutal) {
    return (
      <BrutalBox testID="grammar-next-lesson" fill="a" slanted boxStyle={styles.box} accessibilityLabel={label} onPress={onPress}>
        <Text style={[styles.text, { color: g.onFill }, softTitleStyle(g)]}>{label}</Text>
      </BrutalBox>
    );
  }
  return (
    <Pressable
      testID="grammar-next-lesson"
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.box, styles.classic, { backgroundColor: colors.tint }]}
      onPress={onPress}
    >
      <Text style={[styles.text, { color: colors.onTint }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { minHeight: tapTarget, justifyContent: 'center', paddingVertical: spacing.sm, paddingHorizontal: spacing.md },
  classic: { borderRadius: radius.md },
  text: { fontSize: fontSize.md, fontWeight: fontWeight.bold, textAlign: 'center' },
});
