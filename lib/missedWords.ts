// "Practice missed words (beta)": the words the learner got wrong, with a miss counter and a streak.
// Stored in game_progress (per active pair, already in the backup): gameId 'missed-words', itemId = the PCIC item id,
// state 'active' | 'cleared' | 'none', data { misses, streak, lastMissed? }. Built from the past too (seedFromHistory, once per pair).
// lastMissed = Date.now() of the last miss recorded in the app; seeded and older rows have none.
import { getDb } from '@/lib/database';
import { answerLog, type AnswerLogEntry } from '@/lib/answerLog';
import { findPcicItem, type PcicItem } from '@/data/pcic';
import { pairOf, sourceFor, type Lang } from '@/lib/languagePair';
import { wordIn } from '@/lib/pcicItemText';
import type { Sm2Card } from '@/lib/sm2';

export const MISSED_GAME_ID = 'missed-words';
export const CLEAR_STREAK = 5;
export const MISSED_ROUND_SIZE = 20;
// The "My mistakes" report lists only words missed more than 10 times (misses >= 11).
export const MISTAKES_MIN_MISSES = 11;
const SEED_MARKER = '__seeded';

export interface MissedEntry { misses: number; streak: number; lastMissed?: number }
export interface MissedRow extends MissedEntry { state: 'active' | 'cleared' | 'none' }
export interface MissedWord { item: PcicItem; misses: number; streak: number; lastMissed?: number }

// Pure: the next row after one answer, or null when nothing is to be stored (a never-missed word is not tracked).
export function applyAnswer(prev: MissedEntry | null, knew: boolean): MissedRow | null {
  if (!knew) return { misses: (prev?.misses ?? 0) + 1, streak: 0, state: 'active' };
  if (!prev || prev.misses <= 0) return null;
  const streak = prev.streak + 1;
  return { misses: prev.misses, streak, state: streak >= CLEAR_STREAK ? 'cleared' : 'active' };
}

// Pure: the rows the past answers imply. misses = max(card lapses, wrong log entries), streak = right answers after the last wrong one.
export function seedFromHistory(cards: Sm2Card[], log: AnswerLogEntry[], isWord: (id: string) => boolean): Map<string, MissedRow> {
  const lapses = new Map(cards.map((c) => [c.itemId, c.lapses]));
  const wrong = new Map<string, number>();
  const streak = new Map<string, number>();
  for (const e of log) {
    if (!isWord(e.itemId)) continue;
    if (e.knew) streak.set(e.itemId, (streak.get(e.itemId) ?? 0) + 1);
    else { wrong.set(e.itemId, (wrong.get(e.itemId) ?? 0) + 1); streak.set(e.itemId, 0); }
  }
  const rows = new Map<string, MissedRow>();
  for (const id of new Set([...lapses.keys(), ...wrong.keys()])) {
    if (!isWord(id)) continue;
    const misses = Math.max(lapses.get(id) ?? 0, wrong.get(id) ?? 0);
    if (misses <= 0) continue;
    const s = streak.get(id) ?? 0;
    rows.set(id, { misses, streak: s, state: s >= CLEAR_STREAK ? 'cleared' : 'active' });
  }
  return rows;
}

const isWordId = (id: string): boolean => {
  const kind = findPcicItem(id)?.kind;
  return kind === 'word' || kind === 'phrase';
};

// Change signal: bumped after every write of the missed-words rows (a miss, a removal, an undo, Empty), so the Learn
// tab's entry link re-reads the existing rows at once. In memory only, no timer, no polling.
const listeners = new Set<() => void>();
export function subscribeMissedChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
const notifyMissedChange = () => { for (const fn of [...listeners]) fn(); };

const seeded = new Set<string>();
/** For tests: forget which pairs were seeded. */
export function resetMissedSeedCache(): void { seeded.clear(); }

const asEntry = (data: unknown): MissedEntry => {
  const d = (data ?? {}) as Partial<MissedEntry>;
  const at = Number(d.lastMissed);
  return { misses: Number(d.misses) || 0, streak: Number(d.streak) || 0, ...(at > 0 ? { lastMissed: at } : {}) };
};

async function readRows(): Promise<Map<string, MissedRow>> {
  const rows = await getDb().getGameProgress(MISSED_GAME_ID);
  return new Map(rows.map((r) => [r.itemId, { ...asEntry(r.data), state: r.state as MissedRow['state'] }]));
}

const writeRow = (itemId: string, row: MissedRow) =>
  getDb().setGameProgress(MISSED_GAME_ID, itemId, row.state, {
    misses: row.misses, streak: row.streak, ...(row.lastMissed !== undefined ? { lastMissed: row.lastMissed } : {}),
  });

// Once per pair; never overwrites a row that already exists. Best effort: it never throws.
export async function ensureSeeded(pair: string): Promise<void> {
  if (seeded.has(pair)) return;
  try {
    const existing = await readRows();
    if (!existing.has(SEED_MARKER)) {
      const rows = seedFromHistory(await getDb().getPcicCards(), answerLog.recent(pair), isWordId);
      for (const [id, row] of rows) if (!existing.has(id)) await writeRow(id, row);
      await getDb().setGameProgress(MISSED_GAME_ID, SEED_MARKER, 'done');
    }
    seeded.add(pair);
  } catch (e) {
    console.warn('missedWords: seeding failed', e);
  }
}

// Records one answer to a word; returns the previous row (null: none) so an undo can restore it. Never throws.
// One at a time: the read and the write of a row must not interleave, or one of two misses is lost.
let lastRecord: Promise<unknown> = Promise.resolve();
export function recordWordAnswer(itemId: string, knew: boolean, pair: string): Promise<MissedRow | null> {
  const run = lastRecord.then(() => recordNow(itemId, knew, pair));
  lastRecord = run;
  return run;
}

async function recordNow(itemId: string, knew: boolean, pair: string): Promise<MissedRow | null> {
  try {
    if (!isWordId(itemId)) return null;
    await ensureSeeded(pair);
    const prev = (await readRows()).get(itemId) ?? null;
    const next = applyAnswer(prev, knew);
    const lastMissed = knew ? prev?.lastMissed : Date.now();
    if (next) { await writeRow(itemId, { ...next, ...(lastMissed !== undefined ? { lastMissed } : {}) }); notifyMissedChange(); }
    return prev;
  } catch (e) {
    console.warn('missedWords: record failed', e);
    return null;
  }
}

export async function restoreWordEntry(itemId: string, prev: MissedRow | null): Promise<void> {
  try {
    await writeRow(itemId, prev ?? { misses: 0, streak: 0, state: 'none' });
    notifyMissedChange();
  } catch (e) {
    console.warn('missedWords: restore failed', e);
  }
}

// The active words of the current deck, most missed first.
export async function loadMissedWords(pair: string): Promise<MissedWord[]> {
  await ensureSeeded(pair);
  return readMissedWords();
}

// Pure: one round of the drill from the list (most missed first, as loadMissedWords gives it). Half the round is the most
// missed words, the other half the newest misses (rows without a time count as old; among those the fewer misses first),
// taking turns, so a word missed for the first time comes up even when more than a round of older words were missed more
// (Kálmán 2026-12-09: the same 20 words came every round and new ones never did).
export function pickMissedRound(words: MissedWord[], size: number = MISSED_ROUND_SIZE): MissedWord[] {
  const hard = words.slice(0, Math.ceil(size / 2));
  const inHard = new Set(hard.map((w) => w.item.id));
  const fresh = words
    .filter((w) => !inHard.has(w.item.id))
    .sort((a, b) => (b.lastMissed ?? 0) - (a.lastMissed ?? 0) || a.misses - b.misses)
    .slice(0, size - hard.length);
  const out: MissedWord[] = [];
  for (let i = 0; i < Math.max(hard.length, fresh.length); i++) {
    if (i < hard.length) out.push(hard[i]);
    if (i < fresh.length) out.push(fresh[i]);
  }
  return out;
}

async function readMissedWords(): Promise<MissedWord[]> {
  const out: MissedWord[] = [];
  try {
    for (const [id, row] of await readRows()) {
      if (row.state !== 'active' || row.misses <= 0) continue;
      const item = findPcicItem(id);
      if (item && (item.kind === 'word' || item.kind === 'phrase')) {
        out.push({ item, misses: row.misses, streak: row.streak, ...(row.lastMissed !== undefined ? { lastMissed: row.lastMissed } : {}) });
      }
    }
  } catch (e) {
    console.warn('missedWords: load failed', e);
  }
  return out.sort((a, b) => b.misses - a.misses || (a.item.id < b.item.id ? -1 : a.item.id > b.item.id ? 1 : 0));
}

// The live list of a direction, the way the drill shows it (a word with both the target and the source form).
export async function loadMissedFor(target: Lang, source?: string | null): Promise<MissedWord[]> {
  const src = sourceFor(target, source);
  return (await loadMissedWords(pairOf(target, source))).filter((w) => wordIn(w.item, target) && wordIn(w.item, src));
}

// The rows that already exist, nothing more: it never seeds (no card table, no answer log), so it is cheap enough for
// the Learn tab's entry link. A pair that was never seeded shows its list only after the first missed word or the
// first opening of the report / the drill.
export async function loadMissedExisting(target: Lang, source?: string | null): Promise<MissedWord[]> {
  const src = sourceFor(target, source);
  return (await readMissedWords()).filter((w) => wordIn(w.item, target) && wordIn(w.item, src));
}

// Empties the live list of the active pair. The seed marker is written back, so the next load does not
// rebuild the list from the answer history. Another pair's rows are not touched.
export async function clearMissedWords(): Promise<void> {
  const db = getDb();
  await db.resetGameProgress(MISSED_GAME_ID);
  await db.setGameProgress(MISSED_GAME_ID, SEED_MARKER, 'done');
  notifyMissedChange();
}
