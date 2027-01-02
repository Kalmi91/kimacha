import { noteWeak, pickKindRound } from '@/lib/grammar/kindRounds';

const pool = (n: number) => Array.from({ length: n }, (_, i) => ({ item: { id: `i${i}` } }));

describe('the items that went wrong', () => {
  it('stay hard until they were right twice', () => {
    const missed = noteWeak({}, { a: false, b: true });
    expect(missed).toEqual({ a: 2 });
    expect(noteWeak(noteWeak(missed, { a: true }), { a: true })).toEqual({});
    expect(noteWeak({ a: 3 }, { a: false })).toEqual({ a: 3 });
  });
  it('are spread out in the round, four others before each', () => {
    const ids = pickKindRound(pool(20), {}, 10, 1).map((r) => r.item.id);
    const weak = { [ids[0]]: 2, [ids[1]]: 2 };
    const round = pickKindRound(pool(20), {}, 10, 1, weak).map((r) => r.item.id);
    expect([...round].sort()).toEqual([...ids].sort());
    expect(round.map((id, i) => (id in weak ? i : -1)).filter((i) => i >= 0)).toEqual([4, 9]);
  });
  it('leave a small lesson in its own order while nothing went wrong', () => {
    expect(pickKindRound(pool(5), {}, 7, 1)).toEqual(pool(5));
  });
});
