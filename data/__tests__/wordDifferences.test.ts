// The explanations "how do these two words differ" (data/wordDifferences): right cards, right words, nothing empty.
import fs from 'node:fs';
import path from 'node:path';
import { PCIC_LEVELS, pcicItemsForLevel, setPcicTarget, type PcicItem, type PcicTarget } from '@/data/pcic';
import { DIRECTIONS, wordDifferences } from '@/data/wordDifferences';
import { DIRECTIONS as WEB_DIRECTIONS } from '@/data/wordDifferences/index.web';
import synonyms from '@/data/wordSynonyms.json';
import { rightButOther } from '@/lib/learn/otherCardWord';
import type { Lang } from '@/lib/languagePair';

const SYNONYMS: Record<string, string[] | undefined> = synonyms;
// every card of these levels has its texts
const DONE = ['A1', 'A2', 'B1', 'B2', 'C1'];

it('lists every file, on the web too', () => {
  const files = fs.readdirSync(path.join(__dirname, '../wordDifferences')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
  expect([...DIRECTIONS].sort()).toEqual(files.sort());
  expect([...WEB_DIRECTIONS].sort()).toEqual(files);
});

describe.each([...DIRECTIONS])('%s', (direction) => {
  const [target, source] = direction.split('-') as [PcicTarget, Lang];
  const texts = wordDifferences(direction)!;
  let cards: Map<string, PcicItem>;
  beforeAll(() => {
    setPcicTarget(target, source);
    cards = new Map(PCIC_LEVELS.flatMap((l) => pcicItemsForLevel(l)).map((i) => [i.id, i]));
  });

  it('explains only words that the card takes as right too', () => {
    const wrong: string[] = [];
    for (const [id, entry] of Object.entries(texts)) {
      const card = cards.get(id);
      for (const word of Object.keys(entry![1])) {
        if (!card || !(SYNONYMS[id]?.includes(word) || rightButOther(word, card, source, target, false)?.word === word)) wrong.push(`${id} ${word}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('has a short text for every word, and no two words with the same one', () => {
    // a card of several words ("job / work") has a text for each: "job: one post / work: work in general"
    const own = (id: string, note: string) => {
      const heads = wordOf(cards.get(id)!).split(' / ');
      const parts = note.split(' / ').map((p) => p.slice((heads.find((h) => p.startsWith(`${h}: `)) ?? '').length).replace(/^: /, ''));
      return heads.length > 1 ? parts : [note];
    };
    const wordOf = (card: PcicItem) => (target === 'es' ? card.es : card[target]) ?? '';
    const bad = Object.entries(texts).filter(([id, entry]) => {
      const mine = own(id, entry![0]);
      const others = Object.values(entry![1]);
      return [...mine, ...others].some((s) => s.trim() === '' || s.length > 34) || mine.some((s) => others.includes(s));
    }).map(([id, entry]) => `${id}: ${JSON.stringify(entry)}`);
    expect(bad).toEqual([]);
  });

  it('explains every listed synonym of the finished levels', () => {
    const missing = DONE.flatMap((l) => pcicItemsForLevel(l as 'A1')).flatMap((i) => (SYNONYMS[i.id] ?? []).filter((w) => !texts[i.id]?.[1][w]).map((w) => `${i.id} ${w}`));
    expect(missing).toEqual([]);
  });
});
