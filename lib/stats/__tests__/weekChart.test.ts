import { bubbleSize, chartDays, chartLook, sourcesFor } from '../weekChart';

describe('chartDays', () => {
  it('splits a day by source; practice, exams and uncounted minutes are the rest', () => {
    const days = chartDays(
      [{ date: '2026-12-29', minutes: 30 }, { date: '2026-12-30', minutes: 12 }, { date: '2026-12-31', minutes: 0 }],
      [['2026-12-29', { words: 10, listening: 5, practice: 4 }], ['2026-12-31', { speaking: 3 }]],
      'es',
    );
    expect(days).toEqual([
      { date: '2026-12-29', total: 30, parts: [10, 0, 0, 5, 0], other: 15 },
      { date: '2026-12-30', total: 12, parts: [0, 0, 0, 0, 0], other: 12 },
      { date: '2026-12-31', total: 3, parts: [0, 0, 0, 0, 3], other: 0 },
    ]);
  });

  it('minutes of a source the language does not have go to the rest, so the numbers add up', () => {
    expect(chartDays([{ date: '2026-12-30', minutes: 24 }], [['2026-12-30', { words: 6, grammar: 1, sentences: 6, speaking: 7 }]], 'de')).toEqual([
      { date: '2026-12-30', total: 24, parts: [6, 1, 6, 0, 0], other: 11 },
    ]);
  });
});

it('a language is only told about what it has', () => {
  expect(sourcesFor('es')).toEqual(['words', 'grammar', 'sentences', 'listening', 'speaking']);
  expect(sourcesFor('de')).toEqual(['words', 'grammar', 'sentences', 'listening']);
});

it('every look has its own form, the other skins the bars; five different colours each', () => {
  const looks = ['night', 'line', 'sweet', 'radio', 'race', 'folk'] as const;
  expect(new Set(looks.map((look) => chartLook(look, 'dark').form)).size).toBe(6);
  expect(chartLook(undefined, 'light').form).toBe('bars');
  for (const look of [...looks, undefined]) for (const mode of ['light', 'dark'] as const) expect(new Set(chartLook(look, mode).colors).size).toBe(5);
});

it('the surface of a bubble goes with the time: a quarter of the minutes is half as wide', () => {
  expect(bubbleSize(60, 60)).toBe(28);
  expect(bubbleSize(15, 60)).toBe(14);
  expect(bubbleSize(30, 60)).toBe(20);
  expect(bubbleSize(1, 600)).toBe(4);
});
