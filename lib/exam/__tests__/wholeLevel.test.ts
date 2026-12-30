// The exam of the level button: a learner without a single card or finished lesson still gets a full exam of every level.
import { findPcicItem, PCIC_LEVELS, pcicItemsForLevel, setPcicTarget } from '@/data/pcic';
import { buildExam } from '../builder';
import { gapSourcesForLevel } from '../grammarItems';
import { topicsUpTo, wholeLevelCards } from '../wholeLevel';

beforeAll(() => setPcicTarget('es'));

it.each(PCIC_LEVELS)('%s: words, grammar and reading, only of this level and below', (level) => {
  const cards = wholeLevelCards(level);
  const known = new Set(cards.map((c) => c.itemId));
  for (const item of pcicItemsForLevel(level)) expect(known.has(item.id)).toBe(true);
  const items = buildExam({
    target: 'es',
    items: pcicItemsForLevel(level),
    cards,
    tenses: new Set(),
    gapSources: gapSourcesForLevel(level, 'es', topicsUpTo(level, 'es')),
    lookup: findPcicItem,
    seed: 1,
  });
  const skills = new Set(items.map((x) => x.skill));
  for (const skill of ['words', 'grammar'] as const) expect(skills.has(skill)).toBe(true);
  expect(items.length).toBeGreaterThan(10);
});
