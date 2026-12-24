import { StyleSheet, View } from 'react-native';

import { ActionButton } from '@/components/grammar/Themed';
import TroubleCat from '@/components/TroubleCat';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { t } from '@/lib/i18n';
import { ThemeProvider, useTheme } from '@/lib/ThemeContext';

function Content({ onRetry }: { onRetry: () => void }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.cat}>
        <TroubleCat testID="app-trouble" detail={t().settings.diagnostics.renderError} />
      </View>
      <ActionButton
        testID="app-trouble-retry"
        label={t().trouble.retry}
        onPress={onRetry}
        brutalStyle={styles.button}
        classicStyle={[styles.button, styles.classicButton, { backgroundColor: colors.tint }]}
        classicTextStyle={[styles.classicButtonText, { color: colors.onTint }]}
      />
    </View>
  );
}

/** The whole screen when the app itself broke. It stands outside the app's providers, so it reads the look on its own. */
export default function TroubleScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <ThemeProvider>
      <Content onRetry={onRetry} />
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.lg },
  cat: { width: '100%', maxWidth: 360 },
  button: { width: '100%', maxWidth: 360 },
  classicButton: { minHeight: tapTarget, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl },
  classicButtonText: { fontSize: fontSize.lg, fontWeight: fontWeight.bold },
});
