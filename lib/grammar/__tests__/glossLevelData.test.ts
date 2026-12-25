// Tap-to-translate over ALL Spanish grammar lessons: every word the rule makes tappable resolves to a meaning in en, hu and
// de; the words of a lower level and the names stay plain.
import { getGrammarTopic, getGrammarTopicIds } from '@/lib/games/content';
import { normalizeWordToken, type Level } from '@/data/words';
import { exerciseTexts, workedSentences } from '@/lib/grammar/exerciseWords';
import { formGlosses } from '@/lib/grammar/formGlosses';
import { formModel } from '@/lib/grammar/formTable';
import { buildLevelGlossMap, classifyToken, lessonLevelFor, tokenFactsOf, type TokenFacts } from '@/lib/grammar/glossLevel';
import { LEVELS } from '@/data/words';
import type { LessonV2 } from '@/lib/grammar/lessonTypes';

const NATIVE = ['en', 'hu', 'de'] as const;

// the Spanish texts a lesson page shows (body examples, contrast pairs, grid cells) and its exercises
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
    } else if (block.kind === 'table' && !formModel(block, 'en', 'es')) {
      for (const row of block.rows) out.push(...row);
    }
  }
  out.push(...workedSentences(lesson), ...exerciseTexts(lesson, 'es'));
  return out;
}

const glossaryOf = (lesson: LessonV2, lang: string): Record<string, Record<string, string>> => {
  const out: Record<string, Record<string, string>> = {};
  for (const g of lesson.glossary ?? []) {
    const gloss: Record<string, string> = {};
    for (const [k, v] of Object.entries(g.gloss)) if (v) gloss[k] = v as string;
    out[normalizeWordToken(g.word)] = gloss;
  }
  return out;
};

describe('tap-to-translate over every es grammar lesson', () => {
  it('tappable words have en/hu/de meanings; lower levels and names are plain', () => {
    const allShared = formGlosses('es');
    const ids = getGrammarTopicIds('es');
    let tokens = 0;
    let tappable = 0;
    let names = 0;
    let lower = 0;
    const missing: string[] = [];
    for (const id of ids) {
      const lesson = getGrammarTopic('es', id) as LessonV2;
      const level = lessonLevelFor('es', lesson.level as Level);
      const glossary = glossaryOf(lesson, 'en');
      const facts = new Map<string, TokenFacts>();
      const maps = Object.fromEntries(NATIVE.map((l) => [l, new Map<string, unknown>()]));
      const texts = new Set(textsOf(lesson));
      // only the shared glosses of this lesson's words: buildLevelGlossMap walks the whole list again for every text
      const words = new Set([...texts].flatMap((text) => text.split(/\s+/).map(normalizeWordToken)));
      const shared = Object.fromEntries(Object.entries(allShared).filter(([w]) => words.has(w)));
      for (const text of texts) {
        for (const [norm, f] of tokenFactsOf(text, { learnedLang: 'es', glossary, shared })) {
          const prev = facts.get(norm);
          // a name only where every text spells it as one ("Ciudad de México" here, "la ciudad" there: the lower-case use is tappable)
          facts.set(norm, { ...f, name: f.name && (prev ? prev.name : true) });
        }
        for (const l of NATIVE) {
          for (const [k, v] of buildLevelGlossMap(text, { lessonLevel: lesson.level as Level, learnedLang: 'es', nativeLang: l, glossary, shared })) maps[l].set(k, v);
        }
      }
      for (const [norm, f] of facts) {
        tokens++;
        const tap = classifyToken(level, f);
        if (f.name) names++;
        if (f.level && LEVELS.indexOf(f.level) < LEVELS.indexOf(level)) lower++;
        if (tap === 'plain') {
          // a plain word is in no language's map
          for (const l of NATIVE) if (maps[l].has(norm)) throw new Error(`plain but in map: ${id}:${norm}:${l} ${JSON.stringify(f)}`);
          continue;
        }
        tappable++;
        for (const l of NATIVE) if (!maps[l].has(norm)) missing.push(`${id}:${norm}:${l}`);
      }
    }
    // eslint-disable-next-line no-console
    console.log(`gloss-level: lessons=${ids.length} tokens=${tokens} tappable=${tappable} lower-level=${lower} names=${names} missing=${missing.length}`);
    // eslint-disable-next-line no-console
    if (missing.length) console.log(`missing sample: ${missing.filter((m) => m.endsWith(":en")).join(' ')}`);
    expect(ids.length).toBeGreaterThanOrEqual(85);
    expect(names).toBeGreaterThan(0);
    expect(lower).toBeGreaterThan(0);
    expect(missing).toEqual([]);
  });
});
