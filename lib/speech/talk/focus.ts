import { findPcicItem, pcicItemsForLevel, type PcicItem, type PcicLevel, type PcicTarget } from '@/data/pcic';
import type { DB } from '@/lib/dbTypes';
import { GRAMMAR_RANDOM_KEY, evidenceFromRows } from '@/lib/grammar/randomRound';
import { weakestTopics } from '@/lib/grammar/levelTest';
import { GRAMMAR_PROGRESS_KEY, doneGrammarTopicProgress, hasLesson, syllabusForLevel, syllabusLevels, syllabusTopic } from '@/lib/grammar/syllabus';
import { pcicIntroOrder } from '@/lib/learn/usePcicSession';
import { loadSrsDay } from '@/lib/learn/srsDay';
import { isLearnedCard, resolvedTensesFromLessons } from '@/lib/knownSentence';
import type { Lang } from '@/lib/languagePair';
import { cardsForBatches, pickMistakeSession } from '@/lib/mistakes/deck';
import type { MistakesBatch } from '@/lib/mistakes/format';
import { loadMissedExisting } from '@/lib/missedWords';
import { cardsForLevel } from '@/lib/pcicLevels';
import { exampleIn, wordIn } from '@/lib/pcicItemText';
import { dropOrphanCards, pickLearnSession } from '@/lib/pcicSession';
import { localDateString } from '@/lib/usageStats';
import type { TalkItem, TalkItemKind, TalkMaterial } from '@/lib/speech/talk/types';

// The material of the AI conversation, read from the learner's own data. Read only (no write to the database, the SRS or the missed list)
// and bounded: every list is capped, and the full deck is never kept. The caller sets the deck of the pair first (the learner store's
// refresh(['direction']) calls setPcicTarget), as the Speak tab does before it builds anything from the cards.
export const TALK_CAPS = { sure: 15, sureTop: 60, due: 25, hard: 15, mistakes: 10, grammarWeak: 3, grammar: 4 } as const;

type TalkDb = Pick<DB, 'getPcicCards' | 'getNoPileUp' | 'getSrsDay' | 'getPcicLevel' | 'getGameProgress' | 'getMistakeBatches' | 'getMistakeCards'>;

const isTalkWord = (item: PcicItem | undefined, target: Lang, source: Lang): item is PcicItem =>
  !!item && (item.kind === 'word' || item.kind === 'phrase') && !!wordIn(item, target) && !!wordIn(item, source);

function wordItem(kind: TalkItemKind, item: PcicItem, target: Lang, source: Lang): TalkItem {
  const note = exampleIn(item, target);
  return { kind, id: item.id, text: wordIn(item, target) ?? '', gloss: wordIn(item, source), ...(note ? { note } : {}) };
}

// A small seeded PRNG (mulberry32) over a string seed, so the same day gives the same order.
function seededRandom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = Math.imul(h ^ (h >>> 16), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(list: readonly T[], seed: string): T[] {
  const out = [...list];
  const rand = seededRandom(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export async function loadTalkMaterial(
  db: TalkDb,
  target: PcicTarget,
  source: Lang,
  level: PcicLevel,
  opts: { dueOffset?: number; day?: string } = {},
): Promise<TalkMaterial> {
  const day = opts.day ?? localDateString();
  const offset = opts.dueOffset ?? 0;
  const rawCards = dropOrphanCards(await db.getPcicCards(), (id) => findPcicItem(id) !== undefined);

  // due: the Learn session of the level without new cards (the learning clock is read, never advanced; no parked list)
  const levelCards = cardsForLevel(rawCards, level);
  const noPileUp = await db.getNoPileUp();
  const srsDay = await loadSrsDay(db, day);
  const picked = pickLearnSession(levelCards, pcicIntroOrder(pcicItemsForLevel(level).map((i) => i.id)), { srsDay, calendarDay: day, noPileUp, parked: [], newLimit: 0 });
  const dueItems: PcicItem[] = [];
  for (const c of picked) {
    const item = findPcicItem(c.itemId);
    if (isTalkWord(item, target, source)) dueItems.push(item);
  }
  const due = dueItems.slice(offset, offset + TALK_CAPS.due).map((i) => wordItem('due', i, target, source));

  // hard: the most missed words first, then the cards with the most lapses
  const hardItems: PcicItem[] = [];
  const hardSeen = new Set<string>();
  const addHard = (item: PcicItem | undefined) => {
    if (hardItems.length >= TALK_CAPS.hard || !isTalkWord(item, target, source) || hardSeen.has(item.id)) return;
    hardSeen.add(item.id);
    hardItems.push(item);
  };
  for (const w of await loadMissedExisting(target, source)) addHard(w.item);
  for (const c of rawCards.filter((x) => x.lapses >= 2).sort((a, b) => b.lapses - a.lapses)) addHard(findPcicItem(c.itemId));
  const hard = hardItems.map((i) => wordItem('hard', i, target, source));

  // sure: learned, in review, never lapsed; the 60 with the longest interval, 15 of them shuffled by the day
  const taken = new Set([...dueItems.slice(offset, offset + TALK_CAPS.due), ...hardItems].map((i) => i.id));
  const sureTop = rawCards
    .filter((c) => isLearnedCard(c) && c.state === 'review' && c.lapses === 0 && !taken.has(c.itemId))
    .sort((a, b) => b.interval - a.interval)
    .map((c) => findPcicItem(c.itemId))
    .filter((i): i is PcicItem => isTalkWord(i, target, source))
    .slice(0, TALK_CAPS.sureTop);
  const sure = shuffled(sureTop, day).slice(0, TALK_CAPS.sure).map((i) => wordItem('sure', i, target, source));

  // mistakes: the "Hibáim" deck in its session order
  const batches: MistakesBatch[] = [];
  for (const row of await db.getMistakeBatches()) {
    try { batches.push(JSON.parse(row.json)); } catch { /* a stored payload was validated on save */ }
  }
  const mistakeCards = cardsForBatches(batches);
  const byId = new Map(mistakeCards.map((c) => [c.cardId, c]));
  const mistakes: TalkItem[] = [];
  if (mistakeCards.length > 0) {
    for (const s of pickMistakeSession(await db.getMistakeCards(), mistakeCards, srsDay, undefined, day).slice(0, TALK_CAPS.mistakes)) {
      const m = byId.get(s.itemId);
      if (!m) continue;
      const note = [m.wrong, m.patternRule].filter(Boolean).join(' | ');
      mistakes.push({ kind: 'mistake', id: m.cardId, text: m.answer, gloss: m.prompt, ...(note ? { note } : {}) });
    }
  }

  // grammar: the weakest topics, then the next lesson that is not done yet
  const topics = syllabusLevels(target)
    .slice(0, Math.max(0, syllabusLevels(target).indexOf(level)) + 1)
    .flatMap((l) => syllabusForLevel(l, target));
  const title = (id: string) => { const t = syllabusTopic(id, target)?.title; return t?.[source] ?? t?.en ?? id; };
  const grammar: TalkItem[] = weakestTopics(topics.map((t) => t.id), evidenceFromRows(await db.getGameProgress(GRAMMAR_RANDOM_KEY)), TALK_CAPS.grammarWeak)
    .map((w) => ({ kind: 'grammar' as const, id: w.id, text: title(w.id), note: 'weak' }));
  const doneRows = await db.getGameProgress(GRAMMAR_PROGRESS_KEY);
  const done = doneGrammarTopicProgress(target, doneRows);
  const next = topics.find((t) => hasLesson(target, t.id) && !done.has(t.id));
  if (next && !grammar.some((g) => g.id === next.id)) grammar.push({ kind: 'grammar', id: next.id, text: title(next.id), note: 'next' });

  const tenses = target === 'es' ? [...resolvedTensesFromLessons(done.keys())] : [];
  return { sure, due, hard, mistakes, grammar: grammar.slice(0, TALK_CAPS.grammar), tenses, level };
}
