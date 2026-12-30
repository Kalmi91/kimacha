import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { Card } from '@/components/grammar/Brutal';
import { accentColor } from '@/components/grammar/Themed';
import GameFrame from '@/components/practice/GameFrame';
import SpeakButton from '@/components/SpeakButton';
import type { PcicTarget } from '@/data/pcic';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import type { Lang } from '@/lib/languagePair';
import { speechLang } from '@/lib/languages';
import { useNoRestart } from '@/lib/noRestart';
import { useStopSpeechOnLeave } from '@/lib/say';
import { speak, stopSpeaking } from '@/lib/speech';
import { reviewItems, speakable, type SpeechStory, type StoryRun } from '@/lib/speech/stories';
import { useTheme } from '@/lib/ThemeContext';

// The end of a story: the closing words, how many answers were right the first time, the turns that were not (what was said, the
// model with its 🔊) with a button to practise them, and what next (the same story again, or the list). Reaching it dropped the saved run and wrote the progress row (components/speech/SpeechTab.tsx).

interface Props {
  story: SpeechStory;
  run: StoryRun;
  target: PcicTarget;
  source: Lang;
  /** The XP the story gave; not shown (FB624: the XP number just grows). */
  earned: number;
  /** The turns of the path answered right in the review. */
  fixed: ReadonlySet<number>;
  onReview: () => void;
  onAgain: () => void;
  onList: () => void;
}

export default function SpeechDone({ story, run, target, source, fixed, onReview, onAgain, onList }: Props) {
  useNoRestart();
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const sx = t().speechTab;
  const rx = t().speechReview;
  const say = (text: string) => {
    stopSpeaking();
    speak(speakable(text), speechLang(target));
  };
  useStopSpeechOnLeave();
  const items = reviewItems(story, run);
  const left = items.some((x) => !fixed.has(x.at));
  const again = { testID: 'speech-again', label: sx.again, onPress: onAgain };
  const head = (
    <>
      <Text testID="speech-done" variant="title" style={[styles.title, { color: colors.text }]}>{sx.done}</Text>
      <Text style={[styles.outro, { color: colors.textMuted }]}>{story.outro[source]}</Text>
      <View style={styles.scoreBox}>
        <Text testID="speech-score" style={[styles.score, { color: colors.text }]}>{`${run.firstTry}/${run.path.length}`}</Text>
        <Text style={[styles.scoreLabel, { color: colors.textMuted }]}>{sx.rightFirstTime}</Text>
      </View>
    </>
  );
  const link = (testID: string, label: string, onPress: () => void) => (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress} style={styles.link}>
      <Text style={[styles.linkText, { color: accentColor(g, colors.tintText) }]}>{label}</Text>
    </Pressable>
  );
  const frame = { testID: 'speech-screen', target, currentCard: `speech-done:${story.id}`, hideLevelCounter: true } as const;

  if (items.length === 0) {
    return (
      <GameFrame {...frame} centered dock={{ ...again, tone: 'next' }}>
        {head}
        {link('speech-to-list', sx.backToStories, onList)}
      </GameFrame>
    );
  }
  return (
    <GameFrame
      {...frame}
      scrollToEndOnDock={false}
      // while a mistake is left the main button practises them, and the whole story again is a link
      dock={left ? { testID: 'speech-review-start', label: rx.start, tone: 'next', onPress: onReview } : { ...again, tone: 'next' }}
    >
      <View style={styles.box}>
        {head}
        <Text testID="speech-review-title" style={[styles.caption, { color: colors.textMuted }]}>{rx.title}</Text>
        {items.map((x) => (
          <Card key={x.at} classicStyle={styles.card} boxStyle={styles.brutalCard}>
            <View testID={`speech-miss-${x.at}`} style={styles.miss}>
              <Text style={[styles.question, { color: colors.textMuted }]}>{x.turn[story.target]}</Text>
              <Text style={[styles.small, { color: colors.textMuted }]}>{rx.yours}</Text>
              {x.wrong.map((text) => (
                <Text key={text} testID={`speech-miss-wrong-${x.at}`} style={[styles.line, { color: colors.dangerText }]}>{text}</Text>
              ))}
              <View style={styles.row}>
                <View style={styles.texts}>
                  <Text style={[styles.small, { color: colors.textMuted }]}>{sx.canSay}</Text>
                  <Text testID={`speech-miss-model-${x.at}`} style={[styles.line, { color: colors.text }]}>{x.model[story.target]}</Text>
                  <Text style={[styles.translation, { color: colors.textMuted }]}>{x.model[source]}</Text>
                </View>
                <SpeakButton testID={`speech-miss-listen-${x.at}`} accessibilityLabel={sx.listen} onPress={() => say(x.model[story.target])} style={styles.tool} iconStyle={styles.toolIcon} />
              </View>
              {fixed.has(x.at) && <Text testID={`speech-miss-fixed-${x.at}`} style={[styles.small, { color: colors.successText }]}>{`✓ ${rx.fixed}`}</Text>}
            </View>
          </Card>
        ))}
        {left && link(again.testID, again.label, again.onPress)}
        {link('speech-to-list', sx.backToStories, onList)}
      </View>
    </GameFrame>
  );
}

const styles = StyleSheet.create({
  box: { marginHorizontal: spacing.xl, paddingTop: spacing.lg, gap: spacing.md },
  caption: { fontSize: fontSize.sm, fontWeight: fontWeight.bold, textTransform: 'uppercase', marginTop: spacing.sm },
  card: { borderRadius: radius.lg, padding: spacing.lg },
  brutalCard: { padding: spacing.lg },
  miss: { gap: spacing.xs },
  question: { fontSize: fontSize.md },
  small: { fontSize: fontSize.xs, fontWeight: fontWeight.bold, textTransform: 'uppercase' },
  line: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  translation: { fontSize: fontSize.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  texts: { flex: 1, gap: spacing.xs },
  tool: { minHeight: tapTarget, minWidth: tapTarget, alignItems: 'center', justifyContent: 'center' },
  toolIcon: { fontSize: fontSize.lg },
  title: { fontSize: fontSize.xxl, fontWeight: fontWeight.bold, textAlign: 'center' },
  outro: { fontSize: fontSize.md, textAlign: 'center' },
  scoreBox: { alignItems: 'center', gap: spacing.xs },
  score: { fontSize: fontSize.xxl, fontWeight: fontWeight.bold },
  scoreLabel: { fontSize: fontSize.md, textAlign: 'center' },
  link: { minHeight: tapTarget, justifyContent: 'center', alignItems: 'center' },
  linkText: { fontSize: fontSize.md, fontWeight: fontWeight.semibold, textDecorationLine: 'underline' },
});
