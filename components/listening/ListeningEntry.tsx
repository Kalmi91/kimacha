import { Pressable, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { Text } from '@/components/KText';
import { LineIcon } from '@/components/SpeakButton';
import { themedEdgeStyle } from '@/components/grammar/Themed';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';

// The way to the Listening screen (app/listening.tsx): it stands in front of the Practice tab's mode chips and does not scroll away
// with them.
export default function ListeningEntry() {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  return (
    <Pressable
      testID="practice-listening"
      accessibilityRole="link"
      onPress={() => router.push('/listening')}
      style={[styles.entry, themedEdgeStyle(g), { backgroundColor: colors.card, borderColor: colors.tint }]}
    >
      <LineIcon name={{ ios: 'headphones', android: 'headphones', web: 'headphones' }} color={colors.text} size={20} />
      <Text style={[styles.label, { color: colors.text }]}>{t().listening.title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  entry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: tapTarget,
    marginLeft: spacing.xl,
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  label: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
});
