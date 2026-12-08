import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { Text } from '@/components/KText';
import { TitleText, CloseButton, ActionButton } from '@/components/grammar/Themed';

import Colors from '@/constants/Colors';
import { dismissKeyboardOnTap, keyboardDismissOnDrag } from '@/lib/keyboardTap';
import { useTheme } from '@/lib/ThemeContext';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { getDb } from '@/lib/database';
import { useLearner } from '@/lib/learner';
import { useLoadOnMount } from '@/lib/useLoadOnMount';
import { localDateString } from '@/lib/usageStats';
import { loadSrsDay } from '@/lib/learn/srsDay';
import { charDiff } from '@/lib/charDiff';
import AnswerFeedbackBox from '@/components/grammar/AnswerFeedbackBox';
import SpeakButton from '@/components/SpeakButton';
import { speak } from '@/lib/speech';
import { getPcicTarget } from '@/data/pcic';
import { pairOf } from '@/lib/languagePair';
import { speechLang } from '@/lib/languages';
import AnswerInput from '@/components/learn/AnswerInput';
import CardShell from '@/components/learn/CardShell';
import DockedAction, { DOCK_RESERVE } from '@/components/learn/DockedAction';
import { useDockLift } from '@/components/learn/useDockLift';
import OptionTile from '@/components/OptionTile';
import { brutalHeaderRowStyle } from '@/lib/brutalHeader';
import { useDiffStyles } from '@/lib/useDiffStyles';
import ScreenFeedback from '@/lib/screenFeedback';
import { FEEDBACK_CORNER_CLEAR } from '@/components/learn/pcicStyles';
import type { Level } from '@/data/words';
import { buildRound, answerHead } from '@/lib/biology/ladder';
import { correctAnswerText, matchHungarian, matchSpanish } from '@/lib/biology/match';
import { buildOptions } from '@/lib/biology/options';
import { applyBiologyEffect, loadBiologyProgress } from '@/lib/biology/storage';
import type { BioOption, BioProgress, BioQueueItem, BioWord } from '@/lib/biology/types';

// Kálmán's Biología deck (phone only, behind the Settings switch). Per word a three-rung ladder: pick the Hungarian
// meaning of the Spanish word, type it, type the Spanish from the Hungarian; then spaced review (hu -> es typing).
// The word list is read here, when the screen mounts, and nowhere else (memory rule).

export default function BiologyRoute() {
  // phone only: the web build has nothing to show here
  if (Platform.OS === 'web') return <Redirect href="/" />;
  return <BiologyDeckScreen />;
}

function loadWords(): BioWord[] {
  // lazy on purpose: never at startup, on a tab switch or in Settings
  return require('@/data/biologia/ecologia-1-1.json') as BioWord[];
}

function BiologyDeckScreen() {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const diff = useDiffStyles();
  const s = t();
  const router = useRouter();
  const { refresh } = useLearner();
  const { dockLift } = useDockLift();

  const [loading, setLoading] = useState(true);
  const [words, setWords] = useState<BioWord[]>([]);
  const [queue, setQueue] = useState<BioQueueItem[]>([]);
  const [strict, setStrict] = useState(false);
  const [level, setLevel] = useState<Level>('A1');
  const [typed, setTyped] = useState('');
  const [checked, setChecked] = useState<boolean | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [seq, setSeq] = useState(0);
  const [dockH, setDockH] = useState(DOCK_RESERVE);
  const progressRef = useRef<Map<string, BioProgress>>(new Map());
  const calendarDayRef = useRef('');
  const busyRef = useRef(false);

  const load = useCallback(async () => {
    const db = getDb();
    const all = loadWords();
    const { strictAccents } = await refresh(['strictAccents']);
    const day = localDateString();
    const srsDay = await loadSrsDay(db, day);
    const progress = await loadBiologyProgress();
    progressRef.current = progress;
    calendarDayRef.current = day;
    setLevel(((await db.getLevel()).level as Level) ?? 'A1');
    setStrict(strictAccents);
    setWords(all);
    setQueue(buildRound(all, progress, srsDay));
    setLoading(false);
  }, [refresh]);
  useLoadOnMount(load);

  const byId = useMemo(() => new Map(words.map((w) => [w.id, w])), [words]);
  const head = queue[0];
  const word = head ? byId.get(head.id) : undefined;
  const options: BioOption[] = useMemo(
    () => (word && head?.step === 1 && !head.review ? buildOptions(word, words) : []),
    // a fresh shuffle for every presentation of the rung, not on every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [head?.id, head?.step, seq, words]
  );

  const typing = !!word && head.step !== 1;

  const handleCheck = () => {
    if (!word || !head) return;
    const ok = head.step === 2 ? matchHungarian(typed, word.hu, strict) : matchSpanish(typed, word.es, strict);
    setChecked(ok);
    speak(word.es, speechLang('es'));
  };

  const handlePick = (opt: BioOption) => {
    if (!word || checked !== null) return;
    setPicked(opt.text);
    setChecked(opt.correct);
    speak(word.es, speechLang('es'));
  };

  const handleNext = async () => {
    if (checked === null || busyRef.current) return;
    busyRef.current = true;
    try {
      const { queue: next, effect } = answerHead(queue, checked);
      await applyBiologyEffect(effect, progressRef.current, calendarDayRef.current);
      setQueue(next);
      setTyped('');
      setChecked(null);
      setPicked(null);
      setSeq((n) => n + 1);
    } finally {
      busyRef.current = false;
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.tint} />
      </View>
    );
  }

  const header = (
    <View style={[styles.header, brutalHeaderRowStyle(g)]}>
      <CloseButton testID="biology-back" onPress={() => router.back()} wrapStyle={styles.back} arrowStyle={[styles.back, { color: colors.text }]} />
      <TitleText variant="title" style={[styles.title, { color: colors.text }]} numberOfLines={1}>
        {s.biology.title}
      </TitleText>
      <View style={styles.backSpacer} />
    </View>
  );

  if (!head || !word) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {header}
        <View style={styles.doneBody}>
          <Text style={styles.doneEmoji}>🎉</Text>
          <Text variant="title" style={[styles.doneTitle, { color: colors.text }]}>{s.biology.allDone}</Text>
          <ActionButton
            fill="a"
            label={s.biology.back}
            onPress={() => router.back()}
            brutalStyle={styles.brutalDone}
            classicStyle={[styles.btn, { backgroundColor: colors.tint }]}
            classicTextStyle={[styles.btnTextOnTint, { color: colors.onTint }]}
            classicRole={null}
          />
        </View>
        <ScreenFeedback level={level} languagePair={pairOf(getPcicTarget())} currentCard="biology:done" />
      </View>
    );
  }

  const step = head.step;
  const chip = head.review ? s.biology.review : s.biology.step(String(step));
  // rungs 1 and 2 show the Spanish word, rung 3 and the reviews show the Hungarian
  const promptText = step === 3 ? word.hu : word.es;
  const correctText = correctAnswerText(word, step);
  const answered = checked !== null;

  return (
    <KeyboardAvoidingView style={[styles.container, { backgroundColor: colors.background }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {header}

      <ScrollView
        style={styles.cardScroll}
        contentContainerStyle={[styles.cardScrollContent, { paddingBottom: 16 + dockH + dockLift }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={keyboardDismissOnDrag()}
      >
        <CardShell compact colors={colors} chip={chip} chipTone={head.review ? 'neutral' : 'new'} onPress={dismissKeyboardOnTap}>
          <View style={styles.frontRow}>
            <Text variant="word" testID="biology-prompt" style={[styles.promptBig, { color: colors.text }]}>{promptText}</Text>
            {step !== 3 && (
              <SpeakButton testID="biology-prompt-speak" accessibilityLabel={s.a11y.speak} onPress={() => speak(word.es, speechLang('es'))} style={styles.speakBtn} iconStyle={styles.speakIcon} />
            )}
          </View>

          {step === 1 && (
            <View style={styles.options}>
              <Text style={[styles.hint, { color: colors.tabIconDefault }]}>{s.biology.pick}</Text>
              {options.map((opt, i) => (
                <OptionTile
                  key={`${opt.text}-${i}`}
                  testID={`biology-option-${i}`}
                  label={opt.text}
                  accessibilityLabel={opt.text}
                  state={answered && opt.correct ? 'right' : answered && picked === opt.text ? 'wrong' : 'idle'}
                  disabled={answered}
                  onPress={() => handlePick(opt)}
                />
              ))}
            </View>
          )}

          {typing && (
            <AnswerInput
              testID="biology-input"
              target={step === 2 ? 'hu' : 'es'}
              cardKey={`${head.id}-${step}-${seq}`}
              style={styles.input}
              value={typed}
              onChangeText={setTyped}
              onSubmitEditing={answered ? handleNext : handleCheck}
              editable={!answered}
            />
          )}

          {answered && (
            <View style={styles.resultSection}>
              {checked ? (
                <AnswerFeedbackBox correct testID="biology-verdict" />
              ) : (
                <AnswerFeedbackBox correct={false}>
                  <Text testID="biology-verdict" style={[styles.verdict, { color: colors.text }]}>{s.biology.wrongAnswer(correctText)}</Text>
                </AnswerFeedbackBox>
              )}
              {step === 3 && !checked && typed.trim().length > 0 && (
                <Text style={styles.diffLine}>
                  {charDiff(typed, word.es, { case: true, accents: !strict }).map((d, i) => (
                    <Text key={i} style={d.missing ? diff.missing : d.wrong ? diff.wrong : { color: colors.text }}>
                      {d.ch}
                    </Text>
                  ))}
                </Text>
              )}
              <View style={styles.exampleBlock}>
                <Text style={[styles.exampleLabel, { color: colors.tabIconDefault }]}>{s.biology.example}</Text>
                <View style={styles.frontRow}>
                  <Text testID="biology-example" style={[styles.exampleText, { color: colors.text }]}>{word.ej}</Text>
                  <SpeakButton testID="biology-example-speak" accessibilityLabel={s.a11y.speak} onPress={() => speak(word.ej, speechLang('es'))} style={styles.speakBtn} iconStyle={styles.speakIcon} />
                </View>
              </View>
            </View>
          )}
        </CardShell>
      </ScrollView>

      {(typing || answered) && (
        <DockedAction
          onPress={answered ? handleNext : handleCheck}
          tone={answered ? 'next' : 'check'}
          color={answered ? colors.successFill : undefined}
          bottom={dockLift}
          colors={colors}
          onHeight={setDockH}
        />
      )}

      <ScreenFeedback level={level} languagePair={pairOf(getPcicTarget())} currentCard={`biology:${head.id}:${head.review ? 'review' : step}`} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, justifyContent: 'flex-start' },
  centered: { justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  back: { fontSize: 22, width: 32 },
  backSpacer: { width: FEEDBACK_CORNER_CLEAR },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700' },
  cardScroll: { flex: 1, width: '100%' },
  cardScrollContent: { flexGrow: 1, justifyContent: 'flex-start', paddingTop: 8 },
  promptBig: { flexShrink: 1, fontSize: 26, fontWeight: '700', textAlign: 'center', marginBottom: 6 },
  frontRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', gap: 8, marginTop: 4 },
  speakBtn: { padding: 4, flexShrink: 0 },
  speakIcon: { fontSize: 22 },
  hint: { fontSize: 13, textAlign: 'center', marginBottom: 4 },
  options: { width: '100%', gap: 10, marginTop: 12 },
  input: { marginTop: 12 },
  resultSection: { alignItems: 'center', marginTop: 16, width: '100%' },
  verdict: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  diffLine: { fontSize: 20, fontWeight: '700', textAlign: 'center', letterSpacing: 1, marginTop: 8 },
  exampleBlock: { marginTop: 16, alignItems: 'center', width: '100%' },
  exampleLabel: { fontSize: 12, fontWeight: '700' },
  exampleText: { flexShrink: 1, fontSize: 15, textAlign: 'center' },
  doneBody: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  doneEmoji: { fontSize: 52 },
  doneTitle: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
  brutalDone: { alignSelf: 'stretch', marginTop: 10 },
  btn: { marginTop: 10, alignSelf: 'stretch', paddingVertical: 14, borderRadius: 26, alignItems: 'center' },
  btnTextOnTint: { fontSize: 16, fontWeight: '700' },
});
