// The A1 beginner flow's pure logic: stage rows, the matching window (3 pairs + 1-2 tiles without a partner, columns in
// the right languages), the taps and the result -> stage transitions.
import type { PcicItem } from '@/data/pcic';
import type { Sm2Card } from '@/lib/sm2';
import {
  buildMatchWindow, flawlessIds, freshProgress, liveFlowRows, matchRows, matchWindowDue, readFlowRows, recallDue, recallDueDay,
  missingTypeCards, nextRecall, stagedIds, tapTile, typeGraduates, windowComplete, withStage, withoutRow, withoutStaged, type FlowRow, type MatchProgress, type MatchWindow,
} from '../a1Flow';

const WORDS: [string, string, string][] = [
  ['apple', 'alma', 'manzana'], ['house', 'ház', 'casa'], ['water', 'víz', 'agua'], ['bread', 'kenyér', 'pan'],
  ['milk', 'tej', 'leche'], ['dog', 'kutya', 'perro'], ['cat', 'macska', 'gato'], ['book', 'könyv', 'libro'],
];
const deck: PcicItem[] = WORDS.map(([en, hu, es], i) => ({ id: `a1-w${i}`, en, hu, es, kind: 'word', section: 'T', order: i }));
const byId = (id: string) => deck.find((d) => d.id === id);
const card = (itemId: string, state: Sm2Card['state'] = 'new', introducedAt: string | null = '2026-12-09'): Sm2Card =>
  ({ itemId, state, step: 0, ease: 2.5, interval: 0, reps: 0, lapses: 0, due: '', lastReview: null, introducedAt });
const match = (...ids: string[]): FlowRow[] => ids.map((itemId, i) => ({ itemId, stage: 'match', at: 100 + i }));
const cardsOf = (...c: Sm2Card[]) => new Map(c.map((x) => [x.itemId, x]));

describe('stage rows', () => {
  it('reads only the three stages and their data', () => {
    const rows = readFlowRows([
      { itemId: 'a', state: 'match', data: { at: 5 } },
      { itemId: 'b', state: 'recall', data: { due: '2026-12-10' } },
      { itemId: 'c', state: 'type' },
      { itemId: 'd', state: 'undone' },
      { itemId: 'e', state: 'done', data: { due: 'x' } },
    ]);
    expect(rows).toEqual([
      { itemId: 'a', stage: 'match', at: 5, due: undefined },
      { itemId: 'b', stage: 'recall', at: undefined, due: '2026-12-10' },
      { itemId: 'c', stage: 'type', at: undefined, due: undefined },
    ]);
  });

  it('a row counts only for a card that still exists as a new, introduced card', () => {
    const rows = match('a1-w0', 'a1-w1', 'a1-w2', 'a1-w3');
    const live = liveFlowRows(rows, [card('a1-w0'), card('a1-w1', 'review'), card('a1-w2', 'new', null)]);
    expect(live.map((r) => r.itemId)).toEqual(['a1-w0']);
  });

  it('the new-card order loses the staged words and nothing else', () => {
    const staged = stagedIds(match('a1-w1'));
    expect(withoutStaged(['a1-w0', 'a1-w1', 'a1-w2'], staged)).toEqual(['a1-w0', 'a1-w2']);
    const same = ['a1-w0'];
    expect(withoutStaged(same, new Set())).toBe(same);
  });

  it('the match rows come oldest first, and recall rows are due on or before today', () => {
    const rows: FlowRow[] = [
      { itemId: 'b', stage: 'match', at: 20 }, { itemId: 'a', stage: 'match', at: 10 },
      { itemId: 'r1', stage: 'recall', due: '2026-12-10' }, { itemId: 'r2', stage: 'recall', due: '2026-12-09' }, { itemId: 'r3', stage: 'recall', due: '2026-12-11' },
    ];
    expect(matchRows(rows).map((r) => r.itemId)).toEqual(['a', 'b']);
    expect(recallDue(rows, '2026-12-10').map((r) => r.itemId)).toEqual(['r2', 'r1']);
    expect(recallDue(rows, '2026-12-08')).toEqual([]);
  });

  it('the recall day is tomorrow on the calendar, across a month end', () => {
    expect(recallDueDay('2026-12-09')).toBe('2026-12-10');
    expect(recallDueDay('2026-12-31')).toBe('2027-01-01');
  });
});

describe('when the window opens', () => {
  it('with 3 matching cards, or 1-2 when nothing else is queued', () => {
    expect(matchWindowDue(3, false)).toBe(true);
    expect(matchWindowDue(2, false)).toBe(false);
    expect(matchWindowDue(2, true)).toBe(true);
    expect(matchWindowDue(1, true)).toBe(true);
    expect(matchWindowDue(0, true)).toBe(false);
  });
});

const build = (source: 'en' | 'hu', target: 'hu' | 'en', rows = match('a1-w0', 'a1-w1', 'a1-w2'), cards = cardsOf(...rows.map((r) => card(r.itemId))), seed = 0) =>
  buildMatchWindow({ rows, itemOf: byId, deck, cards, source, target, seed })!;

describe('the matching window', () => {
  it('en to hu: 3 pairs + 2 tiles without a partner, English on the left, Hungarian on the right', () => {
    const win = build('en', 'hu');
    expect(win.pairIds).toEqual(['a1-w0', 'a1-w1', 'a1-w2']);
    expect(win.left.length + win.right.length).toBe(8);
    expect(win.left.map((t) => t.text).sort()).toEqual(expect.arrayContaining(['apple', 'house', 'water']));
    expect(win.right.map((t) => t.text).sort()).toEqual(expect.arrayContaining(['alma', 'ház', 'víz']));
    const english = new Set(WORDS.map((w) => w[0]));
    const hungarian = new Set(WORDS.map((w) => w[1]));
    expect(win.left.every((t) => english.has(t.text))).toBe(true);
    expect(win.right.every((t) => hungarian.has(t.text))).toBe(true);
  });

  it('hu to en: a Hungarian column on the left and an English one on the right, never Spanish', () => {
    const win = build('hu', 'en');
    const english = new Set(WORDS.map((w) => w[0]));
    const hungarian = new Set(WORDS.map((w) => w[1]));
    expect(win.left.length + win.right.length).toBe(8);
    expect(win.left.every((t) => hungarian.has(t.text))).toBe(true);
    expect(win.right.every((t) => english.has(t.text))).toBe(true);
    expect([...win.left, ...win.right].some((t) => WORDS.some((w) => w[2] === t.text))).toBe(false);
  });

  it('the tiles without a partner: 1-2, their partner is not on the board, and no text repeats in a column', () => {
    for (const seed of [0, 1, 2, 3, 4, 5]) {
      const win = build('en', 'hu', undefined, undefined, seed);
      const lone = [...win.left, ...win.right].filter((t) => !t.hasPartner);
      expect(lone.length).toBeGreaterThanOrEqual(1);
      expect(lone.length).toBeLessThanOrEqual(2);
      const onBoard = new Set(win.pairIds);
      for (const t of lone) {
        expect(onBoard.has(t.itemId)).toBe(false);
        const [en, hu] = WORDS[Number(t.itemId.replace('a1-w', ''))];
        const partner = win.left.includes(t) ? hu : en;
        expect([...win.left, ...win.right].some((o) => o !== t && o.text === partner)).toBe(false);
      }
      expect(new Set(win.left.map((t) => t.text)).size).toBe(win.left.length);
      expect(new Set(win.right.map((t) => t.text)).size).toBe(win.right.length);
    }
  });

  it('the tiles without a partner come from the words not learned yet; a learned word fills in only when too few are left', () => {
    // w3 is learned; w4-w7 are staged or new. Only w3 + w4 are usable, w4 is new.
    const rows = match('a1-w0', 'a1-w1', 'a1-w2');
    const staged: FlowRow[] = [...rows, { itemId: 'a1-w5', stage: 'recall', due: '2026-12-10' }, { itemId: 'a1-w6', stage: 'type' }, { itemId: 'a1-w7', stage: 'match', at: 999 }];
    const cards = cardsOf(card('a1-w0'), card('a1-w1'), card('a1-w2'), card('a1-w3', 'review'));
    const win = buildMatchWindow({ rows: staged, itemOf: byId, deck, cards, source: 'en', target: 'hu' })!;
    const lone = [...win.left, ...win.right].filter((t) => !t.hasPartner).map((t) => t.itemId);
    expect(lone.sort()).toEqual(['a1-w3', 'a1-w4']);
    // with one word left to use, only that tile; the staged words are never a distractor
    const small: PcicItem[] = deck.slice(0, 4);
    const few = buildMatchWindow({ rows, itemOf: byId, deck: small, cards, source: 'en', target: 'hu' })!;
    expect([...few.left, ...few.right].filter((t) => !t.hasPartner).map((t) => t.itemId)).toEqual(['a1-w3']);
  });

  it('takes the oldest 3 cards, and a card whose text repeats one on the board waits for the next window', () => {
    const rows = [...match('a1-w0', 'a1-w1', 'a1-w2', 'a1-w3')];
    const win = build('en', 'hu', rows);
    expect(win.pairIds).toEqual(['a1-w0', 'a1-w1', 'a1-w2']);
    const twin: PcicItem = { id: 'a1-twin', en: 'apple', hu: 'alma', es: 'manzana', kind: 'word', section: 'T', order: 9 };
    const withTwin = buildMatchWindow({
      rows: match('a1-w0', 'a1-twin', 'a1-w1', 'a1-w2'), itemOf: (id) => (id === 'a1-twin' ? twin : byId(id)), deck, cards: cardsOf(), source: 'en', target: 'hu',
    })!;
    expect(withTwin.pairIds).toEqual(['a1-w0', 'a1-w1', 'a1-w2']);
  });

  it('a card that shares one of its meanings with a pair is neither a pair nor a tile without a partner', () => {
    const near: PcicItem = { id: 'a1-near', en: 'apple / fruit', hu: 'gyümölcs', es: 'fruta', kind: 'word', section: 'T', order: 9 };
    const itemOf = (id: string) => (id === 'a1-near' ? near : byId(id));
    const paired = buildMatchWindow({ rows: match('a1-w0', 'a1-near', 'a1-w1', 'a1-w2'), itemOf, deck, cards: cardsOf(), source: 'en', target: 'hu' })!;
    expect(paired.pairIds).toEqual(['a1-w0', 'a1-w1', 'a1-w2']);
    const lone = buildMatchWindow({ rows: match('a1-w0'), itemOf, deck: [near], cards: cardsOf(), source: 'en', target: 'hu' })!;
    expect([...lone.left, ...lone.right].filter((t) => !t.hasPartner)).toEqual([]);
  });

  it('1-2 cards give a smaller window; no cards give none', () => {
    const one = build('en', 'hu', match('a1-w0'));
    expect(one.pairIds).toEqual(['a1-w0']);
    expect(one.left.length + one.right.length).toBeGreaterThanOrEqual(3);
    expect(buildMatchWindow({ rows: [], itemOf: byId, deck, cards: cardsOf(), source: 'en', target: 'hu' })).toBeNull();
  });

  it('is the same window for the same cards and seed, and a different one for another seed', () => {
    const a = build('en', 'hu', undefined, undefined, 0);
    expect(build('en', 'hu', undefined, undefined, 0)).toEqual(a);
    const layouts = new Set([0, 1, 2, 3, 4, 5, 6, 7].map((s) => JSON.stringify(build('en', 'hu', undefined, undefined, s))));
    expect(layouts.size).toBeGreaterThan(1);
  });
});

const key = (win: MatchWindow, side: 'left' | 'right', itemId: string) => win[side].find((t) => t.itemId === itemId)!.key;
const tap = (win: MatchWindow, p: MatchProgress, side: 'left' | 'right', itemId: string) => tapTile(win, p, side, key(win, side, itemId));

describe('tapping tiles', () => {
  const win = build('en', 'hu');
  const lone = [...win.left, ...win.right].find((t) => !t.hasPartner)!;
  const loneSide = win.left.includes(lone) ? 'left' : 'right';

  it('a right pair locks, in either order', () => {
    let p = tap(win, freshProgress(), 'left', 'a1-w0');
    p = tap(win, p, 'right', 'a1-w0');
    expect(p.done).toEqual(['a1-w0']);
    expect(p.selected).toBeNull();
    p = tap(win, p, 'right', 'a1-w1');
    p = tap(win, p, 'left', 'a1-w1');
    expect(p.done).toEqual(['a1-w0', 'a1-w1']);
    expect(p.wrong).toEqual([]);
  });

  it('a wrong pair deselects both and marks both cards as not flawless', () => {
    let p = tap(win, freshProgress(), 'left', 'a1-w0');
    p = tap(win, p, 'right', 'a1-w1');
    expect(p.done).toEqual([]);
    expect(p.selected).toBeNull();
    expect(p.lastWrong).not.toBeNull();
    expect([...p.wrong].sort()).toEqual(['a1-w0', 'a1-w1']);
  });

  it('a tile without a partner is always wrong, and only the real card of the attempt is marked', () => {
    const other = loneSide === 'left' ? 'right' : 'left';
    let p = tap(win, freshProgress(), loneSide, lone.itemId);
    p = tap(win, p, other, 'a1-w2');
    expect(p.done).toEqual([]);
    expect(p.wrong).toEqual(['a1-w2']);
  });

  it('tapping a tile in the same column changes the selection; tapping it again clears it; a locked tile does nothing', () => {
    let p = tap(win, freshProgress(), 'left', 'a1-w0');
    p = tap(win, p, 'left', 'a1-w1');
    expect(p.selected?.key).toBe(key(win, 'left', 'a1-w1'));
    p = tap(win, p, 'left', 'a1-w1');
    expect(p.selected).toBeNull();
    let q = tap(win, freshProgress(), 'left', 'a1-w0');
    q = tap(win, q, 'right', 'a1-w0');
    expect(tap(win, q, 'left', 'a1-w0')).toBe(q);
  });

  it('the window is complete when every real pair is locked, and the cards without a wrong attempt move on', () => {
    let p = freshProgress();
    p = tap(win, p, 'left', 'a1-w0'); p = tap(win, p, 'right', 'a1-w1'); // a1-w0 and a1-w1 fail once
    for (const id of ['a1-w0', 'a1-w1', 'a1-w2']) { p = tap(win, p, 'left', id); p = tap(win, p, 'right', id); }
    expect(windowComplete(win, p)).toBe(true);
    expect(flawlessIds(win, p)).toEqual(['a1-w2']);
  });

  it('an unfinished window is not complete', () => {
    const p = tap(win, tap(win, freshProgress(), 'left', 'a1-w0'), 'right', 'a1-w0');
    expect(windowComplete(win, p)).toBe(false);
  });
});

describe('recall and typing stages', () => {
  const recallDeck: PcicItem[] = deck.map((d) => ({ ...d, exampleEn: `The ${d.en}.`, exampleHu: `A ${d.hu}.` }));
  const itemOf = (id: string) => recallDeck.find((d) => d.id === id);
  const rows: FlowRow[] = [
    { itemId: 'a1-w1', stage: 'recall', due: '2026-12-10' }, { itemId: 'a1-w0', stage: 'recall', due: '2026-12-09' },
    { itemId: 'a1-w2', stage: 'recall', due: '2026-12-11' }, { itemId: 'a1-w3', stage: 'match', at: 1 },
  ];

  it('the recall card is the oldest due word, source side en -> hu, with both examples; none before its day', () => {
    const r = nextRecall(rows, '2026-12-10', itemOf, 'hu', 'en')!;
    expect(r.itemId).toBe('a1-w0');
    expect(r.sides.translation).toBe('apple');
    expect(r.sides.word).toBe('alma');
    expect(r.sides.example).toEqual({ text: 'A alma.', translation: 'The apple.' });
    expect(nextRecall(rows, '2026-12-08', itemOf, 'hu', 'en')).toBeNull();
  });

  it('hu -> en: the source side is Hungarian, the revealed word English', () => {
    const r = nextRecall(rows, '2026-12-10', itemOf, 'en', 'hu')!;
    expect(r.sides.translation).toBe('alma');
    expect(r.sides.word).toBe('apple');
  });

  it('a word that cannot be shown is skipped, the next due one is offered', () => {
    const skipFirst = (id: string) => (id === 'a1-w0' ? undefined : itemOf(id));
    expect(nextRecall(rows, '2026-12-10', skipFirst, 'hu', 'en')!.itemId).toBe('a1-w1');
  });

  it('answers move a word between stages: knew it -> type, did not know -> match', () => {
    const knew = withStage(rows, 'a1-w0', 'type');
    expect(knew.find((r) => r.itemId === 'a1-w0')).toEqual({ itemId: 'a1-w0', stage: 'type' });
    expect(recallDue(knew, '2026-12-10').map((r) => r.itemId)).toEqual(['a1-w1']);
    const missed = withStage(rows, 'a1-w0', 'match', { at: 7 });
    expect(matchRows(missed).map((r) => r.itemId)).toEqual(['a1-w3', 'a1-w0']);
    expect(withoutRow(knew, 'a1-w0').some((r) => r.itemId === 'a1-w0')).toBe(false);
  });

  it('a type row stays live for a card that was missed once (learning), a match row does not', () => {
    const live = liveFlowRows(
      [{ itemId: 'a1-w0', stage: 'type' }, { itemId: 'a1-w1', stage: 'match', at: 1 }, { itemId: 'a1-w2', stage: 'type' }],
      [card('a1-w0', 'learning'), card('a1-w1', 'learning'), card('a1-w2', 'review')],
    );
    expect(live.map((r) => r.itemId)).toEqual(['a1-w0']);
  });

  it('the typing card is rebuilt into a queue that lacks it', () => {
    const cards = [card('a1-w0'), card('a1-w1'), card('a1-w2')];
    const typeRows: FlowRow[] = [{ itemId: 'a1-w0', stage: 'type' }, { itemId: 'a1-w1', stage: 'type' }, { itemId: 'a1-w2', stage: 'recall', due: 'x' }];
    expect(missingTypeCards([cards[0]], cards, typeRows).map((c) => c.itemId)).toEqual(['a1-w1']);
  });

  it('only a right typed answer in stage type graduates; a wrong one and other stages do not', () => {
    expect(typeGraduates('type', 'good')).toBe(true);
    expect(typeGraduates('type', 'easy')).toBe(true);
    expect(typeGraduates('type', 'again')).toBe(false);
    expect(typeGraduates('type', 'hard')).toBe(false);
    expect(typeGraduates('match', 'good')).toBe(false);
    expect(typeGraduates(undefined, 'good')).toBe(false);
  });
});
