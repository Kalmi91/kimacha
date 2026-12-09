import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { themedEdgeStyle } from '@/components/grammar/Themed';
import GameFrame from '@/components/practice/GameFrame';
import type { PcicTarget } from '@/data/pcic';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import type { TalkPrefs } from '@/lib/speech/talk/session';
import { useTheme } from '@/lib/ThemeContext';

// S3b of the AI conversation: the settings sheet over the start screen. Two choosers (model, voice), one switch (blind mode) and Close:
// five taps plus the past mistake lists, no typed field. Every change is handed up at once (the caller saves it).

interface Props {
  target: PcicTarget;
  prefs: TalkPrefs;
  onChange: (prefs: TalkPrefs) => void;
  onLogs: () => void;
  onClose: () => void;
}

export default function SpeechTalkSettings({ target, prefs, onChange, onLogs, onClose }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const sx = t().speechTalk;
  const chip = (testID: string, label: string, selected: boolean, onPress: () => void) => (
    <Pressable
      key={testID}
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, themedEdgeStyle(g), { backgroundColor: selected ? colors.tint : colors.card, borderColor: selected ? colors.tint : colors.border }]}
    >
      <Text style={[styles.chipText, { color: selected ? colors.onTint : colors.text }]}>{label}</Text>
    </Pressable>
  );
  return (
    <GameFrame
      testID="speech-talk-settings"
      target={target}
      currentCard="speech-talk-settings"
      hideLevelCounter
      dock={{ testID: 'speech-talk-settings-close', tone: 'next', label: sx.close, onPress: onClose }}
    >
      <View style={styles.box}>
        <Text style={[styles.prompt, { color: colors.textMuted }]}>{sx.setModel}</Text>
        <View style={styles.row}>
          {chip('speech-talk-model-fast', sx.modelFast, prefs.model === 'fast', () => onChange({ ...prefs, model: 'fast' }))}
          {chip('speech-talk-model-strong', sx.modelStrong, prefs.model === 'strong', () => onChange({ ...prefs, model: 'strong' }))}
        </View>
        <Text style={[styles.prompt, { color: colors.textMuted }]}>{sx.setVoice}</Text>
        <View style={styles.row}>
          {chip('speech-talk-voice-better', sx.voiceBetter, prefs.voice === 'better', () => onChange({ ...prefs, voice: 'better' }))}
          {chip('speech-talk-voice-phone', sx.voicePhone, prefs.voice === 'phone', () => onChange({ ...prefs, voice: 'phone' }))}
        </View>
        <Text style={[styles.prompt, { color: colors.textMuted }]}>{sx.setBlind}</Text>
        {chip('speech-talk-blind-switch', prefs.blind ? sx.switchOn : sx.switchOff, prefs.blind, () => onChange({ ...prefs, blind: !prefs.blind }))}
        <Pressable testID="speech-talk-logs-open" accessibilityRole="button" onPress={onLogs} style={styles.link}>
          <Text style={[styles.linkText, { color: colors.text }]}>{sx.pastLists}</Text>
        </Pressable>
      </View>
    </GameFrame>
  );
}

const styles = StyleSheet.create({
  box: { marginHorizontal: spacing.xl, paddingTop: spacing.md, gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.md },
  prompt: { fontSize: fontSize.sm, fontWeight: fontWeight.bold, textTransform: 'uppercase' },
  chip: { flex: 1, minHeight: tapTarget, borderRadius: radius.md, borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  chipText: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold },
  link: { minHeight: tapTarget, justifyContent: 'center' },
  linkText: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
});
