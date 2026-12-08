// A written-out subject pronoun in the Spanish typed gaps ("yo como" for "como"). The person comes from data
// (lib/games/conjugate.ts when the item names the infinitive, else the lesson's own verb tables), never from the
// ending of the form, and only where the gap has room for a subject.

import * as fs from 'fs';
import * as path from 'path';
import { formFor, TENSES } from '@/lib/games/conjugate';
import type { BankItem, FixItem, LessonBlock } from '@/lib/grammar/lessonTypes';
import { clozeGapCount, clozeParts, gradeCloze, isBankAnswerRight, isFixAnswerRight, isNounAnswerRight } from '../typedKinds';

type Table = Extract<LessonBlock, { kind: 'table' }>;
const L = (s: string) => ({ en: s, es: s } as never);

function table(id: string, verbs: string[], rows: string[][]): Table {
  return { kind: 'table', id, title: L(id), header: [L('Persona'), ...verbs.map(L)], rows } as Table;
}

const PERS = ['yo', 'tú', 'él/ella/usted', 'nosotros', 'vosotros', 'ellos/ellas/ustedes'];
const rowsOf = (cols: string[][]) => PERS.map((p, i) => [p, ...cols.map((c) => c[i])]);

const PRESENTE = table('presente-regular', ['hablar', 'comer', 'vivir'], rowsOf([
  ['hablo', 'hablas', 'habla', 'hablamos', 'habláis', 'hablan'],
  ['como', 'comes', 'come', 'comemos', 'coméis', 'comen'],
  ['vivo', 'vives', 'vive', 'vivimos', 'vivís', 'viven'],
]));
const IMPERFECTO = table('imperfecto', ['comer'], rowsOf([['comía', 'comías', 'comía', 'comíamos', 'comíais', 'comían']]));
const INDEFINIDO = table('indefinido-regular', ['hablar', 'hacer'], rowsOf([
  ['hablé', 'hablaste', 'habló', 'hablamos', 'hablasteis', 'hablaron'],
  ['hice', 'hiciste', 'hizo', 'hicimos', 'hicisteis', 'hicieron'],
]));
const PERFECTO = table('perfecto', ['comer'], rowsOf([['he comido', 'has comido', 'ha comido', 'hemos comido', 'habéis comido', 'han comido']]));
const BODY: LessonBlock[] = [PRESENTE, IMPERFECTO, INDEFINIDO, PERFECTO];
const ES = { learnedLang: 'es', body: BODY };

const cloze = (text: string, answers: string[], accept?: string[][]) => ({ text, answers, accept });
const ES0 = { learnedLang: 'es' };
const g0 = (text: string, answer: string, typed: string, strict = false, subject: { learnedLang: string; body?: LessonBlock[] } | null = ES) =>
  gradeCloze(cloze(text, [answer]), [typed], strict, subject ?? undefined)[0];

describe('written-out subject: what is right', () => {
  it('"yo como" for "como" at the start of a sentence', () => {
    expect(g0('___ pan por la mañana.', 'como', 'yo como')).toBe(true);
    expect(g0('___ pan por la mañana.', 'como', 'Yo como.')).toBe(true);
    expect(g0('___ pan por la mañana.', 'como', 'como')).toBe(true);
  });

  it('a form of two persons accepts both pronoun sets', () => {
    for (const p of ['yo', 'él', 'ella', 'usted']) expect(g0('___ comía mucho.', 'comía', `${p} comía`)).toBe(true);
    for (const p of ['tú', 'nosotros', 'nosotras', 'vosotros', 'ellos', 'ellas', 'ustedes']) expect(g0('___ comía mucho.', 'comía', `${p} comía`)).toBe(false);
  });

  it('ella and usted for a 3sg form, the plural ones for the plural form', () => {
    expect(g0('___ pan.', 'come', 'ella come')).toBe(true);
    expect(g0('___ pan.', 'come', 'usted come')).toBe(true);
    expect(g0('___ pan.', 'comen', 'ustedes comen')).toBe(true);
    expect(g0('___ pan.', 'comen', 'ellas comen')).toBe(true);
    expect(g0('___ pan.', 'comen', 'ella comen')).toBe(false);
    expect(g0('___ pan.', 'comemos', 'nosotras comemos')).toBe(true);
    expect(g0('___ pan.', 'coméis', 'vosotras coméis')).toBe(true);
  });

  it('a compound form with its own person: "yo he comido"', () => {
    expect(g0('___ pan.', 'he comido', 'yo he comido')).toBe(true);
  });

  it('the accent switch decides on the pronoun too', () => {
    expect(g0('___ pan.', 'come', 'el come', false)).toBe(true);
    expect(g0('___ pan.', 'come', 'el come', true)).toBe(false);
    expect(g0('___ pan.', 'come', 'él come', true)).toBe(true);
    expect(g0('___ pan.', 'comes', 'tu comes', false)).toBe(true);
    expect(g0('___ pan.', 'comes', 'tu comes', true)).toBe(false);
  });

  it('works through an accepted form (accept) with its own person', () => {
    const item = cloze('___ pan.', ['come'], [['come bien']]);
    expect(gradeCloze(item, ['él come'], true, ES)).toEqual([true]);
  });

  it('where the gap has room: sentence start, after a comma, after a listed conjunction or time adverb', () => {
    expect(g0('Hola, ___ pan.', 'como', 'yo como')).toBe(true);
    expect(g0('Hoy no hay clase. ___ pan.', 'como', 'yo como')).toBe(true);
    expect(g0('¿___ pan?', 'comes', 'tú comes')).toBe(true);
    for (const w of ['y', 'pero', 'porque', 'cuando', 'si', 'que', 'hoy', 'ayer', 'mañana', 'ahora', 'siempre']) {
      expect(g0(`Es verdad ${w} ___ pan.`, 'como', 'yo como')).toBe(true);
    }
    expect(g0('Es verdad Y ___ pan.', 'como', 'yo como')).toBe(true);
  });

  it('the infinitive named in the "(infinitive)" hint: the person comes from conjugate.ts, no table needed', () => {
    expect(g0('___ (comer) pan.', 'como', 'yo como', false, ES0)).toBe(true);
    expect(g0('___ (comer) pan.', 'como', 'tú como', false, ES0)).toBe(false);
    expect(g0('___ (comer, yo) pan.', 'como', 'yo como', false, ES0)).toBe(true);
    for (const p of ['yo', 'él', 'ella', 'usted']) expect(g0('___ (comer) mucho.', 'comía', `${p} comía`, false, ES0)).toBe(true);
    expect(g0('___ (comer) mucho.', 'comía', 'tú comía', false, ES0)).toBe(false);
  });

  it('a bank item names the infinitive by its `word` field', () => {
    const item: BankItem = { kind: 'bank', id: 'b1', bank: ['comer', 'vivir'], es: '___ pan.', word: 'comer', answer: 'como', tr: L('x'), why: L('x') } as never;
    expect(isBankAnswerRight('yo como', item, false, ES)).toBe(true);
    expect(isBankAnswerRight('tú como', item, false, ES)).toBe(false);
    expect(isBankAnswerRight('como', item, false, ES)).toBe(true);
  });

  it('a fix item: only when the wrong word is where a subject fits', () => {
    const start: FixItem = { kind: 'fix', id: 'f1', es: 'Comen pan.', wrongIndex: 0, answer: 'como', explain: L('x'), tr: L('x') } as never;
    expect(isFixAnswerRight('yo como', start, false, ES)).toBe(true);
    expect(isFixAnswerRight('él como', start, false, ES)).toBe(false);
    const later: FixItem = { kind: 'fix', id: 'f2', es: 'Mis padres vive aquí.', wrongIndex: 2, answer: 'viven', explain: L('x'), tr: L('x') } as never;
    expect(isFixAnswerRight('ellos viven', later, false, ES)).toBe(false);
    expect(isFixAnswerRight('viven', later, false, ES)).toBe(true);
  });
});

describe('written-out subject: what stays wrong', () => {
  it('the wrong person for the form', () => {
    expect(g0('___ pan.', 'como', 'tú como')).toBe(false);
    expect(g0('___ pan.', 'como', 'él como')).toBe(false);
    expect(g0('___ pan.', 'come', 'yo come')).toBe(false);
  });

  it('the ending-only cases of the removed attempt: "él hablaste", "él hice", "él he comido"', () => {
    expect(g0('___ ayer.', 'hablaste', 'él hablaste')).toBe(false);
    expect(g0('___ ayer.', 'hablaste', 'tú hablaste')).toBe(true);
    expect(g0('___ ayer.', 'hice', 'él hice')).toBe(false);
    expect(g0('___ ayer.', 'hice', 'yo hice')).toBe(true);
    expect(g0('___ ayer.', 'he comido', 'él he comido')).toBe(false);
  });

  it('no verb: "yo libro" in a noun task and in a bank task', () => {
    const noun = { base: 'el libro', answer: 'los libros', accept: undefined };
    expect(isNounAnswerRight('yo los libros', noun, false)).toBe(false);
    const bank: BankItem = { kind: 'bank', id: 'b2', bank: ['libro'], es: '___ es nuevo.', word: 'libro', answer: 'libro', tr: L('x'), why: L('x') } as never;
    expect(isBankAnswerRight('yo libro', bank, false, ES)).toBe(false);
    expect(isBankAnswerRight('libro', bank, false, ES)).toBe(true);
  });

  it('a subject pronoun, "no" or an object pronoun before the gap keeps today\'s behaviour', () => {
    expect(g0('Yo también ___ pan.', 'como', 'yo como')).toBe(false);
    expect(g0('Ella ___ pan.', 'come', 'ella come')).toBe(false);
    expect(g0('No ___ pan.', 'como', 'yo como')).toBe(false);
    expect(g0('Me ___ el libro.', 'dio', 'él dio')).toBe(false);
    expect(g0('Ana lo ___ aquí.', 'come', 'ella come')).toBe(false);
    expect(g0('Mis padres ___ pan.', 'comen', 'ellos comen')).toBe(false);
    expect(g0('Es verdad ___ pan.', 'como', 'yo como')).toBe(false);
    expect(g0('Dos ___ pan.', 'como', 'yo como')).toBe(false);
    // and the plain answer is still right in every one of them
    expect(g0('No ___ pan.', 'como', 'como')).toBe(true);
  });

  it('an earlier gap is not a place for a subject', () => {
    const item = cloze('___ ___ pan.', ['yo', 'como']);
    expect(gradeCloze(item, ['yo', 'yo como'], false, ES)).toEqual([true, false]);
  });

  it('a form whose person the data does not know', () => {
    expect(g0('___ pan.', 'zzzo', 'yo zzzo')).toBe(false);
    expect(g0('___ (cerrar) la puerta.', 'cierro', 'yo cierro', false, ES0)).toBe(false);
  });

  it('with accents counting "el come" is wrong', () => {
    expect(g0('___ pan.', 'come', 'el come', true)).toBe(false);
  });

  it('no Spanish lesson, or no data: the pronoun answer is wrong', () => {
    expect(gradeCloze(cloze('___ pan.', ['como']), ['yo como'], false, { learnedLang: 'de', body: BODY })).toEqual([false]);
    expect(gradeCloze(cloze('___ pan.', ['como']), ['yo como'], false, { learnedLang: 'hu', body: BODY })).toEqual([false]);
    expect(gradeCloze(cloze('___ pan.', ['como']), ['yo como'], false, { learnedLang: 'en', body: BODY })).toEqual([false]);
    expect(gradeCloze(cloze('___ pan.', ['como']), ['yo como'], false)).toEqual([false]);
    expect(gradeCloze(cloze('___ pan.', ['como']), ['yo como'], false, { learnedLang: 'es' })).toEqual([false]);
  });

  it('a wrong verb stays wrong with a pronoun', () => {
    expect(g0('___ pan.', 'como', 'yo vivo')).toBe(false);
    expect(g0('___ pan.', 'como', 'yo')).toBe(false);
    expect(g0('___ pan.', 'como', 'yo como pan')).toBe(false);
  });
});

// ---------------------------------------------------------------- the data test, every Spanish lesson
const DIR = path.join(__dirname, '..', '..', '..', 'data', 'games', 'grammar', 'es');
const ALL_PRONOUNS = ['yo', 'tú', 'él', 'ella', 'usted', 'nosotros', 'nosotras', 'vosotros', 'vosotras', 'ellos', 'ellas', 'ustedes'];
const PERSON_OF: Record<string, string> = { yo: 'yo', tú: 'tu', él: 'el', ella: 'el', usted: 'el', nosotros: 'nosotros', nosotras: 'nosotros', vosotros: 'vosotros', vosotras: 'vosotros', ellos: 'ellos', ellas: 'ellos', ustedes: 'ellos' };
const LABEL_PERSON: Record<string, string> = { yo: 'yo', tú: 'tu', él: 'el', ella: 'el', usted: 'el', nosotros: 'nosotros', nosotras: 'nosotros', vosotros: 'vosotros', vosotras: 'vosotros', ellos: 'ellos', ellas: 'ellos', ustedes: 'ellos' };
const CONJ_PERSON: Record<string, string> = { yo: 'yo', tu: 'tu', el: 'el', nosotros: 'nosotros', ellos: 'ellos' };

/** Independent ground truth: the persons of a form straight from the raw lesson tables (verb columns only). */
function rawTablePersons(body: LessonBlock[], form: string): Set<string> {
  const out = new Set<string>();
  for (const b of body) {
    if (b.kind !== 'table') continue;
    const rows = b.rows.filter((r) => r[0].split('/').every((t) => t.trim().toLowerCase() in LABEL_PERSON));
    if (rows.length < 3) continue;
    for (const r of rows) {
      r.slice(1).forEach((cell, j) => {
        const head = b.header[j + 1]?.es ?? '';
        if (!/^[a-záéíóúüñ]*(ar|er|ir|ír|ér)(se)?(\s|$)/i.test(head) || /^gustar/i.test(head)) return;
        if (cell.split('/').map((c) => c.trim()).includes(form)) r[0].split('/').forEach((t) => out.add(LABEL_PERSON[t.trim().toLowerCase()]));
      });
    }
  }
  return out;
}

function rawConjPersons(inf: string, form: string): Set<string> {
  const out = new Set<string>();
  for (const tense of TENSES) for (const p of Object.keys(CONJ_PERSON)) if (formFor(inf, tense, p as never) === form) out.add(CONJ_PERSON[p]);
  return out;
}

describe('written-out subject: every Spanish lesson (zero false accepts)', () => {
  it('accepts a pronoun only of the form\'s persons, and prints the coverage', () => {
    let allGaps = 0;
    let applies = 0;
    let falseAccepts = 0;
    let missed = 0;
    const lessons = fs.readdirSync(DIR).filter((f) => f.endsWith('.json'));
    for (const file of lessons) {
      const lesson = JSON.parse(fs.readFileSync(path.join(DIR, file), 'utf8'));
      const body: LessonBlock[] = lesson.body;
      const subject = { learnedLang: 'es', body, topic: lesson.topic as string };
      const topicBanned = /^(imperativo|haber-impersonal)/.test(lesson.topic);
      const check = (gradeWith: (typed: string, on: boolean) => boolean, form: string, hasRoom: boolean, inf: string | null, hintText: string | null = null, after = '') => {
        allGaps++;
        const rawTruth = inf ? rawConjPersons(inf, form) : rawTablePersons(body, form);
        // the independent reading of the no-pronoun rules: commands, impersonal and weather verbs, hint persons
        const banned = topicBanned || /[¡!]/.test(hintText ?? '') || (inf !== null && (['haber', 'llover', 'nevar', 'granizar', 'tronar', 'amanecer', 'anochecer'].includes(inf) || (inf === 'hacer' && weatherAfter(after))));
        const named = (hintText ?? '').split(/[\s,]+/).map((x) => LABEL_PERSON[x.replace(/[^a-záéíóúñ]/gi, '').toLowerCase()]).filter(Boolean);
        const truth = new Set([...rawTruth].filter((p) => named.length === 0 || named.includes(p)));
        // what the subject rule adds: a pronoun answer that was not right before (an `accept` may already hold one)
        const added = (typed: string) => gradeWith(typed, true) && !gradeWith(typed, false);
        const accepted = ALL_PRONOUNS.filter((p) => added(`${p} ${form}`));
        if (accepted.length > 0) applies++;
        for (const p of accepted) {
          if (banned || !hasRoom || !truth.has(PERSON_OF[p])) falseAccepts++;
        }
        for (const p of ALL_PRONOUNS) {
          if (!banned && hasRoom && truth.has(PERSON_OF[p]) && !gradeWith(`${p} ${form}`, true)) missed++;
        }
      };
      for (const it of lesson.items) {
        if (it.kind === 'opencloze') {
          const parts = clozeParts(it.text);
          for (let i = 0; i < clozeGapCount(it.text); i++) {
            const form: string = it.answers[i];
            const before = parts.slice(0, i + 1).join('___');
            const hint = /^\s*\(\s*([a-záéíóúüñ]+)\s*[,)]/i.exec(parts[i + 1] ?? '')?.[1]?.toLowerCase() ?? null;
            const inf = hint && /^[a-záéíóúüñ]*(ar|er|ir|ír|ér)(se)?$/.test(hint) ? hint : null;
            const room = roomBefore(before);
            const typedAll = (typed: string, on: boolean) => {
              const t = it.answers.map((a: string, k: number) => (k === i ? typed : a));
              return gradeCloze(it, t, false, on ? subject : undefined)[i];
            };
            const hintText = /^\s*\(([^)]*)\)/.exec(parts[i + 1] ?? '')?.[1] ?? null;
            check(typedAll, form, room, inf, hintText, parts[i + 1] ?? '');
          }
        } else if (it.kind === 'bank') {
          const before = it.es.split('___')[0];
          check((typed, on) => isBankAnswerRight(typed, it, false, on ? subject : undefined), it.answer, roomBefore(before), it.word ?? null, null, it.es.split('___')[1] ?? '');
        } else if (it.kind === 'fix') {
          const before = it.es.split(' ').slice(0, it.wrongIndex).join(' ');
          check((typed, on) => isFixAnswerRight(typed, it, false, on ? subject : undefined), it.answer, roomBefore(before), null);
        }
      }
    }
    // eslint-disable-next-line no-console
    console.log(`written subject coverage: ${applies} gaps where the rule applies / ${allGaps} typed gaps, false accepts ${falseAccepts}`);
    expect(falseAccepts).toBe(0);
    expect(applies).toBeGreaterThan(0);
    expect(missed).toBe(0);
  });
});

function weatherAfter(after: string): boolean {
  const words = after.replace(/^\s*\([^)]*\)/, '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-zñ]+/).filter(Boolean);
  const next = words.find((w) => !['el', 'la', 'un', 'una', 'mucho', 'mucha', 'muy', 'buen', 'mal'].includes(w));
  return !!next && ['sol', 'calor', 'frio', 'viento', 'fresco', 'tiempo'].includes(next);
}

/** The test's own, independent reading of "room for a subject" (the rule of the brief, in its own words). */
function roomBefore(before: string): boolean {
  const t = before.replace(/[\s¿¡"'«“‘(]+$/, '');
  if (t === '') return true;
  if (/[.!?…]$/.test(t)) return true;
  if (/,$/.test(t)) return true;
  const last = t.split(/\s+/).pop()!.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  return ['y', 'pero', 'porque', 'cuando', 'si', 'que', 'hoy', 'ayer', 'manana', 'ahora', 'siempre'].includes(last);
}

describe('written-out subject: the coordinator review (imperative, impersonal, weather, hint persons)', () => {
  const sub = (topic: string) => ({ learnedLang: 'es', body: BODY, topic });
  const gt = (text: string, answers: string[], i: number, typed: string, topic = 'presente-regular') => gradeCloze(cloze(text, answers), answers.map((a, k) => (k === i ? typed : a)), false, sub(topic))[i];

  it('R1: no pronoun in an imperative lesson, the plain answer stays right', () => {
    expect(gt('Señor, ___ (comer) despacio y ___ (tener) cuidado.', ['coma', 'tenga'], 0, 'yo coma', 'imperativo-afirmativo')).toBe(false);
    expect(gt('Señor, ___ (comer) despacio y ___ (tener) cuidado.', ['coma', 'tenga'], 0, 'usted coma', 'imperativo-afirmativo')).toBe(false);
    expect(gt('Niños, ___ (hacer) silencio.', ['hagan'], 0, 'ellos hagan', 'imperativo-afirmativo')).toBe(false);
    expect(gt('Doctora, ___ (poner) los papeles aquí.', ['ponga'], 0, 'yo ponga', 'imperativo-afirmativo')).toBe(false);
    expect(gt('Doctora, ___ (poner) los papeles aquí.', ['ponga'], 0, 'ponga', 'imperativo-afirmativo')).toBe(true);
    const fix = { es: 'Señor, come despacio, por favor.', wrongIndex: 1, answer: 'coma' };
    expect(isFixAnswerRight('él coma', fix, false, sub('imperativo-afirmativo'))).toBe(false);
    expect(isFixAnswerRight('coma', fix, false, sub('imperativo-afirmativo'))).toBe(true);
  });

  it('R2: no pronoun when the hint holds "¡" or "!"', () => {
    const text = 'Si ___ (tener, tú) sed, ___ (beber, ¡tú!) agua.';
    expect(gt(text, ['tienes', 'bebe'], 1, 'él bebe')).toBe(false);
    expect(gt(text, ['tienes', 'bebe'], 1, 'ella bebe')).toBe(false);
    expect(gt(text, ['tienes', 'bebe'], 1, 'tú bebe')).toBe(false);
    expect(gt(text, ['tienes', 'bebe'], 1, 'bebe')).toBe(true);
  });

  it('R3: a person named in the hint limits the pronouns to that person', () => {
    const text = 'Hoy, ___ (vivir, yo) aquí.';
    expect(gt(text, ['vivo'], 0, 'yo vivo')).toBe(true);
    expect(gt('Si ___ (tener, tú) sed, bebes agua.', ['tienes'], 0, 'tú tienes')).toBe(true);
    expect(gt('Hoy, ___ (hablar, él) mucho.', ['habla'], 0, 'ella habla')).toBe(true);
    expect(gt('Hoy, ___ (hablar, él) mucho.', ['habla'], 0, 'yo habla')).toBe(false);
    expect(gt('Hoy, ___ (comer, nosotros) mucho.', ['comía'], 0, 'yo comía')).toBe(false);
    expect(gt('Hoy, ___ (comer, yo) mucho.', ['comía'], 0, 'él comía')).toBe(false);
    expect(gt('Hoy, ___ (comer, yo) mucho.', ['comía'], 0, 'yo comía')).toBe(true);
  });

  it('R4: no pronoun for haber, haber-impersonal lessons and the weather verbs', () => {
    expect(gt('Mañana ___ (haber) una fiesta.', ['habrá'], 0, 'usted habrá')).toBe(false);
    expect(gt('Hoy ___ (haber) poca gente.', ['hay'], 0, 'ella hay', 'haber-impersonal-tiempos')).toBe(false);
    expect(gt('Hoy ___ (comer) poca gente.', ['como'], 0, 'yo como', 'haber-impersonal-tiempos')).toBe(false);
    const bank = { es: 'Mañana ___ una fiesta en mi casa.', word: 'haber', answer: 'habrá', accept: ['hay'] };
    expect(isBankAnswerRight('usted habrá', bank, false, sub('haber-impersonal-tiempos'))).toBe(false);
    for (const v of ['llover', 'nevar', 'granizar', 'tronar', 'amanecer', 'anochecer']) {
      expect(gt(`Hoy ___ (${v}) mucho.`, ['llueve'], 0, 'ella llueve')).toBe(false);
    }
  });

  it('R5: no pronoun for hacer before a weather word', () => {
    expect(gt('Si ___ (hacer) sol mañana, vamos.', ['hace'], 0, 'ella hace')).toBe(false);
    expect(gt('Cuando ___ (hacer) mucho calor, comemos helado.', ['hace'], 0, 'él hace')).toBe(false);
    expect(gt('Si ___ (hacer) un buen frío, vamos.', ['hace'], 0, 'él hace')).toBe(false);
    expect(gt('Cuando ___ (hacer) el tiempo bueno, salimos.', ['hace'], 0, 'él hace')).toBe(false);
    expect(gt('Cuando ___ (hacer) viento, salimos.', ['hace'], 0, 'él hace')).toBe(false);
    expect(gt('Cuando ___ (hacer) fresco, salimos.', ['hace'], 0, 'él hace')).toBe(false);
    expect(gt('Cuando ___ (hacer) calor, comemos.', ['haga'], 0, 'él haga')).toBe(false);
    expect(gt('Hoy ___ (hacer) la tarea.', ['hago'], 0, 'yo hago')).toBe(true);
    const bank = { es: 'Hoy ___ mucho frío.', word: 'hacer', answer: 'hace' };
    expect(isBankAnswerRight('él hace', bank, false, sub('x'))).toBe(false);
  });
});