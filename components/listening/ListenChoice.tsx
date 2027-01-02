import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { Text } from '@/components/KText';
import { Card } from '@/components/grammar/Brutal';
import { BackButton } from '@/components/grammar/Themed';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { useTheme } from '@/lib/ThemeContext';

/** One of the two ways into the Listening tab: the recordings with questions, or the long ones. */
export function ListenChoice({ testID, icon, title, text, onPress }: { testID: string; icon: SymbolViewProps['name']; title: string; text: string; onPress: () => void }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress}>
      <Card classicStyle={styles.card} boxStyle={styles.box}>
        <View style={[styles.icon, { backgroundColor: colors.tint }]}>
          <SymbolView name={icon} tintColor={colors.onTint} size={28} />
        </View>
        <View style={styles.text}>
          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
          <Text style={[styles.detail, { color: colors.textMuted }]}>{text}</Text>
        </View>
      </Card>
    </Pressable>
  );
}

/** The top of an opened choice: back to the two, and its name. */
export function ListenPartHead({ title, onBack }: { title: string; onBack: () => void }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  return (
    <View style={styles.head}>
      <BackButton testID="listening-part-back" onPress={onBack} pressStyle={styles.back} arrowStyle={[styles.arrow, { color: colors.text }]} />
      <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>{title}</Text>
    </View>
  );
}

const ICON = 52;

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  // no radius: a boxed look brings its own corner
  box: { padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  icon: { width: ICON, height: ICON, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: spacing.xs },
  title: { fontSize: fontSize.lg, fontWeight: fontWeight.bold },
  detail: { fontSize: fontSize.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: tapTarget },
  heading: { flex: 1, fontSize: fontSize.lg, fontWeight: fontWeight.bold },
  back: { minWidth: tapTarget, minHeight: tapTarget, alignItems: 'center', justifyContent: 'center' },
  arrow: { fontSize: fontSize.xxl },
});
