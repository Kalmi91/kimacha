import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import SpeakButton from '@/components/SpeakButton';
import TypedSentenceCard from '@/components/TypedSentenceCard';
import { ActionButton, themedEdgeStyle } from '@/components/grammar/Themed';
import { DOCK_RESERVE } from '@/components/learn/DockedAction';
import { useDockLift } from '@/components/learn/useDockLift';
import SentenceLevelPicker from '@/components/practice/SentenceLevelPicker';
import { SkinBackdrop, SkinHeader } from '@/components/skins/Slots';
import Colors from '@/constants/Colors';
import { fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { PCIC_LEVELS, findPcicItem, levelOfItem, pcicItemsForLevel, type PcicItem, type PcicLevel } from '@/data/pcic';
import { wordSpeakerGender } from '@/lib/cardSpeaker';
import { getDb } from '@/lib/database';
import { GRAMMAR_PROGRESS_KEY, doneGrammarTopicProgress } from '@/lib/grammar/syllabus';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { resolvedTensesFromLessons, type ResolvedTense } from '@/lib/knownSentence';
import { speechLang } from '@/lib/languages';
import { pairOf } from '@/lib/languagePair';
import { countLearningToday } from '@/lib/learningDay';
import { useLearner } from '@/lib/learner';
import { loadSrsDay } from '@/lib/learn/srsDay';
import { firstForm, wordIn } from '@/lib/pcicItemText';
import { dropOrphanCards } from '@/lib/pcicSession';
import { loadResumeValue, saveResumeValue } from '@/lib/resumeStore';
import ScreenFeedback from '@/lib/screenFeedback';
import { START, adapt, loadAdapt, maxWordsAt, saveAdapt, type Adapt } from '@/lib/sentenceAdapt';
import { acceptedAnswers, checkTranslation } from '@/lib/sentenceAnswers';
import { tensesAt, vocabularyWithBelow, withGrammarWords } from '@/lib/sentenceBelow';
import { answerGrow, buildGrowRound, currentGrowPair, currentGrowWord, newWordsIn, parseGrowRound, vocabularyOf, wordCount, type Direction, type GrowRound, type SentencePair, type Vocabulary } from '@/lib/sentenceGrow';
import type { SentenceLevel } from '@/lib/sentenceLevel';
import type { SentenceSet } from '@/lib/sentenceSet';
import { similarTo } from '@/lib/sentenceSimilar';
import { buildSentenceQueue, recordTypedWords } from '@/lib/sentenceTab';
import { answerTalk, currentLine, findTalk, parseTalkRound, pickTalk, spokenLines, startTalk, type TalkRound } from '@/lib/sentenceTalk';
import { gradeTypedWords } from '@/lib/sentenceTyping';
import { hashString } from '@/lib/shuffle';
import type { Sm2Card } from '@/lib/sm2';
import { speak, stop as stopSpeech } from '@/lib/speech';
import { useTheme } from '@/lib/ThemeContext';
import { localDateString } from '@/lib/usageStats';
import { useScreenLoad } from '@/lib/useScreenLoad';
import { useSingleFlight } from '@/lib/useSingleFlight';
import { awardXp, isHardSentence } from '@/lib/xpAward';

// The Sentences tab at A1 and A2 (Spanish and Hungarian at B1 too) of the pairs that have a sentence set (lib/sentenceSet.ts: Spanish from English,
// Hungarian from English or Spanish, German and English from the others; Kálmán 2026-12-27): two modes, both typed, both in the two
// directions. "Growing sentence" (lib/sentenceGrow.ts) builds up a sentence around a freshly learned word; "Conversation"
// (lib/sentenceTalk.ts) is a short talk with Ana (Anna in Hungarian, Lena in German, Emma in English). The length of the sentences follows the answers (lib/sentenceAdapt.ts). Every
// other level and language pair keeps the ladder of app/(tabs)/sentences.tsx.

type Mode = 'grow' | 'talk';
const MODES: readonly Mode[] = ['grow', 'talk'];
const MODE_KEY = 'sentences-mode';
/** How many words of the last rounds, and how many talks, are held back. */
const RECENT_WORDS = 12;
const RECENT_TALKS = 30;

const strings = (raw: unknown): string[] => (Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []);

interface Learner {
  cards: Sm2Card[];
  items: PcicItem[];
  vocab: Vocabulary;
  tenses: ReadonlySet<ResolvedTense>;
  day: string;
  srsDay: string;
}

/** A sentence that was typed in the learned language credits its learned words, like the typing step of the ladder. */
async function creditWords(learner: Learner, { target, source }: SentenceSet, [text, translations]: SentencePair, typed: string, correct: boolean, strictAccents: boolean): Promise<void> {
  const example = { en: 'exampleEn', es: 'exampleEs', hu: 'exampleHu', de: 'exampleDe' } as const;
  const item = { ...learner.items[0], id: 'sentence-mode', [example[target]]: text, [example[source]]: acceptedAnswers(translations)[0] };
  const [entry] = buildSentenceQueue({ target, cards: learner.cards, tenses: learner.tenses, items: [item], findItem: findPcicItem, levelOf: levelOfItem, today: learner.srsDay });
  if (!entry) return;
  const verdicts = gradeTypedWords(typed, entry, target, strictAccents);
  await recordTypedWords(correct ? verdicts.map((v) => ({ ...v, right: true })) : verdicts);
}

export default function SentenceModes({ set, level, levels, onPickLevel }: { set: SentenceSet; level: PcicLevel; levels: readonly PcicLevel[]; onPickLevel: (level: SentenceLevel) => void }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const s = t().sentenceModes;
  const { target, source } = set;
  // Every saved value is kept per pair and level.
  const scope = `${pairOf(target)}:${level}`;
  const { strictAccents, refresh } = useLearner();
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<Mode>('grow');
  const [learner, setLearner] = useState<Learner | null>(null);
  const [length, setLength] = useState<Adapt>(START);
  const [grow, setGrow] = useState<GrowRound | null>(null);
  const [talk, setTalk] = useState<TalkRound | null>(null);
  // Bumps on every answer: a sentence that comes again gets an empty field.
  const [seq, setSeq] = useState(0);
  const loaded = useRef('');
  const runOnce = useSingleFlight();
  const [dockH, setDockH] = useState(DOCK_RESERVE);
  const { dockLift, kbHeight } = useDockLift();
  // The level chip was tapped: the levels stand in the place of the modes until one is picked.
  const [picking, setPicking] = useState(false);

  const newGrow = useCallback(async (who: Learner, state: Adapt) => {
    const db = getDb();
    const recent = strings(await loadResumeValue(db, `sentences-grow-recent:${scope}`));
    const missed = strings(await loadResumeValue(db, `sentences-grow-missed:${scope}`));
    const next = buildGrowRound({ cards: who.cards, items: who.items, vocab: who.vocab, day: who.day, level, adapt: state, recent, missed, data: set.grow });
    // Remembered when the round is made: a learner who starts and leaves gets other words next time too.
    if (next) await saveResumeValue(db, `sentences-grow-recent:${scope}`, [...recent, ...next.words.map((w) => w.id)].slice(-RECENT_WORDS));
    await saveResumeValue(db, `sentences-grow:${scope}`, next);
    return next;
  }, [level, scope, set]);

  const newTalk = useCallback(async (who: Learner, state: Adapt) => {
    const db = getDb();
    const recent = strings(await loadResumeValue(db, `sentences-talk-recent:${scope}`));
    const picked = pickTalk(level, who.vocab, recent, set.talks);
    const next = picked ? startTalk(picked, who.day, state) : null;
    if (next) await saveResumeValue(db, `sentences-talk-recent:${scope}`, [...recent.filter((id) => id !== next.talkId), next.talkId].slice(-RECENT_TALKS));
    await saveResumeValue(db, `sentences-talk:${scope}`, next);
    return next;
  }, [level, scope, set]);

  const load = useCallback(async () => {
    const db = getDb();
    await refresh(['strictAccents']);
    const day = localDateString();
    const cards = dropOrphanCards(await db.getPcicCards(), (id) => findPcicItem(id) !== undefined);
    const items = pcicItemsForLevel(level);
    const lessons = tensesAt(level, resolvedTensesFromLessons(doneGrammarTopicProgress(target, await db.getGameProgress(GRAMMAR_PROGRESS_KEY)).keys()));
    const vocab = vocabularyWithBelow(
      cards,
      PCIC_LEVELS.slice(0, PCIC_LEVELS.indexOf(level)).flatMap((l) => pcicItemsForLevel(l)),
      (known) => withGrammarWords(level, vocabularyOf(known, items, findPcicItem, lessons, target)),
      (words) => buildGrowRound({ cards, items, vocab: words, day, level, adapt: START, data: set.grow }),
    );
    const who: Learner = { cards, items, vocab, tenses: new Set<ResolvedTense>([...lessons, 'presente']), day, srsDay: await loadSrsDay(db, day) };
    setLearner(who);
    // The same level on the same day: what is on screen stays (only the words the learner knows were read again).
    const key = `${scope} ${day}`;
    if (loaded.current !== key) {
      const state = await loadAdapt(db, scope, maxWordsAt(level));
      setMode((await loadResumeValue(db, MODE_KEY)) === 'talk' ? 'talk' : 'grow');
      setLength(state);
      setGrow(parseGrowRound(await loadResumeValue(db, `sentences-grow:${scope}`), day, level) ?? (await newGrow(who, state)));
      setTalk(parseTalkRound(await loadResumeValue(db, `sentences-talk:${scope}`), day, level, set.talks) ?? (await newTalk(who, state)));
      setSeq((n) => n + 1);
      loaded.current = key;
    }
    setLoading(false);
  }, [level, newGrow, newTalk, refresh, scope, set, target]);

  useScreenLoad(load, { hasData: learner !== null, setLoading });

  const pickMode = (next: Mode) => {
    if (next === mode) return;
    stopSpeech();
    setMode(next);
    setSeq((n) => n + 1);
    void saveResumeValue(getDb(), MODE_KEY, next);
  };

  const again = () =>
    void runOnce(async () => {
      if (!learner) return;
      if (mode === 'grow') setGrow(await newGrow(learner, length));
      else setTalk(await newTalk(learner, length));
      setSeq((n) => n + 1);
    });

  const talkData = talk ? findTalk(talk.talkId, set.talks) : undefined;
  const line = talk && talkData ? currentLine(talk, talkData) : undefined;
  const word = grow ? currentGrowWord(grow) : undefined;
  const pair = mode === 'grow' ? (grow ? currentGrowPair(grow) : undefined) : line?.pair;
  const dir: Direction = mode === 'grow' ? grow?.dir ?? 'en-es' : line?.dir ?? 'en-es';
  const tries = (mode === 'grow' ? grow?.tries : talk?.tries) ?? 0;

  const check = (typed: string) => {
    const [text, translations, english] = pair ?? ['', ''];
    const shown = acceptedAnswers(translations)[0];
    // The prompt is given in English: it says who the sentence speaks about.
    return dir === 'en-es' ? checkTranslation(typed, set.accepted(text, shown), target, english ?? shown, strictAccents, set.wide ? { own: false } : undefined) : checkTranslation(typed, translations, source, english ?? text, false, set.wide ? { own: true } : undefined);
  };
  const alt = (mode === 'grow' ? grow?.alt : talk?.alt) ?? null;

  // What comes after a mistake: the note under the answer says it, and Next asks it.
  const similarFor = (typed: string): SentencePair | null =>
    pair && learner ? similarTo({ pair, typed, best: check(typed).best, dir, vocab: learner.vocab, avoid: mode === 'grow' ? grow?.built : undefined, pairs: set.pairs, source }) : null;

  const onResult = (correct: boolean, typed: string) =>
    void runOnce(async () => {
      if (!pair || !learner) return;
      const db = getDb();
      const state = adapt(length, correct, maxWordsAt(level));
      await saveAdapt(db, scope, state);
      setLength(state);
      const similar = correct || tries > 0 ? null : similarFor(typed);
      // The next step is saved before anything is credited: a kill in between loses a credit, it never pays one twice.
      if (mode === 'grow' && grow) {
        const next = answerGrow(grow, correct, state, similar);
        await saveResumeValue(db, `sentences-grow:${scope}`, next.done ? null : next);
        if (next.done) await saveResumeValue(db, `sentences-grow-missed:${scope}`, next.missed);
        setGrow(next);
      } else if (talk && talkData) {
        const next = answerTalk(talk, talkData, correct, state, similar);
        await saveResumeValue(db, `sentences-talk:${scope}`, next.done ? null : next);
        setTalk(next);
      }
      setSeq((n) => n + 1);
      // The same sentence once more copies what was just shown: it earns nothing. A similar one is a new sentence.
      if (tries === 0 || alt) {
        if (dir === 'en-es') await creditWords(learner, set, pair, typed, correct, strictAccents);
        if (correct) {
          const { level: own } = await refresh(['level']);
          await awardXp(isHardSentence(pair[0], level, own, PCIC_LEVELS) ? 'sentenceHard' : 'sentence', hashString(pair[0].trim().toLowerCase()).toString(36));
        }
      }
      await countLearningToday();
    });

  // A learned word is not explained again; the round's own word is, while it is still to come on the Words tab.
  const glosses = pair && learner ? [...new Set([...(mode === 'grow' && word?.soon ? [word.id] : []), ...newWordsIn(pair[0], learner.vocab)])] : [];
  const meaning = (id: string): { word: string; means: string } => {
    const item = findPcicItem(id);
    return { word: firstForm((item && wordIn(item, target)) ?? '', target), means: (item && wordIn(item, source)) ?? '' };
  };

  const muted = { color: colors.tabIconDefault };
  const ink = { color: colors.text };

  const bubble = (who: 'ana' | 'me', es: string, key: string, playable = false) => (
    <View key={key} testID={`talk-${who}`} style={[styles.bubble, themedEdgeStyle(g), who === 'ana' ? styles.left : styles.right, { backgroundColor: who === 'ana' ? colors.card : colors.tint, borderColor: who === 'ana' ? colors.border : colors.tint }]}>
      {who === 'ana' && <Text style={[styles.small, muted]}>{set.partner}</Text>}
      <View style={styles.bubbleRow}>
        <Text style={[styles.said, { color: who === 'ana' ? colors.text : colors.onTint }]}>{es}</Text>
        {playable && <SpeakButton testID="talk-speak" onPress={() => { stopSpeech(); speak(es, speechLang(target), { gender: 'f' }); }} style={styles.speak} iconStyle={styles.speakIcon} />}
      </View>
    </View>
  );

  const header = (
    <SkinHeader>
      {/* One row, the same with the keyboard open or closed: nothing moves when it opens (Kálmán 2026-12-29). */}
      {picking ? (
        <SentenceLevelPicker levels={levels} active={level} onSelect={(next) => { setPicking(false); if (next !== level) onPickLevel(next); }} />
      ) : (
        <View style={styles.modes} accessibilityLabel={s.modesLabel}>
          {levels.length > 1 && (
            <Pressable
              testID="sentence-level-chip"
              accessibilityRole="button"
              accessibilityLabel={`${t().sentenceTab.levelPickerLabel}: ${level}`}
              onPress={() => setPicking(true)}
              style={[styles.mode, styles.levelChip, themedEdgeStyle(g), { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <Text style={[styles.modeText, ink]}>{`${level} ▾`}</Text>
            </Pressable>
          )}
          {MODES.map((m) => (
            <Pressable
              key={m}
              testID={`sentence-mode-${m}`}
              accessibilityRole="button"
              accessibilityState={{ selected: m === mode }}
              onPress={() => pickMode(m)}
              style={[styles.mode, themedEdgeStyle(g), { backgroundColor: m === mode ? colors.tint : colors.card, borderColor: m === mode ? colors.tint : colors.border }]}
            >
              <Text style={[styles.modeText, { color: m === mode ? colors.onTint : colors.text }]}>{s[m]}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </SkinHeader>
  );

  const feedback = <ScreenFeedback placement="header" level={level} languagePair={pairOf(target)} currentCard={mode === 'grow' ? `sentences-grow:${word?.id ?? 'done'}` : `sentences-talk:${talk?.talkId ?? 'none'}`} />;

  if (loading || !learner) {
    return (
      <View testID="sentence-modes" style={[styles.container, styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.tint} />
      </View>
    );
  }

  if (!pair) {
    const over = mode === 'grow' ? grow : talk;
    return (
      <View testID="sentence-modes" style={[styles.container, { backgroundColor: colors.background }]}>
        <SkinBackdrop />
        {header}
        {over ? (
          <ScrollView style={styles.fill} contentContainerStyle={styles.over}>
            <Text testID="sentence-mode-done" style={[styles.title, ink]}>{mode === 'grow' ? s.growDone : s.talkDone}</Text>
            <Text style={[styles.body, ink]}>{s.score(over.right, over.answered)}</Text>
            <Text style={[styles.body, muted]}>{s.length(length.len)}</Text>
            <ActionButton
              testID="sentence-mode-more"
              label={mode === 'grow' ? s.more : s.nextTalk}
              fill="a"
              onPress={again}
              brutalStyle={styles.more}
              classicStyle={[styles.more, styles.moreClassic, { backgroundColor: colors.accent }]}
              classicTextStyle={[styles.moreText, { color: colors.onTint }]}
            />
            {/* Below the button: the whole talk is taller than a phone. */}
            {mode === 'talk' && talk && talkData && <View style={styles.lines}>{spokenLines(talk, talkData).map((l, i) => bubble(l.who, l.es, String(i)))}</View>}
          </ScrollView>
        ) : (
          <Text testID="sentence-mode-empty" style={[styles.body, muted]}>{s.empty}</Text>
        )}
        {feedback}
      </View>
    );
  }

  const text = pair[0];
  const shown = acceptedAnswers(pair[1])[0];
  const item = word ? findPcicItem(word.id) : undefined;
  const answering = mode === 'talk' && !alt;
  const write = { en: s.writeEn, es: s.writeEs, hu: s.writeHu, de: s.writeDe };
  const answer = { en: s.answerEn, es: s.answerEs, hu: s.answerHu, de: s.answerDe };
  const field = { en: s.typeEn, es: s.typeEs, hu: s.typeHu, de: s.typeDe };
  const task = dir === 'en-es' ? (answering ? answer[target] : write[target]) : answering ? s.partnerSays(set.partner) : write[source];

  const top = (
    <View style={styles.top}>
      {mode === 'grow' && grow?.built.map((done) => (
        <View key={done} style={styles.row}>
          <Text testID="grow-built" style={[styles.built, ink]}>
            <Text style={{ color: colors.successText }}>✓ </Text>
            {done}
          </Text>
          <Text style={[styles.small, muted]}>{s.words(wordCount(done))}</Text>
        </View>
      ))}
      {mode === 'talk' && talk && talkData && line && (
        <>
          <Text style={[styles.small, muted]}>{`${talkData.title} · ${talk.lines.length} / ${talkData.turns.length}`}</Text>
          <View style={styles.lines}>
            {spokenLines(talk, talkData).slice(-2).map((l, i) => bubble(l.who, l.es, `${talk.lines.length}-${i}`))}
            {line.turn.who === 'ana' && !alt && bubble('ana', text, 'now', true)}
          </View>
        </>
      )}
      {/* A growing sentence says in the field itself which language to write in. */}
      {mode === 'talk' && (
        <View style={styles.row}>
          <Text testID="sentence-mode-task" style={[styles.task, ink]}>{task}</Text>
          <Text style={[styles.small, muted]}>{s.words(wordCount(text))}</Text>
        </View>
      )}
      {glosses.map((id) => {
        const m = meaning(id);
        return (
          <Text key={id} testID="sentence-mode-gloss" style={[styles.gloss, ink]}>
            <Text style={muted}>{s.newWord}: </Text>
            {`${m.word} = ${m.means}`}
          </Text>
        );
      })}
    </View>
  );

  return (
    <KeyboardAvoidingView testID="sentence-modes" style={[styles.container, { backgroundColor: colors.background }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SkinBackdrop />
      {header}
      <TypedSentenceCard
        key={`${mode}-${seq}`}
        top={top}
        sourceSentence={dir === 'en-es' ? shown : text}
        targetSentence={dir === 'en-es' ? text : shown}
        check={check}
        placeholder={field[dir === 'en-es' ? target : source]}
        hideSource={mode === 'talk' && dir === 'es-en' && !alt}
        lang={dir === 'en-es' ? target : source}
        strictAccents={strictAccents}
        speechLocale={speechLang(dir === 'en-es' ? target : source)}
        sourceSpeechLocale={speechLang(dir === 'en-es' ? source : target)}
        spoken={dir === 'es-en' ? { text, locale: speechLang(target) } : undefined}
        speakerGender={mode === 'grow' && item ? wordSpeakerGender(item, target) : undefined}
        onResult={onResult}
        dockLift={dockLift}
        keyboardOpen={kbHeight > 0}
        dockH={dockH}
        onDockHeight={setDockH}
        gradeButtons
        wrongNote={tries === 0 ? (typed) => (similarFor(typed) ? s.again : s.sameAgain) : undefined}
        speakOnPress
        hideSpeak={mode === 'talk' && dir === 'es-en' && !alt}
      />
      {feedback}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: spacing.xl },
  centered: { justifyContent: 'center' },
  fill: { flex: 1 },
  modes: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  mode: { flexGrow: 1, flexShrink: 1, minHeight: tapTarget, borderRadius: radius.full, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  levelChip: { flexGrow: 0, flexShrink: 0, paddingHorizontal: spacing.md },
  modeText: { fontSize: 14, fontWeight: fontWeight.semibold, textAlign: 'center' },
  top: { gap: spacing.sm, marginBottom: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  built: { flex: 1, fontSize: 16 },
  small: { fontSize: 13 },
  task: { flex: 1, fontSize: 16, fontWeight: '600' },
  gloss: { fontSize: 15 },
  lines: { gap: spacing.sm },
  bubble: { maxWidth: '82%', borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8 },
  left: { alignSelf: 'flex-start' },
  right: { alignSelf: 'flex-end' },
  bubbleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  said: { fontSize: 17, flexShrink: 1 },
  speak: { padding: 4 },
  speakIcon: { fontSize: 20 },
  over: { gap: spacing.md, paddingBottom: 24 },
  title: { fontSize: 22, fontWeight: '700' },
  body: { fontSize: 16, fontWeight: '500' },
  more: { alignSelf: 'stretch', marginTop: spacing.md },
  moreClassic: { paddingVertical: 14, borderRadius: 24, alignItems: 'center' },
  moreText: { fontSize: 16, fontWeight: '700' },
});
