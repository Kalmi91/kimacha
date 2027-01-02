import { addPlayed, parseBookPlaces, parseDay, parsePlace, parseUnderstood, placeIn, placeInBook, playedSince, secondsToday } from '../progress';

const mark = { at: 1_000_000, position: 10, rate: 1 };

describe('playedSince', () => {
  it('counts normal playing', () => {
    expect(playedSince(mark, 1_000_500, 10.5)).toBeCloseTo(0.5);
  });

  it('counts real time, not recording time, at another speed', () => {
    expect(playedSince({ ...mark, rate: 1.5 }, 1_010_000, 25)).toBeCloseTo(10);
    expect(playedSince({ ...mark, rate: 0.7 }, 1_010_000, 17)).toBeCloseTo(10);
  });

  it('does not count a pause or a stall (the recording stood still)', () => {
    expect(playedSince(mark, 1_600_000, 10)).toBe(0);
  });

  it('does not count a seek, forward or back', () => {
    expect(playedSince(mark, 1_000_500, 100)).toBeCloseTo(0.5);
    expect(playedSince(mark, 1_000_500, 2)).toBe(0);
  });

  it('counts in full when the report comes ten minutes late', () => {
    expect(playedSince(mark, 1_600_000, 610)).toBeCloseTo(600);
  });

  it('is never negative when the phone clock is set back', () => {
    expect(playedSince(mark, 900_000, 11)).toBe(0);
  });
});

describe('the day', () => {
  const noon = new Date(2026, 11, 24, 12, 0, 0);

  it('adds up on one day', () => {
    const day = addPlayed(addPlayed({ date: '', seconds: 0 }, 30, noon), 12.5, noon);
    expect(day).toEqual({ date: '2026-12-24', seconds: 42.5 });
  });

  it('starts from zero on a new day', () => {
    const day = { date: '2026-12-23', seconds: 3000 };
    expect(secondsToday(day, noon)).toBe(0);
    expect(addPlayed(day, 10, noon)).toEqual({ date: '2026-12-24', seconds: 10 });
  });

  it('gives only the part after local midnight to the new day', () => {
    const day = { date: '2026-12-24', seconds: 100 };
    expect(addPlayed(day, 10, new Date(2026, 11, 25, 0, 0, 4))).toEqual({ date: '2026-12-25', seconds: 4 });
  });

  it('reads back what was saved, and nothing from a broken value', () => {
    expect(parseDay({ date: '2026-12-24', seconds: 61.5 })).toEqual({ date: '2026-12-24', seconds: 61.5 });
    for (const bad of [null, undefined, 'x', {}, { date: 1, seconds: 2 }, { date: '2026-12-24', seconds: -1 }, { date: '2026-12-24', seconds: NaN }]) {
      expect(parseDay(bad)).toEqual({ date: '', seconds: 0 });
    }
  });
});

describe('the place', () => {
  const tracks = [{ id: 'a', durationSec: 100 }, { id: 'b', durationSec: 0 }];

  it('reads back what was saved, and the defaults from a broken value', () => {
    expect(parsePlace({ trackId: 'a', position: 12, rate: 0.8 })).toEqual({ trackId: 'a', position: 12, rate: 0.8 });
    for (const bad of [null, {}, { trackId: 3, position: -4, rate: 99 }]) expect(parsePlace(bad)).toEqual({ trackId: null, position: 0, rate: 1 });
  });

  it('finds the recording again', () => {
    expect(placeIn({ trackId: 'a', position: 50, rate: 1 }, tracks)).toEqual({ index: 0, position: 50 });
    expect(placeIn({ trackId: 'b', position: 500, rate: 1 }, tracks)).toEqual({ index: 1, position: 500 });
  });

  it('starts over when it was at the end, or when the recording is gone', () => {
    expect(placeIn({ trackId: 'a', position: 99.5, rate: 1 }, tracks)).toEqual({ index: 0, position: 0 });
    expect(placeIn({ trackId: 'gone', position: 50, rate: 1 }, tracks)).toEqual({ index: 0, position: 0 });
    expect(placeIn({ trackId: 'a', position: 5, rate: 1 }, [])).toEqual({ index: 0, position: 0 });
  });
});

describe('the places in the audiobooks', () => {
  const parts = [{ id: 'q/1', durationSec: 100 }, { id: 'q/2', durationSec: 100, stopAfter: true }, { id: 'q/4', durationSec: 100 }];

  it('drops what is not a place', () => {
    expect(parseBookPlaces({ q: { trackId: 'q/1', position: 5 }, x: { position: 5 }, y: null, z: 7 })).toEqual({ q: { trackId: 'q/1', position: 5 } });
    expect(parseBookPlaces(null)).toEqual({});
  });

  it('goes on where the book was left, and after a part that was heard to its end with the next', () => {
    expect(placeInBook(undefined, parts)).toEqual({ index: 0, position: 0 });
    expect(placeInBook({ trackId: 'q/2', position: 40 }, parts)).toEqual({ index: 1, position: 40 });
    expect(placeInBook({ trackId: 'q/1', position: 100 }, parts)).toEqual({ index: 1, position: 0 });
    expect(placeInBook({ trackId: 'q/2', position: 100 }, parts)).toEqual({ index: 1, position: 0 });
    expect(placeInBook({ trackId: 'q/4', position: 100 }, parts)).toEqual({ index: 2, position: 0 });
    expect(placeInBook({ trackId: 'gone', position: 10 }, parts)).toEqual({ index: 0, position: 0 });
  });
});

it('reads only real answers about how much was understood', () => {
  expect(parseUnderstood(null)).toEqual({ percents: {}, heard: null });
  expect(parseUnderstood({ percents: { a: 75, b: 33, c: 'x' }, heard: { id: 'a' } })).toEqual({ percents: { a: 75 }, heard: null });
});
