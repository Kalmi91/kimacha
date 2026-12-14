// Golden fixture for tap-to-translate: tokens of real es lessons with HAND-CHECKED expectations (class at the lesson's level,
// the level of the lemma, the en meaning). The expectations come from the word decks (data/words-open, the A1 deck), not from
// glossLevel.ts, so a change of the rule that moves a token shows up here. A row's sentence must be a real text of its lesson.
import { getGrammarTopic } from '@/lib/games/content';
import { normalizeWordToken, type Level } from '@/data/words';
import { resolveGloss } from '@/lib/games/gloss';
import { formGlosses } from '@/lib/grammar/formGlosses';
import { classifyToken, lessonLevelFor, tokenFactsOf } from '@/lib/grammar/glossLevel';
import type { LessonV2 } from '@/lib/grammar/lessonTypes';

type Cls = 'tappable' | 'plain' | 'name';
// [lesson, sentence, token, class, level of the lemma (undefined = not in a deck), en meaning (undefined = not checked)]
const GOLD: [string, string, string, Cls, Level | undefined, string?][] = [
  // A1 lesson: A1 words tappable, A2 words and above plain, names plain
  ['clases-de-palabras', 'El perro es grande.', 'perro', 'tappable', 'A1', 'dog'],
  ['clases-de-palabras', 'Yo soy estudiante.', 'soy', 'tappable', 'A1', 'to be'],
  ['clases-de-palabras', 'Yo soy estudiante.', 'estudiante', 'tappable', 'A1', 'student'],
  ['clases-de-palabras', 'Yo como poco.', 'como', 'tappable', 'A1', 'like, as'], // the deck card is "como" (like), also the verb form: no context
  ['clases-de-palabras', 'La sopa está caliente.', 'sopa', 'tappable', 'A1', 'soup'],
  ['articulos-genero', 'Mi prima es la hija de mi tía.', 'tía', 'tappable', 'A1', 'aunt'],
  ['articulos-genero', 'Pedí un aumento de salario y mi jefe dijo que sí.', 'dijo', 'tappable', 'A1', 'to say, to tell'],
  ['articulos-genero', 'Pedí un aumento de salario y mi jefe dijo que sí.', 'sí', 'tappable', 'A1', 'yes'],
  ['articulos-genero', '¿Qué hacemos si llega una plaga al jardín?', 'si', 'tappable', 'A1', 'if'], // function word: A1 although the deck card is B2
  ['articulos-genero', 'Anoche hubo un temblor y todos tuvimos miedo.', 'hubo', 'tappable', 'A1', 'there is, there are (hay), auxiliary verb'],
  ['articulos-genero', 'Me compré unos botines negros para el invierno.', 'compré', 'tappable', 'A1', 'to buy'],
  ['articulos-genero', 'Mi habitación tiene una ventana: el cuarto es grande.', 'cuarto', 'plain', 'A2', 'room, bedroom'],
  ['articulos-genero', 'Mi oficina está en el tercer piso, uso ___ escalera.', 'tercer', 'plain', 'A2', 'third'],
  ['articulos-genero', 'Mi oficina está en el tercer piso, uso ___ escalera.', 'piso', 'plain', 'A2', 'floor'],
  ['articulos-genero', 'Una periodista escribe sobre la fiesta.', 'fiesta', 'plain', 'A2'],
  ['ser-estar', 'Ella está cansada hoy.', 'cansada', 'tappable', 'A1', 'tired'],
  ['clases-de-palabras', 'Hoy trabajo en casa.', 'en', 'tappable', 'A1'],
  // names: never tappable, even when the decks know the word (Puebla is read as a form of "poblar", Rosa is a flower)
  ['presente-regular', 'Ellos viven en Puebla.', 'Puebla', 'tappable', 'B2'], // the one name this lesson glosses itself (glossary: puebla)
  ['presente-regular', 'Nosotros vivimos en la Ciudad de México.', 'Ciudad', 'name', 'A1'],
  ['tu-usted', 'Diego y Rosa son hermanos. ___ estudian en la misma escuela.', 'Rosa', 'name', 'A1'],
  ['tu-usted', 'Diego y Rosa son hermanos. ___ estudian en la misma escuela.', 'Diego', 'name', undefined],
  ['pronombres-od', '¿Conoces a María? Sí, ___ conozco bien.', 'María', 'name', undefined],
  ['articulos-genero', 'En diciembre cantamos canciones de Navidad.', 'Navidad', 'name', 'A2'],
  ['articulos-genero', 'Tengo un amigo en México.', 'México', 'name', undefined],
  // A2 lessons: the A2 words tappable, A1 words and every inflected form of an A1 verb plain
  ['indefinido-irregular', 'Ayer tuve (yo) mucho trabajo en la oficina.', 'tuve', 'plain', 'A1', 'to have'],
  ['indefinido-irregular', 'Ayer tuve (yo) mucho trabajo en la oficina.', 'Ayer', 'tappable', 'A2', 'yesterday'],
  ['indefinido-irregular', 'Ayer tuve (yo) mucho trabajo en la oficina.', 'oficina', 'plain', 'A1', 'office'],
  ['indefinido-imperfecto', 'Quería ir, pero no pude.', 'pude', 'plain', 'A1', 'can, to be able to'],
  ['indefinido-imperfecto', 'El domingo comimos con mis tíos.', 'tíos', 'plain', 'A1', 'uncle'],
  ['indefinido-regular', 'Vendemos la casa vieja a un vecino.', 'vecino', 'tappable', 'A2', 'neighbor'],
  ['haber-impersonal-tiempos', 'Ayer hubo un accidente en la carretera.', 'accidente', 'tappable', 'A2', 'accident'],
  ['haber-impersonal-tiempos', 'Ayer hubo un accidente en la carretera.', 'carretera', 'tappable', 'A2', 'road, country highway'],
  ['haber-impersonal-tiempos', 'Cuando era niño, había un perro en mi casa.', 'había', 'plain', 'A1'],
  ['estar-gerundio', 'Yo estoy trabajando ahora.', 'trabajando', 'plain', 'A1', 'to work'],
  ['futuro-simple', 'Te juro que llegaré a tiempo.', 'llegaré', 'plain', 'A1', 'to arrive'],
  ['numerales-ordinales', 'Vivo en el tercer piso.', 'tercer', 'tappable', 'A2', 'third'],
  ['numerales-ordinales', 'Mi cuarto está en el segundo piso.', 'segundo', 'tappable', 'A2', 'second (in order)'],
  ['numerales-ordinales', 'Mi cuarto está en el segundo piso.', 'piso', 'tappable', 'A2', 'floor'],
  ['marcadores-temporales', '¿Alguna vez estuviste en Puebla?', 'Puebla', 'name', 'B2'],
  // B1 / B2 lessons: A1 / A2 words are plain
  ['ojala-quizas', 'Ojalá llueva mañana.', 'llueva', 'plain', 'A1', 'to rain'],
  ['ojala-quizas', 'Ojalá llueva mañana.', 'mañana', 'plain', 'A1'],
  ['condicional-simple', '¿Podrías ayudarme con esto, por favor?', 'ayudarme', 'plain', 'A1', 'to help'],
  ['subjuntivo-imperfecto', 'Quería que vinieras (tú) a la fiesta.', 'fiesta', 'plain', 'A2'],
];

const glossaryOf = (lesson: LessonV2): Record<string, Record<string, string>> => {
  const out: Record<string, Record<string, string>> = {};
  for (const g of lesson.glossary ?? []) {
    const gloss: Record<string, string> = {};
    for (const [k, v] of Object.entries(g.gloss)) if (v) gloss[k] = v as string;
    out[normalizeWordToken(g.word)] = gloss;
  }
  return out;
};

describe('tap-to-translate golden fixture (es)', () => {
  it.each(GOLD.map((r, i) => [i, r[0], r[1], r[2], r[3], r[4], r[5] ?? ''] as const))('#%i %s: "%s" / %s -> %s', (_i, id, sentence, token, cls, level, en) => {
    const lesson = getGrammarTopic('es', id) as LessonV2;
    expect(JSON.stringify(lesson)).toContain(sentence); // a real text of that lesson
    const facts = tokenFactsOf(sentence, { learnedLang: 'es', glossary: glossaryOf(lesson), shared: formGlosses('es') }).get(normalizeWordToken(token));
    expect(facts).toBeDefined();
    const got: Cls = facts!.name ? 'name' : classifyToken(lessonLevelFor('es', lesson.level as Level), facts!);
    expect(got).toBe(cls);
    expect(facts!.level).toBe(level);
    if (en) expect(resolveGloss(token, { learnedLang: 'es', nativeLang: 'en' })?.native).toBe(en);
  });

  it('sí and si are two different words with their own meaning', () => {
    const si = resolveGloss('si', { learnedLang: 'es', nativeLang: 'en' })?.native;
    const sí = resolveGloss('sí', { learnedLang: 'es', nativeLang: 'en' })?.native;
    expect([si, sí]).toEqual(['if', 'yes']);
  });

  it('a capitalised deck word is a name mid-sentence, a normal word at a sentence start or when the text also has it in lower case', () => {
    const f = (text: string, w: string) => tokenFactsOf(text, { learnedLang: 'es', glossary: {}, shared: {} }).get(w);
    expect(f('Mi amiga Rosa vive aquí.', 'rosa')?.name).toBe(true);
    expect(f('Rosa vive aquí.', 'rosa')?.name).toBeFalsy();
    expect(f('La rosa es roja. Pongo una Rosa en la mesa.', 'rosa')?.name).toBeFalsy();
    // a sentence start after a closing quote is a sentence start
    expect(f('"Trabajo mucho." Dijo que sí.', 'dijo')?.name).toBeFalsy();
  });
});
