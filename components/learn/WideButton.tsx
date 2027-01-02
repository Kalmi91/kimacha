import { StyleSheet } from 'react-native';

import type { BrutalFill } from '@/components/grammar/Brutal';
import { ActionButton } from '@/components/grammar/Themed';
import Colors from '@/constants/Colors';
import { useTheme } from '@/lib/ThemeContext';
import { styles as pcicStyles } from './pcicStyles';

/** A full-width button of the done screen. */
export default function WideButton({ testID, label, onPress, fill }: { testID: string; label: string; onPress: () => void; fill: BrutalFill }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  return (
    <ActionButton
      testID={testID}
      label={label}
      onPress={onPress}
      fill={fill}
      classicStyle={[pcicStyles.checkBtn, styles.button, { backgroundColor: colors.tint }]}
      classicTextStyle={[pcicStyles.checkBtnText, { color: colors.onTint }]}
    />
  );
}

const styles = StyleSheet.create({
  button: { marginTop: 0 },
});
