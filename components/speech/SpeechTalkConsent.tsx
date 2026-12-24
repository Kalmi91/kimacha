import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { themedEdgeStyle } from '@/components/grammar/Themed';
import GameFrame from '@/components/practice/GameFrame';
import type { PcicTarget } from '@/data/pcic';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';

// The one-time notice before the learner's words go to an AI: the spoken talk and the written chat each show their own text.
export default function SpeechTalkConsent({ target, text, onAccept }: { target: PcicTarget; text: string; onAccept: () => void }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const sx = t().speechTalk;
  const [adult, setAdult] = useState(false);
  return (
    <GameFrame
      testID="speech-talk-consent-screen"
      target={target}
      currentCard="speech-talk-consent"
      hideLevelCounter
      dock={{ testID: 'speech-talk-consent-next', tone: 'next', label: sx.next, disabled: !adult, onPress: onAccept }}
    >
      <View style={styles.box}>
        <Text testID="speech-talk-consent" style={[styles.text, { color: colors.text }]}>{text}</Text>
        <Pressable
          testID="speech-talk-adult"
          accessibilityRole="checkbox"
          accessibilityState={{ checked: adult }}
          onPress={() => setAdult((v) => !v)}
          style={[styles.check, themedEdgeStyle(g), { borderColor: colors.border, backgroundColor: adult ? colors.tint : colors.card }]}
        >
          <Text style={[styles.checkText, { color: adult ? colors.onTint : colors.text }]}>{`${adult ? '☑' : '☐'} ${sx.consentCheck}`}</Text>
        </Pressable>
      </View>
    </GameFrame>
  );
}

const styles = StyleSheet.create({
  box: { marginHorizontal: spacing.xl, paddingTop: spacing.lg, gap: spacing.lg },
  text: { fontSize: fontSize.lg },
  check: { minHeight: tapTarget, borderRadius: radius.md, borderWidth: 2, justifyContent: 'center', paddingHorizontal: spacing.md },
  checkText: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold },
});
