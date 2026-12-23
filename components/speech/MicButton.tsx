import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';

// The big round microphone of the Speak tab with its label: a tap starts listening, a second one stops it.

interface Props {
  testID: string;
  listening: boolean;
  disabled?: boolean;
  onStart: () => void;
  onStop: () => void;
}

export default function MicButton({ testID, listening, disabled, onStart, onStop }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const sx = t().speechTab;
  const label = listening ? sx.listening : sx.pressToSpeak;
  return (
    <View style={styles.box}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={disabled}
        onPress={listening ? onStop : onStart}
        style={[styles.mic, { backgroundColor: listening ? colors.danger : colors.tint }]}
      >
        <Text style={styles.icon}>🎤</Text>
      </Pressable>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
    </View>
  );
}

const BIG = tapTarget * 2;

const styles = StyleSheet.create({
  box: { alignItems: 'center', gap: spacing.xs },
  mic: { width: BIG, height: BIG, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  icon: { fontSize: fontSize.xxl },
  label: { fontSize: fontSize.sm, fontWeight: fontWeight.semibold, textTransform: 'uppercase' },
});
