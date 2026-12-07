import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { BackButton, themedEdgeStyle } from '@/components/grammar/Themed';
import AnswerInput from '@/components/learn/AnswerInput';
import GameFrame from '@/components/practice/GameFrame';
import SpeakButton from '@/components/SpeakButton';
import type { PcicTarget } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import type { Lang } from '@/lib/languagePair';
import { pairOf } from '@/lib/languagePair';
import { speechLang } from '@/lib/languages';
import type { SpokenMatch } from '@/lib/practice/situationMatch';
import { loadResumeValue, saveResumeValue } from '@/lib/resumeStore';
import ScreenFeedback from '@/lib/screenFeedback';
import { speak, speakSequence, stopSpeaking } from '@/lib/speech';
import {
  DRILL_RESUME_KEY,
  MAX_TRIES,
  answerDrill,
  continueDrill,
  currentItem,
  judgeDrill,
  parseDrillRun,
  savedDrillRun,
  setDrillMode,
  skipDrill,
  startDrill,
  type Drill,
  type DrillRun,
} from '@/lib/speech/errorDrill';
import { loadErrorDrill } from '@/lib/speech/errorDrillData';
import { SPEECH_ANSWER_KEY, speechAnswerKey, type AnswerMode } from '@/lib/speech/stories';
import { isMicOffError, isNothingHeardError, useRecognizer } from '@/lib/speechRecognition';
import { useLoadOnMount } from '@/lib/useLoadOnMount';
import { useTheme } from '@/lib/ThemeContext';

// The speech drill from "Mis errores" (lib/speech/errorDrill.ts), opened from its card on the Speak tab list: one new word at a time. The
// word, its meaning and the model sentence are shown and read aloud, the learner repeats the sentence (voice or typed), then the model is
// hidden and the sentence is said again from memory (any listed answer is right). A wrong try shows the red words, the item's
// prewritten Spanish hint and "Repítelo"; two wrong own tries show the answer. The data file is read here, when the screen opens (never
// at the start of the app or when the Speak tab is shown), and the place is kept in the resume store after every step.

interface Props {
  target: PcicTarget;
  source: Lang;
  /** The accents setting of the app: it counts for typed answers only (a recognizer writes no accents). */
  strictAccents: boolean;
  /** The device has a speech recognizer. */
  micOk: boolean;
  onBack: () => void;
}

type Heard = { text: string; match: SpokenMatch; typed: boolean };

async function savedAnswer(pair: string): Promise<AnswerMode> {
  const db = getDb();
  const value = (await loadResumeValue(db, speechAnswerKey(pair))) ?? (await loadResumeValue(db, SPEECH_ANSWER_KEY));
  return value === 'type' ? 'type' : 'voice';
}

export default function SpeechDrill({ target, source, strictAccents, micOk, onBack }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const s = t();
  const sx = s.speechTab;
  const dx = s.errorDrill;
  const lang = speechLang(target);
  const [drill, setDrill] = useState<Drill | null>(null);
  const [run, setRun] = useState<DrillRun | null>(null);
  const [typed, setTyped] = useState('');
  const [heard, setHeard] = useState<Heard | null>(null);
  // a place that was kept is not read aloud again when the screen opens (the 🔊 buttons do it)
  const silentStart = useRef(false);

  const load = useCallback(async () => {
    const loaded = loadErrorDrill();
    const saved = parseDrillRun(await loadResumeValue(getDb(), DRILL_RESUME_KEY), loaded);
    silentStart.current = saved !== null;
    setRun(saved ?? startDrill(loaded, await savedAnswer(pairOf(target))));
    setDrill(loaded);
  }, [target]);
  useLoadOnMount(load);

  const apply = (next: DrillRun) => {
    setRun(next);
    setHeard(null);
    setTyped('');
    void saveResumeValue(getDb(), DRILL_RESUME_KEY, next.done ? null : savedDrillRun(next));
  };

  const item = drill && run && !run.done ? currentItem(drill, run) : null;
  const judging = run !== null && (run.step === 'repeat' || run.step === 'own');

  // What was said (the recognizer's final result) or typed is judged.
  const submit = (text: string, byTyping: boolean) => {
    const said = text.trim();
    if (!drill || !run || !item || !judging || !said) return;
    const match = judgeDrill(item, run.step as 'repeat' | 'own', said, { strictAccents: byTyping && strictAccents });
    const next = answerDrill(run, drill, match.right);
    apply(next);
    // a wrong try keeps what was heard on screen (apply cleared it)
    if (!match.right) setHeard({ text: said, match, typed: byTyping });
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
    speak(text, lang);
  };
  const sayItem = useCallback(
    (it: { word: string; answers: string[] }) => speakSequence([{ text: it.word, locale: lang }, { text: it.answers[0], locale: lang }]),
    [lang],
  );

  // a new item: its word and model sentence are read aloud (a kept place is silent when the screen opens)
  const index = run?.index ?? -1;
  const doneRun = run?.done ?? true;
  useEffect(() => {
    abort();
    if (!drill || doneRun || index < 0) return;
    if (silentStart.current) {
      silentStart.current = false;
      return;
    }
    sayItem(drill.items[index]);
  }, [drill, index, doneRun, abort, sayItem]);
  // a new step closes the microphone
  const step = run?.step;
  useEffect(() => {
    abort();
  }, [step, abort]);
  // leaving the tab (it stays mounted) and leaving the screen stop the read-aloud and the microphone
  useFocusEffect(
    useCallback(() => {
      return () => {
        stopSpeaking();
        abort();
      };
    }, [abort]),
  );
  useEffect(() => () => stopSpeaking(), []);

  if (!drill || !run) return <ScreenFeedback placement="header" level="-" languagePair={pairOf(target)} currentCard="speech-drill" />;

  const total = drill.items.length;
  const micOff = rec.error !== null && isMicOffError(rec.error);
  const voice = run.mode === 'voice' && micOk && !micOff;
  const needNext = run.step === 'right' || run.step === 'shown' || (run.step === 'repeat' && run.tries >= MAX_TRIES);
  const switchMode = (mode: AnswerMode) => {
    abort();
    rec.reset();
    setHeard(null);
    setRun(setDrillMode(run, mode));
    void saveResumeValue(getDb(), DRILL_RESUME_KEY, savedDrillRun(setDrillMode(run, mode)));
    void saveResumeValue(getDb(), speechAnswerKey(pairOf(target)), mode);
  };
  const mark = (right: boolean) => ({ color: right ? colors.success : colors.danger });

  const top = (
    <View style={styles.top}>
      <BackButton testID="speech-drill-back" onPress={onBack} pressStyle={styles.backPress} arrowStyle={[styles.backArrow, { color: colors.text }]} />
      <View style={styles.topText}>
        <Text testID="speech-drill-title" style={[styles.topTitle, { color: colors.text }]}>{drill.title}</Text>
        {!run.done && <Text testID="speech-drill-count" style={[styles.topCount, { color: colors.textMuted }]}>{dx.progress(Math.min(run.index + 1, total), total)}</Text>}
      </View>
    </View>
  );
  const frame = { testID: 'speech-drill-screen', target, currentCard: `speech-drill:${drill.id}:${run.index}`, hideLevelCounter: true, top } as const;

  if (run.done || !item) {
    return (
      <GameFrame {...frame} centered dock={{ testID: 'speech-drill-again', tone: 'next', label: dx.again, onPress: () => apply(startDrill(drill, run.mode)) }}>
        <View testID="speech-drill-done" style={styles.doneBox}>
          <Text style={[styles.doneTitle, { color: colors.text }]}>{dx.doneTitle}</Text>
          <Text style={[styles.doneScore, { color: colors.textMuted }]}>{dx.doneScore(run.firstTry, total)}</Text>
          <Pressable testID="speech-drill-done-back" accessibilityRole="button" onPress={onBack} style={styles.link}>
            <Text style={[styles.linkText, { color: colors.text }]}>{dx.back}</Text>
          </Pressable>
        </View>
      </GameFrame>
    );
  }

  const dock = needNext
    ? { testID: 'speech-drill-next', tone: 'next' as const, onPress: () => apply(continueDrill(run, drill)) }
    : judging && !voice
      ? { testID: 'speech-drill-check', tone: 'check' as const, onPress: submitTyped, disabled: !typed.trim() }
      : undefined;

  return (
    <GameFrame {...frame} dock={dock} scrollKey={`${run.index}:${run.step}:${run.tries}`}>
      <View style={styles.box}>
        <View style={styles.wordRow}>
          <View style={styles.wordTexts}>
            <Text testID="speech-drill-word" style={[styles.word, { color: colors.text }]}>{item.word}</Text>
            <Text testID="speech-drill-meaning" style={[styles.meaning, { color: colors.textMuted }]}>{item.meaning[source] ?? ''}</Text>
          </View>
          <SpeakButton testID="speech-drill-word-listen" accessibilityLabel={dx.listenWord} onPress={() => say(item.word)} style={styles.tool} iconStyle={styles.toolIcon} />
        </View>

        {run.step === 'repeat' && (
          <View style={[styles.sentence, themedEdgeStyle(g), { borderColor: colors.border, backgroundColor: colors.card }]}>
            <Text testID="speech-drill-model" style={[styles.model, { color: colors.text }]}>{item.answers[0]}</Text>
            <SpeakButton testID="speech-drill-model-listen" accessibilityLabel={dx.listenSentence} onPress={() => say(item.answers[0])} style={styles.tool} iconStyle={styles.toolIcon} />
          </View>
        )}

        {run.step === 'repeat' && <Text testID="speech-drill-prompt" style={[styles.prompt, { color: colors.textMuted }]}>{dx.repeatPrompt}</Text>}
        {run.step === 'own' && <Text testID="speech-drill-own" style={[styles.prompt, { color: colors.textMuted }]}>{dx.ownPrompt}</Text>}
        {run.step === 'right' && <Text testID="speech-drill-bien" style={[styles.bien, { color: colors.success }]}>{dx.right}</Text>}
        {run.step === 'shown' && (
          <View style={[styles.sentence, themedEdgeStyle(g), { borderColor: colors.border, backgroundColor: colors.card }]}>
            <Text style={[styles.prompt, { color: colors.textMuted }]}>{dx.answerIs}</Text>
            <Text testID="speech-drill-answer" style={[styles.model, { color: colors.text }]}>{item.answers[0]}</Text>
            <SpeakButton testID="speech-drill-answer-listen" accessibilityLabel={dx.listenSentence} onPress={() => say(item.answers[0])} style={styles.tool} iconStyle={styles.toolIcon} />
          </View>
        )}

        {judging && heard && (
          <View testID="speech-drill-result" style={[styles.result, themedEdgeStyle(g), { borderColor: colors.danger, backgroundColor: colors.card }]}>
            <Text style={[styles.resultText, { color: colors.text }]}>{heard.typed ? sx.wrote(heard.text) : sx.heard(heard.text)}</Text>
            <View style={styles.said}>
              {heard.match.words.map((w, n) => (
                <Text key={n} testID={w.right ? 'speech-drill-said-right' : 'speech-drill-said-wrong'} style={[styles.saidWord, mark(w.right), !w.right && styles.struck]}>
                  {w.word}
                </Text>
              ))}
            </View>
          </View>
        )}
        {judging && run.tries > 0 && (
          <>
            <Text testID="speech-drill-hint" style={[styles.hint, { color: colors.text }]}>{item.hint}</Text>
            <Text testID="speech-drill-retry" style={[styles.retry, { color: colors.danger }]}>{dx.retry}</Text>
          </>
        )}
        {rec.error && judging && (
          <Text testID="speech-drill-mic-error" style={[styles.note, { color: colors.textMuted }]}>
            {micOff ? sx.micOff : isNothingHeardError(rec.error) ? sx.micMiss : sx.micRetry}
          </Text>
        )}

        {judging && (voice ? (
          <View style={styles.micBox}>
            <Pressable
              testID="speech-drill-mic"
              accessibilityRole="button"
              accessibilityLabel={rec.listening ? sx.listening : sx.pressToSpeak}
              onPress={() => {
                if (rec.listening) rec.stop();
                else {
                  stopSpeaking();
                  setHeard(null);
                  void rec.start();
                }
              }}
              style={[styles.mic, { backgroundColor: rec.listening ? colors.danger : colors.tint }]}
            >
              <Text style={styles.micIcon}>🎤</Text>
            </Pressable>
            <Text style={[styles.micLabel, { color: colors.text }]}>{rec.listening ? sx.listening : sx.pressToSpeak}</Text>
          </View>
        ) : (
          <AnswerInput
            testID="speech-drill-input"
            target={target}
            cardKey={`drill-${run.index}-${run.step}`}
            style={styles.input}
            value={typed}
            onChangeText={setTyped}
            onSubmitEditing={submitTyped}
          />
        ))}

        <View style={styles.links}>
          {judging ? (
            <Pressable testID="speech-drill-skip" accessibilityRole="button" onPress={() => { abort(); apply(skipDrill(run, drill)); }} style={styles.link}>
              <Text style={[styles.linkText, { color: colors.text }]}>{dx.skip}</Text>
            </Pressable>
          ) : (
            <View />
          )}
          {micOk && judging && (
            <Pressable testID="speech-drill-mode-toggle" accessibilityRole="button" onPress={() => switchMode(voice ? 'type' : 'voice')} style={styles.link}>
              <Text style={[styles.linkText, { color: colors.text }]}>{voice ? sx.typeInstead : sx.sayInstead}</Text>
            </Pressable>
          )}
        </View>
      </View>
    </GameFrame>
  );
}

const BIG = tapTarget * 2;

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.xl, paddingTop: spacing.sm, paddingBottom: spacing.md },
  backPress: { minHeight: tapTarget, minWidth: tapTarget, justifyContent: 'center' },
  backArrow: { fontSize: fontSize.xxl },
  topText: { flex: 1 },
  topTitle: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
  topCount: { fontSize: fontSize.sm },
  box: { marginHorizontal: spacing.xl, paddingTop: spacing.md, gap: spacing.md },
  wordRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  wordTexts: { flex: 1, gap: spacing.xs },
  word: { fontSize: fontSize.xxl, fontWeight: fontWeight.bold },
  meaning: { fontSize: fontSize.md },
  tool: { minHeight: tapTarget, minWidth: tapTarget, alignItems: 'center', justifyContent: 'center' },
  toolIcon: { fontSize: fontSize.lg },
  sentence: { borderWidth: 2, borderRadius: radius.md, padding: spacing.md, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  model: { flex: 1, fontSize: fontSize.lg, fontWeight: fontWeight.semibold },
  prompt: { fontSize: fontSize.sm, fontWeight: fontWeight.bold, textTransform: 'uppercase' },
  bien: { fontSize: fontSize.xxl, fontWeight: fontWeight.bold },
  result: { borderWidth: 2, borderRadius: radius.md, padding: spacing.sm, gap: spacing.xs },
  resultText: { fontSize: fontSize.sm },
  said: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  saidWord: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  struck: { textDecorationLine: 'underline', fontWeight: fontWeight.bold },
  hint: { fontSize: fontSize.md },
  retry: { fontSize: fontSize.lg, fontWeight: fontWeight.bold },
  note: { fontSize: fontSize.sm, textAlign: 'center' },
  input: { marginBottom: spacing.xs },
  micBox: { alignItems: 'center', gap: spacing.xs },
  mic: { width: BIG, height: BIG, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  micIcon: { fontSize: fontSize.xxl },
  micLabel: { fontSize: fontSize.sm, fontWeight: fontWeight.semibold, textTransform: 'uppercase' },
  links: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  link: { minHeight: tapTarget, justifyContent: 'center' },
  linkText: { fontSize: fontSize.sm, textDecorationLine: 'underline' },
  doneBox: { alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.xl },
  doneTitle: { fontSize: fontSize.xl, fontWeight: fontWeight.bold },
  doneScore: { fontSize: fontSize.md },
});
