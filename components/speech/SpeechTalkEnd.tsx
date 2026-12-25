import { Pressable, Share, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { themedEdgeStyle } from '@/components/grammar/Themed';
import GameFrame from '@/components/practice/GameFrame';
import type { PcicTarget } from '@/data/pcic';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import type { TalkLog } from '@/lib/speech/talk/session';
import { useTheme } from '@/lib/ThemeContext';

// S5 of the AI conversation: María's summary, the list of mistakes (here the correct sentence is shown), the practised words, Copy, Back.

interface Props {
  target: PcicTarget;
  log: TalkLog;
  onBack: () => void;
}

// The list as text (Share.share: there is no clipboard package, the Android share sheet has "Copy").
export function talkListText(log: TalkLog, labels: { palabras: string }): string {
  const rows = log.errors.map((e) => `${e.wrong} | ${e.meant} | ${e.correct} | ${e.why}`);
  const words = log.words.length ? `${labels.palabras} ${log.words.join(', ')}` : '';
  return [log.summary, ...rows, words].filter((x) => x).join('\n');
}

export default function SpeechTalkEnd({ target, log, onBack }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const sx = t().speechTalk;
  const copy = () => {
    void Share.share({ message: talkListText(log, sx) });
  };
  return (
    <GameFrame testID="speech-talk-end-screen" target={target} currentCard="speech-talk-end" hideLevelCounter>
      <View style={styles.box}>
        <Text style={[styles.title, { color: colors.text }]}>{sx.endTitle}</Text>
        {log.summary !== '' && <Text testID="speech-talk-summary" style={[styles.text, { color: colors.text }]}>{log.summary}</Text>}
        {log.errors.length === 0 && <Text testID="speech-talk-no-errors" style={[styles.text, { color: colors.textMuted }]}>{sx.noErrors}</Text>}
        {log.errors.map((e, i) => {
          const { correct: fixed } = e;
          return (
          <View key={i} testID={`speech-talk-err-${i}`} style={[styles.row, themedEdgeStyle(g), { borderColor: colors.border, backgroundColor: colors.card }]}>
            <Text style={[styles.cell, { color: colors.dangerText }]}>{`${sx.colWrong}: ${e.wrong}`}</Text>
            <Text style={[styles.cell, { color: colors.text }]}>{`${sx.colMeant}: ${e.meant}`}</Text>
            <Text style={[styles.cell, { color: colors.text }]}>{`${sx.colRight}: ${fixed}`}</Text>
            <Text style={[styles.cell, { color: colors.textMuted }]}>{`${sx.colWhy}: ${e.why}`}{e.resolved ? ` ${sx.solved}` : ''}</Text>
          </View>
          );
        })}
        {log.words.length > 0 && <Text testID="speech-talk-palabras" style={[styles.text, { color: colors.text }]}>{`${sx.palabras} ${log.words.join(', ')}`}</Text>}
        <Pressable testID="speech-talk-copy" accessibilityRole="button" onPress={copy} style={[styles.button, themedEdgeStyle(g), { borderColor: colors.border, backgroundColor: colors.card }]}>
          <Text style={[styles.buttonText, { color: colors.text }]}>{sx.copy}</Text>
        </Pressable>
        <Pressable testID="speech-talk-done-back" accessibilityRole="button" onPress={onBack} style={[styles.button, { backgroundColor: colors.tint }]}>
          <Text style={[styles.buttonText, { color: colors.onTint }]}>{sx.back}</Text>
        </Pressable>
      </View>
    </GameFrame>
  );
}

const styles = StyleSheet.create({
  box: { marginHorizontal: spacing.xl, paddingTop: spacing.md, gap: spacing.md },
  title: { fontSize: fontSize.xl, fontWeight: fontWeight.bold },
  text: { fontSize: fontSize.md },
  row: { borderWidth: 2, borderRadius: radius.md, padding: spacing.md, gap: spacing.xs },
  cell: { fontSize: fontSize.md },
  button: { minHeight: tapTarget, borderRadius: radius.md, borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  buttonText: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
});
