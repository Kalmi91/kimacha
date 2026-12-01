// Gate for the curated alternative word orders (data/sentences/order-hu.json): coverage of the A0/A1 sentences and the
// shape of every alternative. Real data, no mock.
import fs from 'fs';
import path from 'path';
import orderHu from '@/data/sentences/order-hu.json';
import { normOrderKey, sameWordsHu } from '../huWordOrder';

const dir = path.join(__dirname, '..', '..', 'data', 'words', 'hu');
const sentencesOf = (file: string): string[] => {
  const rows = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')) as { sentence_hu?: string }[];
  return rows.map((r) => r.sentence_hu).filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
};

const table = orderHu as Record<string, string[]>;
const keys = Object.keys(table);
const allStored = new Set(fs.readdirSync(dir).filter((f) => f.endsWith('.json')).flatMap(sentencesOf));
const finalPunct = (s: string) => s.trim().match(/[.!?…]+$/)?.[0] ?? '';

describe('order-hu.json', () => {
  it('has a key for every A0 and A1 sentence_hu', () => {
    const missing = ['a0.json', 'a1.json'].flatMap(sentencesOf).filter((sentence) => !(sentence in table));
    expect(missing.slice(0, 10)).toEqual([]);
  });

  it('has only keys that are a sentence_hu of some word file', () => {
    expect(keys.filter((k) => !allStored.has(k)).slice(0, 10)).toEqual([]);
  });

  it('every alternative is well formed', () => {
    const problems: string[] = [];
    for (const key of keys) {
      const alts = table[key];
      if (alts.length > 6) problems.push(`more than 6: ${key}`);
      const seen = new Set<string>();
      for (const alt of alts) {
        if (typeof alt !== 'string' || !alt.trim()) { problems.push(`empty alt: ${key}`); continue; }
        if (!sameWordsHu(alt, key)) problems.push(`other words: ${alt} vs ${key}`);
        if (normOrderKey(alt) === normOrderKey(key)) problems.push(`equals the key: ${alt}`);
        if (seen.has(normOrderKey(alt))) problems.push(`duplicate: ${alt}`);
        seen.add(normOrderKey(alt));
        const first = alt.trim().charAt(0);
        if (first !== first.toUpperCase() || first === first.toLowerCase()) problems.push(`no capital: ${alt}`);
        if (finalPunct(alt) !== finalPunct(key)) problems.push(`final punctuation: ${alt}`);
      }
    }
    expect(problems.slice(0, 10)).toEqual([]);
  });
});
