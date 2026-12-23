// A table deck goes in tens (lib/grammar/tableDeck.ts): whatever is missed, the round ends with every cell done.
import { answerTableCell, initDeckState, mergeDeckState, nextTableCellId, type DeckState } from '../tableDeck';

const cells = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `c${i}` }));

/** Plays a whole deck; returns the asked ids and right/wrong, one list per ten. */
function play(state: DeckState, isRight: (id: string, nth: number, timesAsked: number) => boolean) {
  const tens: { id: string; right: boolean }[][] = [];
  const times = new Map<string, number>();
  let nth = 0;
  for (let id = nextTableCellId(state); id !== null; id = nextTableCellId(state)) {
    if (++nth > 500) throw new Error('the deck does not end');
    if (tens.length === 0 || !state.ten || state.ten.length === 0) tens.push([]); // a resumed deck starts mid-ten
    const asked = (times.get(id) ?? 0) + 1;
    times.set(id, asked);
    const right = isRight(id, nth, asked);
    tens[tens.length - 1].push({ id, right });
    state = answerTableCell(state, id, right);
  }
  return { state, tens, asked: [...times.keys()] };
}

describe.each([1, 9, 10, 11, 23])('%i cells', (n) => {
  it.each<[string, (id: string, nth: number, asked: number) => boolean]>([
    ['everything missed once, then right', (_id, _nth, asked) => asked > 1],
    ['every third answer wrong', (_id, nth) => nth % 3 !== 0],
  ])('%s: ends, all done, no repeat inside a ten, a miss returns in the next ten', (_name, isRight) => {
    const { state, tens, asked } = play(initDeckState(cells(n)), isRight);
    expect(asked.sort()).toEqual(cells(n).map((c) => c.id).sort());
    expect(state.cells.every((c) => c.done)).toBe(true);
    for (const [i, ten] of tens.entries()) {
      expect(ten.length).toBeLessThanOrEqual(10);
      expect(new Set(ten.map((a) => a.id)).size).toBe(ten.length);
      // the missed ones close the next ten, after its new cells
      const missed = ten.filter((a) => !a.right).map((a) => a.id);
      if (missed.length) expect(tens[i + 1]?.map((a) => a.id).slice(-missed.length)).toEqual(missed);
    }
  });
});

describe('the lesson changes in the middle of a ten', () => {
  const mid = (): DeckState => {
    let s = initDeckState(cells(14));
    s = answerTableCell(s, 'c0', false);
    s = answerTableCell(s, 'c1', true);
    return s;
  };

  it('every cell of the current ten is gone, one is new: the round goes on without the deleted ids', () => {
    const state = mid();
    const gone = new Set(state.ten);
    const next = [...cells(14).filter((c) => !gone.has(c.id)), { id: 'new' }];
    const merged = mergeDeckState(next, 'lesson', state);
    expect([...(merged.ten ?? []), ...(merged.back ?? [])].filter((id) => gone.has(id))).toEqual([]);
    const { state: end, asked } = play(merged, () => true);
    expect(asked.filter((id) => gone.has(id))).toEqual([]);
    expect(asked).toEqual(expect.arrayContaining(['c0', 'new']));
    expect(end.cells.every((c) => c.done)).toBe(true);
  });

  it('the missed cell is deleted too', () => {
    const next = cells(14).filter((c) => c.id !== 'c0');
    const merged = mergeDeckState(next, 'lesson', mid());
    expect(merged.back).toEqual([]);
    expect(play(merged, () => true).state.cells.every((c) => c.done)).toBe(true);
  });
});
