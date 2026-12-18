import { getOpenWords } from '@/data/openWords';
import { lessonFor } from '../syllabus';
import type { LessonV2 } from '../lessonTypes';

// The es preterite is two lessons: indefinido-regular (only fully regular verbs) and indefinido-irregular
// (strong stems, stem changes, spelling changes). indefinido-cambios-raiz and indefinido-10-verbos are merged away.
const regular = lessonFor('es', 'indefinido-regular') as unknown as LessonV2;
const irregular = lessonFor('es', 'indefinido-irregular') as unknown as LessonV2;

const STRONG = /^(estuv\w+|tuv\w+|sup(e|iste|o|imos|ieron)|pud\w+|hic\w+|hizo|pus(e|iste|o|imos|ieron)|vin(e|iste|o|imos|ieron)|dij\w+|dio|dieron|fui|fuiste|fue|fuimos|fueron)$/;
const SPELL = /^(llegué|busqué|empecé|expliqué|vi|vio|vieron|vimos|viste)$/;
const STEM = /^(pidió|pidieron|durmió|durmieron|sintió|leyó|leyeron|oyó|cayó|siguió|sirvió|creyó)$/;

const words = (l: LessonV2, which: 'items' | 'tables') => {
  const text = which === 'items'
    ? JSON.stringify(l.items.map((i) => { const { why, explain, wrong, tr, ...rest } = i as unknown as Record<string, unknown>; return rest; }))
    : JSON.stringify(l.body.filter((b) => b.kind === 'table').map((b) => (b as { rows: unknown }).rows));
  return text.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
};

describe('the preterite lessons are split by regularity', () => {
  it('the two merged-away lessons are gone', () => {
    expect(lessonFor('es', 'indefinido-cambios-raiz')).toBeUndefined();
    expect(lessonFor('es', 'indefinido-10-verbos')).toBeUndefined();
  });

  it('indefinido-regular has no strong-stem, stem-change or spelling-change form in its items or tables', () => {
    for (const which of ['items', 'tables'] as const) {
      const bad = words(regular, which).filter((w) => STRONG.test(w) || SPELL.test(w) || STEM.test(w));
      expect(bad).toEqual([]);
    }
  });

  // The same check as a RULE, not a list: a preterite spelling ending (-qué, -gué, -cé, -güé), a third person with -y- (leyó, oyeron),
  // and a third person whose stem vowel changed (e -> i, o -> u: the deck has the verb as -e-/-o- but not as the form's own stem).
  const LEMMAS = new Set(getOpenWords().flatMap((w) => w.es.toLowerCase().split(/[\s,/()]+/)));
  const isSpellingChange = (w: string) => /^\p{L}{2,}(qué|gué|güé|cé)$/u.test(w);
  const isYChange = (w: string) => /^\p{L}+(yó|yeron)$/u.test(w);
  const isStemChange = (w: string) => {
    const m = /^(\p{L}+?)(ió|ieron)$/u.exec(w);
    if (!m) return false;
    const stem = m[1];
    if (LEMMAS.has(stem + 'er') || LEMMAS.has(stem + 'ir')) return false; // a regular form of a deck verb (comió, vivió)
    const base = (c: string, to: string) => stem.replace(new RegExp(`${c}(?=[^${c}]*$)`), to);
    return [base('i', 'e'), base('u', 'o')].some((st) => st !== stem && (LEMMAS.has(st + 'ir') || LEMMAS.has(st + 'er')));
  };

  it('the rule finds what the lists find (it is not blind)', () => {
    for (const w of ['llegué', 'busqué', 'empecé', 'expliqué', 'pagué', 'averigüé']) expect(isSpellingChange(w)).toBe(true);
    for (const w of ['leyó', 'oyeron', 'cayó', 'creyó']) expect(isYChange(w)).toBe(true);
    for (const w of ['pidió', 'pidieron', 'durmió', 'sintió', 'siguió', 'sirvió']) expect(isStemChange(w)).toBe(true);
    for (const w of ['comió', 'vivió', 'hablé', 'qué', 'comieron', 'escribió', 'salió']) {
      expect([isSpellingChange(w), isYChange(w), isStemChange(w)]).toEqual([false, false, false]);
    }
  });

  it('indefinido-regular has no preterite spelling change, -y- form or stem change by the rule, in items and tables', () => {
    for (const which of ['items', 'tables'] as const) {
      const bad = words(regular, which).filter((w) => isSpellingChange(w) || isYChange(w) || isStemChange(w));
      expect(bad).toEqual([]);
    }
  });

  it('indefinido-regular has the four verbs of the old 10-verb lesson, and esperar only once', () => {
    const ids = regular.body.filter((b) => b.kind === 'table').map((b) => (b as { id: string }).id);
    for (const v of ['mirar', 'pasar', 'necesitar', 'gustar']) expect(ids).toContain(`ind10-${v}`);
    expect(ids.filter((id) => /esperar/.test(id))).toHaveLength(1);
  });

  it('indefinido-irregular has the 11 strong verbs and the 5 spelling verbs', () => {
    const verbs = new Set(irregular.body.flatMap((b) => (b.kind === 'table' ? ((b as unknown as { forms?: { verb: string }[] }).forms ?? []).map((f) => f.verb) : [])));
    for (const v of ['estar', 'ir', 'ser', 'tener', 'saber', 'poder', 'hacer', 'poner', 'venir', 'decir', 'dar', 'explicar', 'buscar', 'llegar', 'empezar', 'ver']) expect(verbs).toContain(v);
    const w = new Set(words(irregular, 'items'));
    for (const f of ['llegué', 'busqué', 'empecé', 'expliqué', 'vi']) expect(w.has(f)).toBe(true);
  });

  it('indefinido-irregular has 100-130 items and every kind has at least 5 (no why tasks since FB847)', () => {
    expect(irregular.items.length).toBeGreaterThanOrEqual(100);
    expect(irregular.items.length).toBeLessThanOrEqual(130);
    const count: Record<string, number> = {};
    for (const i of irregular.items) { const k = (i as { kind?: string }).kind ?? 'gap'; count[k] = (count[k] ?? 0) + 1; }
    for (const k of ['gap', 'form', 'transform', 'opencloze', 'fix', 'bank', 'order']) expect(count[k]).toBeGreaterThanOrEqual(5);
    expect(count.why).toBeUndefined();
  });

  it('every verb of the irregular lesson has at least one drill (stem-change verbs of the old cambios-raiz table included)', () => {
    const FORMS: Record<string, RegExp> = {
      estar: /^estuv\w+$/, tener: /^tuv\w+$/, saber: /^sup(e|iste|o|imos|ieron)$/, poder: /^pud\w+$/,
      hacer: /^(hic\w+|hizo)$/, poner: /^pus(e|iste|o|imos|ieron)$/, venir: /^vin(e|iste|o|imos|ieron)$/, decir: /^dij\w+$/,
      dar: /^(diste|dio|dimos|dieron)$/, ir: /^(fui|fuiste|fuimos|fueron)$/, ser: /^(fui|fuiste|fue|fuimos|fueron)$/,
      pedir: /^(pedí|pediste|pidió|pidieron)$/, dormir: /^(dormí|dormiste|durmió|durmieron)$/, sentir: /^(sentí|sentiste|sintió|sintieron)$/,
      seguir: /^(seguí|seguiste|siguió|siguieron)$/, servir: /^(serví|serviste|sirvió|sirvieron)$/, vestirse: /^(vestí|vestiste|vistió|vistieron)$/,
      despedirse: /^(despedí|despediste|despidió|despidieron)$/, leer: /^(leí|leíste|leyó|leyeron)$/, creer: /^(creí|creíste|creyó|creyeron)$/,
      oír: /^(oí|oíste|oyó|oyeron)$/, caer: /^(caí|caíste|cayó|cayeron)$/, explicar: /^expliqué$/, buscar: /^busqué$/,
      llegar: /^llegué$/, empezar: /^empecé$/, ver: /^(vi|viste|vio|vimos|vieron)$/,
    };
    const per = irregular.items.map((i) => new Set(words({ ...irregular, items: [i] } as LessonV2, 'items')));
    for (const [verb, re] of Object.entries(FORMS)) {
      expect({ verb, covered: per.some((set) => [...set].some((w) => re.test(w))) }).toEqual({ verb, covered: true });
    }
  });

  it('indefinido-irregular body has the three labelled sections', () => {
    const texts = irregular.body.filter((b) => b.kind === 'text').map((b) => (b as unknown as { text: { en: string } }).text.en);
    expect(texts).toEqual(expect.arrayContaining(['1. Strong stems, ser, ir and dar', '2. Stem changes in the third person', '3. Spelling changes']));
  });
});
