import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { BackButton, themedEdgeStyle } from '@/components/grammar/Themed';
import GameFrame from '@/components/practice/GameFrame';
import type { PcicTarget } from '@/data/pcic';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import type { TalkFocus } from '@/lib/speech/talk/types';
import { useTheme } from '@/lib/ThemeContext';

// S3 of the AI conversation (Settings and the past lists are links to other screens, role "link"; the tap count of R3 counts buttons): four choosers (the last one used is marked), one big Start, Settings and the past mistake lists. No typed field.

const FOCI: TalkFocus[] = ['words', 'mistakes', 'grammar', 'mixed'];

interface Props {
  target: PcicTarget;
  focus: TalkFocus;
  onFocus: (focus: TalkFocus) => void;
  onStart: () => void;
  onSettings: () => void;
  onLogs: () => void;
  onBack: () => void;
}

export default function SpeechTalkStart({ target, focus, onFocus, onStart, onSettings, onLogs, onBack }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const sx = t().speechTalk;
  const label: Record<TalkFocus, string> = { words: sx.focusWords, mistakes: sx.focusMistakes, grammar: sx.focusGrammar, mixed: sx.focusMixed };
  const top = (
    <View style={styles.top}>
      <BackButton testID="speech-talk-back" onPress={onBack} pressStyle={styles.backPress} arrowStyle={[styles.backArrow, { color: colors.text }]} />
      <Text style={[styles.topTitle, { color: colors.text }]}>{sx.title}</Text>
    </View>
  );
  return (
    <GameFrame
      testID="speech-talk-start"
      target={target}
      currentCard="speech-talk-start"
      hideLevelCounter
      top={top}
      dock={{ testID: 'speech-talk-go', tone: 'next', label: sx.start, onPress: onStart }}
    >
      <View style={styles.box}>
        <Text style={[styles.prompt, { color: colors.textMuted }]}>{sx.pickFocus}</Text>
        {FOCI.map((f) => {
          const selected = f === focus;
          return (
            <Pressable
              key={f}
              testID={`speech-talk-focus-${f}`}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onFocus(f)}
              style={[styles.chip, themedEdgeStyle(g), { backgroundColor: selected ? colors.tint : colors.card, borderColor: selected ? colors.tint : colors.border }]}
            >
              <Text style={[styles.chipText, { color: selected ? colors.onTint : colors.text }]}>{label[f]}</Text>
            </Pressable>
          );
        })}
        <View style={styles.links}>
          <Pressable testID="speech-talk-settings-open" accessibilityRole="link" onPress={onSettings} style={styles.link}>
            <Text style={[styles.linkText, { color: colors.text }]}>{sx.settings}</Text>
          </Pressable>
          <Pressable testID="speech-talk-logs-open" accessibilityRole="link" onPress={onLogs} style={styles.link}>
            <Text style={[styles.linkText, { color: colors.text }]}>{sx.pastLists}</Text>
          </Pressable>
        </View>
      </View>
    </GameFrame>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.xl, paddingTop: spacing.sm, paddingBottom: spacing.md },
  backPress: { minHeight: tapTarget, minWidth: tapTarget, justifyContent: 'center' },
  backArrow: { fontSize: fontSize.xxl },
  topTitle: { flex: 1, fontSize: fontSize.md, fontWeight: fontWeight.bold },
  box: { marginHorizontal: spacing.xl, paddingTop: spacing.md, gap: spacing.md },
  prompt: { fontSize: fontSize.sm, fontWeight: fontWeight.bold, textTransform: 'uppercase' },
  chip: { minHeight: tapTarget, borderRadius: radius.md, borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  links: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  link: { minHeight: tapTarget, justifyContent: 'center' },
  linkText: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  chipText: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold },
});
