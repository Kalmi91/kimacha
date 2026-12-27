import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import TroubleCat from '@/components/TroubleCat';
import Colors from '@/constants/Colors';
import { spacing } from '@/constants/Theme';
import { t } from '@/lib/i18n';
import { useSpeechStatus } from '@/lib/speechStatus';
import { useTheme } from '@/lib/ThemeContext';
import { useMissingShown } from '@/lib/webSoundHint';

// A read-aloud that could not be heard, said for six seconds. In the flow above the navigator, as the "+1 minute" message
// (components/UsageToast.tsx): the screen gets that much shorter, so no title or number is covered (it lay on the Words page's counts).
// Not shown while the card in front says the same itself (components/learn/WebSoundHint.tsx).
export default function SpeechFeedback() {
  const { error } = useSpeechStatus();
  const [dismissed, setDismissed] = useState<typeof error>(null);
  const { theme } = useTheme();
  const saidByCard = useMissingShown();
  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setDismissed(error), 6000);
    return () => clearTimeout(timer);
  }, [error]);
  if (!error || error === dismissed || (saidByCard && error.phase !== 'failed')) return null;
  const colors = Colors[theme];
  return (
    <View testID="speech-feedback-overlay" pointerEvents="none" style={[styles.toast, { backgroundColor: colors.card }]}>
      {error.phase === 'failed' ? (
        <TroubleCat testID="speech-feedback" detail={t().audio.failed} small />
      ) : (
        // a missing voice or engine is for the learner to install
        <Text testID="speech-feedback" accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.text, { color: colors.dangerText }]}>
          {t().audio[error.phase]}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  toast: { alignSelf: 'center', maxWidth: '90%', padding: spacing.sm },
  text: { textAlign: 'center' },
});
