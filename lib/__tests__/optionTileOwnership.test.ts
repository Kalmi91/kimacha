// T2: every answer-option tile is drawn by components/OptionTile.tsx. The files that had their own option tile import
// it, and no other file under app/ or components/ draws a Pressable / BrutalBox whose testID is an option / choice tile.

import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

const ROOT = join(__dirname, '..', '..');

const OWNER = 'components/OptionTile.tsx';

const USERS = [
  'components/exam/ExamChoiceCard.tsx',
  'components/exam/PlacementQuestionCard.tsx',
  'components/exam/MockTaskCard.tsx',
  'components/exam/mock/MockChoice.tsx',
  'components/exam/mock/EssayTask.tsx',
  'components/exam/mock/SpeakingTask.tsx',
  'components/grammar/GrammarDrill.tsx',
  'components/grammar/drill/WhyTransformItems.tsx',
  'components/grammar/NewKinds.tsx',
  'app/grammar/big-test.tsx',
  'components/practice/OppositesGame.tsx',
  'app/(tabs)/practice.tsx',
];

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name === '__tests__' || name === 'node_modules') continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (name.endsWith('.tsx')) out.push(full);
  }
  return out;
}

const rel = (f: string) => relative(ROOT, f).split('\\').join('/');

// `<Pressable ... testID=...>` / `<BrutalBox ... testID=...>` where the testID is an option / choice tile
const TILE_TESTID = /testID=(?:\{`|")(?:[^`"}]*-option|[^`"}]*-choice-|grammar-option|spot-option)/;

function drawnTiles(src: string): string[] {
  const hits: string[] = [];
  for (const m of src.matchAll(/<(Pressable|BrutalBox)\b/g)) {
    const from = (m.index ?? 0) + 1;
    // the attributes of the tag: up to the next `<` (the next element)
    const next = src.indexOf('<', from);
    const tag = src.slice(from, next < 0 ? undefined : next);
    if (TILE_TESTID.test(tag)) hits.push(tag.split('\n')[0]);
  }
  return hits;
}

describe('option tile ownership', () => {
  it.each(USERS)('%s imports @/components/OptionTile', (file) => {
    expect(readFileSync(join(ROOT, file), 'utf8')).toContain("from '@/components/OptionTile'");
  });

  it('no other file draws an option / choice tile itself', () => {
    const files = [...sourceFiles(join(ROOT, 'app')), ...sourceFiles(join(ROOT, 'components'))].filter((f) => rel(f) !== OWNER);
    const offenders = files.filter((f) => drawnTiles(readFileSync(f, 'utf8')).length > 0).map(rel);
    expect(offenders).toEqual([]);
  });
});
