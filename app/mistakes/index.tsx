import { useCallback, useRef, useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, View, Pressable, ActivityIndicator } from 'react-native';
import { Text } from '@/components/KText';
import { themedInkEdgeStyle, ActionButton } from '@/components/grammar/Themed';
import { useFocusEffect, useRouter } from 'expo-router';

import Colors from '@/constants/Colors';
import { useTheme } from '@/lib/ThemeContext';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { getDb } from '@/lib/database';
import { useLearner } from '@/lib/learner';
import { wordIn } from '@/lib/pcicItemText';
import { clearMissedWords, CLEAR_STREAK, loadMissedFor, MISTAKES_MIN_MISSES, type MissedWord } from '@/lib/missedWords';
import { localDateString } from '@/lib/usageStats';
import { loadSrsDay } from '@/lib/learn/srsDay';
import { hasLesson, syllabusTopic } from '@/lib/grammar/syllabus';
import { getPcicTarget } from '@/data/pcic';
import { activeSourceFor, pairOf, sourceFor, type Lang } from '@/lib/languagePair';
import type { MistakesBatch } from '@/lib/mistakes/format';
import { cardsForBatches, pickMistakeSession } from '@/lib/mistakes/deck';
import { Card } from '@/components/grammar/Brutal';
import { ScreenHeader } from '@/components/ScreenHeader';
import ScreenFeedback from '@/lib/screenFeedback';
import type { Level } from '@/data/words';

// one row per loaded batch (newest
// first, from getMistakeBatches()), a wrong-words list, the grammar patterns
// to review (linking to an existing lesson when there is one), and the
// doubtful (uncertain-correction) sentences the deck leaves out.

// The lesson's title in the learner's own language (the source of the active pair), English where that has none.
function lessonTitle(lessonId: string): string {
  const title = syllabusTopic(lessonId)?.title;
  return title?.[activeSourceFor('es')] ?? title?.en ?? lessonId;
}

// The live list shows this many rows before the button (about one screenful, FB844).
const LIVE_FIRST = 8;

export default function MistakesReportScreen() {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const s = t();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [batches, setBatches] = useState<MistakesBatch[]>([]);
  const [dueCount, setDueCount] = useState(0);
  const [cardCount, setCardCount] = useState(0);
  const [level, setLevel] = useState<Level>('A1');
  const [live, setLive] = useState<MissedWord[]>([]);
  // One screenful of the live list; the button opens the rest (FB844).
  const [liveOpen, setLiveOpen] = useState(false);
  const [target, setTarget] = useState<Lang>('es');
  const [sourceLang, setSourceLang] = useState<Lang>('en');
  const { refresh } = useLearner();

  const run = useRef(0);

  const load = useCallback(async () => {
    const mine = ++run.current;
    try {
      const db = getDb();
      const rows = await db.getMistakeBatches();
      const parsed: MistakesBatch[] = [];
      for (const row of rows) {
        try {
          parsed.push(JSON.parse(row.json));
        } catch {
          // saveMistakeBatch only ever stores a payload that already passed
          // validateMistakesPayload, so this should not happen; skip rather
          // than crash the report on a corrupted row.
        }
      }
      const cards = cardsForBatches(parsed);
      const progress = await db.getMistakeCards();
      const today = localDateString();
      const session = pickMistakeSession(progress, cards, await loadSrsDay(db, today), undefined, today);
      const levelData = await db.getLevel();
      // The live missed words of the current direction (the drill's own list), the first section.
      const { target: dir, source } = await refresh(['direction']);
      const words = (await loadMissedFor(dir, source)).filter((w) => w.misses >= MISTAKES_MIN_MISSES);
      if (mine !== run.current) return; // a newer load started: this older result must not overwrite it
      setLevel((levelData.level as Level) ?? 'A1');
      setTarget(dir);
      setSourceLang(sourceFor(dir, source));
      setLive(words);
      setBatches(parsed);
      setCardCount(cards.length);
      setDueCount(session.length);
      setLoading(false);
    } catch (e) {
      // A failing read keeps what the screen showed last (no spinner for ever on the first load).
      console.warn('mistakes report: load failed', e);
      if (mine === run.current) setLoading(false);
    }
  }, [refresh]);

  // Reload every time the screen gains focus: coming back from the deck shows the new due number.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  const header = (
    <ScreenHeader testID="mistakes-back" onBack={() => router.back()} title={s.mistakes.title} titleVariant="title" family="compact" />
  );

  if (loading) {
    return (
      <View style={[styles.container, styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.tint} />
      </View>
    );
  }

  if (batches.length === 0 && live.length === 0) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {header}
        <Text style={[styles.emptyText, { color: colors.tabIconDefault }]}>{s.mistakes.empty}</Text>
        <ScreenFeedback level={level} languagePair={pairOf(getPcicTarget())} currentCard="mistakes:report:empty" />
      </View>
    );
  }

  // One number: the live missed words of this direction + every card of every batch.
  const total = live.length + cardCount;

  // "Empty": the two mistake tables and the live list of this pair, after one confirm.
  const confirmClear = () => {
    const run = async () => {
      try {
        await getDb().clearMistakes();
        await clearMissedWords();
      } catch (e) {
        console.warn('mistakes report: empty failed', e);
      }
      // Also after a failure: the screen shows what is really stored.
      await load();
    };
    const question = s.mistakes.clearConfirm(total);
    if (Platform.OS === 'web') {
      if (window.confirm(`${s.mistakes.clearTitle}\n${question}`)) void run();
    } else {
      Alert.alert(s.mistakes.clearTitle, question, [
        { text: s.feedback.cancel, style: 'cancel' },
        { text: s.mistakes.clearYes, style: 'destructive', onPress: () => { void run(); } },
      ]);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {header}
      <Text testID="mistakes-total" style={[styles.count, { color: colors.tabIconDefault }]}>{s.mistakes.total(total)}</Text>
      <ScrollView contentContainerStyle={styles.body}>
        {live.length > 0 && (
          <Card testID="mistakes-live" classicStyle={styles.batchCard}>
            <Text variant="title" style={[styles.sectionTitle, { color: colors.text }]}>{s.mistakes.liveTitle}</Text>
            {(liveOpen ? live : live.slice(0, LIVE_FIRST)).map((w) => (
              <View key={w.item.id} testID="mistakes-live-row" style={styles.itemRow}>
                <Text style={{ color: colors.text }}>
                  <Text style={styles.correction}>{wordIn(w.item, sourceLang)}</Text>
                  {' → '}
                  <Text style={styles.correction}>{wordIn(w.item, target)}</Text>
                </Text>
                <Text style={[styles.note, { color: colors.tabIconDefault }]}>{s.missedWords.missed(String(w.misses))}</Text>
                <Text
                  testID="mistakes-live-tally"
                  accessibilityLabel={s.mistakes.liveStreakA11y(Math.min(w.streak, CLEAR_STREAK), CLEAR_STREAK)}
                  style={[styles.tally, { color: colors.tintText }]}
                >
                  {'|'.repeat(Math.min(w.streak, CLEAR_STREAK))}
                  <Text style={{ color: colors.tabIconDefault }}>{'·'.repeat(CLEAR_STREAK - Math.min(w.streak, CLEAR_STREAK))}</Text>
                </Text>
              </View>
            ))}
            {live.length > LIVE_FIRST && (
              <Pressable testID="mistakes-live-toggle" accessibilityRole="button" onPress={() => setLiveOpen((o) => !o)}>
                <Text style={[styles.lessonBtnText, { color: colors.tintText }]}>
                  {liveOpen ? s.mistakes.liveShowFewer : s.mistakes.liveShowAll(live.length)}
                </Text>
              </Pressable>
            )}
            <ActionButton
              testID="mistakes-live-practice"
              fill="a"
              label={s.missedWords.title}
              onPress={() => router.push('/missed-words' as never)}
              classicStyle={[styles.practiceBtn, { backgroundColor: colors.tint }]}
              classicTextStyle={[styles.practiceBtnText, { color: colors.onTint }]}
            />
          </Card>
        )}

        {batches.length > 0 && (
          <ActionButton
            testID="mistakes-practice-btn"
            fill="a"
            label={s.mistakes.practice(dueCount)}
            onPress={() => router.push('/mistakes/deck' as never)}
            classicStyle={[styles.practiceBtn, { backgroundColor: colors.tint }]}
            classicTextStyle={[styles.practiceBtnText, { color: colors.onTint }]}
            classicRole={null}
          />
        )}

        {batches.map((batch) => {
          const doubtfulSentences = batch.sentences.filter((sn) => sn.doubtful);
          return (
            <Card key={batch.batchId} testID="mistakes-batch" classicStyle={styles.batchCard}>
              <Text style={[styles.batchTitle, { color: colors.text }]}>{batch.title}</Text>
              <Text style={[styles.batchDate, { color: colors.tabIconDefault }]}>{batch.date}</Text>

              {batch.wrongWords.length > 0 && (
                <View style={styles.section}>
                  <Text variant="title" style={[styles.sectionTitle, { color: colors.text }]}>{s.mistakes.wrongWordsTitle}</Text>
                  {batch.wrongWords.map((w, i) => (
                    <View key={i} style={styles.itemRow}>
                      <Text style={{ color: colors.text }}>
                        <Text style={styles.strike}>{w.wrong}</Text>
                        {' → '}
                        <Text style={styles.correction}>{w.es}</Text>
                      </Text>
                      {!!w.note && <Text style={[styles.note, { color: colors.tabIconDefault }]}>{w.note}</Text>}
                    </View>
                  ))}
                </View>
              )}

              {batch.patterns.length > 0 && (
                <View style={styles.section}>
                  <Text variant="title" style={[styles.sectionTitle, { color: colors.text }]}>{s.mistakes.reviewAgainTitle}</Text>
                  {batch.patterns.map((p) => (
                    <View key={p.id} style={styles.patternBlock}>
                      <Text style={[styles.patternTitle, { color: colors.text }]}>{p.title}</Text>
                      <Text style={[styles.patternRule, { color: colors.tabIconDefault }]}>{p.rule}</Text>
                      {p.lessons.map((lessonId) =>
                        hasLesson('es', lessonId) ? (
                          <Pressable
                            key={lessonId}
                            style={[styles.lessonBtn, { borderColor: colors.tint }, themedInkEdgeStyle(g)]}
                            onPress={() => router.push(`/grammar/${lessonId}` as never)}
                          >
                            <Text style={[styles.lessonBtnText, { color: colors.tintText }]}>
                              {lessonTitle(lessonId)}
                            </Text>
                          </Pressable>
                        ) : (
                          <Text key={lessonId} style={[styles.noLesson, { color: colors.tabIconDefault }]}>
                            {s.mistakes.noLesson}
                          </Text>
                        )
                      )}
                    </View>
                  ))}
                </View>
              )}

              {doubtfulSentences.length > 0 && (
                <View style={styles.section}>
                  <Text variant="title" style={[styles.sectionTitle, { color: colors.text }]}>⚠ {s.mistakes.doubtfulTitle}</Text>
                  {doubtfulSentences.map((sn) => (
                    <View key={sn.id} style={styles.itemRow}>
                      <Text style={{ color: colors.text }}>
                        <Text style={styles.strike}>{sn.wrong}</Text>
                        {' → '}
                        <Text style={styles.correction}>{sn.es}</Text>
                      </Text>
                      <Text style={[styles.note, { color: colors.tabIconDefault }]}>{sn.en}</Text>
                    </View>
                  ))}
                </View>
              )}
            </Card>
          );
        })}

        <ActionButton
          testID="mistakes-clear"
          fill="paper"
          label={s.mistakes.clear}
          onPress={confirmClear}
          classicStyle={[styles.clearBtn, { borderColor: colors.danger }]}
          classicTextStyle={[styles.clearBtnText, { color: colors.dangerText }]}
        />
      </ScrollView>
      <ScreenFeedback level={level} languagePair={pairOf(getPcicTarget())} currentCard="mistakes:report" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20 },
  centered: { justifyContent: 'center' },
  count: { fontSize: 13, textAlign: 'center', marginBottom: 8 },
  clearBtn: { borderRadius: 14, borderWidth: 1, paddingVertical: 12, alignItems: 'center' },
  clearBtnText: { fontSize: 15, fontWeight: '700' },
  emptyText: { fontSize: 15, textAlign: 'center', marginTop: 24 },
  body: { paddingBottom: 40, gap: 14 },
  practiceBtn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  practiceBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  batchCard: { borderRadius: 16, padding: 16, gap: 4 },
  batchTitle: { fontSize: 16, fontWeight: '700' },
  batchDate: { fontSize: 12, marginBottom: 4 },
  section: { marginTop: 10, gap: 8 },
  sectionTitle: { fontSize: 14, fontWeight: '700' },
  itemRow: { gap: 2 },
  strike: { textDecorationLine: 'line-through', opacity: 0.6 },
  correction: { fontWeight: '700' },
  note: { fontSize: 12 },
  tally: { fontSize: 14, fontWeight: '700', letterSpacing: 2 },
  patternBlock: { gap: 4, marginBottom: 4 },
  patternTitle: { fontSize: 14, fontWeight: '600' },
  patternRule: { fontSize: 13 },
  lessonBtn: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, marginTop: 2 },
  lessonBtnText: { fontSize: 13, fontWeight: '600' },
  noLesson: { fontSize: 12, fontStyle: 'italic', marginTop: 2 },
});
