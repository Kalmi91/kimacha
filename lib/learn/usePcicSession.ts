import { useCallback, useEffect, useMemo, useRef, useState, type SetStateAction } from 'react';
import { Keyboard, TextInput } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { speak, speakAuto, speakerGenderFor, stopSpeaking } from '@/lib/speech';
import { speakRevealed as speakRevealedShared } from '@/lib/learn/speakRevealed';
import { rightButOther } from '@/lib/learn/otherCardWord';
import { gradeCardAnswer } from '@/lib/learn/wordAnswer';
import { addWord, useWordDifferences } from '@/lib/learn/wordDifference';
import { getDb } from '@/lib/database';
import { useLearner } from '@/lib/learner';
import { useFocusOnNewCard } from '@/lib/learn/useFocusOnNewCard';
import { noteCardGraded } from '@/lib/cloud/guest';
import { pairOf, sourceFor, type Lang } from '@/lib/languagePair';
import { exampleIn, wordIn } from '@/lib/pcicItemText';
import { speechLang } from '@/lib/languages';
import { localDateString, DEFAULT_DAILY_NEW_LIMIT } from '@/lib/usageStats';
import { addXp, getXp, wholeXp, xpForCard, xpForHalf, type DailyXp } from '@/lib/dailyXp';
import { pcicItemsForLevel, findPcicItem, type PcicLevel, type PcicTarget } from '@/data/pcic';
import { gradePcicAnswer, gradeSentenceAnswer, preferExampleForm, suggestedGrade, type PcicGrade } from '@/lib/pcicMatch';
import { LEVEL_TIP_AFTER, noteAbcTip, noteFirstCard, noteLevelChip, noteWrongAnswer } from '@/lib/learnTips';
import { useLearnTipOpen } from '@/lib/learnTipOpen';
import { articleOf, composeAnswer, type ArticlePick } from '@/lib/articlePicker';
import { sm2Review, sm2MarkKnown, sm2MarkLearned, type Sm2Card, type Sm2Grade } from '@/lib/sm2';
import { introSides, introSpokenWord, shouldIntro } from '@/lib/learn/introCard';
import { FLOW_GAME_ID, buildMatchWindow, liveFlowRows, matchRows, matchWindowDue, missingTypeCards, nextRecall, readFlowRows, recallDueDay, stagedIds, typeGraduates, withStage, withoutRow, withoutStaged, type FlowRow } from '@/lib/learn/a1Flow';
import { pickLearnSession, continueLearnSession, skipReplacement, restoreReturnTimers, REVIEWS_BEFORE_NEW, type LearnSessionOptions } from '@/lib/pcicSession';
import { advanceLearnSrsDay } from '@/lib/learn/srsDay';
import { countDoneToday, countIntroducedTodayByKind, dayBatchDone, requeueAfterGrade, requeueAfterUndo, newTopUp, shouldAskMoreNew, nextPcicNewBonus, pcicSessionNewLimit, practiceTopUpStep, PCIC_NEW_BONUS_STEP, thinSentences, dropOrphanCards, countFinishedToday } from '@/lib/pcicSession';
import { cardsForLevel } from '@/lib/pcicLevels';
import { activeBand, bandOrder, loadBand, saveBand, splitBands, type PcicBand } from '@/lib/pcicBands';
import { countLearned } from '@/lib/pcicStats';
import { applyLearnResume, buildLearnResume, clearLevelResume, isLearnResumeFor, loadLearnResume, loadNewDeclinedDay, saveLearnResume, saveNewDeclinedDay } from '@/lib/learnResume';
import { DOCK_RESERVE } from '@/components/learn/DockedAction';
import { useDockLift } from '@/components/learn/useDockLift';
import { GRAMMAR_PROGRESS_KEY } from '@/lib/grammar/syllabus';
import { noteHuAccentForgiven } from '@/lib/huAccentIntro';
import { EXAM_LEVELS } from '@/lib/exam/types';
import { examStatusFor, examUnlock, levelHasLesson, type ExamLevelStatus } from '@/lib/exam/unlock';
import { useScreenLoad } from '@/lib/useScreenLoad';
import { loadResumeValue, saveResumeValue } from '@/lib/resumeStore';
import { loadNewAmongReviews } from '@/lib/learn/newAmongReviews';
import { arrangeQueue, emptyFatigue, FATIGUE_KEY, isFatigueReview, readFatigue, recordMiss, undoMiss, type FatigueOptions, type FatigueState } from '@/lib/learn/fatigue';
import { answerLog } from '@/lib/answerLog';
import { ensureSeeded, recordWordAnswer, restoreWordEntry, type MissedRow } from '@/lib/missedWords';
import { currentRun, FATIGUE_DETECTOR, FATIGUE_OFFER_KEY, readFatigueOffer, shouldOfferFatigue, type FatigueOffer, type FatigueOfferState } from '@/lib/learn/fatigueDetector';

// How long the level picker sheet takes to close (the RN-web Modal's 250 ms exit animation, which starts about 100 ms late, plus a margin).
const SHEET_CLOSE_MS = 500;

// The PCIC tab. English -> Spanish typing, with Anki buttons
// (again/hard/good/easy), on the standalone SM-2 scheduler (lib/sm2.ts).
// It does not use the FSRS `cards`/`sessionQueue` scheduler and does not touch it.

// Sentence thinning (thinSentences).
export function pcicIntroOrder(memberIds: string[]): string[] {
  return thinSentences(memberIds, (id) => findPcicItem(id)?.kind, (id) => id);
}

// With "No pile-up" the more-new-words question is asked only among the reviews, and not at a daily limit of 0 (no "today's new words" to use up).
const askMoreNewOff = (noPileUp: boolean, newAmongReviews: boolean, limit: number) => noPileUp && (!newAmongReviews || limit <= 0);

// The same order without the words that are in a stage of the A1 beginner flow (lib/learn/a1Flow.ts): they are not new cards any more.
function flowOrder(memberIds: string[], staged: ReadonlySet<string>): string[] {
  return withoutStaged(pcicIntroOrder(memberIds), staged);
}

// Snapshot of one undoable grade. `counted` = whether it also advanced the
// counters (the "Don't learn this" button will write false here).
interface UndoEntry {
  before: Sm2Card;
  after: Sm2Card;
  typed: string;
  grade: PcicGrade | null;
  wasNew: boolean;
  // This grade added one to the "New" tile (not for a word of the flow's stage 'type': it was counted when learned).
  countedNew?: boolean;
  g: Sm2Grade;
  counted: boolean;
  // The XP this grade added (undo takes it back); absent when it added none.
  xp?: { date: string; points: number };
  fatigueMiss?: { day: string; parked: boolean };
  answerPair?: string;
  answerThinkMs?: number;
  // The missed-words row before this grade (null = none), put back by the undo.
  missedBefore?: MissedRow | null;
  // An A1 beginner card's "I learned it": the undo also takes the word out of its flow stage.
  flow?: boolean;
  // A right typed answer that graduated a word out of stage 'type': the undo puts the stage back.
  typeDone?: boolean;
  // "Don't learn this" on a new word: the new word that took its place (undo takes it back out).
  added?: string;
}

// The PCIC tab's learning session: state, SRS stepping (SM-2), XP and streak writes,
// level switching and the resume snapshot. The screen (app/(tabs)/index.tsx) renders it
// through components/learn/PcicCardView.tsx.
export function usePcicSession() {
  const [loading, setLoading] = useState(true);
  // Counts the finished loads (the first one, a refocus, a level switch): the read-aloud + input-focus effect
  // below depends on it, so coming back to the tab reads the prompt again and refocuses the field, even though a
  // refocus no longer flips `loading`.
  const [loadSeq, setLoadSeq] = useState(0);
  const [today, setToday] = useState('');
  const todayRef = useRef('');
  const [srsDay, setSrsDay] = useState('');
  const noPileUpRef = useRef(true);
  const newAmongReviewsRef = useRef(true);
  const reviewIdsRef = useRef<ReadonlySet<string>>(new Set());
  // day|level|source|target of the last load: a refocus of the same session keeps its screen state (load()).
  const sessionKeyRef = useRef('');
  const [level, setLevel] = useState<PcicLevel>('B1');
  // The part of a split level chosen in the picker (Hungarian A1 / A1+, lib/pcicBands.ts); null on every other level.
  const [chosenBand, setChosenBand] = useState<PcicBand | null>(null);
  // The target language of the active pair (onboarding.target);
  // it decides the card's prompt/answer direction, the TTS locale and how the
  // article button row / posOf appear.
  const [target, setTarget] = useState<PcicTarget>('es');
  // The native language of the active pair: the prompt side of the card (en for en-es, es for es-en, ...).
  const [sourceLang, setSourceLang] = useState<Lang>('en');
  // The level picker sheet: the N/total progress it shows
  // needs the cards of ALL four levels, not just the active one.
  const [levelSheetOpen, setLevelSheetOpen] = useState(false);
  const [allLevelCards, setAllLevelCards] = useState<Sm2Card[]>([]);
  // The level exam rows (A1-B2) on the level picker sheet.
  const [examLevels, setExamLevels] = useState<ExamLevelStatus[]>([]);
  // The Settings accent-strictness switch also applies to PCIC
  // typing (the strictAccents param of gradePcicAnswer).
  // The stepper of the Settings "Missed word comes back
  // after"; it supplies the returnAt of the "again" branch of requeueAfterGrade.
  // Both come from the learner store (load() refreshes them).
  const { strictAccents, againDelaySec, hasLevel, introCard, refresh, setLevel: saveLevel } = useLearner();
  const [allCards, setAllCards] = useState<Map<string, Sm2Card>>(new Map());
  const [queue, setRawQueue] = useState<Sm2Card[]>([]);
  const [fatigue, setFatigue] = useState<FatigueState>(() => emptyFatigue(''));
  const fatigueRef = useRef(fatigue);
  const [fatigueOptions, setFatigueOptions] = useState<FatigueOptions>({ tiredButton: false, missCap: false });
  const fatigueOptionsRef = useRef(fatigueOptions);
  const [fatigueOffer, setFatigueOffer] = useState<FatigueOffer | null>(null);
  const deferredFatigueOfferRef = useRef<FatigueOffer | null>(null);
  const fatigueOfferStateRef = useRef<FatigueOfferState>(readFatigueOffer(null, ''));
  const thinkRef = useRef<{ key: string; startedAt: number; thinkMs: number | null } | null>(null);
  // Every queue write, including functional updates, passes the same pure layer.
  const setQueue = useCallback((next: SetStateAction<Sm2Card[]>, opts: Pick<FatigueOptions, 'keepFirst' | 'mixNew'> = {}) => {
    setRawQueue((prev) => arrangeQueue(typeof next === 'function' ? next(prev) : next, todayRef.current, fatigueRef.current,
      { ...fatigueOptionsRef.current, mixNew: true, ...opts }));
  }, []);
  const persistFatigue = async (next: FatigueState) => {
    fatigueRef.current = next;
    setFatigue(next);
    await saveResumeValue(getDb(), FATIGUE_KEY, next);
  };
  // Number of cards already finished today when the "+N new words" expansion happens; the bar measures the new batch relative to this.
  // The base applies to ONE LEVEL (finished cards are counted at the viewed level) and is not valid on another level.
  const [batchBase, setBatchBase] = useState<{ day: string; level: string; n: number }>({ day: '', level: '', n: 0 });
  const [typedAnswer, setTypedAnswer] = useState('');
  const [articlePick, setArticlePick] = useState<ArticlePick>('');
  const [grade, setGrade] = useState<PcicGrade | null>(null);
  // Open/closed state of the (i) explanation. It stores the itemId (not
  // a boolean), so that closing on a card change is a DERIVED state, without an effect
  // (react-hooks/set-state-in-effect).
  const [noteOpenFor, setNoteOpenFor] = useState<string | null>(null);
  const [sessionAnswered, setSessionAnswered] = useState(0);
  const [sessionNew, setSessionNew] = useState(0);
  const [sessionAgain, setSessionAgain] = useState(0);
  const [lastGraded, setLastGradedState] = useState<UndoEntry | null>(null);
  // The undo entry as a ref, so a second Undo tap (or one racing a grade) sees it gone before React re-renders.
  const lastGradedRef = useRef<UndoEntry | null>(null);
  const setLastGraded = useCallback((x: UndoEntry | null) => { lastGradedRef.current = x; setLastGradedState(x); }, []);
  const undoingRef = useRef(false);
  const tiringRef = useRef(false);
  const pendingLevelRef = useRef<PcicLevel | null>(null);
  const loadGenRef = useRef(0);
  const pickerOnRef = useRef(true);
  // Today's XP from the card grades (lib/dailyXp.ts); `date` tells when it was written,
  // so a screen left open past midnight shows 0 again (see xpToday below).
  const [dailyXp, setDailyXp] = useState<DailyXp>({ date: '', xp: 0 });
  // The daily budget expanded with the "+10 new words" button,
  // persisted in the learn_settings.new_bonus/new_bonus_date columns (it
  // expires with the calendar day); load() reads it back from the DB, it does not reset it.
  const [pcicBonus, setPcicBonus] = useState(0);
  // FB542: the budget ran out while reviews are left: the learner is asked about more new words instead of getting +10 by
  // itself; the question replaces the card until it is answered. "No" is remembered for the day (learn-new-declined).
  const [askMoreNew, setAskMoreNew] = useState(false);
  const [newDeclinedDay, setNewDeclinedDay] = useState('');
  // The Settings "New words a day" (learn_settings.daily_new_limit,
  // previously read only by the deleted Learn tab) now also sets the number of
  // PCIC daily new items; the header's "new" chip counts from it (queue state === 'new').
  const [dailyNewLimit, setDailyNewLimit] = useState(DEFAULT_DAILY_NEW_LIMIT);
  // Measured height of the docked Check/Next bar, for the scroll view's bottom padding
  // and for the 💬 bottomOffset (DockedAction.tsx; Learn's DOCK_RESERVE is the default).
  const [dockH, setDockH] = useState(DOCK_RESERVE);
  // The docked bar rises above the keyboard, as on the Learn tab.
  const { dockLift, kbHeight } = useDockLift();
  // The input field gets focus on every NEW card (see the focus effect below).
  const inputRef = useRef<TextInput>(null);
  // In-flight guard of handleGrade: a double tap must not grade the same card twice.
  const gradingRef = useRef(false);
  const pendingSkipRef = useRef(0);
  const actedRef = useRef<string | null>(null);
  const pendingRef = useRef(new Set<Promise<unknown>>());
  const mutationSeqRef = useRef(0);
  const track = useCallback(<T,>(p: Promise<T>): Promise<T> => {
    mutationSeqRef.current += 1;
    pendingRef.current.add(p);
    const done = () => { pendingRef.current.delete(p); };
    p.then(done, done);
    return p;
  }, []);
  // The input field REMOUNTS on every new card
  // (the TextInput `key` contains this counter). Reason: after Check the field
  // became `editable={false}`, then editable again after Next, on the same
  // native EditText. On Android a field that was disabled and then re-enabled keeps
  // its old InputConnection / composing state: `focus()` sometimes does not
  // open the keyboard, and deleting from text that Gboard still considers
  // "being typed" does not work. A fresh field =
  // a fresh InputConnection, and the focus effect below opens the keyboard on every mount.
  // The counter also covers the case when the same card comes back (again).
  const [cardSeq, setCardSeq] = useState(0);
  // The notice after another right word (or another form of the asked one), keyed to the card it was typed on.
  const [otherWordFor, setOtherWordFor] = useState<{ key: string; word: string; form: boolean } | null>(null);
  // The other right words typed on this card so far: the result says how they differ from the asked one.
  const [otherWordsFor, setOtherWordsFor] = useState<{ key: string; words: string[] } | null>(null);
  const [retrySeq, setRetrySeq] = useState(0); // asks for the focus again after the blur that follows Enter
  // Bumped by "Not yet" on the A1 intro card: the same card can be the next one again (a one-card queue), and its word is spoken again.
  const [introSeq, setIntroSeq] = useState(0);
  // The A1 beginner flow (lib/learn/a1Flow.ts): the stage rows of the words that were marked learned (empty with the intro
  // switch off or at another level), the same ids as a ref for the queue builders, and a counter that renews the matching window.
  const [flowRows, setFlowRowsState] = useState<FlowRow[]>([]);
  const flowRowsRef = useRef<FlowRow[]>([]);
  // The rows are also kept in a ref, so a handler right after another one (a grade, a recall answer) sees the latest rows.
  const setFlowRows = useCallback((next: FlowRow[] | ((prev: FlowRow[]) => FlowRow[])) => {
    flowRowsRef.current = typeof next === 'function' ? next(flowRowsRef.current) : next;
    setFlowRowsState(flowRowsRef.current);
  }, []);
  const stagedRef = useRef<ReadonlySet<string>>(new Set());
  const [windowSeq, setWindowSeq] = useState(0);

  // `overrideLevel` for the immediate switch coming from the level picker sheet,
  // so that there is no need to wait a render round for setLevel (the new level is
  // already in the db, load() just re-reads it with it).
  const loadOnce = useCallback(async (overrideLevel?: PcicLevel, final = false, gen = loadGenRef.current): Promise<boolean> => {
    while (pendingRef.current.size > 0) await Promise.allSettled([...pendingRef.current]);
    const seq = mutationSeqRef.current;
    const db = getDb();
    const day = localDateString();
    // The target language of the active pair decides which direction's
    // deck is built (the learner store calls data/pcic.ts setPcicTarget); it must come BEFORE the
    // pcicItemsForLevel call, otherwise the words of the old direction would come.
    const { target: dir, source: src } = await refresh(['direction']);
    setTarget(dir);
    setSourceLang(sourceFor(dir, src));
    // If the active pair does not yet have an explicitly chosen level (Settings
    // direction switch to a direction that was not onboarded earlier; a fresh onboarding
    // always makes the user choose, so it never gets here unchosen), the level picker sheet
    // opens by itself, the same sheet as when tapping the header chip.
    let lvl: PcicLevel;
    if (overrideLevel) {
      lvl = overrideLevel;
    } else {
      const chosen = await refresh(['hasLevel', 'level']);
      if (!chosen.hasLevel) setLevelSheetOpen(true);
      lvl = chosen.level;
    }
    const levelIds = pcicItemsForLevel(lvl).map((i) => i.id);
    const bandPick = splitBands(levelIds) ? await loadBand(db, lvl) : null;
    const newOrder = bandOrder(levelIds, bandPick);
    const rawCards = await db.getPcicCards();
    // Skips the orphaned SRS rows of the old PCIC corpus (item ids that
    // no longer exist in the loaded corpus) before the
    // session is built from them.
    const cards = dropOrphanCards(cardsForLevel(rawCards, lvl), (id) => findPcicItem(id) !== undefined);
    const { introCard: introOn } = await refresh(['strictAccents', 'introCard']);
    // With the switch off the flow is off: its stage rows are ignored and the words are plain SRS cards.
    const flow = introOn ? liveFlowRows(readFlowRows(await db.getGameProgress(FLOW_GAME_ID)), cards) : [];
    stagedRef.current = stagedIds(flow);
    const { tiredButton, missCap, fatigueDetector } = await refresh(['tiredButton', 'missCap', 'fatigueDetector']);
    const newAmongReviews = await loadNewAmongReviews(db);
    newAmongReviewsRef.current = newAmongReviews;
    const loadedOptions = { tiredButton, missCap, detector: fatigueDetector, newGap: newAmongReviews ? REVIEWS_BEFORE_NEW : 1 };
    const loadedFatigue = tiredButton || missCap || fatigueDetector ? readFatigue(await loadResumeValue(db, FATIGUE_KEY), day) : emptyFatigue(day);
    const parked = missCap ? loadedFatigue.parked : [];
    const noPileUp = await db.getNoPileUp();
    noPileUpRef.current = noPileUp;
    const reviewDay = await advanceLearnSrsDay(db, day, cards, parked, lvl);
    setSrsDay(reviewDay);
    fatigueOfferStateRef.current = readFatigueOffer(fatigueDetector ? await loadResumeValue(db, FATIGUE_OFFER_KEY) : null, day);
    deferredFatigueOfferRef.current = null;
    setFatigueOffer(null);
    fatigueOptionsRef.current = loadedOptions;
    setFatigueOptions(loadedOptions);
    fatigueRef.current = loadedFatigue;
    setFatigue(loadedFatigue);
    const newLimit = await db.getDailyNewLimit();
    await refresh(['againDelaySec']);
    const bonus = await db.getPcicNewBonus(day);
    if (gen !== loadGenRef.current) return true; // superseded before it set the level (C57)
    const introducedToday = cards.filter((c) => c.introducedAt === day).length;
    // The daily budget is DAILY: items introduced today are counted across all levels (lib/pcicSession.ts pcicSessionNewLimit).
    const introducedAllLevels = dropOrphanCards(rawCards, (id) => findPcicItem(id) !== undefined).filter((c) => c.introducedAt === day).length;
    setLevel(lvl);
    setChosenBand(bandPick);
    setAllLevelCards(rawCards);
    const examGrammarRows = await db.getGameProgress(GRAMMAR_PROGRESS_KEY);
    // Only a level that has a written lesson has a row (otherwise the exam could never open).
    const examResults = await db.getExamResults();
    setExamLevels(
      EXAM_LEVELS.filter((l) => levelHasLesson(l, dir)).map((l) => examStatusFor(l, dir, rawCards, examGrammarRows, examResults[l])),
    );
    setDailyNewLimit(newLimit);
    todayRef.current = day;
    setToday(day);
    setDailyXp(await getXp(day));
    setAllCards(new Map(cards.map((c) => [c.itemId, c])));
    setFlowRows(flow);
    // Card-level resume: the saved order and the "again" timers are put back on the rebuilt queue (invalid after a day change / level change).
    const resume = await loadLearnResume(db, lvl);
    // The tired button was switched off while tired mode was on: the saved order is the tired one, so only its top card is kept (C56).
    const staleTired = resume !== null && !(tiredButton || fatigueDetector) && readFatigue(await loadResumeValue(db, FATIGUE_KEY), day).tired;
    const resumeOrder = staleTired ? { ...resume, order: resume.order.slice(0, 1) } : resume;
    const pickedBase = pickLearnSession(cards, flowOrder(newOrder, stagedRef.current), { srsDay: reviewDay, calendarDay: day, noPileUp, newAmongReviews, parked, newLimit: pcicSessionNewLimit({ limit: newLimit, bonus, introducedAllLevels, introducedThisLevel: introducedToday }) });
    // The typing cards of the flow (a recall answered "knew it" earlier today) are rebuilt from their rows after a reload.
    // A card missed today keeps the return time stored with its grade (restoreReturnTimers): the queue is rebuilt without the snapshot too.
    const picked = restoreReturnTimers([...pickedBase, ...missingTypeCards(pickedBase, cards, flow).filter((c) => !parked.includes(c.itemId))], day);
    const prevReviewIds = reviewIdsRef.current;
    reviewIdsRef.current = new Set(picked.filter((c) => isFatigueReview(c, day)).map((c) => c.itemId));
    // The card that was on screen when the learner left stays first even if a lowered daily limit dropped it (C52).
    const leftOn = isLearnResumeFor(resume, day, lvl) ? cards.find((c) => c.itemId === resume.order[0] && c.state === 'new' && !stagedRef.current.has(c.itemId)) : undefined;
    const restored = applyLearnResume(leftOn && !picked.some((c) => c.itemId === leftOn.itemId) ? [leftOn, ...picked] : picked, resumeOrder, day, lvl);
    // The card that was on top before leaving stays on top (tired mode, the new-word order or an expired timer must not re-sort it away).
    const keepFirst = isLearnResumeFor(resume, day, lvl) && restored[0]?.itemId === resume.order[0];
    const resumed = arrangeQueue(restored, day, loadedFatigue, { ...loadedOptions, mixNew: true, keepFirst });
    if (fatigueDetector && !loadedFatigue.tired) {
      const run = currentRun(answerLog.recent(pairOf(dir, sourceFor(dir, src)), FATIGUE_DETECTOR.MAX_RUN_ANSWERS), Date.now());
      // Replay this run so an unanswered offer survives reopening even after later answers improve.
      for (let end = 1; end <= run.length; end++) {
        const offer = shouldOfferFatigue(run.slice(0, end), fatigueOfferStateRef.current, {
          enabled: fatigueDetector, tired: loadedFatigue.tired, hasReview: resumed.some(c => isFatigueReview(c, day)),
        });
        if (offer) { setFatigueOffer(offer); break; }
      }
    }
    // FB542: reviews left with the new-word budget used up: ask about more new words (lib/pcicSession.ts shouldAskMoreNew).
    const declinedDay = await loadNewDeclinedDay(db, lvl);
    const pickerOn = await db.getArticlePicker();
    if (!final && seq !== mutationSeqRef.current) return false;
    // A newer load (level picked again, refocus) superseded this one: it must not apply its state (C57).
    if (gen !== loadGenRef.current) return true;
    pickerOnRef.current = pickerOn;
    if (!pickerOn) setArticlePick('');
    setNewDeclinedDay(declinedDay);
    setAskMoreNew(!askMoreNewOff(noPileUp, newAmongReviews, newLimit) && shouldAskMoreNew(resumed, cards, flowOrder(newOrder, stagedRef.current), day, { limit: newLimit, bonus, introducedAllLevels, introducedThisLevel: introducedToday }, declinedDay));
    // A refocus on the same day, level and language pair (tab switch, back from another screen) keeps the session as it
    // was: the tiles and the undo (while its card is unchanged in the DB), and the typed or revealed answer while the
    // same card is on top. A level switch, a new day or a pair change starts fresh.
    const sessionKey = `${day}|${lvl}|${src}|${dir}`;
    const sameSession = !overrideLevel && sessionKeyRef.current === sessionKey;
    const sameCard = sameSession && isLearnResumeFor(resume, day, lvl) && resume.order[0] === resumed[0]?.itemId;
    // The day's reviews stay reviews for the undo gate after a tab switch (C06).
    if (sameSession) reviewIdsRef.current = new Set([...reviewIdsRef.current, ...prevReviewIds]);
    sessionKeyRef.current = sessionKey;
    const stored = new Map(cards.map((c) => [c.itemId, c]));
    const untouched = (c: Sm2Card) => {
      const s = stored.get(c.itemId);
      return s !== undefined && s.state === c.state && s.due === c.due && s.reps === c.reps && !!s.known === !!c.known;
    };
    setQueue(resumed, { mixNew: false, keepFirst });
    if (isLearnResumeFor(resume, day, lvl) && resume.base !== null) setBatchBase({ day, level: lvl, n: resume.base });
    else setBatchBase((prev) => (prev.level === lvl ? prev : { day: '', level: '', n: 0 })); // another level's batch base must not linger (C32)
    if (!sameCard) {
      setTypedAnswer('');
      setGrade(null);
      setArticlePick('');
    }
    if (!sameSession) {
      setSessionAnswered(0);
      setSessionNew(0);
      setSessionAgain(0);
    }
    const prevGraded = lastGradedRef.current;
    setLastGraded(sameSession && prevGraded !== null && untouched(prevGraded.after) ? prevGraded : null);
    setPcicBonus(bonus);
    setLoading(false);
    setLoadSeq((n) => n + 1);
    return true;
    // setTypedAnswer is listed because the React Compiler infers it as a
    // dependency of this async callback; it
    // is stable, so nothing changes at runtime, but an empty array here counts
    // as broken memoization.
  }, [setTypedAnswer, refresh, setQueue, setLastGraded]);

  const load = useCallback(async (overrideLevel?: PcicLevel) => {
    const gen = ++loadGenRef.current;
    for (let i = 0; i < 2; i++) if (await loadOnce(overrideLevel, false, gen)) return;
    await loadOnce(overrideLevel, true, gen);
  }, [loadOnce]);

  // The tab mounts at launch: no read-aloud while it is hidden (declared before useScreenLoad on purpose, tests keep the last focus callback).
  const focusedRef = useRef(false);
  useFocusEffect(useCallback(() => {
    focusedRef.current = true;
    return () => {
      focusedRef.current = false;
      // the field gives its focus back: a field still focused on return asks for no keyboard (row 408)
      inputRef.current?.blur();
    };
  }, []));

  // A refocus with the deck already on screen refreshes it without the spinner.
  useScreenLoad(load, { hasData: !loading, setLoading });

  // The part of a split level the learner is on: the chosen one, or A1+ once every easy word is introduced.
  const band = useMemo(() => activeBand(pcicItemsForLevel(level).map((i) => i.id), chosenBand, [...allCards.values()]), [level, chosenBand, allCards]);

  // Tapping in the level picker sheet immediately gives the deck of the chosen level
  // (the sheet closes first, so the switch does not look frozen).
  // `pick` is the part of a split level (its two rows in the picker).
  const handleSelectLevel = async (lvl: PcicLevel, pick?: PcicBand) => {
    setLevelSheetOpen(false);
    // Only a level that is ALREADY saved can be skipped: the fallback default (A1 for -en/-hu pairs, B1 otherwise)
    // is shown as `level` without a learn_settings row, so choosing it must still write the row.
    // The latest pick wins: compare against a pick whose load is still running (C57).
    const samePart = pick === undefined || pick === (lvl === level ? band : null);
    if (lvl === (pendingLevelRef.current ?? level) && hasLevel && samePart) return;
    pendingLevelRef.current = lvl;
    try {
      if (pick !== undefined && !samePart) {
        await saveBand(getDb(), lvl, pick);
        await clearLevelResume(getDb(), lvl);
      }
      await saveLevel(lvl);
      setLoading(true);
      await load(lvl);
    } finally {
      if (pendingLevelRef.current === lvl) pendingLevelRef.current = null;
    }
  };

  // The three paths of the exam row: the exam starts, practicing the missing
  // words (the A1 deck), or the grammar lessons (if only the lesson is missing).
  // The sheet closes FIRST, and we navigate on only after the exit animation (web: 250 ms): if the push
  // immediately puts this screen in the background, the Modal's exit does not complete and the sheet stays
  // above the new screen.
  const closeSheetThen = (go: () => void) => {
    setLevelSheetOpen(false);
    setTimeout(go, SHEET_CLOSE_MS);
  };
  // The level picker sheet's quiet entry point to the adaptive placement test.
  const openPlacement = () => closeSheetThen(() => router.push('/placement'));

  const newOrder = useMemo(() => bandOrder(pcicItemsForLevel(level).map((i) => i.id), chosenBand), [level, chosenBand]);
  const current = queue[0];
  const currentItem = current ? findPcicItem(current.itemId) : undefined;
  const tired = fatigue.day === today && !!(fatigueOptions.tiredButton || fatigueOptions.detector) && fatigue.tired;
  const showTired = (fatigueOptions.tiredButton && queue.some((c) => isFatigueReview(c, today))) || (!!fatigueOptions.detector && tired);
  const parkedCards = fatigueOptions.missCap && fatigue.day === today
    ? fatigue.parked.flatMap((id) => { const card = allCards.get(id); return card ? [card] : []; }) : [];
  const progressQueue = [...queue, ...parkedCards];

  const setTiredMode = async (tired: boolean): Promise<boolean> => {
    // Not while an undo runs (C47) and not twice at once (C56 double tap).
    if (gradingRef.current || undoingRef.current || tiringRef.current || pendingSkipRef.current > 0) return false;
    tiringRef.current = true;
    try {
    const state = readFatigue(fatigueRef.current, todayRef.current);
    const next = { ...state, tired };
    const arranged = arrangeQueue(queue, next.day, next, { ...fatigueOptionsRef.current, keepFirst: !!grade });
    const changedCard = arranged[0]?.itemId !== current?.itemId;
    const saved = track(persistFatigue(next)); // a parked reload must not overwrite tired mode (C43)
    setQueue(arranged, { keepFirst: !!grade, mixNew: false });
    if (changedCard) {
      setTypedAnswer('');
      setArticlePick('');
      setGrade(null);
      setCardSeq((n) => n + 1);
    }
    await saved;
    return true;
    } finally {
      tiringRef.current = false;
    }
  };

  const handleFatigueOfferDecline = async () => {
    if (!fatigueOptionsRef.current.detector) return;
    const next = { day: todayRef.current, declinedAt: Date.now() };
    fatigueOfferStateRef.current = next;
    deferredFatigueOfferRef.current = null;
    setFatigueOffer(null);
    await saveResumeValue(getDb(), FATIGUE_OFFER_KEY, next);
  };

  const handleTired = async () => {
    if (gradingRef.current || undoingRef.current || pendingSkipRef.current > 0) return;
    const wasTired = readFatigue(fatigueRef.current, todayRef.current).tired;
    if (wasTired && fatigueOptionsRef.current.detector) await handleFatigueOfferDecline();
    await setTiredMode(!wasTired);
  };

  const handleFatigueOfferAccept = async () => {
    if (!fatigueOptionsRef.current.detector || gradingRef.current || pendingSkipRef.current > 0) return;
    if (await setTiredMode(true)) {
      deferredFatigueOfferRef.current = null;
      setFatigueOffer(null);
    }
  };

  // The FeedbackButton's pair label with the active direction
  // (it used to be hard-coded to "es-en", although the actual behavior was en-es).
  const languagePair = pairOf(target, sourceLang);
  useWordDifferences(target, sourceLang);

  useEffect(() => {
    if (loading || !today) return;
    const hasReview = queue.some(c => isFatigueReview(c, today));
    if (!fatigueOptions.detector || tired || !hasReview) {
      deferredFatigueOfferRef.current = null;
      setFatigueOffer(null);
      return;
    }
    if (fatigueOffer) return;
    let offer = deferredFatigueOfferRef.current;
    if (!offer) {
      const run = currentRun(answerLog.recent(languagePair, FATIGUE_DETECTOR.MAX_RUN_ANSWERS), Date.now());
      offer = shouldOfferFatigue(run, fatigueOfferStateRef.current, {
        enabled: !!fatigueOptions.detector, tired, hasReview,
      });
    }
    if (grade) {
      deferredFatigueOfferRef.current = offer;
      return;
    }
    deferredFatigueOfferRef.current = null;
    if (offer) setFatigueOffer(previous => previous ?? offer);
  }, [loading, today, languagePair, fatigueOptions.detector, tired, queue, fatigueOffer, grade]);

  useEffect(() => {
    if (fatigueOffer) Keyboard.dismiss();
  }, [fatigueOffer]);

  // The prompt is the source-language field and the answer is the
  // target-language one; in en-es this is the old order (prompt en, answer es), in es-en
  // the reverse. `sourceLang` is the language of the prompt/read-aloud, `target` that of the answer.
  const promptSource = currentItem ? wordIn(currentItem, sourceLang) : undefined;
  const answerText = currentItem ? wordIn(currentItem, target) : undefined;

  // Reading the prompt aloud when a
  // NEW card comes on screen. It should run only on a
  // change of `current?.itemId` (`grade` is read from the closure and
  // decides that it is not revealed yet); on reveal (when the `grade` state
  // changes) it should not repeat.
  // The prompt waits while the more-new-words question (FB542) replaces the card.
  // The A1 intro card (lib/learn/introCard.ts) replaces the typing card of a brand-new A1 word: the TARGET word is
  // spoken once on entry (and again on returning to the tab, the same rule as the prompt), the source prompt never,
  // the keyboard stays closed and the think timer does not start.
  // The A1 matching window (lib/learn/a1Flow.ts) comes before the next card once 3 words are marked learned, or when 1-2 are
  // left and nothing else is queued. It is derived (not stored), so it is the same window until a result changes the rows.
  const queueEmpty = queue.length === 0;
  const windowModel = useMemo(() => {
    const rows = matchRows(flowRows);
    if (!introCard || !matchWindowDue(rows.length, queueEmpty)) return null;
    return buildMatchWindow({ rows: flowRows, itemOf: findPcicItem, deck: pcicItemsForLevel(level), cards: allCards, source: sourceLang, target, seed: windowSeq });
  }, [flowRows, queueEmpty, windowSeq, introCard, level, allCards, sourceLang, target]);
  // The next-day recall card of a matching-window word comes first, before anything else in the queue (it is derived, like the window).
  const recallModel = useMemo(
    () => (introCard && level === 'A1' ? nextRecall(flowRows, today, findPcicItem, target, sourceLang) : null),
    [flowRows, today, introCard, level, target, sourceLang],
  );
  const recallOpen = !!recallModel && !loading && !grade && !fatigueOffer;
  const matchOpen = !!windowModel && !loading && !grade && !fatigueOffer && !recallOpen;
  // A word in a flow stage has no intro card: its typing card (stage 'type') is the plain card.
  const inFlow = !!current && flowRows.some((r) => r.itemId === current.itemId);
  const introActive = !loading && !askMoreNew && !fatigueOffer && !grade && !matchOpen && !recallOpen && !inFlow && !!current && !!currentItem
    && shouldIntro(level, current.state, introCard, currentItem.kind) && introSides(currentItem, target, sourceLang) !== null;
  useEffect(() => {
    if (focusedRef.current && !loading && !askMoreNew && !fatigueOffer && currentItem && !grade && !matchOpen && !recallOpen) {
      const introWord = introActive ? introSpokenWord(currentItem, target) : undefined;
      if (introWord) {
        // The word, then its example sentence once the word has ended (both in the target language).
        const example = exampleIn(currentItem, target)?.trim();
        const locale = speechLang(target);
        // silent right after the app opens (lib/speech.ts)
        if (example) speakAuto(introWord, locale, { onDone: () => speak(example, locale, { gender: speakerGenderFor(introWord, locale) }) });
        else speakAuto(introWord, locale);
      } else if (!introActive && promptSource) speakAuto(promptSource, speechLang(sourceLang));
    }
    // On a card change, any read-aloud in progress
    // (e.g. the word + example sentence chain after Check) should stop (same pattern).
    return () => stopSpeaking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.itemId, loading, askMoreNew, fatigueOffer, loadSeq, introSeq, matchOpen, recallOpen]);
  // Not under a tip: its window takes the keyboard, and closing it gives none back (row 408).
  const tipOpen = useLearnTipOpen();
  useFocusOnNewCard(inputRef, !loading && !askMoreNew && !fatigueOffer && !!currentItem && !!promptSource && !grade && !introActive && !matchOpen && !recallOpen && !tipOpen, `${current?.itemId}-${cardSeq}-${loadSeq}-${retrySeq}`);

  const answerable = !loading && !askMoreNew && !fatigueOffer && !!currentItem && !!promptSource && !grade && !introActive && !matchOpen && !recallOpen;
  const answerKey = `${current?.itemId}-${cardSeq}-${loadSeq}`;
  useEffect(() => {
    if (answerable) {
      thinkRef.current = { key: answerKey, startedAt: Date.now(), thinkMs: null };
    }
  }, [answerable, answerKey]);

  // A word card of a Hungarian session is on screen: the one-time "how it works" tip (lib/learnTips.ts).
  // Not on a sentence card (the text says "Type the Hungarian word"): the tip waits for the first word card.
  const onSentenceCard = currentItem?.kind === 'sentence';
  useEffect(() => {
    if (answerable && target === 'hu' && !onSentenceCard && focusedRef.current) noteFirstCard();
  }, [answerable, target, onSentenceCard]);
  // A few graded cards in, on any card of any learned language: the one-time "where to change the level" tip.
  // answerKey changes with every card, so a tip that was refused comes at the next card.
  useEffect(() => {
    if (answerable && focusedRef.current && sessionAnswered >= LEVEL_TIP_AFTER) noteLevelChip();
  }, [answerable, answerKey, sessionAnswered]);

  // Hungarian at A1, from the 10th learned word on (the Stats "Words known" definition): the one-time ABC lesson tip.
  const learnedA1Words = target === 'hu' && level === 'A1'
    ? countLearned(cardsForLevel([...allCards.values()], 'A1').filter((c) => findPcicItem(c.itemId)?.kind === 'word'))
    : 0;
  useEffect(() => {
    if (answerable && focusedRef.current && target === 'hu' && level === 'A1') noteAbcTip(learnedA1Words);
  }, [answerable, answerKey, target, level, learnedA1Words]);

  const captureThinkMs = () => {
    const timer = thinkRef.current;
    if (!timer) return 0;
    if (timer.thinkMs === null) timer.thinkMs = Math.min(FATIGUE_DETECTOR.MAX_THINK_MS, Math.max(0, Date.now() - timer.startedAt));
    return timer.thinkMs;
  };

  // Card-level resume: after every queue / batch change it saves a snapshot (lib/learnResume.ts).
  useEffect(() => {
    if (loading || !today) return;
    const base = batchBase.day === today && batchBase.level === level ? batchBase.n : null;
    void saveLearnResume(getDb(), buildLearnResume(queue, today, level, base));
  }, [loading, queue, today, level, batchBase]);

  const dueRemaining = queue.filter((c) => c.state !== 'new').length;
  const newRemaining = queue.filter((c) => c.state === 'new').length;
  const doneToday = countDoneToday([...allCards.values()], today);
  const xpToday = dailyXp.date === localDateString() ? wholeXp(dailyXp.xp) : 0;
  // The header shows WHAT today's introduction
  // consists of (word vs. sentence), plus today's total budget (limit + bonus).
  // The daily budget is DAILY, so "introduced today" counts across all levels: at the viewed level the live state
  // (allCards, updated by every grade), at the other levels the load-time state (allLevelCards).
  const cardsAllLevels = [...allCards.values(), ...allLevelCards.filter((c) => !allCards.has(c.itemId) && findPcicItem(c.itemId) !== undefined)];
  // The exam row's numbers are computed from the LIVE cards (the load-time state did not
  // include words learned during the session), so that "N to go" and "Practice words" mean the same number.
  const examRow = examLevels.map((loaded) => {
    const status: ExamLevelStatus = {
      ...loaded,
      ...examUnlock(loaded.level, pcicItemsForLevel(loaded.level).map((i) => i.id), cardsAllLevels, loaded.lessonDone),
    };
    return {
      status,
      onStart: () => closeSheetThen(() => router.push({ pathname: '/exam', params: { level: status.level } })),
      onPractice: () => handlePractice(status.level, status.missing),
      onGrammar: () => closeSheetThen(() => router.push('/(tabs)/course')),
    };
  });
  const introducedTodayByKind = countIntroducedTodayByKind(cardsAllLevels, today, (id) => findPcicItem(id)?.kind);
  const todayNewBudget = dailyNewLimit + pcicBonus;
  const dayDone = dayBatchDone(introducedTodayByKind.words + introducedTodayByKind.sentences, dailyNewLimit);

  // The DB write + counters are here, the queue step (advance) is in the
  // caller handleGrade, separately.
  const commitGrade = async (g: Sm2Grade): Promise<Sm2Card | null> => {
    if (!current) return null;
    const thinkMs = captureThinkMs();
    const answeredAt = Date.now();
    const wasNew = current.state === 'new';
    const before = { ...current };
    // The day is read when the grade starts: a grade that began before midnight stays on the start day (C51); one after it uses the new day's clock (C34).
    const day = localDateString();
    const gradeSrsDay = day !== todayRef.current
      ? await advanceLearnSrsDay(getDb(), day, [...allCards.values()], fatigueOptionsRef.current.missCap ? readFatigue(fatigueRef.current, day).parked : [], level)
      : srsDay;
    // Seed the missed-words rows from the past before this grade lands in pcic_cards / answer_log, so it is not counted twice.
    await ensureSeeded(languagePair);
    // A word in the flow's stage 'type': the first right answer sends it to review with a 2-day gap (and clears the stage);
    // a wrong one is a plain miss (it comes back after the again-delay, the stage stays).
    const stage = flowRowsRef.current.find((r) => r.itemId === current.itemId)?.stage;
    const countedNew = wasNew && stage !== 'type';
    const graduates = typeGraduates(stage, g);
    const next = graduates ? { ...sm2MarkLearned(current, gradeSrsDay, day), reps: current.reps + 1 } : sm2Review(current, g, gradeSrsDay, day);
    // The "again" return time goes into the same write as the grade: if the process dies before the card-order snapshot
    // is saved, the rebuilt queue still knows the card was just missed (restoreReturnTimers).
    const { returnAt: _carried, ...bare } = next;
    await getDb().upsertPcicCard(g === 'again' ? { ...bare, returnAt: answeredAt + againDelaySec * 1000 } : bare);
    if (graduates) {
      await getDb().setGameProgress(FLOW_GAME_ID, current.itemId, 'done');
      setFlowRows((prev) => withoutRow(prev, current.itemId));
    }
    // The daily streak is now written by PCIC grading (the
    // Learn tab, the only earlier caller, was removed); after the first call of the day the method is
    // a no-op, so it is safe on Again too.
    await getDb().updateStreak();
    // "Knew it" earns XP by the word's due state and repetitions (lib/dailyXp.ts), "Didn't know" none.
    const points = xpForCard({ isNew: wasNew, isDue: !wasNew && before.due <= gradeSrsDay, reviewCount: before.reps, knew: g !== 'again' });
    const earned = points > 0 ? await addXp(points, day) : null;
    if (earned) setDailyXp(earned);

    setAllCards((prev) => new Map(prev).set(next.itemId, next));
    let fatigueMiss: UndoEntry['fatigueMiss'];
    if (g === 'again' && fatigueOptionsRef.current.missCap) {
      const day = todayRef.current;
      const previous = readFatigue(fatigueRef.current, day);
      const updated = recordMiss(previous, day, current.itemId);
      fatigueMiss = { day, parked: !previous.parked.includes(current.itemId) && updated.parked.includes(current.itemId) };
      await persistFatigue(updated);
    }
    answerLog.append({ at: answeredAt, pair: languagePair, itemId: current.itemId, thinkMs, knew: g !== 'again' });
    const missedBefore = await recordWordAnswer(current.itemId, g !== 'again', languagePair);
    setLastGraded({ before, after: next, typed: typedAnswer, grade, wasNew, g, counted: true, xp: earned ? { date: earned.date, points } : undefined, fatigueMiss, answerPair: languagePair, answerThinkMs: thinkMs, missedBefore, typeDone: graduates, countedNew });
    setSessionAnswered((n) => n + 1);
    if (countedNew) setSessionNew((n) => n + 1);
    if (g === 'again') setSessionAgain((n) => n + 1);
    return next;
  };

  // FB542: the new-word budget ran out while reviews are left: ask about more new words instead of adding them
  // (lib/pcicSession.ts shouldAskMoreNew). `cards` already holds the card just graded.
  const askAfterGrade = (queueAfter: Sm2Card[], cards: Map<string, Sm2Card>) => {
    const activeCards = [...cards.values()];
    const introducedAllLevels = [...activeCards, ...allLevelCards.filter((c) => !cards.has(c.itemId) && findPcicItem(c.itemId) !== undefined)].filter((c) => c.introducedAt === today).length;
    const introducedThisLevel = activeCards.filter((c) => c.introducedAt === today).length;
    setAskMoreNew(!askMoreNewOff(noPileUpRef.current, newAmongReviewsRef.current, dailyNewLimit) && shouldAskMoreNew(queueAfter, activeCards, flowOrder(newOrder, stagedRef.current), today, { limit: dailyNewLimit, bonus: pcicBonus, introducedAllLevels, introducedThisLevel }, newDeclinedDay));
  };

  const sessionOpts = (cards: Map<string, Sm2Card>): LearnSessionOptions => {
    const activeCards = [...cards.values()];
    const introducedThisLevel = activeCards.filter((c) => c.introducedAt === today).length;
    const introducedAllLevels = [...activeCards, ...allLevelCards.filter((c) => !cards.has(c.itemId) && findPcicItem(c.itemId) !== undefined)].filter((c) => c.introducedAt === today).length;
    return {
      srsDay, calendarDay: today, noPileUp: noPileUpRef.current, newAmongReviews: newAmongReviewsRef.current,
      parked: fatigueOptionsRef.current.missCap ? fatigueRef.current.parked : [],
      newLimit: pcicSessionNewLimit({ limit: dailyNewLimit, bonus: pcicBonus, introducedAllLevels, introducedThisLevel }),
    };
  };

  const afterReviews = (queueAfter: Sm2Card[], changed: Sm2Card) => {
    const cards = new Map(allCards).set(changed.itemId, changed);
    return continueLearnSession(queueAfter, [...cards.values()], flowOrder(newOrder, stagedRef.current), sessionOpts(cards), reviewIdsRef.current);
  };

  // FB542: "+N" on the question: the same budget step as the done screen's buttons, the fresh cards one at a time among
  // the reviews (mixNewCards). batchBase is not reset, the bar keeps measuring the day's batch.
  const handleAskMoreNew = (step: number) => {
    if (askMoreNewOff(noPileUpRef.current, newAmongReviewsRef.current, dailyNewLimit)) return;
    const activeCards = [...allCards.values()];
    const introducedThisLevel = activeCards.filter((c) => c.introducedAt === today).length;
    const introducedAllLevels = cardsAllLevels.filter((c) => c.introducedAt === today).length;
    setAskMoreNew(false);
    const top = newTopUp(queue, activeCards, flowOrder(newOrder, stagedRef.current), today, { limit: dailyNewLimit, bonus: pcicBonus, introducedAllLevels, introducedThisLevel }, step);
    if (!top) return;
    setPcicBonus(top.bonus);
    track(getDb().setPcicNewBonus(top.bonus, today)).catch(() => {
      // the bonus is already in state; a failed write only means it is not remembered
    });
    setQueue((prev) => [...prev, ...top.fresh.filter((c) => !prev.some((p) => p.itemId === c.itemId))]);
  };

  // FB542: "No, only reviews": no new card comes and the question does not return today.
  const handleDeclineMoreNew = () => {
    setAskMoreNew(false);
    setNewDeclinedDay(today);
    void saveNewDeclinedDay(getDb(), today, level);
  };

  // It also passes `grade` to requeue, so that only the "Didn't know"
  // (again) card gets a returnAt timer, and the "Knew it" (good) one does not.
  const advance = (next: Sm2Card, g: Sm2Grade) => {
    setQueue((prev) => afterReviews(requeueAfterGrade(prev, next, srsDay, g, Date.now(), againDelaySec), next));
    askAfterGrade(arrangeQueue(requeueAfterGrade(queue, next, srsDay, g), today, fatigueRef.current, fatigueOptionsRef.current), new Map(allCards).set(next.itemId, next));
    setTypedAnswer('');
    setArticlePick('');
    setGrade(null);
    setCardSeq((n) => n + 1);
  };

  const speakRevealed = (best: string) => speakRevealedShared(best, currentItem, target);

  const handleCheck = async () => {
    if (!current || !currentItem || !answerText) return;
    // A stale Check (old render after the card was graded) or one during a grade/undo/skip does nothing (C41).
    if (actedRef.current === `${cardSeq}|${loadSeq}` || gradingRef.current || undoingRef.current || pendingSkipRef.current > 0) return;
    const answer = composeAnswer(pickerOnRef.current ? articlePick : '', typedAnswer);
    // On reveal the correct target-language form is always spoken.
    // For a sentence item, an answer without the pronoun is also accepted.
    // Hungarian sentences also accept the curated other word orders (this path has no dictation mode).
    const typedGrade = answer.trim().length === 0 ? null : currentItem.kind === 'sentence'
      ? gradeSentenceAnswer(answer, answerText, strictAccents, target, { altOrders: target === 'hu' })
      : preferExampleForm(gradeCardAnswer(answer, currentItem, strictAccents, target), answerText, exampleIn(currentItem, target));
    // Another right word with the same translation, or another form of this one: a free retry, nothing is graded, stored or timed.
    const other = typedGrade && suggestedGrade(typedGrade) !== 'good'
      ? rightButOther(answer, currentItem, sourceLang, target, strictAccents) : null;
    setOtherWordFor(other ? { key: `${current.itemId}-${cardSeq}`, ...other } : null);
    if (other) {
      const key = `${current.itemId}-${cardSeq}`;
      if (!other.form) setOtherWordsFor((was) => ({ key, words: addWord(was?.key === key ? was.words : [], other.word) }));
      setTypedAnswer('');
      setArticlePick('');
      inputRef.current?.focus();
      setRetrySeq((n) => n + 1);
      return;
    }
    captureThinkMs();
    if (!typedGrade) {
      // An empty submission also reveals the correct form and
      // reads it aloud, but does not grade automatically; the tap decides, as with
      // any reveal.
      const g = preferExampleForm(gradePcicAnswer('', answerText, strictAccents, target), answerText, exampleIn(currentItem, target));
      const revealed: PcicGrade = { ...g, match: 'wrong', accentOnly: undefined };
      setGrade(revealed);
      if (target === 'hu') noteWrongAnswer(); // the same "what now?" moment as after a wrong typed answer
      if (revealed.match !== 'exact') setArticlePick(articleOf(revealed.best, target));
      speakRevealed(g.best);
      return;
    }
    const g = typedGrade;
    setTypedAnswer(answer);
    setGrade(g);
    if (g.accentOnly && target === 'hu') noteHuAccentForgiven();
    if (target === 'hu' && suggestedGrade(g) === 'again') noteWrongAnswer();
    if (g.match !== 'exact') setArticlePick(articleOf(g.best, target));
    speakRevealed(g.best);
  };

  const handleGrade = async (g: Sm2Grade) => {
    if (!current || gradingRef.current || undoingRef.current || pendingSkipRef.current > 0) return;
    const key = `${cardSeq}|${loadSeq}`;
    if (actedRef.current === key) return;
    actedRef.current = key;
    gradingRef.current = true;
    try {
      const advanced = await track(gradeOnce(g));
      if (!advanced) actedRef.current = null;
    } catch (e) {
      actedRef.current = null;
      throw e;
    } finally {
      gradingRef.current = false;
    }
  };

  const gradeOnce = async (g: Sm2Grade): Promise<boolean> => {
    const next = await commitGrade(g);
    if (!next) return false;
    advance(next, g); noteCardGraded(); // web guest mode counts the cards for its save offer (lib/cloud/guest.ts)
    return true;
  };

  const handleUndo = async () => {
    // One undo at a time, never against a grade or a stale entry (C36 double tap, C46 late tap, C47 grade in flight).
    const entry = lastGradedRef.current;
    if (!entry || entry !== lastGraded || undoingRef.current || gradingRef.current || pendingSkipRef.current > 0) return;
    undoingRef.current = true;
    lastGradedRef.current = null;
    const inner = async () => {
    await getDb().upsertPcicCard(entry.before);
    if (entry.flow) {
      // The word leaves its flow stage (no per-row delete: any state but the three stages reads as none).
      stagedRef.current = new Set([...stagedRef.current].filter((id) => id !== entry.before.itemId));
      setFlowRows((prev) => prev.filter((r) => r.itemId !== entry.before.itemId));
      await getDb().setGameProgress(FLOW_GAME_ID, entry.before.itemId, 'undone');
      setSessionNew((n) => Math.max(0, n - 1));
    }
    if (entry.typeDone) {
      // The undone right typed answer: the word is in stage 'type' again.
      await getDb().setGameProgress(FLOW_GAME_ID, entry.before.itemId, 'type');
      setFlowRows((prev) => withStage(prev, entry.before.itemId, 'type'));
    }
    // Take the grade's XP back, so undo + grade again cannot farm it.
    if (entry.xp) setDailyXp(await addXp(-entry.xp.points, entry.xp.date));
    setAllCards((prev) => new Map(prev).set(entry.before.itemId, entry.before));
    if (entry.fatigueMiss?.day === todayRef.current) {
      // With the miss cap switched off since the grade the live state is empty: use the stored one (C39).
      const base = fatigueOptionsRef.current.missCap ? fatigueRef.current : readFatigue(await loadResumeValue(getDb(), FATIGUE_KEY), todayRef.current);
      await persistFatigue(undoMiss(base, todayRef.current, entry.before.itemId, entry.fatigueMiss.parked));
    }
    // Undoing a skip takes back the new word that took the skipped one's place, while it is still unseen.
    const { added } = entry;
    // The undone card is always on screen after an undo, even if a lowered daily limit would drop it (C52).
    setQueue((prev) => {
      const after = afterReviews(requeueAfterUndo(added ? prev.filter((c) => c.itemId !== added || c.state !== 'new') : prev,
        entry.before, entry.after, srsDay), entry.before);
      return after.some((c) => c.itemId === entry.before.itemId) ? after : [entry.before, ...after];
    }, { keepFirst: true });
    // The floor is 0 because it can be pressed during a session reset (load) too.
    if (entry.counted) {
      answerLog.removeLast(entry.answerPair ?? languagePair, entry.before.itemId);
      if (entry.missedBefore !== undefined) await restoreWordEntry(entry.before.itemId, entry.missedBefore);
      thinkRef.current = { key: `${entry.before.itemId}-${cardSeq}-${loadSeq}`, startedAt: Date.now(), thinkMs: entry.answerThinkMs ?? null };
      setSessionAnswered((n) => Math.max(0, n - 1));
      if (entry.countedNew) setSessionNew((n) => Math.max(0, n - 1));
      if (entry.g === 'again') setSessionAgain((n) => Math.max(0, n - 1));
    }
    setTypedAnswer(entry.typed);
    setArticlePick('');
    setGrade(entry.grade);
    setLastGraded(null);
    setAskMoreNew(false);
    };
    try {
      await track(inner());
    } catch (e) {
      lastGradedRef.current = entry;
      throw e;
    } finally {
      undoingRef.current = false;
    }
  };

  const handleDontLearn = async () => {
    if (!current || gradingRef.current || undoingRef.current || pendingSkipRef.current > 0) return;
    const key = `${cardSeq}|${loadSeq}`;
    if (actedRef.current === key) return;
    actedRef.current = key;
    const inner = async () => {
      const before = { ...current };
      const next = sm2MarkKnown(current, srsDay, today);
      pendingSkipRef.current += 1;
      try {
        await getDb().upsertPcicCard(next);
      } catch (e) {
        actedRef.current = null;
        throw e;
      } finally {
        pendingSkipRef.current -= 1;
      }
      setAllCards((prev) => new Map(prev).set(next.itemId, next));
      const cards = new Map(allCards).set(next.itemId, next);
      const added = before.state === 'new' ? skipReplacement(queue, [...cards.values()], flowOrder(newOrder, stagedRef.current), sessionOpts(cards)) : null;
      setLastGraded({ before, after: next, typed: typedAnswer, grade, wasNew: false, g: 'good', counted: false, added: added?.itemId });
      setQueue((prev) => {
        const requeued = requeueAfterGrade(prev, next, srsDay);
        return afterReviews(added && !requeued.some((c) => c.itemId === added.itemId) ? [...requeued, added] : requeued, next);
      });
      setTypedAnswer('');
      setArticlePick('');
      setGrade(null);
      setCardSeq((n) => n + 1);
    };
    await track(inner());
  };

  // The A1 beginner card's "I learned it": the word does NOT enter review. It is stored as introduced today (so it uses one of
  // today's new-word slots) and gets the flow stage 'match' (lib/learn/a1Flow.ts); the matching window takes it from there.
  // It is no answer: no XP, no answer log, no missed-words row; only the "New" tile counts it. Undo puts the card back as new and takes
  // it out of the stage (the same entry shape as "Don't learn this"). The streak counts the day, as a grade does.
  const handleIntroLearned = async () => {
    if (!current || !introActive || gradingRef.current || undoingRef.current || pendingSkipRef.current > 0) return;
    const key = `${cardSeq}|${loadSeq}`;
    if (actedRef.current === key) return;
    actedRef.current = key;
    gradingRef.current = true;
    try {
      const learned = await track((async () => {
        const before = { ...current };
        const day = localDateString();
        // The word stays a new card (not in review yet) but counts as introduced today; its flow stage is 'match'.
        const next: Sm2Card = { ...current, introducedAt: current.introducedAt ?? day, lastReview: day };
        const at = Date.now();
        await getDb().upsertPcicCard(next);
        await getDb().setGameProgress(FLOW_GAME_ID, next.itemId, 'match', { at });
        await getDb().updateStreak();
        stagedRef.current = new Set(stagedRef.current).add(next.itemId); // before advance(): the queue builders must not offer it again
        setFlowRows((prev) => [...prev.filter((r) => r.itemId !== next.itemId), { itemId: next.itemId, stage: 'match', at }]);
        setAllCards((prev) => new Map(prev).set(next.itemId, next));
        setLastGraded({ before, after: next, typed: '', grade: null, wasNew: true, g: 'good', counted: false, flow: true });
        advance(next, 'good'); noteCardGraded();
        setSessionNew((n) => n + 1);
        return true;
      })());
      if (!learned) actedRef.current = null;
    } catch (e) {
      actedRef.current = null;
      throw e;
    } finally {
      gradingRef.current = false;
    }
  };

  // The A1 intro card's "Not yet": nothing is saved and it is no miss; the card goes to the end of today's queue and comes
  // back still new, so its intro starts again from side 1.
  const handleIntroNotYet = () => {
    if (!current || !introActive || gradingRef.current || undoingRef.current || pendingSkipRef.current > 0) return;
    setQueue((prev) => (prev.length > 1 ? [...prev.slice(1), prev[0]] : prev));
    setIntroSeq((n) => n + 1);
    setCardSeq((n) => n + 1);
  };

  // The matching window's "Continue": a word with no wrong attempt moves on to 'recall', due tomorrow (the calendar day, local);
  // the others stay in 'match' and come in the next window today. The undo of the last "learned" ends here.
  const handleMatchDone = async (flawless: string[]) => {
    if (!windowModel || undoingRef.current || gradingRef.current) return;
    const key = `match|${windowModel.key}|${windowSeq}`;
    if (actedRef.current === key) return; // a double tap on "Continue" counts the window once
    actedRef.current = key;
    const day = localDateString();
    const due = recallDueDay(day);
    setLastGraded(null);
    // Every pair of the window is one answer; a pair with a wrong attempt is an "Again" too.
    setSessionAnswered((n) => n + windowModel.pairIds.length);
    setSessionAgain((n) => n + windowModel.pairIds.length - flawless.length);
    setFlowRows((prev) => prev.map((r) => (flawless.includes(r.itemId) ? { itemId: r.itemId, stage: 'recall', due } : r)));
    setWindowSeq((n) => n + 1);
    // A flawless pair earns the XP of one right answer in a practice task (Kálmán 2026-12-21).
    const points = flawless.reduce((sum, id) => sum + xpForHalf({ reviewCount: allCards.get(id)?.reps ?? 0 }), 0);
    await track((async () => {
      await Promise.all(flawless.map((id) => getDb().setGameProgress(FLOW_GAME_ID, id, 'recall', { due })));
      if (points > 0) setDailyXp(await addXp(points, day));
    })());
  };

  // The next-day recall card's answer. "Knew it": the word goes to stage 'type' and its normal typing card is appended to today's
  // queue (not shown now). "Didn't know": back to stage 'match', it joins today's matching windows.
  const handleRecall = async (knew: boolean) => {
    if (!recallModel || !recallOpen || undoingRef.current || gradingRef.current) return;
    const id = recallModel.itemId;
    const card = allCards.get(id);
    setLastGraded(null);
    if (knew) {
      setFlowRows((prev) => withStage(prev, id, 'type'));
      if (card) setQueue((prev) => (prev.some((c) => c.itemId === id) ? prev : [...prev, card]));
      await track(getDb().setGameProgress(FLOW_GAME_ID, id, 'type'));
    } else {
      const at = Date.now();
      setFlowRows((prev) => withStage(prev, id, 'match', { at }));
      await track(getDb().setGameProgress(FLOW_GAME_ID, id, 'match', { at }));
    }
  };

  // Progress reset (the old 🗑️) moved to the Settings tab.

  // There are no more due/new cards, but the topic still has
  // items that have not been introduced; this expands the daily budget by +10 (persisted,
  // expires with the calendar day) and rebuilds the queue.
  const handleMoreNew = (step: number = PCIC_NEW_BONUS_STEP) => {
    const activeCards = [...allCards.values()];
    const introducedToday = activeCards.filter((c) => c.introducedAt === today).length;
    const introducedAllLevels = cardsAllLevels.filter((c) => c.introducedAt === today).length;
    const next = nextPcicNewBonus({ limit: dailyNewLimit, bonus: pcicBonus, introducedToday: introducedAllLevels }, step);
    setPcicBonus(next);
    setBatchBase({ day: today, level, n: countFinishedToday(activeCards, progressQueue, today) });
    track(getDb().setPcicNewBonus(next, today)).catch(() => {
      // the bonus is already in state; a failed write only means it is not remembered
    });
    setQueue(
      pickLearnSession(
        activeCards,
        flowOrder(newOrder, stagedRef.current),
        { srsDay, calendarDay: today, noPileUp: noPileUpRef.current, newAmongReviews: newAmongReviewsRef.current,
          parked: fatigueOptionsRef.current.missCap ? fatigueRef.current.parked : [],
          newLimit: pcicSessionNewLimit({ limit: dailyNewLimit, bonus: next, introducedAllLevels, introducedThisLevel: introducedToday }) }
      )
    );
  };

  // The exam row's "Practice words" button. If today's budget is used up, it expands from the missing
  // words shown in the row (lib/pcicSession.ts practiceTopUpStep), and the new batch's progress bar starts at 0%;
  // otherwise it just switches level, as before.
  const handlePractice = async (lvl: PcicLevel, missing: number) => {
    const introducedAllLevels = cardsAllLevels.filter((c) => c.introducedAt === today).length;
    const step = practiceTopUpStep({ limit: dailyNewLimit, bonus: pcicBonus, introducedAllLevels, missing });
    if (step === 0) return handleSelectLevel(lvl);
    setLevelSheetOpen(false);
    const db = getDb();
    await db.setPcicNewBonus(nextPcicNewBonus({ limit: dailyNewLimit, bonus: pcicBonus, introducedToday: introducedAllLevels }, step), today);
    if (lvl !== level || !hasLevel) await saveLevel(lvl);
    const levelCards = lvl === level ? [...allCards.values()] : cardsForLevel(allLevelCards, lvl);
    setLoading(true);
    await load(lvl);
    setBatchBase({ day: today, level: lvl, n: countDoneToday(levelCards, today) });
  };

  return {
    loading,
    level,
    band,
    setLevelSheetOpen,
    newOrder,
    dueRemaining,
    newRemaining,
    doneToday,
    xpToday,
    lastGraded,
    handleUndo,
    introducedTodayByKind,
    todayNewBudget,
    dayDone,
    askMoreNew,
    handleAskMoreNew,
    handleDeclineMoreNew,
    levelSheetOpen,
    // FB547: the level picker shows the live progress (the load-time list said "not started" after a finished day).
    allLevelCards: cardsAllLevels,
    target,
    examRow,
    openPlacement,
    handleSelectLevel,
    sourceLang,
    strictAccents,
    dockLift,
    kbHeight,
    dockH,
    setDockH,
    languagePair,
    current,
    currentItem,
    allCards,
    sessionAnswered,
    sessionNew,
    sessionAgain,
    handleMoreNew,
    queue,
    today,
    srsDay,
    batchBase,
    answerText,
    promptSource,
    noteOpenFor,
    setNoteOpenFor,
    otherWord: !grade && otherWordFor?.key === `${current?.itemId}-${cardSeq}` ? otherWordFor.word : null,
    otherWordIsForm: !!otherWordFor?.form,
    otherWords: otherWordsFor?.key === `${current?.itemId}-${cardSeq}` ? otherWordsFor.words : undefined,
    grade,
    articlePick,
    setArticlePick,
    typedAnswer,
    setTypedAnswer,
    cardSeq,
    inputRef,
    handleCheck,
    handleGrade,
    handleDontLearn,
    introActive,
    introKey: `${current?.itemId}-${cardSeq}-${loadSeq}`,
    handleIntroLearned,
    handleIntroNotYet,
    matchWindow: matchOpen ? windowModel : null,
    handleMatchDone,
    recallCard: recallOpen ? recallModel : null,
    handleRecall,
    flowRows,
    dailyNewLimit,
    tired,
    showTired,
    handleTired,
    fatigueOffer,
    handleFatigueOfferAccept,
    handleFatigueOfferDecline,
    parkedCards,
    progressQueue,
  };
}
