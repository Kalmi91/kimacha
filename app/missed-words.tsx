import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';

import { Text } from '@/components/KText';
import { TitleText, BackButton, ActionButton } from '@/components/grammar/Themed';
import DockedAction, { DOCK_RESERVE, FAB_CLEARANCE } from '@/components/learn/DockedAction';
import { useDockLift } from '@/components/learn/useDockLift';
import AnswerInput from '@/components/learn/AnswerInput';
import RevealedAnswerBody from '@/components/learn/RevealedAnswerBody';
import AnswerFeedbackBox from '@/components/grammar/AnswerFeedbackBox';
import SpeakButton from '@/components/SpeakButton';
import { SkinSpeakLabel } from '@/components/skins/Slots';
import { styles as pcicStyles } from '@/components/learn/pcicStyles';
import { Card } from '@/components/grammar/Brutal';
import { BetaSticker } from '@/components/BetaSticker';
import Colors from '@/constants/Colors';
import { useTheme } from '@/lib/ThemeContext';
import { useGrammarColors } from '@/lib/grammarColors';
import { brutalHeaderRowStyle } from '@/lib/brutalHeader';
import { t } from '@/lib/i18n';
import ScreenFeedback from '@/lib/screenFeedback';
import { useLearner } from '@/lib/learner';
import { useLoadOnMount } from '@/lib/useLoadOnMount';
import { pairOf, sourceFor, type Lang } from '@/lib/languagePair';
import { wordIn } from '@/lib/pcicItemText';
import { speechLang } from '@/lib/languages';
import { speak, speakAuto, stopSpeaking } from '@/lib/speech';
import { useStopSpeechOnLeave } from '@/lib/say';
import { speakRevealed } from '@/lib/learn/speakRevealed';
import { gradePcicAnswer, suggestedGrade, type PcicGrade } from '@/lib/pcicMatch';
import { CLEAR_STREAK, MISSED_ROUND_SIZE, applyAnswer, loadMissedWords, recordWordAnswer, type MissedWord } from '@/lib/missedWords';

// "Practice missed words (beta)": only the words the learner got wrong, most missed first. It does not touch
// pcic_cards (the SM-2 schedule) or the answer log; the counts live in lib/missedWords.ts.
export default function MissedWordsScreen() {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const s = t();
  const router = useRouter();
  const { refresh } = useLearner();
  const [target, setTarget] = useState<Lang>('es');
  const [sourceLang, setSourceLang] = useState<Lang>('en');
  const [strict, setStrict] = useState(false);
  const [pair, setPair] = useState('');
  const [ready, setReady] = useState(false);
  const [total, setTotal] = useState(0);
  const [round, setRound] = useState<MissedWord[]>([]);
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<{ grade: PcicGrade; knew: boolean; cleared: boolean } | null>(null);
  const [cardSeq, setCardSeq] = useState(0);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const { dockLift } = useDockLift();
  const [dockH, setDockH] = useState(DOCK_RESERVE);

  const load = useCallback(async () => {
    const { target: dir, source: src, strictAccents } = await refresh(['direction', 'strictAccents']);
    const p = pairOf(dir, src);
    const words = (await loadMissedWords(p)).filter((w) => wordIn(w.item, dir) && wordIn(w.item, sourceFor(dir, src)));
    setTarget(dir);
    setSourceLang(sourceFor(dir, src));
    setStrict(strictAccents);
    setPair(p);
    setTotal(words.length);
    setRound(words.slice(0, MISSED_ROUND_SIZE));
    setTyped('');
    setResult(null);
    setReady(true);
  }, [refresh]);

  useLoadOnMount(load);

  const current = round[0];
  const answerText = current ? wordIn(current.item, target) : undefined;

  useStopSpeechOnLeave();
  useEffect(() => () => { mountedRef.current = false; }, []);
  // The card's prompt is read aloud when it is shown (silent right after the app opens, lib/speech.ts), like the Learn card.
  useEffect(() => {
    if (current && answerText) speakAuto(wordIn(current.item, sourceLang) ?? '', speechLang(sourceLang));
    return () => stopSpeaking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.item.id, cardSeq]);

  const handleCheck = async () => {
    if (!current || !answerText || result || busyRef.current) return;
    busyRef.current = true;
    try {
      const grade = gradePcicAnswer(typed, answerText, strict, target);
      const knew = suggestedGrade(grade) === 'good';
      const prev = await recordWordAnswer(current.item.id, knew, pair);
      const next = applyAnswer(prev ?? { misses: current.misses, streak: current.streak }, knew);
      const cleared = next?.state === 'cleared';
      setRound((r) => [{ ...r[0], misses: next?.misses ?? r[0].misses, streak: next?.streak ?? r[0].streak }, ...r.slice(1)]);
      setResult({ grade, knew, cleared });
      if (mountedRef.current) speakRevealed(grade.best, current.item, target);
    } finally {
      busyRef.current = false;
    }
  };

  // Right: the word leaves this round (gone for good when cleared). Wrong: it goes to the end of the round.
  const handleNext = () => {
    if (!result) return;
    if (result.cleared) setTotal((n) => Math.max(0, n - 1));
    setRound((r) => (result.knew ? r.slice(1) : [...r.slice(1), r[0]]));
    setTyped('');
    setResult(null);
    setCardSeq((n) => n + 1);
  };

  const m = s.missedWords;

  return (
    <View testID="missed-words-screen" style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={[styles.headerRow, brutalHeaderRowStyle(g)]}>
        <BackButton testID="missed-words-back" onPress={() => router.back()} wrapStyle={styles.exitBtn} pressStyle={styles.exitBtn} arrowStyle={[styles.exitIcon, { color: colors.text }]} />
        <View style={styles.titleBox}>
          <TitleText variant="title" style={[styles.title, { color: colors.text }]}>{m.title}</TitleText>
          <BetaSticker testID="missed-words-beta" />
        </View>
        <View style={styles.exitBtn} />
      </View>
      {ready && total > 0 ? <Text testID="missed-words-total" style={[styles.count, { color: colors.tabIconDefault }]}>{m.headerCount(String(total))}</Text> : null}

      <ScrollView contentContainerStyle={[styles.container, { paddingBottom: FAB_CLEARANCE + dockH + dockLift }]} keyboardShouldPersistTaps="handled">
        {ready && !current ? (
          <Card testID="missed-words-empty-card" classicStyle={styles.card}>
            <Text testID="missed-words-empty" style={[styles.body, { color: colors.text }]}>{total > 0 ? m.roundDone : m.empty}</Text>
            {total > 0 ? <ActionButton testID="missed-words-again" label={m.again} fill="a" onPress={() => { void load(); }} classicStyle={[styles.button, { backgroundColor: g.a }]} classicTextStyle={[styles.buttonText, { color: g.onA }]} /> : null}
          </Card>
        ) : null}

        {current && answerText ? (
          <Card testID="missed-words-card" classicStyle={styles.card}>
            <Text testID="missed-words-counter" style={[styles.counter, { color: colors.tabIconDefault }]}>
              {m.missed(String(current.misses))} · {m.streak(String(current.streak), String(CLEAR_STREAK))}
            </Text>
            <View style={styles.promptRow}>
              <Text style={[pcicStyles.frontText, styles.promptText, { color: colors.text }]}>{wordIn(current.item, sourceLang)}</Text>
              <View style={{ alignItems: 'center' }}>
                <SpeakButton testID="missed-words-prompt-speak" onPress={() => speak(wordIn(current.item, sourceLang) ?? '', speechLang(sourceLang))} style={styles.speakBtn} iconStyle={styles.speakIcon} />
                <SkinSpeakLabel />
              </View>
            </View>
            <AnswerInput
              testID="missed-words-input"
              target={target}
              cardKey={`missed-${current.item.id}-${cardSeq}`}
              style={styles.input}
              value={typed}
              onChangeText={setTyped}
              editable={!result}
              onSubmitEditing={() => { void handleCheck(); }}
            />
            {result ? (
              <>
                <AnswerFeedbackBox correct={result.knew} testID="missed-words-result" frame style={styles.resultBox}>
                  <RevealedAnswerBody colors={colors} s={s} typedAnswer={typed} grade={result.grade} nextGrade={result.knew ? 'good' : 'again'} currentItem={current.item} target={target} sourceLang={sourceLang} />
                </AnswerFeedbackBox>
                {result.cleared ? <Text testID="missed-words-cleared" style={[styles.result, { color: colors.success }]}>{m.cleared}</Text> : null}
              </>
            ) : null}
          </Card>
        ) : null}
      </ScrollView>
      {current && answerText ? (
        <DockedAction
          testID={result ? 'missed-words-next' : 'missed-words-check'}
          tone={result ? 'next' : 'check'}
          onPress={result ? handleNext : () => { void handleCheck(); }}
          bottom={dockLift}
          colors={colors}
          onHeight={setDockH}
        />
      ) : null}
      <ScreenFeedback placement="header" level="-" languagePair={pairOf(target)} currentCard="missed-words" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  headerRow: { flexDirection: 'row', alignItems: 'center', padding: 20, paddingBottom: 0 },
  titleBox: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  title: { flexShrink: 1, fontSize: 22, fontWeight: '700', textAlign: 'center' },
  exitBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  exitIcon: { fontSize: 26, fontWeight: '700' },
  count: { textAlign: 'center', fontSize: 14, marginTop: 6 },
  container: { padding: 20 },
  card: { padding: 16, borderRadius: 12 },
  body: { fontSize: 16, lineHeight: 22, marginBottom: 12 },
  counter: { fontSize: 14, marginBottom: 12 },
  promptRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  promptText: { flexShrink: 1 },
  speakBtn: { padding: 4, flexShrink: 0 },
  speakIcon: { fontSize: 22 },
  input: { marginBottom: 14 },
  resultBox: { alignSelf: 'stretch', alignItems: 'center', marginBottom: 12 },
  result: { fontSize: 16, fontWeight: '600', marginBottom: 12 },
  button: { paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
  buttonText: { fontSize: 16, fontWeight: '700', textAlign: 'center' },
});
