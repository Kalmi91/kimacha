// Tap-to-translate over ALL Hungarian grammar lessons (learned language hu): the level of every word comes from the Hungarian deck
// (an inflected form takes its lemma's level), the words the rule makes tappable resolve to a meaning in en, es and de, the words
// of a lower level, the names and the word fragments (endings, letter names) stay plain.
import { getGrammarTopic, getGrammarTopicIds } from '@/lib/games/content';
import { LEVELS, normalizeWordToken, type Level } from '@/data/words';
import { exerciseTexts, workedSentences } from '@/lib/grammar/exerciseWords';
import { formGlosses } from '@/lib/grammar/formGlosses';
import { formModel } from '@/lib/grammar/formTable';
import { buildLevelGlossMap, classifyToken, lessonLevelFor, tokenFactsOf, type TokenFacts } from '@/lib/grammar/glossLevel';
import { isHuFragment, isHuNameForm } from '@/lib/grammar/huLevel';
import type { LessonV2 } from '@/lib/grammar/lessonTypes';

const NATIVE = ['en', 'es', 'de'] as const;

// the Hungarian texts a lesson page shows (body examples, contrast pairs, grid cells) and its exercises
function textsOf(lesson: LessonV2): string[] {
  const out: string[] = [];
  for (const block of lesson.body) {
    if (block.kind === 'list' || block.kind === 'usage') {
      for (const p of block.kind === 'list' ? block.items : block.points) for (const ex of p.examples) out.push(ex.es);
    } else if (block.kind === 'contrast') {
      for (const pair of block.pairs) {
        out.push(pair.a, pair.b);
        for (const ex of pair.examples) out.push(ex.es);
      }
    } else if (block.kind === 'table' && !formModel(block, 'en', 'hu')) {
      for (const row of block.rows) out.push(...row);
    }
  }
  out.push(...workedSentences(lesson), ...exerciseTexts(lesson, 'hu'));
  return out;
}

const glossaryOf = (lesson: LessonV2): Record<string, Record<string, string>> => {
  const out: Record<string, Record<string, string>> = {};
  for (const g of lesson.glossary ?? []) {
    const gloss: Record<string, string> = {};
    for (const [k, v] of Object.entries(g.gloss)) if (v) gloss[k] = v as string;
    out[normalizeWordToken(g.word)] = gloss;
  }
  return out;
};

describe('tap-to-translate over every hu grammar lesson', () => {
  it('words have a level (coverage >= 95%); tappable words have en/es/de meanings; lower levels, names and fragments are plain', () => {
    const allShared = formGlosses('hu');
    const ids = getGrammarTopicIds('hu');
    let tokens = 0;
    let tappable = 0;
    let names = 0;
    let fragments = 0;
    let lower = 0;
    let leveled = 0;
    const unknown: string[] = [];
    const missing: string[] = [];
    const distinct = new Set<string>();
    const seenUnknown = new Set<string>();
    for (const id of ids) {
      const lesson = getGrammarTopic('hu', id) as LessonV2;
      const level = lessonLevelFor('hu', lesson.level as Level);
      const glossary = glossaryOf(lesson);
      const facts = new Map<string, TokenFacts>();
      const maps = Object.fromEntries(NATIVE.map((l) => [l, new Map<string, unknown>()]));
      const texts = new Set(textsOf(lesson));
      // only the shared glosses of this lesson's words: buildLevelGlossMap walks the whole list again for every text
      const words = new Set([...texts].flatMap((text) => text.split(/\s+/).map(normalizeWordToken)));
      const shared = Object.fromEntries(Object.entries(allShared).filter(([w]) => words.has(w)));
      for (const text of texts) {
        for (const [norm, f] of tokenFactsOf(text, { learnedLang: 'hu', glossary, shared })) {
          const prev = facts.get(norm);
          facts.set(norm, { ...f, name: f.name && (prev ? prev.name : true) });
        }
        for (const l of NATIVE) {
          for (const [k, v] of buildLevelGlossMap(text, { lessonLevel: lesson.level as Level, learnedLang: 'hu', nativeLang: l, glossary, shared })) maps[l].set(k, v);
        }
      }
      for (const [norm, f] of facts) {
        tokens++;
        const bare = norm.replace(/[„“”]/g, '');
        const isName = !!f.name || isHuNameForm(bare);
        const isFragment = isHuFragment(bare);
        if (isName) names++;
        else if (isFragment) fragments++;
        else if (!distinct.has(bare)) {
          distinct.add(bare);
          if (f.level) leveled++;
          else if (!(norm in glossary) && !(norm in shared)) {
            unknown.push(bare);
            seenUnknown.add(bare);
          }
        }
        if (!isName && !isFragment && f.level && LEVELS.indexOf(f.level) < LEVELS.indexOf(level)) lower++;
        const tap = isFragment || isName ? 'plain' : classifyToken(level, f);
        if (tap === 'plain') {
          if (isFragment) for (const l of NATIVE) if (maps[l].has(norm) && !(norm in glossary)) throw new Error(`fragment in map: ${id}:${norm}:${l}`);
          if (!isName && !isFragment) for (const l of NATIVE) if (maps[l].has(norm)) throw new Error(`plain but in map: ${id}:${norm}:${l} ${JSON.stringify(f)}`);
          continue;
        }
        tappable++;
        for (const l of NATIVE) if (!maps[l].has(norm)) missing.push(`${id}:${norm}:${l}`);
      }
    }
    const words = distinct.size;
    const coverage = (100 * (words - seenUnknown.size)) / words;
    console.log(`hu gloss-level: lessons=${ids.length} tokens=${tokens} words=${words} leveled=${leveled} unknown=${seenUnknown.size} coverage=${coverage.toFixed(1)}% tappable=${tappable} lower-level=${lower} names=${names} fragments=${fragments} missing=${missing.length}`);
    if (seenUnknown.size) console.log(`unknown sample: ${[...seenUnknown].slice(0, 150).join(' ')}`);
    if (missing.length) console.log(`missing words: ${[...new Set(missing.map((m) => m.split(':')[1]))].join(' ')}`);
    expect(ids.length).toBeGreaterThanOrEqual(70);
    expect(names).toBeGreaterThan(0);
    expect(lower).toBeGreaterThan(0);
    expect(coverage).toBeGreaterThanOrEqual(95);
    expect(missing).toEqual([]);
  });
});
