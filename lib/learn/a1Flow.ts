// The A1 beginner word flow (Learn tab): a new A1 word is first shown on one card; "learned" puts it in stage 'match'
// (a matching window of 3 pairs + 1-2 tiles without a partner), a flawless pair goes to stage 'recall' (the source-language
// card, due tomorrow), and 'type' is the typing card of the same day (recall and type: the next part of the flow).
// Pure logic only: the stage rows, the window and its taps. The session hook (usePcicSession) stores the rows in
// game_progress and the screens (BeginnerCard, LearnMatchWindow) draw them.
import type { PcicItem } from '@/data/pcic';
import type { Lang } from '@/lib/languagePair';
import { introSides, type IntroSides } from '@/lib/learn/introCard';
import { wordIn } from '@/lib/pcicItemText';
import { shareMeaning } from '@/lib/wordMeanings';
import { hashString, mulberry32 } from '@/lib/shuffle';
import { addDays, type Sm2Card } from '@/lib/sm2';

export const FLOW_GAME_ID = 'a1-flow';
export type FlowStage = 'match' | 'recall' | 'type';
const STAGES: readonly string[] = ['match', 'recall', 'type'];

export interface FlowRow {
  itemId: string;
  stage: FlowStage;
  /** 'match': when the card entered the stage (oldest first). */
  at?: number;
  /** 'recall': the day (YYYY-MM-DD) the source-language card is due. */
  due?: string;
}

/** The game_progress rows of the flow, as the database returns them. Any other state ('undone', 'done') is no stage. */
export function readFlowRows(rows: { itemId: string; state: string; data?: unknown }[]): FlowRow[] {
  const out: FlowRow[] = [];
  for (const r of rows) {
    if (!STAGES.includes(r.state)) continue;
    const data = (r.data && typeof r.data === 'object' ? r.data : {}) as { at?: unknown; due?: unknown };
    out.push({
      itemId: r.itemId,
      stage: r.state as FlowStage,
      at: typeof data.at === 'number' ? data.at : undefined,
      due: typeof data.due === 'string' ? data.due : undefined,
    });
  }
  return out;
}

/**
 * A stage row only counts for a card that still exists as a new card introduced earlier (a progress reset or a "known" mark
 * drops it). A 'type' card whose first typed answer was wrong is a 'learning' card (back after the again-delay): its row stays.
 */
export function liveFlowRows(rows: FlowRow[], cards: Sm2Card[]): FlowRow[] {
  const byId = new Map(cards.map((c) => [c.itemId, c]));
  return rows.filter((r) => {
    const c = byId.get(r.itemId);
    return !!c && !!c.introducedAt && (c.state === 'new' || (r.stage === 'type' && c.state === 'learning'));
  });
}

export const stagedIds = (rows: readonly FlowRow[]): Set<string> => new Set(rows.map((r) => r.itemId));

/** The new-card order without the words that are in a flow stage: the queue builder never offers them as new cards again. */
export const withoutStaged = (order: string[], staged: ReadonlySet<string>): string[] =>
  staged.size === 0 ? order : order.filter((id) => !staged.has(id));

/** The 'match' rows, the oldest first. */
export function matchRows(rows: readonly FlowRow[]): FlowRow[] {
  return rows
    .filter((r) => r.stage === 'match')
    .sort((a, b) => (a.at ?? 0) - (b.at ?? 0) || (a.itemId < b.itemId ? -1 : 1));
}

export const MATCH_PAIRS = 3;

/** Three cards wait in 'match', or 1-2 wait and nothing else is left in today's queue. */
export function matchWindowDue(matchCount: number, queueEmpty: boolean): boolean {
  return matchCount >= MATCH_PAIRS || (matchCount > 0 && queueEmpty);
}

/** The recall rows that are due on or before `today`, the oldest due first (the next part of the flow shows them first). */
export function recallDue(rows: readonly FlowRow[], today: string): FlowRow[] {
  return rows.filter((r) => r.stage === 'recall' && !!r.due && r.due <= today).sort((a, b) => (a.due! < b.due! ? -1 : a.due! > b.due! ? 1 : 0));
}

export interface RecallCardModel {
  itemId: string;
  /** The source word and example (what the card shows first) and the target word and example (after the reveal). */
  sides: IntroSides;
}

/** The recall card to show now: the oldest due 'recall' row whose word can be shown; null when none is due. */
export function nextRecall(
  rows: readonly FlowRow[],
  today: string,
  itemOf: (id: string) => PcicItem | undefined,
  target: Lang,
  source: Lang,
): RecallCardModel | null {
  for (const row of recallDue(rows, today)) {
    const item = itemOf(row.itemId);
    const sides = item ? introSides(item, target, source) : null;
    if (sides) return { itemId: row.itemId, sides };
  }
  return null;
}

/** The row of one word with a new stage (the other rows untouched); a 'match' row carries its entry time. */
export function withStage(rows: readonly FlowRow[], itemId: string, stage: FlowStage, extra: { at?: number; due?: string } = {}): FlowRow[] {
  return [...rows.filter((r) => r.itemId !== itemId), { itemId, stage, ...extra }];
}

export const withoutRow = (rows: readonly FlowRow[], itemId: string): FlowRow[] => rows.filter((r) => r.itemId !== itemId);

/** The cards in stage 'type' that the queue lacks (after a reload the typing card of the same day is rebuilt from its row). */
export function missingTypeCards<T extends Sm2Card>(queue: readonly T[], cards: readonly Sm2Card[], rows: readonly FlowRow[]): Sm2Card[] {
  const inQueue = new Set(queue.map((c) => c.itemId));
  const typeIds = new Set(rows.filter((r) => r.stage === 'type').map((r) => r.itemId));
  return cards.filter((c) => typeIds.has(c.itemId) && !inQueue.has(c.itemId));
}

/** A right typed answer (good, easy) in stage 'type' graduates the word: it enters review with the first gap of 2 days. */
export const typeGraduates = (stage: FlowStage | undefined, grade: 'again' | 'hard' | 'good' | 'easy'): boolean =>
  stage === 'type' && (grade === 'good' || grade === 'easy');

export interface MatchTile {
  /** Unique within the window. */
  key: string;
  /** The word the tile belongs to; a tile without a partner on the board is a distractor. */
  itemId: string;
  text: string;
  /** False on a distractor: its partner is not on the board. */
  hasPartner: boolean;
}

export interface MatchWindow {
  /** The real pairs, in the order they were chosen (the oldest 'match' card first). */
  pairIds: string[];
  /** Source-language column (shuffled). */
  left: MatchTile[];
  /** Target-language column (shuffled). */
  right: MatchTile[];
  /** A short id of this window's cards, to key it. */
  key: string;
}

const norm = (text: string) => text.trim().toLowerCase();

function shuffled<T>(items: T[], rng: () => number): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export interface BuildWindowInput {
  rows: readonly FlowRow[];
  itemOf: (id: string) => PcicItem | undefined;
  /** The deck the distractors come from (the loaded A1 deck). */
  deck: readonly PcicItem[];
  cards: ReadonlyMap<string, Sm2Card>;
  source: Lang;
  target: Lang;
  /** Defaults to a generator seeded by the pair ids. */
  rng?: () => number;
  seed?: number;
}

/**
 * The matching window for the oldest 'match' cards: up to 3 pairs (a card that shares a meaning with one already on the board
 * waits for the next window) and 1-2 tiles without a partner, 4 + 4 tiles with 3 pairs. One column is the source
 * language, the other the target language, each shuffled. A distractor comes from the words that are not learned yet
 * (no stage, card still new); only when there are too few does a learned word fill in, still without its partner.
 */
export function buildMatchWindow({ rows, itemOf, deck, cards, source, target, rng, seed = 0 }: BuildWindowInput): MatchWindow | null {
  const chosen: PcicItem[] = [];
  const clashes = (item: PcicItem) => chosen.some((c) => shareMeaning(c, item, [source, target]));
  const pairs: { id: string; left: string; right: string }[] = [];
  const left = new Set<string>();
  const right = new Set<string>();
  for (const row of matchRows(rows)) {
    if (pairs.length >= MATCH_PAIRS) break;
    const item = itemOf(row.itemId);
    const l = item && wordIn(item, source)?.trim();
    const r = item && wordIn(item, target)?.trim();
    if (!l || !r || left.has(norm(l)) || right.has(norm(r)) || clashes(item)) continue;
    chosen.push(item);
    left.add(norm(l));
    right.add(norm(r));
    pairs.push({ id: row.itemId, left: l, right: r });
  }
  if (pairs.length === 0) return null;
  const random = rng ?? mulberry32(hashString(pairs.map((p) => p.id).join('|')) + seed);
  const staged = stagedIds(rows);
  const onBoard = new Set(pairs.map((p) => p.id));
  const usable = (item: PcicItem) => {
    if (item.kind === 'sentence' || onBoard.has(item.id) || staged.has(item.id)) return false;
    const l = wordIn(item, source)?.trim();
    const r = wordIn(item, target)?.trim();
    // its own text, in both languages, must be new to the board, so neither tile can stand in for a real pair
    return !!l && !!r && !left.has(norm(l)) && !right.has(norm(r)) && !left.has(norm(r)) && !right.has(norm(l)) && !clashes(item);
  };
  const fresh = deck.filter((item) => usable(item) && (cards.get(item.id)?.state ?? 'new') === 'new');
  const learned = deck.filter((item) => usable(item) && (cards.get(item.id)?.state ?? 'new') !== 'new');
  const pool = [...shuffled(fresh, random), ...shuffled(learned, random)];

  const leftTiles: MatchTile[] = pairs.map((p) => ({ key: `l-${p.id}`, itemId: p.id, text: p.left, hasPartner: true }));
  const rightTiles: MatchTile[] = pairs.map((p) => ({ key: `r-${p.id}`, itemId: p.id, text: p.right, hasPartner: true }));
  // One tile without a partner in each column (a second one only when the pool has two words).
  let added = 0;
  for (const item of pool) {
    if (added >= 2) break;
    if (!usable(item)) continue; // re-checked: the first distractor's text is on the board now
    chosen.push(item);
    const text = (added === 0 ? wordIn(item, source) : wordIn(item, target))!.trim();
    if (added === 0) {
      leftTiles.push({ key: `l-${item.id}`, itemId: item.id, text, hasPartner: false });
      left.add(norm(text));
      right.add(norm(wordIn(item, target)!)); // its own partner text may not appear as the second distractor either
    } else {
      rightTiles.push({ key: `r-${item.id}`, itemId: item.id, text, hasPartner: false });
      right.add(norm(text));
    }
    added++;
  }
  return {
    pairIds: pairs.map((p) => p.id),
    left: shuffled(leftTiles, random),
    right: shuffled(rightTiles, random),
    key: pairs.map((p) => p.id).join('|'),
  };
}

export interface MatchProgress {
  /** The tile waiting for its partner in the other column. */
  selected: { column: 'left' | 'right'; key: string } | null;
  /** Item ids of the pairs that are matched. */
  done: string[];
  /** Real pair ids that were in a wrong attempt: they are not flawless. */
  wrong: string[];
  /** The tiles of the last wrong attempt (shown briefly), or null. */
  lastWrong: { left: string; right: string } | null;
}

export const freshProgress = (): MatchProgress => ({ selected: null, done: [], wrong: [], lastWrong: null });

/** One tap on a tile. A pair attempt is one tile of each column, whichever was tapped first. */
export function tapTile(win: MatchWindow, state: MatchProgress, column: 'left' | 'right', key: string): MatchProgress {
  const tile = (column === 'left' ? win.left : win.right).find((t) => t.key === key);
  if (!tile || (tile.hasPartner && state.done.includes(tile.itemId))) return state;
  const { selected } = state;
  if (!selected || selected.column === column) {
    return selected && selected.key === key ? { ...state, selected: null, lastWrong: null } : { ...state, selected: { column, key }, lastWrong: null };
  }
  const first = (selected.column === 'left' ? win.left : win.right).find((t) => t.key === selected.key)!;
  const leftTile = column === 'left' ? tile : first;
  const rightTile = column === 'right' ? tile : first;
  if (leftTile.hasPartner && rightTile.hasPartner && leftTile.itemId === rightTile.itemId) {
    return { ...state, selected: null, lastWrong: null, done: [...state.done, leftTile.itemId] };
  }
  const touched = [leftTile, rightTile].filter((t) => t.hasPartner).map((t) => t.itemId);
  return {
    ...state,
    selected: null,
    wrong: [...new Set([...state.wrong, ...touched])],
    lastWrong: { left: leftTile.key, right: rightTile.key },
  };
}

export const windowComplete = (win: MatchWindow, state: MatchProgress): boolean => win.pairIds.every((id) => state.done.includes(id));

/** The cards of the window that had no wrong attempt: they move on to 'recall', due tomorrow (local date). */
export function flawlessIds(win: MatchWindow, state: MatchProgress): string[] {
  return win.pairIds.filter((id) => !state.wrong.includes(id));
}

export const recallDueDay = (today: string): string => addDays(today, 1);
