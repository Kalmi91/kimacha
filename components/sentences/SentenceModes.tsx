import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import SpeakButton from '@/components/SpeakButton';
import TypedSentenceCard from '@/components/TypedSentenceCard';
import { ActionButton, themedEdgeStyle } from '@/components/grammar/Themed';
import { DOCK_RESERVE } from '@/components/learn/DockedAction';
import { useDockLift } from '@/components/learn/useDockLift';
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
import { exampleIn, firstForm, wordIn } from '@/lib/pcicItemText';
import { dropOrphanCards } from '@/lib/pcicSession';
import { loadResumeValue, saveResumeValue } from '@/lib/resumeStore';
import ScreenFeedback from '@/lib/screenFeedback';
import { START, adapt, loadAdapt, maxWordsAt, saveAdapt, type Adapt } from '@/lib/sentenceAdapt';
import { acceptedAnswers, checkTranslation, type SentenceCheck } from '@/lib/sentenceAnswers';
import { tensesAt, withGrammarWords } from '@/lib/sentenceBelow';
import { newWordsIn, vocabularyOf, wordCount, type Direction, type SentencePair, type Vocabulary } from '@/lib/sentenceGrow';
import { findTopic, mixedUp } from '@/lib/sentenceGrammar';
import { MODE_LEVELS, type SentenceSet } from '@/lib/sentenceSet';
import { similarTo } from '@/lib/sentenceSimilar';
import { MAX_MISSED, answerStream, cardsWithBelow, cardsWithMet, hasEnough, isEasyCard, parseStream, similarGrammar, startStream, withNextTask, type Stream, type StreamDeps } from '@/lib/sentenceStream';
import { buildSentenceQueue, recordTypedWords } from '@/lib/sentenceTab';
import { answerTalk, currentLine, findTalk, parseTalkRound, pickTalk, spokenLines, startTalk, type TalkRound } from '@/lib/sentenceTalk';
import { withoutSlips } from '@/lib/sentenceTypo';
import { gradeTypedWords } from '@/lib/sentenceTyping';
import { hashString } from '@/lib/shuffle';
import type { Sm2Card } from '@/lib/sm2';
import { speak, stop as stopSpeech } from '@/lib/speech';
import { useTheme } from '@/lib/ThemeContext';
import { localDateString } from '@/lib/usageStats';
import { useScreenLoad } from '@/lib/useScreenLoad';
import { useSingleFlight } from '@/lib/useSingleFlight';
import { awardXp, isHardSentence } from '@/lib/xpAward';

// The Sentences tab of the pairs that have a sentence set (lib/sentenceSet.ts: Spanish from English, Hungarian from English or
// Spanish, German and English from the others): two modes, both typed, both in the two directions. The running sentences
// (lib/sentenceStream.ts, Kálmán 2026-12-30) go on for as long as the learner likes, with no level to pick and no round that ends; the
// conversation (lib/sentenceTalk.ts) is a short talk with Ana (Anna in Hungarian, Lena in German, Emma in English). The length of the
// sentences follows the answers (lib/sentenceAdapt.ts). Every other language pair keeps the ladder of app/(tabs)/sentences.tsx.

type Mode = 'stream' | 'talk';
const MODES: readonly Mode[] = ['stream', 'talk'];
const MODE_KEY = 'sentences-mode';
/** How many talks are held back. */
const RECENT_TALKS = 30;
/** Above the levels with their own sentences the example sentence of a word is asked, up to this length. */
const MAX_EXAMPLE = 8;

const strings = (raw: unknown): string[] => (Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []);

interface Learner {
  cards: Sm2Card[];
  /** The cards, with the words of the levels below when the learner's own are too few. */
  wider: readonly Sm2Card[];
  /** The words of the level and of the next one. */
  items: PcicItem[];
  vocab: Vocabulary;
  tenses: ReadonlySet<ResolvedTense>;
  day: string;
  srsDay: string;
}

/** A sentence that was typed in the learned language credits its learned words, like the typing step of the ladder. Returns the
 *  words that went wrong. `slip`: a word had a slip in it, it is neither credited nor held against the learner. */
async function creditWords(learner: Learner, { target, source }: SentenceSet, [text, translations]: SentencePair, typed: string, correct: boolean, strictAccents: boolean, slip: boolean): Promise<string[]> {
  const example = { en: 'exampleEn', es: 'exampleEs', hu: 'exampleHu', de: 'exampleDe' } as const;
  const item = { ...learner.items[0], id: 'sentence-mode', [example[target]]: text, [example[source]]: acceptedAnswers(translations)[0] };
  const [entry] = buildSentenceQueue({ target, cards: learner.cards, tenses: learner.tenses, items: [item], findItem: findPcicItem, levelOf: levelOfItem, today: learner.srsDay });
  if (!entry) return [];
  const verdicts = gradeTypedWords(typed, entry, target, strictAccents);
  await recordTypedWords(slip ? verdicts.filter((v) => v.right) : correct ? verdicts.map((v) => ({ ...v, right: true })) : verdicts);
  return correct ? [] : verdicts.filter((v) => !v.right).map((v) => v.id);
}

export default function SentenceModes({ set, level }: { set: SentenceSet; level: PcicLevel }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const s = t().sentenceModes;
  const { target, source } = set;
  const pairId = pairOf(target);
  // The conversations are written up to B1.
  const talkLevel = MODE_LEVELS.find((l) => l === level) ?? MODE_LEVELS[MODE_LEVELS.length - 1];
  const scope = `${pairId}:${talkLevel}`;
  const { strictAccents, refresh } = useLearner();
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<Mode>('stream');
  const [learner, setLearner] = useState<Learner | null>(null);
  const [length, setLength] = useState<Adapt>(START);
  const [stream, setStream] = useState<Stream | null>(null);
  // What the learner knows at the sentence on screen (with the words met here).
  const [known, setKnown] = useState<Vocabulary | null>(null);
  const [talk, setTalk] = useState<TalkRound | null>(null);
  // Bumps on every answer: a sentence that comes again gets an empty field.
  const [seq, setSeq] = useState(0);
  const loaded = useRef('');
  const runOnce = useSingleFlight();
  const [dockH, setDockH] = useState(DOCK_RESERVE);
  const { dockLift, kbHeight } = useDockLift();

  const vocabOf = useCallback(
    (cards: readonly Sm2Card[], items: readonly PcicItem[], tenses: ReadonlySet<ResolvedTense>) => withGrammarWords(level, vocabularyOf(cards, items, findPcicItem, tenses, target)),
    [level, target],
  );

  const steps = useCallback(
    (id: string): readonly SentencePair[] => {
      if (set.grow[id]) return set.grow[id];
      const item = findPcicItem(id);
      const [text, shown] = item ? [exampleIn(item, target)?.trim(), exampleIn(item, source)?.trim()] : [];
      return text && shown && wordCount(text) <= MAX_EXAMPLE ? [[text, shown, item?.exampleEn]] : [];
    },
    [set, source, target],
  );

  // The words the learner has change only when a new one was met here: the vocabulary is built once for each such state.
  const built = useRef<{ who: Learner; key: string; deps: Pick<StreamDeps, 'cards' | 'easy' | 'vocab'> } | null>(null);
  // The talk that comes next (the one that was started, or the one the button brings): the sentences get the learner ready for it.
  const playedTalks = useRef<string[]>([]);
  const depsFor = useCallback(
    (who: Learner, state: Stream, len: number, started: TalkRound | null): StreamDeps => {
      const key = JSON.stringify([state.met, state.done]);
      if (built.current?.who !== who || built.current.key !== key) {
        const cards = cardsWithMet(who.wider, state);
        built.current = { who, key, deps: { cards, easy: vocabOf(cards.filter(isEasyCard), [], who.tenses), vocab: vocabOf(cards, who.items, who.tenses) } };
      }
      const next = started && !started.done ? findTalk(started.talkId, set.talks) : pickTalk(talkLevel, who.vocab, playedTalks.current, set.talks);
      return { ...built.current.deps, talk: next?.turns.flatMap((turn) => turn.lines), lang: target, level, items: who.items, srsDay: who.srsDay, len, steps, grammar: set.grammar, random: Math.random };
    },
    [level, set, steps, talkLevel, target, vocabOf],
  );

  const newTalk = useCallback(async (who: Learner, state: Adapt) => {
    const db = getDb();
    const recent = strings(await loadResumeValue(db, `sentences-talk-recent:${scope}`));
    const picked = pickTalk(talkLevel, who.vocab, recent, set.talks);
    const next = picked ? startTalk(picked, who.day, state) : null;
    playedTalks.current = next ? [...recent.filter((id) => id !== next.talkId), next.talkId].slice(-RECENT_TALKS) : recent;
    if (next) await saveResumeValue(db, `sentences-talk-recent:${scope}`, playedTalks.current);
    await saveResumeValue(db, `sentences-talk:${scope}`, next);
    return next;
  }, [scope, set, talkLevel]);

  const load = useCallback(async () => {
    const db = getDb();
    await refresh(['strictAccents']);
    const day = localDateString();
    const cards = dropOrphanCards(await db.getPcicCards(), (id) => findPcicItem(id) !== undefined);
    const at = PCIC_LEVELS.indexOf(level);
    const items = PCIC_LEVELS.slice(at, at + 2).flatMap((l) => pcicItemsForLevel(l));
    const tenses = new Set<ResolvedTense>([...tensesAt(level, resolvedTensesFromLessons(doneGrammarTopicProgress(target, await db.getGameProgress(GRAMMAR_PROGRESS_KEY)).keys())), 'presente']);
    const srsDay = await loadSrsDay(db, day);
    const who: Learner = { cards, wider: cards, items, vocab: vocabOf(cards, items, tenses), tenses, day, srsDay };
    who.wider = cardsWithBelow(cards, PCIC_LEVELS.slice(0, at).flatMap((l) => pcicItemsForLevel(l)), () => hasEnough(depsFor(who, startStream(day), START.len, null)));
    if (who.wider !== cards) {
      who.vocab = vocabOf(who.wider, items, tenses);
      built.current = null;
    }
    setLearner(who);
    // The same level on the same day: what is on screen stays (only the words the learner knows were read again).
    const key = `${scope} ${level} ${day}`;
    if (loaded.current !== key) {
      const max = maxWordsAt(level);
      const state = await loadAdapt(db, pairId, max, scope);
      setMode((await loadResumeValue(db, MODE_KEY)) === 'talk' ? 'talk' : 'stream');
      setLength(state);
      playedTalks.current = strings(await loadResumeValue(db, `sentences-talk-recent:${scope}`));
      const chat = parseTalkRound(await loadResumeValue(db, `sentences-talk:${scope}`), day, talkLevel, set.talks) ?? (await newTalk(who, state));
      setTalk(chat);
      const saved = parseStream(await loadResumeValue(db, `sentences-stream:${pairId}`), day, target);
      const next = saved.task ? saved : withNextTask(saved, depsFor(who, saved, state.len, chat));
      await saveResumeValue(db, `sentences-stream:${pairId}`, next);
      setStream(next);
      setKnown(depsFor(who, next, state.len, chat).vocab);
      setSeq((n) => n + 1);
      loaded.current = key;
    }
    setLoading(false);
  }, [depsFor, level, newTalk, pairId, refresh, scope, set, talkLevel, target, vocabOf]);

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
      setTalk(await newTalk(learner, length));
      setSeq((n) => n + 1);
    });

  const talkData = talk ? findTalk(talk.talkId, set.talks) : undefined;
  const line = talk && talkData ? currentLine(talk, talkData) : undefined;
  const running = mode === 'stream';
  const task = stream?.task ?? undefined;
  const pair = running ? (stream?.alt ?? task?.pair) : line?.pair;
  const dir: Direction = (running ? task?.dir : line?.dir) ?? 'en-es';
  const tries = (running ? stream?.tries : talk?.tries) ?? 0;
  const alt = (running ? stream?.alt : talk?.alt) ?? null;

  // The words with a slip in them count as right: `slips` has them (lib/sentenceTypo.ts).
  const check = (typed: string): SentenceCheck & { slips?: string[]; note?: string } => {
    const [text, translations, english] = pair ?? ['', ''];
    const shown = acceptedAnswers(translations)[0];
    const own = dir === 'es-en';
    const accepted = own ? translations : set.accepted(text, shown);
    const wide = set.wide ? { own } : undefined;
    // The prompt is given in English: it says who the sentence speaks about.
    const graded = (answer: string) => checkTranslation(answer, accepted, own ? source : target, english ?? (own ? text : shown), !own && strictAccents, wide);
    const first = graded(typed);
    if (first.ok) return first;
    const fixed = withoutSlips(typed, accepted, own ? source : target, set.pairs, own);
    if (!fixed) return first;
    const second = graded(fixed.text);
    return second.ok ? { ...second, slips: fixed.words, note: s.slip(fixed.words.join(', ')) } : first;
  };

  // The forms that were mixed up (soy / estoy): told under the answer, and practised a little longer.
  const mixedIn = (typed: string) => (pair && dir === 'en-es' ? mixedUp(target, pair[0], typed, running ? task?.topic : undefined) : undefined);

  // What comes after a mistake: the note under the answer says it, and Next asks it. Asked twice for one answer, it must be the same.
  const similarMemo = useRef<{ seq: number; typed: string; pair: SentencePair | null } | null>(null);
  const similarFor = (typed: string): SentencePair | null => {
    if (!pair || !learner) return null;
    const memo = similarMemo.current;
    if (memo && memo.seq === seq && memo.typed === typed) return memo.pair;
    const topic = running ? mixedIn(typed) : undefined;
    const found =
      (topic && stream && task?.topic === topic.id ? similarGrammar(depsFor(learner, stream, length.len, talk), stream, topic, task.side) : null) ??
      similarTo({ pair, typed, best: check(typed).best, dir, vocab: (running && known) || learner.vocab, avoid: running ? stream?.recent : undefined, pairs: set.pairs, source });
    similarMemo.current = { seq, typed, pair: found };
    return found;
  };

  const onResult = (correct: boolean, typed: string) =>
    void runOnce(async () => {
      if (!pair || !learner) return;
      const db = getDb();
      const state = adapt(length, correct, maxWordsAt(level));
      await saveAdapt(db, pairId, state);
      setLength(state);
      const similar = correct || tries > 0 ? null : similarFor(typed);
      // The same sentence once more copies what was just shown: it earns nothing. A similar one is a new sentence.
      const earns = tries === 0 || alt !== null;
      const credit = () => (earns && dir === 'en-es' ? creditWords(learner, set, pair, typed, correct, strictAccents, correct && (check(typed).slips?.length ?? 0) > 0) : Promise.resolve<string[]>([]));
      // The next step is saved before anything is credited: a kill in between loses a credit, it never pays one twice.
      if (running && stream) {
        const answered = answerStream(stream, { right: correct, mixed: correct ? undefined : mixedIn(typed)?.id, similar });
        const next = answered.next ? withNextTask(answered.state, depsFor(learner, answered.state, state.len, talk)) : answered.state;
        await saveResumeValue(db, `sentences-stream:${pairId}`, next);
        const wrongIds = await credit();
        const missed = [...new Set([...next.missed, ...wrongIds])].slice(-MAX_MISSED);
        const kept = wrongIds.length > 0 ? { ...next, missed } : next;
        if (kept !== next) await saveResumeValue(db, `sentences-stream:${pairId}`, kept);
        setStream(kept);
        setKnown(depsFor(learner, kept, state.len, talk).vocab);
      } else if (talk && talkData) {
        const next = answerTalk(talk, talkData, correct, state, similar);
        await saveResumeValue(db, `sentences-talk:${scope}`, next.done ? null : next);
        await credit();
        setTalk(next);
      }
      setSeq((n) => n + 1);
      if (earns && correct) {
        const { level: own } = await refresh(['level']);
        await awardXp(isHardSentence(pair[0], level, own, PCIC_LEVELS) ? 'sentenceHard' : 'sentence', hashString(pair[0].trim().toLowerCase()).toString(36));
      }
      await countLearningToday();
    });

  // A learned word is not explained again; one that was met here is, the first time only.
  const glosses = pair && known ? [...new Set([...(running && !alt && task?.kind === 'new' && task.wordId ? [task.wordId] : []), ...newWordsIn(pair[0], known)])] : [];
  const meaning = (id: string): { word: string; means: string } => {
    const item = findPcicItem(id);
    return { word: firstForm((item && wordIn(item, target)) ?? '', target), means: (item && wordIn(item, source)) ?? '' };
  };

  const muted = { color: colors.tabIconDefault };
  const ink = { color: colors.text };

  const bubble = (who: 'ana' | 'me', es: string, key: string, playable = false) => (
    <View key={key} testID={`talk-${who}`} style={[styles.bubble, themedEdgeStyle(g), who === 'ana' ? styles.left : styles.right, { backgroundColor: who === 'ana' ? colors.card : colors.tint, borderColor: who === 'ana' ? colors.border : colors.tint }]}>
      <View style={styles.bubbleRow}>
        <Text style={[styles.said, { color: who === 'ana' ? colors.text : colors.onTint }]}>{es}</Text>
        {playable && <SpeakButton testID="talk-speak" onPress={() => { stopSpeech(); speak(es, speechLang(target), { gender: 'f' }); }} style={styles.speak} iconStyle={styles.speakIcon} />}
      </View>
    </View>
  );

  const header = (
    <SkinHeader>
      {/* The same with the keyboard open or closed: nothing moves when it opens (Kálmán 2026-12-29). */}
      <View style={styles.modes} accessibilityLabel={s.modesLabel}>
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
    </SkinHeader>
  );

  const feedback = <ScreenFeedback placement="header" level={level} languagePair={pairOf(target)} currentCard={running ? `sentences-stream:${task?.pair[0] ?? 'none'}` : `sentences-talk:${talk?.talkId ?? 'none'}`} />;

  if (loading || !learner) {
    return (
      <View testID="sentence-modes" style={[styles.container, styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.tint} />
      </View>
    );
  }

  if (!pair) {
    return (
      <View testID="sentence-modes" style={[styles.container, { backgroundColor: colors.background }]}>
        <SkinBackdrop />
        {header}
        {!running && talk ? (
          <ScrollView style={styles.fill} contentContainerStyle={styles.over}>
            <Text testID="sentence-mode-done" style={[styles.title, ink]}>{s.talkDone}</Text>
            <Text style={[styles.body, ink]}>{s.score(talk.right, talk.answered)}</Text>
            <ActionButton
              testID="sentence-mode-more"
              label={s.nextTalk}
              fill="a"
              onPress={again}
              brutalStyle={styles.more}
              classicStyle={[styles.more, styles.moreClassic, { backgroundColor: colors.accent }]}
              classicTextStyle={[styles.moreText, { color: colors.onTint }]}
            />
            {/* Below the button: the whole talk is taller than a phone. */}
            {talkData && <View style={styles.lines}>{spokenLines(talk, talkData).map((l, i) => bubble(l.who, l.es, String(i)))}</View>}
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
  const item = task?.wordId ? findPcicItem(task.wordId) : undefined;
  // The empty field says what to do: "Answer in Spanish" in a talk, else "Type the sentence here in ...".
  const field = { en: s.typeEn, es: s.typeEs, hu: s.typeHu, de: s.typeDe };
  const answer = { en: s.answerEn, es: s.answerEs, hu: s.answerHu, de: s.answerDe };
  const placeholder = dir === 'en-es' && !running && !alt ? answer[target] : field[dir === 'en-es' ? target : source];

  // The forms to choose from, or that an earlier word comes back.
  const tag = findTopic(target, task?.topic)?.label ?? (task?.kind === 'fresh' ? s.review : task?.talk ? s.forTalk : undefined);

  const top = (
    <View style={styles.top}>
      {running && (tag !== undefined || !!stream?.right) && (
        <View style={styles.row}>
          <Text testID="stream-tag" style={[styles.tag, ink]}>{tag ?? ''}</Text>
          {!!stream?.right && <Text testID="stream-today" style={[styles.small, muted]}>{s.today(stream.right)}</Text>}
        </View>
      )}
      {mode === 'talk' && talk && talkData && line && (
        <>
          <Text style={[styles.small, muted]}>{`${set.partner} · ${talkData.title} · ${talk.lines.length} / ${talkData.turns.length}`}</Text>
          <View style={styles.lines}>
            {spokenLines(talk, talkData).slice(-2).map((l, i) => bubble(l.who, l.es, `${talk.lines.length}-${i}`))}
            {line.turn.who === 'ana' && !alt && bubble('ana', text, 'now', true)}
          </View>
        </>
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
        placeholder={placeholder}
        hideSource={!running && dir === 'es-en' && !alt}
        lang={dir === 'en-es' ? target : source}
        strictAccents={strictAccents}
        speechLocale={speechLang(dir === 'en-es' ? target : source)}
        sourceSpeechLocale={speechLang(dir === 'en-es' ? source : target)}
        spoken={dir === 'es-en' ? { text, locale: speechLang(target) } : undefined}
        speakerGender={running && item ? wordSpeakerGender(item, target) : undefined}
        onResult={onResult}
        dockLift={dockLift}
        keyboardOpen={kbHeight > 0}
        dockH={dockH}
        onDockHeight={setDockH}
        gradeButtons
        wrongNote={(typed) => {
          const topic = mixedIn(typed);
          return [topic && s.rules[topic.id], tries === 0 && (similarFor(typed) ? s.again : s.sameAgain)].filter(Boolean).join('\n');
        }}
        speakOnPress
        hideSpeak={!running && dir === 'es-en' && !alt}
      />
      {feedback}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  // a phone browser with the keyboard open leaves about 190 px to the scroller: no empty band above the docked button
  container: { flex: 1, paddingHorizontal: spacing.xl, paddingTop: spacing.md },
  centered: { justifyContent: 'center' },
  fill: { flex: 1 },
  modes: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  mode: { flexGrow: 1, flexShrink: 1, minHeight: tapTarget, borderRadius: radius.full, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  modeText: { fontSize: 14, fontWeight: fontWeight.semibold, textAlign: 'center' },
  top: { gap: spacing.sm, marginBottom: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  tag: { flex: 1, fontSize: 15, fontWeight: fontWeight.semibold },
  small: { fontSize: 13 },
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
