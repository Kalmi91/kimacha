// User feedback (voice, Dec 2026): "some lessons are so difficult, [there] should be one difficult
// lesson or one or two difficult, and after some easier lesson." The Spanish course order in
// data/grammar/syllabus.json now follows that rule. These tests keep it that way:
//   1. the "next lesson" order (topic array) is the same as the course list (units, then topics),
//   2. a lesson comes after the lessons it builds on,
//   3. no lesson uses a tense whose lesson comes later (beyond the known, already existing cases),
//   4. a hard lesson is followed by an easier one, by the difficulty ratings below.

import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { getGrammarSyllabus, getGrammarUnits, SYLLABUS_LEVELS, syllabusForLevel, topicsForUnit, unitsForLevel } from '../syllabus';
import { detectStructures, resetFormIndex, type Structure } from '../tenseGate';

const ROOT = join(__dirname, '..', '..', '..');
const ORDER = getGrammarSyllabus().map((t) => t.id);
const at = (id: string): number => {
  const i = ORDER.indexOf(id);
  if (i < 0) throw new Error(`not in the syllabus: ${id}`);
  return i;
};

describe('Spanish course order: list and "next lesson" agree', () => {
  it('the topic array is the course list read top to bottom (units in order, topics in order)', () => {
    const listed = SYLLABUS_LEVELS.flatMap((level) => unitsForLevel(level).flatMap((u) => topicsForUnit(u.id).map((t) => t.id)));
    expect(listed).toEqual(ORDER);
  });

  it('every unit sits inside its level block, and units of one level are contiguous', () => {
    const units = getGrammarUnits();
    const levels = units.map((u) => u.level);
    expect([...levels].sort((a, b) => SYLLABUS_LEVELS.indexOf(a) - SYLLABUS_LEVELS.indexOf(b))).toEqual(levels);
  });
});

describe('Spanish course order: a lesson comes after what it builds on', () => {
  // [earlier, later]: the later lesson needs the earlier one.
  const PREREQUISITES: [string, string][] = [
    ['articulos-genero', 'adjetivo-concordancia'],
    ['presente-regular', 'presente-irregular'],
    ['presente-irregular', 'tener-expresiones'], // tener
    ['presente-irregular', 'perifrasis-modales'], // tener que
    ['verbos-diptongo', 'perifrasis-modales'], // poder, querer
    ['presente-irregular', 'ir-a-infinitivo'], // voy, vas
    ['ser-estar', 'hay-estar'],
    ['pronombres-od', 'pronombres-oi'],
    ['pronombres-od', 'quien-a-quien'],
    ['pronombres-oi', 'quien-a-quien'],
    ['pronombres-oi', 'gustar'],
    ['indefinido-regular', 'indefinido-irregular'],
    ['indefinido-regular', 'imperfecto'], // its sentences use the preterite
    ['imperfecto', 'haber-impersonal-tiempos'], // había
    ['imperfecto', 'indefinido-imperfecto'],
    ['indefinido-irregular', 'indefinido-imperfecto'],
    ['indefinido-regular', 'perfecto-vs-indefinido'],
    ['perfecto', 'perfecto-vs-indefinido'],
    ['futuro-simple', 'marcadores-temporales'],
    ['perfecto', 'marcadores-temporales'],
    ['imperfecto', 'marcadores-temporales'],
    ['imperfecto', 'estar-gerundio'], // estaba trabajando
    ['indefinido-regular', 'hace-desde-hace'], // llegué hace un año
    ['imperativo-afirmativo', 'imperativo-negativo'],
    ['imperativo-negativo', 'imperativo-pronombres'],
    ['combinacion-pronombres', 'imperativo-pronombres'], // dímelo
    ['gustar', 'verbos-como-gustar'],
    ['indefinido-regular', 'por-para'], // estuve ... por dos semanas
    ['subjuntivo-presente-forma', 'subjuntivo-disparadores'],
    ['subjuntivo-presente-forma', 'ojala-quizas'],
    ['subjuntivo-presente-forma', 'temporales-subjuntivo'],
    ['relativos', 'subjuntivo-relativo'], // the relative clause comes before its subjunctive
    ['subjuntivo-disparadores', 'subjuntivo-relativo'],
    ['condicional-simple', 'condicionales-tipo1'],
    ['verbos-pronominales', 'se-accidental'], // olvidarse -> se me olvidó
    ['por-para', 'por-para-avanzado'],
    ['subjuntivo-imperfecto', 'condicionales-tipo2-3'],
    ['futuro-condicional-perfecto', 'probabilidad-con-tiempos'],
    ['relativos', 'relativos-complejos'],
  ];

  it.each(PREREQUISITES)('%s comes before %s', (earlier, later) => {
    expect(at(earlier)).toBeLessThan(at(later));
  });
});

describe('Spanish course order: no lesson uses a tense taught later', () => {
  // The lesson that unlocks each structure (lib/knownSentence.ts resolvedTensesFromLessons, plus the
  // structures it does not model).
  const TAUGHT_BY: Partial<Record<Structure, string>> = {
    indefinido: 'indefinido-regular',
    imperfecto: 'imperfecto',
    perfecto: 'perfecto',
    futuro: 'futuro-simple',
    imperativo: 'imperativo-afirmativo',
    subjuntivo_presente: 'subjuntivo-presente-forma',
    condicional: 'condicional-simple',
    pluscuamperfecto: 'pluscuamperfecto',
    futuro_perfecto: 'futuro-condicional-perfecto',
    condicional_perfecto: 'futuro-condicional-perfecto',
  };

  // Cases that were already there before the reorder (same list on the old order), with the most
  // sentences allowed. A content fix may lower a count or drop a row; the order must not add one.
  const KNOWN: Record<string, Partial<Record<Structure, number>>> = {
    'sustantivo-numero': { subjuntivo_presente: 1, indefinido: 1 },
    'adjetivo-concordancia': { indefinido: 2, imperativo: 1 },
    'articulos-genero': { imperativo: 1 }, // the accepted article "unas" on its own, read as a form of unir
    'perifrasis-modales': { subjuntivo_presente: 1 },
    demostrativos: { indefinido: 1 }, // "Aquellos años fueron difíciles."
    'indefinido-regular': { imperfecto: 4 }, // "porque hacía frío"
    'indefinido-irregular': { imperfecto: 4, subjuntivo_presente: 2 }, // "no podía venir"; spelling notes
    'haber-impersonal-tiempos': { futuro: 36, condicional: 25, pluscuamperfecto: 3, futuro_perfecto: 2, subjuntivo_presente: 2 },
    'futuro-simple': { subjuntivo_presente: 6 }, // "cuando llegues" (a B1 structure in A2 content)
    'imperativo-afirmativo': { subjuntivo_presente: 1 }, // explanation text
    'imperativo-negativo': { subjuntivo_presente: 1 }, // explanation text
    'subjuntivo-perfecto': { condicional_perfecto: 5 }, // "habría venido" (a C1 structure in B2 content)
    'condicionales-tipo2-3': { condicional_perfecto: 40 }, // the type 3 conditional itself
  };

  // Every Spanish string a learner sees in the practice: the gapped sentence, the full sentence
  // (tr.es), the examples, the accepted answers and the correct option. Translations, explanations
  // and wrong-answer notes are skipped.
  const SKIP_KEYS = new Set(['en', 'hu', 'de', 'why', 'wrong', 'because', 'gloss', 'title', 'speak', 'prompt']);
  const SPANISH_KEYS = new Set(['sentence', 'es', 'answer', 'answers', 'accept', 'examples', 'text']);

  function spanishStrings(node: unknown, out: Set<string>, key = ''): void {
    if (typeof node === 'string') {
      if (SPANISH_KEYS.has(key)) out.add(node);
    } else if (Array.isArray(node)) {
      for (const x of node) spanishStrings(x, out, key);
    } else if (node && typeof node === 'object') {
      const item = node as { options?: unknown; correct?: unknown };
      if (Array.isArray(item.options) && typeof item.correct === 'number' && typeof item.options[item.correct] === 'string') {
        out.add(item.options[item.correct] as string);
      }
      for (const [k, v] of Object.entries(node)) if (!SKIP_KEYS.has(k)) spanishStrings(v, out, k);
    }
  }

  function lessonSentences(topicId: string): Set<string> {
    const file = join(ROOT, 'data', 'games', 'grammar', 'es', `${topicId}.json`);
    const sentences = new Set<string>();
    if (existsSync(file)) spanishStrings((JSON.parse(readFileSync(file, 'utf8')) as { items?: unknown[] }).items ?? [], sentences);
    return sentences;
  }

  /** The structures a lesson uses whose teaching lesson comes after it in `order`, with sentence counts. */
  function lateTenses(topicId: string, order: readonly string[] = ORDER): Partial<Record<Structure, number>> {
    const pos = (id: string) => order.indexOf(id);
    const counts: Partial<Record<Structure, number>> = {};
    for (const s of lessonSentences(topicId)) {
      for (const st of detectStructures(s)) {
        const teacher = TAUGHT_BY[st];
        if (teacher && pos(teacher) > pos(topicId)) counts[st] = (counts[st] ?? 0) + 1;
      }
    }
    return counts;
  }

  beforeAll(() => resetFormIndex());

  it('finds the lesson for every structure it checks', () => {
    for (const teacher of Object.values(TAUGHT_BY)) expect(ORDER).toContain(teacher);
  });

  it('catches a lesson moved before the tense it uses (estar-gerundio before imperfecto)', () => {
    // estar-gerundio has "estaba trabajando": in the real order nothing is late, moved first it is.
    expect(lateTenses('estar-gerundio').imperfecto).toBeUndefined();
    const moved = ['estar-gerundio', ...ORDER.filter((id) => id !== 'estar-gerundio')];
    expect(lateTenses('estar-gerundio', moved).imperfecto).toBeGreaterThan(0);
  });

  it('catches marcadores-temporales moved before futuro-simple and perfecto', () => {
    const moved = ['marcadores-temporales', ...ORDER.filter((id) => id !== 'marcadores-temporales')];
    const late = lateTenses('marcadores-temporales', moved);
    expect(late.futuro).toBeGreaterThan(0);
    expect(late.perfecto).toBeGreaterThan(0);
  });

  it.each(ORDER)('%s', (topicId) => {
    const late = lateTenses(topicId);
    const allowed = KNOWN[topicId] ?? {};
    for (const [st, n] of Object.entries(late) as [Structure, number][]) {
      expect({ topicId, structure: st, sentences: n }).toEqual({ topicId, structure: st, sentences: Math.min(n, allowed[st] ?? 0) });
    }
  });
});

describe('Spanish course order: hard lessons are followed by easier ones', () => {
  // Difficulty 1 (easy) to 5 (hard), from: new forms to memorize, irregular forms, a new
  // "pick one of two" idea English does not have (ser/estar, por/para), and the practice size.
  const DIFFICULTY: Record<string, number> = {
    'clases-de-palabras': 1, 'sustantivo-numero': 2, 'articulos-genero': 1, 'adjetivo-concordancia': 2,
    'presente-regular': 3, 'presente-irregular': 5, 'tener-expresiones': 1, 'verbos-diptongo': 4, 'perifrasis-modales': 2,
    'ser-estar': 4, 'hay-estar': 3,
    'tu-usted': 2, 'pronombres-od': 4, posesivos: 2, 'pronombres-oi': 4, demostrativos: 2, 'quien-a-quien': 4,
    interrogativos: 2, negacion: 2, 'conectores-basicos': 1, gustar: 4,
    'ir-a-infinitivo': 2, 'muy-mucho': 1, 'numeros-hora-fecha': 3, 'preposiciones-basicas': 2, 'lugar-direcciones': 2,
    'indefinido-regular': 3, 'indefinido-irregular': 5,
    'saber-conocer': 2, 'pedir-preguntar': 2, 'llevar-traer-ir-venir': 3,
    imperfecto: 3, 'haber-impersonal-tiempos': 2, 'indefinido-imperfecto': 5,
    'estar-gerundio': 2, 'hace-desde-hace': 3,
    perfecto: 3, 'perfecto-vs-indefinido': 4,
    'futuro-simple': 3, 'imperativo-afirmativo': 4, 'imperativo-negativo': 4, 'marcadores-temporales': 3,
    'pronombres-preposicion': 1, 'verbos-como-gustar': 2, 'verbos-reflexivos': 3, 'combinacion-pronombres': 4, 'imperativo-pronombres': 5,
    diminutivos: 1, 'comparativos-superlativos': 3, indefinidos: 2, 'por-para': 4, cuantificadores: 2, 'numerales-ordinales': 2,
    'subjuntivo-presente-forma': 4, 'ojala-quizas': 2, 'subjuntivo-disparadores': 5, 'temporales-subjuntivo': 3,
    'condicional-simple': 3, 'condicionales-tipo1': 2, pluscuamperfecto: 3,
    relativos: 2, 'subjuntivo-relativo': 4, perifrasis: 2, 'se-impersonal-pasiva': 3, 'verbos-preposicion': 2,
    'verbos-pronominales': 3, 'se-accidental': 4, 'estar-participio': 2, 'por-para-avanzado': 4,
    'subjuntivo-imperfecto': 4, 'subjuntivo-perfecto': 3, 'condicionales-tipo2-3': 5,
    'pasiva-ser-participio': 2, 'finales-causales': 3, 'estilo-indirecto': 5, 'oraciones-consecutivas': 2, concesivas: 3,
    'lo-neutro': 3, 'gerundio-participio-construcciones': 3, 'verbos-de-cambio': 4,
    'futuro-condicional-perfecto': 4, 'leismo-laismo': 2, 'probabilidad-con-tiempos': 4, 'marcadores-discursivos': 2, 'relativos-complejos': 3,
    'comparativas-complejas': 3, 'tiempos-narrativos': 4, 'perifrasis-avanzadas': 3, 'enfasis-orden': 3, 'posicion-adjetivo': 3,
    'infinitivo-construcciones': 3, 'prefijos-sufijos': 2, 'concordancia-tiempos': 4, 'condicionales-complejas': 4, 'subjuntivo-independiente': 3,
  };

  /** The places where the rule breaks: a 5 followed by a 4+, or three 4+ in a row. */
  function ruleBreaks(ids: readonly string[]): string[] {
    const out: string[] = [];
    for (let i = 0; i + 1 < ids.length; i++) {
      if (DIFFICULTY[ids[i]] === 5 && DIFFICULTY[ids[i + 1]] >= 4) out.push(`${ids[i]} -> ${ids[i + 1]}`);
      if (i + 2 < ids.length && ids.slice(i, i + 3).every((id) => DIFFICULTY[id] >= 4)) out.push(ids.slice(i, i + 3).join(', '));
    }
    return out;
  }

  it('rates every lesson of the syllabus, and nothing else', () => {
    expect(Object.keys(DIFFICULTY).sort()).toEqual([...ORDER].sort());
    for (const d of Object.values(DIFFICULTY)) expect([1, 2, 3, 4, 5]).toContain(d);
  });

  it.each(SYLLABUS_LEVELS)('%s: a 5 is never followed by a 4 or 5, and never three 4+ in a row', (level) => {
    expect(ruleBreaks(syllabusForLevel(level).map((t) => t.id))).toEqual([]);
  });

  it('the rule bites: a hard lesson after the irregular preterite and the old A1 pronouns unit break it', () => {
    expect(ruleBreaks(['indefinido-regular', 'indefinido-irregular', 'perfecto-vs-indefinido'])).toEqual(['indefinido-irregular -> perfecto-vs-indefinido']);
    expect(ruleBreaks(['tu-usted', 'posesivos', 'demostrativos', 'pronombres-od', 'pronombres-oi', 'quien-a-quien'])).toEqual([
      'pronombres-od, pronombres-oi, quien-a-quien',
    ]);
  });
});

describe('Spanish course order: the agreed sequence', () => {
  // The whole agreed order, unit by unit, so a failure names the unit that moved.
  const AGREED: Record<string, string[]> = {
    'a1-nombre': ['clases-de-palabras', 'sustantivo-numero', 'articulos-genero', 'adjetivo-concordancia'],
    'a1-presente': ['presente-regular', 'presente-irregular', 'tener-expresiones', 'verbos-diptongo', 'perifrasis-modales'],
    'a1-ser-estar': ['ser-estar', 'hay-estar'],
    'a1-pronombres': ['tu-usted', 'pronombres-od', 'posesivos', 'pronombres-oi', 'demostrativos', 'quien-a-quien'],
    'a1-frase': ['interrogativos', 'negacion', 'conectores-basicos', 'gustar'],
    'a1-cantidad': ['ir-a-infinitivo', 'muy-mucho', 'numeros-hora-fecha', 'preposiciones-basicas', 'lugar-direcciones'],
    'a2-pasado': ['indefinido-regular', 'indefinido-irregular', 'imperfecto', 'haber-impersonal-tiempos', 'indefinido-imperfecto', 'perfecto', 'perfecto-vs-indefinido'],
    'a2-verbos': ['saber-conocer', 'pedir-preguntar', 'llevar-traer-ir-venir'],
    'a2-presente': ['estar-gerundio', 'hace-desde-hace'],
    'a2-futuro': ['futuro-simple', 'imperativo-afirmativo', 'imperativo-negativo', 'marcadores-temporales'],
    'a2-pronombres': ['pronombres-preposicion', 'verbos-como-gustar', 'verbos-reflexivos', 'combinacion-pronombres', 'imperativo-pronombres'],
    'a2-comparar': ['diminutivos', 'comparativos-superlativos', 'indefinidos', 'por-para', 'cuantificadores', 'numerales-ordinales'],
    'b1-subjuntivo': ['subjuntivo-presente-forma', 'ojala-quizas', 'subjuntivo-disparadores', 'temporales-subjuntivo'],
    'b1-condicional': ['condicional-simple', 'condicionales-tipo1', 'pluscuamperfecto'],
    'b1-estructuras': ['relativos', 'subjuntivo-relativo', 'perifrasis', 'se-impersonal-pasiva', 'verbos-preposicion', 'verbos-pronominales', 'se-accidental', 'estar-participio', 'por-para-avanzado'],
    'b2-subjuntivo': ['subjuntivo-imperfecto', 'subjuntivo-perfecto', 'condicionales-tipo2-3'],
    'b2-oraciones': ['pasiva-ser-participio', 'finales-causales', 'estilo-indirecto', 'oraciones-consecutivas', 'concesivas', 'lo-neutro', 'gerundio-participio-construcciones', 'verbos-de-cambio', 'comparativas-complejas', 'tiempos-narrativos', 'perifrasis-avanzadas', 'enfasis-orden', 'posicion-adjetivo'],
    'c1-matices': ['futuro-condicional-perfecto', 'leismo-laismo', 'probabilidad-con-tiempos', 'marcadores-discursivos', 'relativos-complejos', 'infinitivo-construcciones', 'prefijos-sufijos'],
    'c1-subjuntivo': ['concordancia-tiempos', 'condicionales-complejas', 'subjuntivo-independiente'],
  };

  it('has the agreed units, in order', () => {
    expect(getGrammarUnits().map((u) => u.id)).toEqual(Object.keys(AGREED));
  });

  it.each(Object.keys(AGREED))('%s has the agreed lessons, in order', (unit) => {
    expect(topicsForUnit(unit).map((t) => t.id)).toEqual(AGREED[unit]);
  });

  it('A2 follows the agreed unit order', () => {
    expect(unitsForLevel('A2').map((u) => u.id)).toEqual([
      'a2-pasado', 'a2-verbos', 'a2-presente', 'a2-futuro', 'a2-pronombres', 'a2-comparar',
    ]);
  });

  it('A1 pronouns alternate hard and easy', () => {
    expect(topicsForUnit('a1-pronombres').map((t) => t.id)).toEqual([
      'tu-usted', 'pronombres-od', 'posesivos', 'pronombres-oi', 'demostrativos', 'quien-a-quien',
    ]);
  });

  it('A2 pronouns start easy and end with the two hard ones', () => {
    expect(topicsForUnit('a2-pronombres').map((t) => t.id)).toEqual([
      'pronombres-preposicion', 'verbos-como-gustar', 'verbos-reflexivos', 'combinacion-pronombres', 'imperativo-pronombres',
    ]);
  });

  it('B1: the relative-clause subjunctive sits in the relatives unit, right after relativos', () => {
    expect(at('subjuntivo-relativo')).toBe(at('relativos') + 1);
    expect(getGrammarSyllabus().find((t) => t.id === 'subjuntivo-relativo')?.unit).toBe('b1-estructuras');
  });
});
