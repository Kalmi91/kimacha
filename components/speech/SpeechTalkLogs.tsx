import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { BackButton, themedEdgeStyle } from '@/components/grammar/Themed';
import GameFrame from '@/components/practice/GameFrame';
import type { PcicTarget } from '@/data/pcic';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import type { TalkLog } from '@/lib/speech/talk/session';
import { useTheme } from '@/lib/ThemeContext';

// S6 of the AI conversation: the saved conversations, newest first (date, minutes, number of mistakes). A tap opens one list
// (wrong, meant, correct, why; a tick when it was solved). No typed field.

interface Props {
  target: PcicTarget;
  logs: TalkLog[];
  onBack: () => void;
}

export default function SpeechTalkLogs({ target, logs, onBack }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const sx = t().speechTalk;
  const [open, setOpen] = useState<number | null>(null);
  const sorted = [...logs].sort((a, b) => b.at - a.at);
  const top = (
    <View style={styles.top}>
      <BackButton testID="speech-talk-logs-back" onPress={onBack} pressStyle={styles.backPress} arrowStyle={[styles.backArrow, { color: colors.text }]} />
      <Text style={[styles.topTitle, { color: colors.text }]}>{sx.pastLists}</Text>
    </View>
  );
  return (
    <GameFrame testID="speech-talk-logs" target={target} currentCard="speech-talk-logs" hideLevelCounter top={top}>
      <View style={styles.box}>
        {sorted.length === 0 && <Text testID="speech-talk-logs-empty" style={[styles.text, { color: colors.textMuted }]}>{sx.logsEmpty}</Text>}
        {sorted.map((log) => {
          const isOpen = open === log.at;
          return (
            <View key={log.at} style={styles.item}>
              <Pressable
                testID={`speech-talk-log-${log.at}`}
                accessibilityRole="button"
                accessibilityState={{ expanded: isOpen }}
                onPress={() => setOpen(isOpen ? null : log.at)}
                style={[styles.head, themedEdgeStyle(g), { borderColor: colors.border, backgroundColor: colors.card }]}
              >
                <Text style={[styles.text, { color: colors.text }]}>{sx.logRow(new Date(log.at).toLocaleDateString(), log.minutes, log.errors.length)}</Text>
              </Pressable>
              {isOpen && log.errors.length === 0 && <Text style={[styles.text, { color: colors.textMuted }]}>{sx.noErrors}</Text>}
              {isOpen && log.errors.map((e, i) => (
                <View key={i} testID={`speech-talk-log-err-${i}`} style={[styles.row, themedEdgeStyle(g), { borderColor: colors.border, backgroundColor: colors.card }]}>
                  <Text style={[styles.cell, { color: colors.dangerText }]}>{`${sx.colWrong}: ${e.wrong}`}</Text>
                  <Text style={[styles.cell, { color: colors.text }]}>{`${sx.colMeant}: ${e.meant}`}</Text>
                  <Text style={[styles.cell, { color: colors.text }]}>{`${sx.colRight}: ${e.correct}`}</Text>
                  <Text style={[styles.cell, { color: colors.textMuted }]}>{`${sx.colWhy}: ${e.why}`}{e.resolved ? ` ${sx.solved}` : ''}</Text>
                </View>
              ))}
            </View>
          );
        })}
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
  item: { gap: spacing.sm },
  head: { minHeight: tapTarget, borderRadius: radius.md, borderWidth: 2, justifyContent: 'center', paddingHorizontal: spacing.md },
  text: { fontSize: fontSize.md },
  row: { borderWidth: 2, borderRadius: radius.md, padding: spacing.md, gap: spacing.xs },
  cell: { fontSize: fontSize.md },
});
