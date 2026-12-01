import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '@/components/KText';
import { TitleText, themedInputStyle, CloseButton, ActionButton } from '@/components/grammar/Themed';
import { useRouter } from 'expo-router';

import Colors from '@/constants/Colors';
import { dismissKeyboardOnTap, keyboardDismissOnDrag } from '@/lib/keyboardTap';
import { useTheme } from '@/lib/ThemeContext';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { getDb } from '@/lib/database';
import { useLoadOnMount } from '@/lib/useLoadOnMount';
import { localDateString } from '@/lib/usageStats';
import { loadSrsDay } from '@/lib/learn/srsDay';
import { charDiff } from '@/lib/charDiff';
import SpeakButton from '@/components/SpeakButton';
import { speak } from '@/lib/speech';
import { getPcicTarget } from '@/data/pcic';
import { pairOf } from '@/lib/languagePair';
import { speechLang } from '@/lib/languages';
import { answerInputProps } from '@/lib/inputProps';
import { useFocusOnNewCard } from '@/lib/learn/useFocusOnNewCard';
import { requeueAfterGrade } from '@/lib/pcicSession';
import type { Sm2Card, Sm2Grade } from '@/lib/sm2';
import { gradeMistakeCard } from '@/lib/mistakes/grade';
import type { MistakesBatch } from '@/lib/mistakes/format';
import { cardsForBatches, pickMistakeSession, suggestedMistakeGrade, type MistakeCard } from '@/lib/mistakes/deck';
import CardShell from '@/components/learn/CardShell';
import DockedAction, { DOCK_RESERVE } from '@/components/learn/DockedAction';
import { useDockLift } from '@/components/learn/useDockLift';
import { BrutalBox, softTitleStyle } from '@/components/grammar/Brutal';
import { brutalHeaderRowStyle } from '@/lib/brutalHeader';
import { useDiffStyles } from '@/lib/useDiffStyles';
import ScreenFeedback from '@/lib/screenFeedback';
import { FEEDBACK_CORNER_CLEAR } from '@/components/learn/pcicStyles';
import type { Level } from '@/data/words';

// the PCIC card surface (CardShell,
// DockedAction) over the cards lib/mistakes/deck.ts builds from every loaded
// batch, scheduled with the same lib/sm2.ts SM-2 used on the PCIC tab, on its
// own mistake_cards table. The grading buttons/labels and the pre-selected
// grade are 1:1 with the PCIC tab's (PcicRevealedAnswer.tsx), per the maintainer's
// "a PCIC szövegeivel" in the approved screen description.

const GRADES: Sm2Grade[] = ['again', 'good'];

const CHIP_LABEL: Record<MistakeCard['kind'], (s: ReturnType<typeof t>) => string> = {
  sentence: (s) => s.mistakes.chipSentence,
  word: (s) => s.mistakes.chipWord,
  drill: (s) => s.mistakes.chipGrammar,
};

export default function MistakesDeckScreen() {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const diff = useDiffStyles();
  const s = t();
  const router = useRouter();
  const { dockLift } = useDockLift();

  const [loading, setLoading] = useState(true);
  const [today, setToday] = useState('');
  const [cardsById, setCardsById] = useState<Map<string, MistakeCard>>(new Map());
  const [queue, setQueue] = useState<Sm2Card[]>([]);
  const [typed, setTyped] = useState('');
  const [checked, setChecked] = useState(false);
  const [dockH, setDockH] = useState(DOCK_RESERVE);
  const [level, setLevel] = useState<Level>('A1');

  const load = useCallback(async () => {
    const db = getDb();
    const rows = await db.getMistakeBatches();
    const batches: MistakesBatch[] = [];
    for (const row of rows) {
      try {
        batches.push(JSON.parse(row.json));
      } catch {
        // saveMistakeBatch only stores an already-validated payload.
      }
    }
    const cards = cardsForBatches(batches);
    const progress = await db.getMistakeCards();
    const day = localDateString();
    const levelData = await db.getLevel();
    setLevel((levelData.level as Level) ?? 'A1');
    setToday(day);
    setCardsById(new Map(cards.map((c) => [c.cardId, c])));
    setQueue(pickMistakeSession(progress, cards, await loadSrsDay(db, day), undefined, day));
    setTyped('');
    setChecked(false);
    setLoading(false);
    // setTyped is listed for the same React Compiler reason as
    // app/grammar/deck/[topic].tsx's load: onChangeText={setTyped} below
    // makes it look reactive, it is not.
  }, [setTyped]);

  useLoadOnMount(load);

  const current = queue[0];
  const currentCard = current ? cardsById.get(current.itemId) : undefined;
  const complete = !loading && queue.length === 0;
  // bumped on every grade: the field remounts and the focus runs again, also when the last card comes straight back
  const [seq, setSeq] = useState(0);
  const inputRef = useRef<TextInput>(null);
  useFocusOnNewCard(inputRef, !loading && !!currentCard, `${current?.itemId}-${seq}`);

  const handleCheck = () => {
    if (!currentCard) return;
    setChecked(true);
    speak(currentCard.answer, speechLang('es'));
  };

  const handleGrade = async (grade: Sm2Grade) => {
    if (!current) return;
    const next = await gradeMistakeCard(current, grade, today);
    const srsDay = await loadSrsDay(getDb(), today);
    setQueue((prev) => requeueAfterGrade(prev, next, srsDay));
    setTyped('');
    setChecked(false);
    setSeq((n) => n + 1);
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
      <CloseButton testID="mistakes-deck-back" onPress={() => router.back()} wrapStyle={styles.back} arrowStyle={[styles.back, { color: colors.text }]} />
      <TitleText variant="title" style={[styles.title, { color: colors.text }]} numberOfLines={1}>
        {s.mistakes.title}
      </TitleText>
      <View style={styles.backSpacer} />
    </View>
  );

  if (complete || !currentCard) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {header}
        <View style={styles.doneBody}>
          <Text style={styles.doneEmoji}>🎉</Text>
          <Text variant="title" style={[styles.doneTitle, { color: colors.text }]}>{s.mistakes.allDone}</Text>
          <ActionButton
            fill="a"
            label={s.mistakes.title}
            onPress={() => router.back()}
            brutalStyle={styles.brutalDone}
            classicStyle={[styles.btn, { backgroundColor: colors.tint }]}
            classicTextStyle={[styles.btnTextOnTint, { color: colors.onTint }]}
            classicRole={null}
          />
        </View>
        <ScreenFeedback level={level} languagePair={pairOf(getPcicTarget())} currentCard="mistakes:deck:done" />
      </View>
    );
  }

  const nextGrade: Sm2Grade = suggestedMistakeGrade(typed, currentCard.answer);

  return (
    <KeyboardAvoidingView style={[styles.container, { backgroundColor: colors.background }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {header}

      <ScrollView
        style={styles.cardScroll}
        contentContainerStyle={[styles.cardScrollContent, { paddingBottom: 16 + dockH + dockLift }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={keyboardDismissOnDrag()}
      >
        <CardShell compact colors={colors} chip={CHIP_LABEL[currentCard.kind](s)} onPress={dismissKeyboardOnTap}>
          <Text variant="word" style={[styles.promptBig, { color: colors.text }]}>{currentCard.prompt}</Text>
          {currentCard.kind === 'drill' && (
            <Text style={[styles.promptEn, { color: colors.tabIconDefault }]}>{currentCard.promptEn}</Text>
          )}

          <TextInput
            key={`m-in-${seq}`}
            ref={inputRef}
            style={[styles.input, { color: colors.text, borderColor: colors.tabIconDefault }, themedInputStyle(g)]}
            value={typed}
            onChangeText={setTyped}
            onSubmitEditing={checked ? () => handleGrade(nextGrade) : handleCheck}
            editable={!checked}
            placeholder={s.card.typeIn('es')}
            placeholderTextColor={colors.tabIconDefault}
            {...answerInputProps}
          />

          {checked && (
            <View style={styles.resultSection}>
              <Text style={styles.diffLine}>
                {charDiff(typed, currentCard.answer, { case: true, accents: false }).map((d, i) => (
                  <Text key={i} style={d.missing ? diff.missing : d.wrong ? diff.wrong : { color: colors.text }}>
                    {d.ch}
                  </Text>
                ))}
              </Text>
              <View style={styles.frontRow}>
                <Text variant="word" style={[styles.correctAnswer, { color: colors.tint }]}>{currentCard.answer}</Text>
                <SpeakButton testID="mistake-answer-speak" accessibilityLabel={s.a11y.speak} onPress={() => speak(currentCard.answer, speechLang('es'))} style={styles.speakBtn} iconStyle={styles.speakIcon} />
              </View>

              {currentCard.wrong && (
                <View style={styles.youSaidBlock}>
                  <Text style={[styles.youSaidLabel, { color: colors.tabIconDefault }]}>{s.mistakes.youSaid}</Text>
                  <Text style={[styles.youSaidText, { color: colors.text }]}>{currentCard.wrong}</Text>
                </View>
              )}

              {currentCard.patternRule && (
                <Text style={[styles.patternRule, { color: colors.tabIconDefault }]}>{currentCard.patternRule}</Text>
              )}
            </View>
          )}

          {checked && (
            <View style={styles.gradesRow}>
              {GRADES.map((gr) => {
                const isPre = nextGrade === gr;
                if (g.brutal) {
                  return (
                    <BrutalBox
                      key={gr}
                      testID={`mistakes-grade-${gr}`}
                      fill={gr === 'good' ? 'b' : 'a'}
                      offset={isPre ? 5 : 3}
                      style={styles.brutalGrade}
                      boxStyle={styles.brutalGradeBox}
                      onPress={() => handleGrade(gr)}
                    >
                      <Text style={[styles.gradeLabel, { color: gr === 'good' ? g.onB : g.onA, fontWeight: '500', textTransform: 'uppercase' }, softTitleStyle(g)]}>{s.pcic[gr]}</Text>
                    </BrutalBox>
                  );
                }
                return (
                  <Pressable
                    key={gr}
                    style={({ pressed }) => [
                      styles.gradeBtn,
                      {
                        backgroundColor: pressed ? (gr === 'good' ? colors.successFill : '#EF4444') : gr === 'good' ? '#38BDF8' : '#1D4ED8',
                        borderColor: pressed ? (gr === 'good' ? colors.successFill : '#EF4444') : isPre ? colors.text : 'transparent',
                        borderWidth: isPre ? 3 : 1,
                      },
                    ]}
                    onPress={() => handleGrade(gr)}
                  >
                    <Text style={styles.gradeLabel}>{s.pcic[gr]}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </CardShell>
      </ScrollView>

      <DockedAction
        label={checked ? s.pcic.next(s.pcic[nextGrade]) : `✓ ${s.card.check}`}
        onPress={checked ? () => handleGrade(nextGrade) : handleCheck}
        tone={checked ? 'next' : 'check'}
        color={checked ? colors.successFill : undefined}
        bottom={dockLift}
        colors={colors}
        onHeight={setDockH}
      />

      <ScreenFeedback level={level} languagePair={pairOf(getPcicTarget())} currentCard={`mistakes:deck:${currentCard.cardId}`} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, justifyContent: 'flex-start' },
  centered: { justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  back: { fontSize: 22, width: 32 },
  backSpacer: { width: FEEDBACK_CORNER_CLEAR },
  brutalGrade: { flex: 1 },
  brutalGradeBox: { paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  brutalDone: { alignSelf: 'stretch', marginTop: 10 },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700' },
  cardScroll: { flex: 1, width: '100%' },
  cardScrollContent: { flexGrow: 1, justifyContent: 'flex-start', paddingTop: 8 },
  promptBig: { fontSize: 26, fontWeight: '700', textAlign: 'center', marginBottom: 6 },
  promptEn: { fontSize: 14, textAlign: 'center', marginBottom: 16 },
  input: { width: '100%', borderWidth: 2, borderRadius: 12, padding: 14, fontSize: 18, textAlign: 'center', marginTop: 12 },
  resultSection: { alignItems: 'center', marginTop: 16 },
  diffLine: { fontSize: 20, fontWeight: '700', textAlign: 'center', letterSpacing: 1, marginBottom: 6 },
  frontRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 8 },
  correctAnswer: { flex: 1, flexShrink: 1, fontSize: 22, fontWeight: '600', textAlign: 'center' },
  speakBtn: { padding: 4, flexShrink: 0 },
  speakIcon: { fontSize: 22 },
  youSaidBlock: { marginTop: 12, alignItems: 'center' },
  youSaidLabel: { fontSize: 12, fontWeight: '700' },
  youSaidText: { fontSize: 15, textDecorationLine: 'line-through', opacity: 0.7, marginTop: 2 },
  patternRule: { fontSize: 13, textAlign: 'center', marginTop: 10 },
  gradesRow: { flexDirection: 'row', gap: 8, marginTop: 24, width: '100%' },
  gradeBtn: { flex: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  gradeLabel: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  doneBody: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  doneEmoji: { fontSize: 52 },
  doneTitle: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
  btn: { marginTop: 10, alignSelf: 'stretch', paddingVertical: 14, borderRadius: 26, alignItems: 'center' },
  btnTextOnTint: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
