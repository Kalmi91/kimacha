// Which part of the app a learning minute goes to, and how long the days are kept.
import fs from 'fs';
import path from 'path';

import { getDb } from '../database';
import { sectionOf } from '../usageSections';
import { addSectionMinute, loadSectionDays } from '../usageSectionsDb';

it.each([
  [['(tabs)'], 'words'],
  [['(tabs)', 'course'], 'grammar'],
  [['grammar', 'deck', '[topic]'], 'grammar'],
  [['(tabs)', 'sentences'], 'sentences'],
  [['(tabs)', 'speak'], 'speaking'],
  [['(tabs)', 'practice'], 'practice'],
  [['(tabs)', 'exam-tab'], 'exam'],
  [['mock-exam'], 'exam'],
  [['(tabs)', 'stats'], 'other'],
  [[], 'other'],
])('%j is %s', (segments, section) => {
  expect(sectionOf(segments)).toBe(section);
});

it('every learning tab still has its route file (a renamed tab would silently count as other)', () => {
  const tabs = fs.readdirSync(path.join(__dirname, '../../app/(tabs)'));
  for (const tab of ['index', 'course', 'sentences', 'speak', 'practice', 'exam-tab']) {
    expect(tabs).toContain(`${tab}.tsx`);
    expect(sectionOf(['(tabs)', tab])).not.toBe('other');
  }
});

it('drops the days older than 30 when a new minute comes in', async () => {
  await addSectionMinute('words', new Date(2026, 8, 1, 10));
  await addSectionMinute('grammar', new Date(2026, 10, 3, 10));
  const row = (await getDb().getGameProgressFor('app', 'usage-sections'))[0];
  expect(row.data).toEqual({ '2026-11-03': { grammar: 1 } });
  expect(await loadSectionDays(14, new Date(2026, 10, 3, 10))).toEqual([['2026-11-03', { grammar: 1 }]]);
});
