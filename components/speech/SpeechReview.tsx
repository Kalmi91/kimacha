import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { Card } from '@/components/grammar/Brutal';
import { BackButton, themedEdgeStyle } from '@/components/grammar/Themed';
import AnswerInput from '@/components/learn/AnswerInput';
import GameFrame from '@/components/practice/GameFrame';
import SpeakButton from '@/components/SpeakButton';
import MicButton from '@/components/speech/MicButton';
import type { PcicTarget } from '@/data/pcic';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import type { Lang } from '@/lib/languagePair';
import { speechLang } from '@/lib/languages';
import type { SpokenMatch } from '@/lib/practice/situationMatch';
import { speak, stopSpeaking } from '@/lib/speech';
import { MAX_TRIES, judgeAnswer, speakable, type AnswerMode, type ReviewItem, type SpeechStory } from '@/lib/speech/stories';
import { isMicOffError, isNothingHeardError, useRecognizer } from '@/lib/speechRecognition';
import { useTheme } from '@/lib/ThemeContext';

// The mistakes of a finished story once more, opened from its end screen: one question at a time, answered by voice or typed. Any
// answer the story takes on that turn is right. After a right answer, or MAX_TRIES wrong ones, the model is shown and Next goes on;
// after the last question the end screen comes back. The score and the progress of the story do not change here.

interface Props {
  story: SpeechStory;
  /** What to practise; read once, when the screen opens. */
  items: readonly ReviewItem[];
  target: PcicTarget;
  source: Lang;
  mode: AnswerMode;
  /** The accents setting of the app: it counts for typed answers only (a recognizer writes no accents). */
  strictAccents: boolean;
  /** The device has a speech recognizer. */
  micOk: boolean;
  onMode: (mode: AnswerMode) => void;
  /** This turn of the path was answered right. */
  onFixed: (at: number) => void;
  /** Back to the end screen: the back button, or after the last question. */
  onClose: () => void;
}

export default function SpeechReview({ story, items, target, source, mode, strictAccents, micOk, onMode, onFixed, onClose }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const sx = t().speechTab;
  const rx = t().speechReview;
  const lang = speechLang(target);
  // an answered question leaves the list of the end screen, not this round
  const [round] = useState(items);
  const [index, setIndex] = useState(0);
  const [tries, setTries] = useState(0);
  const [right, setRight] = useState(false);
  const [typed, setTyped] = useState('');
  const [heard, setHeard] = useState<{ text: string; match: SpokenMatch; typed: boolean } | null>(null);
  const item = round[index];
  const question = item.turn[story.target];
  const model = item.model[story.target];
  const open = !right && tries < MAX_TRIES;

  const submit = (text: string, byTyping: boolean) => {
    const said = text.trim();
    if (!open || !said) return;
    const { branch, match } = judgeAnswer(item.turn, said, { lang: story.target, strictAccents: byTyping && strictAccents, noBack: true });
    if (branch === null) {
      setTries((n) => n + 1);
      setHeard({ text: said, match, typed: byTyping });
      return;
    }
    setRight(true);
    setHeard(null);
    onFixed(item.at);
  };
  const rec = useRecognizer(lang, (text) => submit(text, false));
  const { abort } = rec;
  const submitTyped = () => {
    abort();
    submit(typed, true);
  };
  const say = (text: string) => {
    abort();
    stopSpeaking();
    speak(speakable(text), lang);
  };
  const next = () => {
    if (index + 1 >= round.length) {
      onClose();
      return;
    }
    setIndex(index + 1);
    setTries(0);
    setRight(false);
    setTyped('');
    setHeard(null);
    rec.reset();
  };

  // every question is read aloud when it comes
  useEffect(() => {
    speak(question, lang);
    return () => stopSpeaking();
  }, [index, question, lang]);
  // leaving the tab (it stays mounted) stops the read-aloud and the microphone
  useFocusEffect(
    useCallback(
      () => () => {
        stopSpeaking();
        abort();
      },
      [abort],
    ),
  );

  const micOff = rec.error !== null && isMicOffError(rec.error);
  const voice = mode === 'voice' && micOk && !micOff;
  const switchMode = () => {
    abort();
    rec.reset();
    setHeard(null);
    onMode(voice ? 'type' : 'voice');
  };
  const dock = !open
    ? { testID: 'speech-review-next', tone: 'next' as const, onPress: next }
    : voice
      ? undefined
      : { testID: 'speech-review-check', tone: 'check' as const, onPress: submitTyped, disabled: !typed.trim() };

  return (
    <GameFrame
      testID="speech-review-screen"
      target={target}
      currentCard={`speech-review:${story.id}:${item.at}`}
      hideLevelCounter
      scrollKey={`${index}:${tries}:${right}`}
      dock={dock}
      top={
        <View style={styles.top}>
          <BackButton testID="speech-back" onPress={onClose} pressStyle={styles.backPress} arrowStyle={[styles.backArrow, { color: colors.text }]} />
          <Text style={[styles.heading, { color: colors.text }]}>{rx.start}</Text>
          <Text testID="speech-review-count" style={[styles.count, { color: colors.textMuted }]}>{`${index + 1} / ${round.length}`}</Text>
        </View>
      }
    >
      <View style={styles.box}>
        <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
          <View style={styles.row}>
            <View style={styles.texts}>
              <Text style={[styles.caption, { color: colors.textMuted }]}>{item.turn.recall ? sx.recallWho : story.speaker}</Text>
              <Text testID="speech-review-question" style={[styles.line, { color: colors.text }]}>{question}</Text>
              <Text style={[styles.translation, { color: colors.textMuted }]}>{item.turn[source]}</Text>
            </View>
            <SpeakButton testID="speech-review-listen" accessibilityLabel={sx.listen} onPress={() => say(question)} style={styles.tool} iconStyle={styles.toolIcon} />
          </View>
        </Card>

        {heard && (
          <View testID="speech-review-result" style={[styles.result, themedEdgeStyle(g), { borderColor: colors.danger, backgroundColor: colors.card }]}>
            <Text style={[styles.translation, { color: colors.text }]}>{heard.typed ? sx.wrote(heard.text) : sx.heard(heard.text)}</Text>
            {/* the red words tell what is missing for the next try; after the last one the model is shown instead */}
            {open && (
              <View style={styles.said}>
                {heard.match.words.map((w, n) => (
                  <Text key={n} style={[styles.saidWord, { color: w.right ? colors.success : colors.danger }, !w.right && styles.missing]}>{w.word}</Text>
                ))}
              </View>
            )}
          </View>
        )}

        {!open && (
          <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
            <View style={styles.row}>
              <View style={styles.texts}>
                <Text testID={right ? 'speech-review-right' : 'speech-review-shown'} style={[styles.caption, { color: right ? colors.success : colors.textMuted }]}>
                  {right ? `✓ ${rx.fixed}` : sx.canSay}
                </Text>
                <Text testID="speech-review-model" style={[styles.line, { color: colors.text }]}>{model}</Text>
                <Text style={[styles.translation, { color: colors.textMuted }]}>{item.model[source]}</Text>
              </View>
              <SpeakButton testID="speech-review-model-listen" accessibilityLabel={sx.listen} onPress={() => say(model)} style={styles.tool} iconStyle={styles.toolIcon} />
            </View>
          </Card>
        )}

        {open && rec.error && (
          <Text testID="speech-review-mic-error" style={[styles.note, { color: colors.textMuted }]}>
            {micOff ? sx.micOff : isNothingHeardError(rec.error) ? sx.micMiss : sx.micRetry}
          </Text>
        )}
        {open &&
          (voice ? (
            <MicButton
              testID="speech-review-mic"
              listening={rec.listening}
              onStop={rec.stop}
              onStart={() => {
                stopSpeaking();
                setHeard(null);
                void rec.start();
              }}
            />
          ) : (
            <AnswerInput testID="speech-review-input" target={target} cardKey={`review-${item.at}`} value={typed} onChangeText={setTyped} onSubmitEditing={submitTyped} />
          ))}
        {open && micOk && (
          <Pressable testID="speech-review-mode-toggle" accessibilityRole="button" onPress={switchMode} style={styles.link}>
            <Text style={[styles.linkText, { color: colors.text }]}>{voice ? sx.typeInstead : sx.sayInstead}</Text>
          </Pressable>
        )}
      </View>
    </GameFrame>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.xl, paddingTop: spacing.sm, paddingBottom: spacing.md },
  backPress: { minHeight: tapTarget, minWidth: tapTarget, justifyContent: 'center' },
  backArrow: { fontSize: fontSize.xxl },
  heading: { flex: 1, fontSize: fontSize.lg, fontWeight: fontWeight.bold },
  count: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  box: { marginHorizontal: spacing.xl, gap: spacing.md },
  card: { borderRadius: radius.lg, padding: spacing.lg },
  brutalCard: { padding: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  texts: { flex: 1, gap: spacing.xs },
  caption: { fontSize: fontSize.xs, fontWeight: fontWeight.bold, textTransform: 'uppercase' },
  line: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold },
  translation: { fontSize: fontSize.sm },
  tool: { minHeight: tapTarget, minWidth: tapTarget, alignItems: 'center', justifyContent: 'center' },
  toolIcon: { fontSize: fontSize.lg },
  result: { borderWidth: 2, borderRadius: radius.md, padding: spacing.sm, gap: spacing.xs },
  said: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  saidWord: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  missing: { textDecorationLine: 'underline', fontWeight: fontWeight.bold },
  note: { fontSize: fontSize.sm, textAlign: 'center' },
  link: { minHeight: tapTarget, justifyContent: 'center', alignSelf: 'flex-end' },
  linkText: { fontSize: fontSize.sm, textDecorationLine: 'underline' },
});
