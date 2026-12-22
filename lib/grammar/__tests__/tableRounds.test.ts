// The practice of a grammar table in tens (Kálmán 2026-12-22): a cell typed right without help is done and stays away until the
// whole table is done; a missed or helped cell is back in the next ten; a finished table starts over.
import { answerRound, currentId, drawRound, roundFinished, tablePassDone } from '../lessonPractice';
import { answerTableCell, doneCount, initDeckState, isDeckComplete, mergeDeckState, nextTableCellId, resetDeckShuffled, type DeckState } from '../tableDeck';

const ids = Array.from({ length: 60 }, (_, i) => `c${i}`);
const cells = ids.map((id) => ({ id }));

describe('the rounds of a lesson table (table1 ...)', () => {
  it('60 cells typed right are 6 rounds of 10, no cell twice, then the table is done', () => {
    const right = new Set<string>();
    for (let n = 0; n < 6; n++) {
      const r = drawRound('table1', ids, right, n);
      expect(r.ids).toHaveLength(10);
      for (const id of r.ids) {
        expect(right.has(id)).toBe(false);
        right.add(id);
      }
    }
    expect(tablePassDone('table1', ids, right)).toBe(true);
    expect(drawRound('table1', ids, right, 9).ids).toHaveLength(10); // starts over
  });

  it('the last round holds only what is left, it is not filled up with done cells', () => {
    const r = drawRound('table1', ids, new Set(ids.slice(0, 57)), 3);
    expect([...r.ids].sort()).toEqual(['c57', 'c58', 'c59']);
    expect(r.size).toBe(3);
  });

  it('every missed cell is in the next round, a done one is not, even when an old row lists it as missed', () => {
    let r = drawRound('table1', ids, new Set(), 5);
    const right = new Set<string>();
    const missed = [r.ids[2], r.ids[9]];
    while (!roundFinished(r)) {
      const id = currentId(r)!;
      if (!missed.includes(id)) right.add(id);
      r = answerRound(r, !missed.includes(id));
    }
    const next = drawRound('table1', ids, right, 6, [...r.bad, [...right][0]]);
    expect(next.ids).toHaveLength(10);
    expect(next.ids).toEqual(expect.arrayContaining(missed));
    expect(next.ids.some((id) => right.has(id))).toBe(false);
  });

  it('only a table is ever done this way, an exercise still fills its round up with seen items', () => {
    expect(tablePassDone('pick', ids, new Set(ids))).toBe(false);
    expect(drawRound('pick', ids, new Set(ids.slice(0, 57)), 3).ids).toHaveLength(10);
  });
});

describe('the table deck in tens', () => {
  const play = (state: DeckState, n: number, ok: (id: string) => boolean) => {
    const asked: string[] = [];
    let s = state;
    for (let i = 0; i < n; i++) {
      const id = nextTableCellId(s)!;
      asked.push(id);
      s = answerTableCell(s, id, ok(id));
    }
    return { s, asked };
  };

  it('all right: every cell once in the deck order, then complete', () => {
    const { s, asked } = play(initDeckState(cells), 60, () => true);
    expect(asked).toEqual(ids);
    expect(isDeckComplete(s)).toBe(true);
    expect(nextTableCellId(s)).toBeNull();
  });

  it('a missed cell does not come back in its own ten, it does in the next one, not first', () => {
    const first = play(initDeckState(cells), 10, (id) => id !== 'c0' && id !== 'c9');
    expect(first.asked).toEqual(ids.slice(0, 10));
    const second = play(first.s, 10, () => true);
    expect(second.asked).toEqual([...ids.slice(10, 18), 'c0', 'c9']);
    expect(doneCount(second.s)).toBe(18);
    expect(play(second.s, 1, () => true).asked).toEqual(['c18']);
  });

  it('a cell missed again and again is in every ten until it is right', () => {
    let s = initDeckState(cells);
    for (let n = 0; n < 3; n++) {
      const r = play(s, 10, (id) => id !== 'c3');
      expect(r.asked.filter((id) => id === 'c3')).toHaveLength(1);
      s = r.s;
    }
  });

  it('a restart keeps the place in the ten and the missed cells', () => {
    const half = play(initDeckState(cells), 4, (id) => id !== 'c1');
    const back = mergeDeckState(cells, 'x', JSON.parse(JSON.stringify(half.s)));
    const rest = play(back, 6, () => true);
    expect(rest.asked).toEqual(ids.slice(4, 10));
    expect(play(rest.s, 10, () => true).asked).toContain('c1');
  });

  it('cells that left the lesson are dropped from the ten, a state saved before the tens starts one', () => {
    const half = play(initDeckState(cells), 4, (id) => id !== 'c1');
    const fewer = cells.filter((c) => c.id !== 'c1' && c.id !== 'c4');
    const all = play(mergeDeckState(fewer, 'x', half.s), 55, () => true);
    expect(all.asked).not.toContain('c1');
    expect(all.asked).not.toContain('c4');
    expect(isDeckComplete(all.s)).toBe(true);
    const old: DeckState = { cells: [{ id: 'c0', done: true, dueAt: null }, { id: 'c1', done: false, dueAt: 5 }], resetCount: 0, shuffled: false };
    expect(play(mergeDeckState(cells, 'x', old), 2, () => true).asked).toEqual(['c1', 'c2']);
  });

  it('"Harder: shuffled" asks its own order', () => {
    const s = resetDeckShuffled(cells, 'x', 0);
    expect(play(s, 60, () => true).asked).toEqual(s.cells.map((c) => c.id));
  });
});
