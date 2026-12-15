// The redesigned condicional-simple lesson (2026-12-15): 15 verbs in two `verbChips` tables, tap-usage and tap-contrast blocks.
// The data checks of what the screens rely on.
import { lessonFor } from '../syllabus';
import { lang4Keys } from '../overlay';
import { stripMarks } from '../markedParts';
import type { LessonBlock } from '../lessonTypes';
import hu from '@/data/games/grammar-hu/es/condicional-simple.json';
import de from '@/data/games/grammar-de/es/condicional-simple.json';

const lesson = lessonFor('es', 'condicional-simple')!;
const raw = JSON.parse(JSON.stringify(lesson)) as { body: LessonBlock[]; items: unknown[]; speak: unknown; glossary: unknown };
const tables = raw.body.filter((b): b is Extract<LessonBlock, { kind: 'table' }> => b.kind === 'table');
const usages = raw.body.filter((b): b is Extract<LessonBlock, { kind: 'usage' }> => b.kind === 'usage');
const contrasts = raw.body.filter((b): b is Extract<LessonBlock, { kind: 'contrast' }> => b.kind === 'contrast');

const ENDINGS = ['ía', 'ías', 'ía', 'íamos', 'íais', 'ían'];
const STEMS: Record<string, string> = { tener: 'tendr', poder: 'podr', hacer: 'har', decir: 'dir', querer: 'querr', saber: 'sabr', haber: 'habr', salir: 'saldr', venir: 'vendr', poner: 'pondr' };
const VERBS = ['hablar', 'comer', 'vivir', 'ser', 'ir', ...Object.keys(STEMS)];

describe('condicional-simple lesson data', () => {
  it('has the title and the body in the agreed order', () => {
    expect(lesson.title.en).toBe('The conditional');
    expect(lesson.title.es).toBe('El condicional simple');
    expect(raw.body.map((b) => b.kind)).toEqual(['text', 'list', 'list', 'table', 'table', 'usage', 'usage', 'usage', 'usage', 'contrast']);
    expect(tables.map((t) => t.id)).toEqual(['condicional-regular', 'condicional-irregular']);
    expect(tables.map((t) => t.title.en)).toEqual(['Regular', 'Stem changes']);
    expect(raw.body.filter((b) => b.kind === 'list').every((b) => b.kind === 'list' && b.noExamples && b.items.every((i) => i.examples.length === 0))).toBe(true);
    expect(raw.body.filter((b) => b.kind === 'list').map((b) => (b.kind === 'list' ? b.items.length : 0))).toEqual([3, 5]);
  });

  it('has 15 verbs and 75 cells + vosotros, every form = infinitive or irregular stem + ending', () => {
    const verbs = tables.flatMap((t) => t.header.slice(1).map((h) => h.es));
    expect(verbs).toEqual(VERBS);
    let cells = 0;
    for (const t of tables) {
      expect(t.verbChips).toBe(true);
      expect(t.rows).toHaveLength(6);
      t.header.slice(1).forEach((h, ci) => {
        const verb = h.es;
        const forms = t.forms?.[ci];
        expect(forms?.verb).toBe(verb);
        expect(forms?.en && forms.hu && forms.de).toBeTruthy();
        t.rows.forEach((row, ri) => {
          const want = (STEMS[verb] ?? verb) + ENDINGS[ri];
          expect(row[ci + 1]).toBe(want);
          if (STEMS[verb]) expect(t.marks?.[ri][ci + 1]).toBe(`[${STEMS[verb]}]${ENDINGS[ri]}`);
          expect(t.enPrompt?.[ri][ci]).toMatch(/^(I|you|she|he|we|you all|they) (would|could)( |$)/);
          if (row[0] !== 'vosotros') cells++;
        });
      });
    }
    expect(cells).toBe(75);
  });

  it('every example mark equals its sentence without brackets and brackets a form', () => {
    const examples = [...usages.flatMap((u) => u.points.flatMap((p) => p.examples)), ...contrasts.flatMap((c) => c.pairs.flatMap((p) => p.examples))];
    expect(examples.length).toBe(18 + 6);
    for (const ex of examples) {
      expect(ex.mark).toBeTruthy();
      expect(stripMarks(ex.mark!)).toBe(ex.es);
      expect(ex.tr.es).toBe(ex.es);
      expect(ex.mark).toMatch(/\[[^\]]+\]/);
    }
  });

  it('every usage point has a word, one example and the text "<word> = <meaning>"', () => {
    expect(usages).toHaveLength(4);
    expect(usages.map((u) => u.title?.en)).toEqual(['Asking politely', 'Giving advice', 'Imagining', 'The future, told in the past']);
    for (const u of usages) {
      expect(u.tap).toBe(true);
      for (const p of u.points) {
        expect(p.word).toBeTruthy();
        expect(p.examples).toHaveLength(1);
        expect(p.text.en.startsWith(`${p.word} = `)).toBe(true);
        expect(p.text.es.startsWith(`${p.word} = `)).toBe(true);
      }
    }
  });

  it('the contrast block has three pairs with aText, bText and two examples each', () => {
    expect(contrasts).toHaveLength(1);
    expect(contrasts[0].tap).toBe(true);
    expect(contrasts[0].pairs.map((p) => `${p.a}/${p.b}`)).toEqual(['hacía/haría', 'podía/podría', 'debía/debería']);
    for (const p of contrasts[0].pairs) {
      expect(p.aText?.en && p.bText?.en).toBeTruthy();
      expect(p.examples).toHaveLength(2);
      expect(p.examples[0].es).toContain(p.a);
      expect(p.examples[1].es.toLowerCase()).toContain(p.b);
    }
    expect(contrasts[0].pairs[0].aText?.en).toBe('I used to do');
    expect(contrasts[0].pairs[0].bText?.en).toBe('I would do');
  });

  it('the wrong "si los invitas" is gone, "si los invitaras" is the Imagining signal word', () => {
    const all = JSON.stringify(raw);
    expect(all).not.toContain('invitas');
    const imagining = usages.find((u) => u.title?.en === 'Imagining')!;
    const point = imagining.points.find((p) => p.word === 'si los invitaras')!;
    expect(point.examples[0].es).toBe('Ellos vendrían si los invitaras.');
    expect(point.examples[0].tr.en).toBe('They would come if you invited them.');
  });

  it('there is no em dash anywhere', () => {
    expect(JSON.stringify(raw)).not.toContain('—');
    expect(JSON.stringify(hu)).not.toContain('—');
    expect(JSON.stringify(de)).not.toContain('—');
  });

  it('the Hungarian and German sidecars cover every text of the lesson', () => {
    const keys = lang4Keys(lesson);
    expect(keys.filter((k) => !(k in hu))).toEqual([]);
    expect(keys.filter((k) => !(k in de))).toEqual([]);
  });
});
