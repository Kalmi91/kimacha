// The grammar syllabus: every grammar point the course intends to teach from
// A1 to C1, in teaching order, grouped into units.
//
// User feedback: "every level has a grammar part too... put the
// grammar into the levels as well. and there should also be a separate grammar study section where it
// neatly takes over all the grammar... I want it to be comprehensive and
// to contain all the necessary grammar."
//
// This module is the MAP. The lessons themselves live in the authored corpus
// (data/games/grammar/<lang>/<topic>.json) which the drill game already uses,
// so a topic is written once and serves both the study screen and the game.
// A topic with no file yet is shown as planned-but-not-written; the screen
// never pretends an empty lesson exists.

import { getGrammarTopic, getGrammarTopicIds, grammarKindCounts, type GrammarKind, type GrammarTopicData } from '@/lib/games/content';
import type { Level } from '@/data/words';
import { EN_SYLLABUS, EN_UNITS } from './syllabusEn';
import { withHuTitles, type HuTitles } from './huOverlay';
import { withOverlayTitles, type OverlaySyllabus } from './overlay';
import { doneViaRemovedLessons, GRAMMAR_TOPIC_ALIAS } from './topicAlias';

export interface SyllabusTopic {
  id: string;
  level: Level;
  unit: string; // unit id within the level
  title: Record<string, string>;
  /** One line on what it is for, shown under the title on the syllabus screen. */
  blurb: Record<string, string>;
}

export interface SyllabusUnit {
  id: string;
  level: Level;
  title: Record<string, string>;
}

/**
 * Depth band: how important a grammar point is, regardless of where it
 * comes from (PCIC, exam blueprint, textbook). The weight is made up of three signals:
 * how many sentences cannot be produced without it, how many later topics build on it, and
 * whether the exam asks for it. A topic has one band, the lowest where it is first needed, and
 * the bands are cumulative: whoever studies 'exam' gets 'core' too.
 *
 *   core+   (solid purple) the speech core: ser/estar, present, the two pasts and
 *                   their contrast, ir a + inf, modals, pronouns, conditional.
 *                   This is built FIRST, it fills the speech gap
 *   core    (purple)  you cannot speak without it, built first from A1 to C1
 *   exam    (blue)    needed for the exam and for correct speech, but does not block
 *   full    (green)   PCIC completeness, only for the sake of the inventory
 *   perfect (yellow)  100% spelling and grammatical finesse
 */
export type GrammarTier = 'core-plus' | 'core' | 'exam' | 'full' | 'perfect';

/** Band per topic. Whatever is not on the list is 'full' (it is in the inventory but not urgent). */
const GRAMMAR_TIER: Record<string, GrammarTier> = {
  // --- A1 ---
  'clases-de-palabras': 'exam',
  'sustantivo-numero': 'core',
  'articulos-genero': 'exam',
  'adjetivo-concordancia': 'exam',
  'presente-regular': 'core-plus',
  'presente-irregular': 'core-plus',
  'verbos-diptongo': 'core-plus',
  'ser-estar': 'core-plus',
  'hay-estar': 'core-plus',
  'tu-usted': 'core',
  posesivos: 'core',
  demostrativos: 'exam',
  interrogativos: 'core',
  negacion: 'core',
  'conectores-basicos': 'core',
  gustar: 'core-plus',
  'ir-a-infinitivo': 'core-plus',
  'perifrasis-modales': 'core-plus',
  'tener-expresiones': 'core',
  'pronombres-od': 'core-plus',
  'pronombres-oi': 'core-plus',
  'quien-a-quien': 'core-plus',
  'muy-mucho': 'exam',
  'numeros-hora-fecha': 'core',
  'preposiciones-basicas': 'core',
  'lugar-direcciones': 'core',
  // --- A2 ---
  'indefinido-regular': 'core-plus',
  'indefinido-irregular': 'core-plus',
  imperfecto: 'core-plus',
  'indefinido-imperfecto': 'core-plus',
  'haber-impersonal-tiempos': 'core',
  // In Mexico the spoken language uses the preterite instead of the perfecto
  // (comí, not he comido), so it is not in the speech core.
  perfecto: 'exam',
  'perfecto-vs-indefinido': 'exam',
  'estar-gerundio': 'core-plus',
  'hace-desde-hace': 'exam',
  'futuro-simple': 'exam',
  'marcadores-temporales': 'core-plus',
  'imperativo-afirmativo': 'core',
  'imperativo-negativo': 'exam',
  'combinacion-pronombres': 'exam',
  'pronombres-preposicion': 'core',
  'verbos-reflexivos': 'core-plus',
  'verbos-como-gustar': 'exam',
  'imperativo-pronombres': 'exam',
  'comparativos-superlativos': 'core',
  indefinidos: 'core',
  cuantificadores: 'core',
  'por-para': 'core',
  'saber-conocer': 'exam',
  'pedir-preguntar': 'exam',
  'llevar-traer-ir-venir': 'exam',
  diminutivos: 'full',
  'numerales-ordinales': 'full',
  // --- B1 ---
  'subjuntivo-presente-forma': 'core',
  'subjuntivo-disparadores': 'core',
  'ojala-quizas': 'exam',
  'temporales-subjuntivo': 'core',
  'subjuntivo-relativo': 'exam',
  'condicional-simple': 'core-plus',
  'condicionales-tipo1': 'core',
  pluscuamperfecto: 'exam',
  relativos: 'core',
  'se-impersonal-pasiva': 'exam',
  'se-accidental': 'full',
  'verbos-pronominales': 'exam',
  perifrasis: 'exam',
  'por-para-avanzado': 'exam',
  'verbos-preposicion': 'exam',
  'estar-participio': 'exam',
  // --- B2 ---
  'subjuntivo-imperfecto': 'core',
  'subjuntivo-perfecto': 'exam',
  'condicionales-tipo2-3': 'core',
  'estilo-indirecto': 'core',
  'pasiva-ser-participio': 'exam',
  concesivas: 'exam',
  'finales-causales': 'core',
  'lo-neutro': 'exam',
  'gerundio-participio-construcciones': 'exam',
  'verbos-de-cambio': 'exam',
  'comparativas-complejas': 'exam',
  'tiempos-narrativos': 'exam',
  'perifrasis-avanzadas': 'exam',
  'enfasis-orden': 'exam',
  'posicion-adjetivo': 'exam',
  'oraciones-consecutivas': 'full',
  // --- C1 ---
  'futuro-condicional-perfecto': 'exam',
  'probabilidad-con-tiempos': 'exam',
  'concordancia-tiempos': 'exam',
  'condicionales-complejas': 'exam',
  'relativos-complejos': 'exam',
  'infinitivo-construcciones': 'exam',
  'prefijos-sufijos': 'exam',
  'subjuntivo-independiente': 'exam',
  'leismo-laismo': 'exam',
  'marcadores-discursivos': 'core',
  // --- Hungarian course (target hu), band from HU-TANTERV; A1 ---
  'kiejtes-abc': 'core',
  'betuzes': 'core',
  hangrend: 'core-plus',
  'lenni-van': 'core-plus',
  nevelok: 'core',
  'szemelyes-nevmasok': 'core-plus',
  'tobbes-szam': 'core',
  'jelen-alanyi': 'core-plus',
  'ik-igek': 'core',
  targyrag: 'core-plus',
  'jelen-targyas': 'core-plus',
  'lak-lek': 'core',
  'belso-helyhatarozok': 'core-plus',
  'felszini-helyhatarozok': 'core-plus',
  'kozelsegi-helyhatarozok': 'core',
  'birtokos-szemelyjelek': 'core-plus',
  'nekem-van': 'core-plus',
  'birtokos-szerkezet': 'core',
  kerdoszavak: 'core',
  tagadas: 'core',
  'szamok-ido': 'core',
  'fonevi-igenev': 'core-plus',
  'val-vel': 'core',
  'reszes-eset': 'core',
  melleknev: 'core',
  // --- Hungarian course, A2 ---
  'mult-ido': 'core-plus',
  'jovo-ido': 'core',
  igekotok: 'core-plus',
  'igekoto-szorend': 'core-plus',
  'felszolito-mod': 'core',
  'felteteles-mod': 'core-plus',
  'hat-het': 'core',
  fokozas: 'core',
  nevutok: 'core',
  'mutato-nevmasok': 'core',
  kotoszavak: 'core',
  'vonatkozo-nevmasok': 'exam',
  'szorend-fokusz': 'core',
  'ul-ul-kent': 'core',
  hatarozoszok: 'core',
  'ido-hatarozok': 'exam',
  'ketten-harman': 'core',
  mennyiseg: 'exam',
  // --- Hungarian course, B1 ---
  'szemelyragos-inf': 'core-plus',
  'rendhagyo-igek': 'core-plus',
  'targyas-ragozas-2': 'core',
  'hat-het-idok': 'core',
  muvelteto: 'exam',
  'visszahato-igek': 'exam',
  'befejezett-folyamatos': 'core-plus',
  'igekoto-elvalas': 'core-plus',
  'javaslat-hadd': 'core',
  'nekem-tetszik': 'core',
  vonzatok: 'core-plus',
  'ert-va-ve': 'core',
  'gyakorisag-tort': 'core',
  'minel-annal': 'core',
  'allapot-van': 'exam',
  'szemelyragos-esetek': 'core-plus',
  'birtok-tobbes': 'core-plus',
  'birtok-raggal': 'core-plus',
  'onallo-birtok': 'core',
  'hatarozatlan-nevmasok': 'core',
  'ugyanaz-ekkora': 'core',
  torzsvaltozas: 'core',
  // --- Hungarian course, B2 ---
  'felteteles-mult': 'core',
  'hogy-felszolito': 'core-plus',
  'fuggo-beszed': 'core',
  'oksag-cel': 'core',
  engedmeny: 'exam',
  'ido-mellekmondat': 'core',
  'azt-amit': 'core',
  mintha: 'core',
  'fokusz-reszecskek': 'exam',
  'igekotok-jelentese': 'core',
  'modosito-szavak': 'core',
  'melleknevi-igenev': 'exam',
  'hatarozoi-igenev': 'exam',
  kepzok: 'exam',
  'hivatalos-nevutok': 'exam',
  magazas: 'core',
  // --- Hungarian course, C1 ---
  'igenevi-szerkezetek': 'exam',
  'valo-hatatlan': 'exam',
  'szenvedo-szerkezetek': 'exam',
  szovegkotok: 'core',
  'paros-kotoszok': 'core',
  'szoalkotas-ige': 'full',
  szokapcsolatok: 'exam',
  'ritka-kepzok': 'exam',
  'hivatalos-stilus': 'exam',
  // --- German course, A1 ---
  'aussprache-umlaute': 'core',
  'personalpronomen-sein': 'core-plus',
  'praesens-regelmaessig': 'core-plus',
  'artikel-genus': 'exam',
  'plural-nomen': 'core',
  'haben-es-gibt': 'core-plus',
  'verbposition-v2': 'core-plus',
  'fragen-ja-nein-w': 'core',
  'negation-nicht-kein': 'core',
  'konjunktionen-und-aber': 'core',
  'praesens-stammwechsel': 'core-plus',
  'modalverben-praesens': 'core-plus',
  'trennbare-verben': 'core-plus',
  'imperativ': 'core',
  'gern-lieber': 'core',
  'nominativ-akkusativ': 'core-plus',
  'possessivartikel': 'core',
  'praepositionen-akkusativ': 'exam',
  'praepositionen-dativ': 'core',
  'zahlen-uhrzeit-datum': 'core',
  'praepositionen-zeit-ort': 'core',
  'wo-woher-wohin': 'core',
  'perfekt-haben': 'core-plus',
  'perfekt-sein': 'core',
  // --- German course, A2 ---
  'dativ-artikel': 'core-plus',
  'personalpronomen-akk-dativ': 'core-plus',
  'verben-mit-dativ': 'exam',
  'objekte-reihenfolge': 'exam',
  'wechselpraepositionen': 'core-plus',
  'positionsverben': 'exam',
  'partizip-ii-formen': 'core-plus',
  'praeteritum-sein-haben': 'core',
  'praeteritum-modalverben': 'core',
  'nebensatz-weil-dass': 'core-plus',
  'nebensatz-wenn-ob': 'core',
  'konnektoren-deshalb': 'exam',
  'adjektivdeklination-nom-akk': 'core',
  'adjektivdeklination-dativ': 'core',
  'komparativ-superlativ': 'core',
  'reflexive-verben': 'core-plus',
  'demonstrativ-welcher-dieser': 'exam',
  'indefinitpronomen': 'exam',
  'komposita-wortbildung': 'full',
  // --- German course, B1 ---
  'praeteritum-schwache-starke': 'core-plus',
  'futur-i': 'exam',
  'konjunktiv-ii-wuensche-hoeflichkeit': 'core-plus',
  'konjunktiv-ii-irreale-saetze': 'core',
  'passiv-praesens': 'exam',
  'passiv-modalverben': 'exam',
  'relativsaetze-nom-akk': 'core',
  'relativsaetze-dativ-praep': 'exam',
  'nebensatz-temporal': 'core',
  'nebensatz-obwohl-damit': 'exam',
  'infinitiv-mit-zu': 'exam',
  'genitiv': 'exam',
  'adjektivdeklination-vollstaendig': 'core',
  'verben-mit-praepositionen': 'core-plus',
  'hin-her-richtung': 'core-plus',
  'konnektoren-adverbial': 'core',
  'mittelfeld-tekamolo': 'exam',
  // --- German course, B2 ---
  'plusquamperfekt': 'exam',
  'passiv-alle-zeiten': 'exam',
  'passiversatz-zustandspassiv': 'exam',
  'haben-sein-brauchen-zu': 'exam',
  'futur-ii': 'exam',
  'doppelter-infinitiv': 'exam',
  'konjunktiv-i-indirekte-rede': 'core',
  'konjunktiv-ii-vergangenheit': 'core',
  'partizipien-als-adjektive': 'exam',
  'n-deklination': 'full',
  'nominalisierung': 'exam',
  'adjektive-praepositionen': 'exam',
  'praefixe-untrennbar': 'exam',
  'adjektivsuffixe': 'exam',
  'nebensaetze-b2': 'exam',
  'relativsaetze-genitiv-was-wo': 'exam',
  'pronomen-es': 'exam',
  'derselbe-derjenige-irgend': 'exam',
  // --- German course, C1 ---
  'nominalstil-verbalstil': 'exam',
  'praepositionen-genitiv': 'exam',
  'funktionsverbgefuege': 'exam',
  'erweiterte-partizipialattribute': 'exam',
  'partizipialsaetze': 'exam',
  'weiterfuehrende-nebensaetze': 'exam',
  'nachfeld-apposition': 'exam',
  'modalpartikeln': 'full',
  'modalverben-vermutung': 'exam',
  'konjunktiv-irreale-vergleiche': 'exam',
  'konditional-ohne-wenn': 'exam',
  // --- English course (target en), core+ and core; every other English topic is 'exam' (see getGrammarTier) ---
  to_be: 'core-plus',
  present_simple: 'core-plus',
  present_continuous: 'core-plus',
  can_ability: 'core-plus',
  past_simple_regular: 'core-plus',
  past_simple_irregular: 'core-plus',
  going_to: 'core-plus',
  will: 'core-plus',
  present_perfect_vs_past: 'core-plus',
  first_conditional: 'core-plus',
  basic_verbs: 'core',
  articles: 'core',
  plurals: 'core',
  possessives: 'core',
  there_is_are: 'core',
  question_words: 'core',
  present_perfect: 'core',
  comparatives: 'core',
  must_have_to: 'core',
  past_continuous: 'core',
  second_conditional: 'core',
  modals_obligation_advice: 'core',
  passive_voice: 'core',
  third_conditional: 'core',
  wish_if_only: 'core',
  passive_advanced: 'core',
  reporting_verbs: 'core',
  discourse_markers: 'core',
};

export function getGrammarTier(topicId: string): GrammarTier {
  return GRAMMAR_TIER[topicId] ?? (EN_SYLLABUS.some((t) => t.id === topicId) ? 'exam' : 'full');
}

/** The exam tiers: core+, core and exam (the tiers are cumulative, full and perfect are beyond the exam). */
export function isExamTier(tier: GrammarTier): boolean {
  return tier === 'core-plus' || tier === 'core' || tier === 'exam';
}

interface SyllabusData {
  units: SyllabusUnit[];
  topics: SyllabusTopic[];
}

let syllabusData: SyllabusData | null = null;

/**
 * The Spanish syllabus text (unit and topic titles, blurbs) lives in data/grammar/syllabus.json, in
 * teaching order. The file is required on the first call (not at import time), like the words-open
 * files, so a module or test that never needs the syllabus never parses it.
 *
 * User feedback: "an important part of grammar is the distinction of the parts of speech, put
 * emphasis on this too." The developer asked for it ALONGSIDE the game in the course material as
 * well, so the part-of-speech overview ('clases-de-palabras') is the very first topic of the
 * syllabus: every later rule ("the adjective comes after the noun", "the verb is conjugated")
 * assumes that the learner can tell these apart at the word level.
 */
function spanishSyllabus(): SyllabusData {
  if (!syllabusData) {
    const data: SyllabusData = require('@/data/grammar/syllabus.json');
    // The Hungarian titles and blurbs (data/games/grammar-hu/syllabus.json) become the `hu` of title / blurb.
    const hu: { es: { units: HuTitles; topics: HuTitles } } = require('@/data/games/grammar-hu/syllabus.json');
    // The German ones (data/games/grammar-de/syllabus.json) become the `de` of title / blurb.
    const de: OverlaySyllabus = require('@/data/games/grammar-de/syllabus.json');
    syllabusData = {
      units: withOverlayTitles(withHuTitles(data.units, hu.es.units), 'de', de.es.units),
      topics: withOverlayTitles(withHuTitles(data.topics, hu.es.topics), 'de', de.es.topics),
    };
  }
  return syllabusData;
}

export function getGrammarUnits(): SyllabusUnit[] {
  return spanishSyllabus().units;
}

export function getGrammarSyllabus(): SyllabusTopic[] {
  return spanishSyllabus().topics;
}

export const SYLLABUS_LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2', 'C1'];

/**
 * game_progress key for the course. Deliberately NOT 'grammar-choice': the
 * Game tab's drill and the course are different activities, and a topic
 * played as a game should not tick itself off the syllabus.
 */
export const GRAMMAR_PROGRESS_KEY = 'grammar-course';

// Language key: 'es' (default) = the Spanish syllabus (data/grammar/syllabus.json, plus the Hungarian `hu` and German `de` titles);
// 'en' = the English syllabus from the English topic tree (lib/grammar/syllabusEn.ts);
// 'hu' = the Hungarian course (data/grammar/syllabus-hu.json, A1 to C1, explanations in en / es, German titles optional);
// 'de' = the German course (data/grammar/syllabus-de.json, A1 to C1, 75 topics, explanations in en / es, Hungarian titles
//        in the file itself). A topic of it whose lesson file is not written yet shows the "coming soon" badge like any other.
const EN_SYLLABUS_LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2', 'C1'];
const HU_SYLLABUS_LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2', 'C1'];
const DE_SYLLABUS_LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2', 'C1'];

let huSyllabusData: SyllabusData | null = null;

function hungarianSyllabus(): SyllabusData {
  if (!huSyllabusData) {
    const data: SyllabusData = require('@/data/grammar/syllabus-hu.json');
    // German titles for the Hungarian course are optional (the `hu` section of data/games/grammar-de/syllabus.json).
    const de: OverlaySyllabus = require('@/data/games/grammar-de/syllabus.json');
    huSyllabusData = de.hu
      ? { units: withOverlayTitles(data.units, 'de', de.hu.units), topics: withOverlayTitles(data.topics, 'de', de.hu.topics) }
      : data;
  }
  return huSyllabusData!;
}

let deSyllabusData: SyllabusData | null = null;

/** The German course's syllabus: the titles and blurbs already carry `en`, `es` and `hu` (a German speaker never takes this course). */
function germanSyllabus(): SyllabusData {
  if (!deSyllabusData) deSyllabusData = require('@/data/grammar/syllabus-de.json') as SyllabusData;
  return deSyllabusData;
}

function syllabusOf(lang: string): SyllabusTopic[] {
  if (lang === 'de') return germanSyllabus().topics;
  if (lang === 'hu') return hungarianSyllabus().topics;
  return lang === 'en' ? EN_SYLLABUS : getGrammarSyllabus();
}

function unitsOf(lang: string): SyllabusUnit[] {
  if (lang === 'de') return germanSyllabus().units;
  if (lang === 'hu') return hungarianSyllabus().units;
  return lang === 'en' ? EN_UNITS : getGrammarUnits();
}

export function syllabusLevels(lang = 'es'): Level[] {
  if (lang === 'de') return DE_SYLLABUS_LEVELS;
  if (lang === 'hu') return HU_SYLLABUS_LEVELS;
  return lang === 'en' ? EN_SYLLABUS_LEVELS : SYLLABUS_LEVELS;
}

export function syllabusForLevel(level: Level, lang = 'es'): SyllabusTopic[] {
  return syllabusOf(lang).filter((t) => t.level === level);
}

export function unitsForLevel(level: Level, lang = 'es'): SyllabusUnit[] {
  return unitsOf(lang).filter((u) => u.level === level);
}

export function topicsForUnit(unitId: string, lang = 'es'): SyllabusTopic[] {
  return syllabusOf(lang).filter((t) => t.unit === unitId);
}

export function syllabusTopic(id: string, lang = 'es'): SyllabusTopic | undefined {
  return syllabusOf(lang).find((t) => t.id === id);
}

/**
 * User feedback (drill Done screen): "put in a button so that the
 * next topic can be studied". The next topic in syllabus order that
 * ALREADY HAS an authored lesson, so the button never leads to an empty screen. It does not
 * stop at the level boundary: the syllabus continues at the next level.
 */
export function nextWrittenTopic(lang: string, topicId: string): SyllabusTopic | undefined {
  const syllabus = syllabusOf(lang);
  const at = syllabus.findIndex((t) => t.id === topicId);
  if (at < 0) return undefined;
  return syllabus.slice(at + 1).find((t) => hasLesson(lang, t.id));
}

/** The authored lesson for a syllabus entry, if it has been written yet. */
export function lessonFor(lang: string, topicId: string): GrammarTopicData | undefined {
  return getGrammarTopic(lang, topicId);
}

export function hasLesson(lang: string, topicId: string): boolean {
  return getGrammarTopic(lang, topicId) !== undefined;
}

interface GrammarTopicProgress {
  state: 'done';
  correct: number;
  total: number;
}

/**
 * The lesson's tasks can be started separately by kind, so the
 * game_progress itemId is a `${topicId}:${kind}` row (app/grammar/[topic]
 * writes only at >=80%). The old single-valued rows (itemId === topicId, from the era
 * before the split) mean every kind is done, so the already finished
 * lessons do not revert to open. A topic is done only if there is a done row for
 * ALL the kinds that EXIST in its lesson.
 */
export function doneGrammarTopicProgress(
  lang: string,
  rows: { itemId: string; state: string; data: unknown }[]
): Map<string, GrammarTopicProgress> {
  const legacy = new Map<string, GrammarTopicProgress>();
  const perKind = new Map<string, Map<GrammarKind, GrammarTopicProgress>>();

  for (const row of rows) {
    if (row.state !== 'done') continue;
    const data = (row.data ?? {}) as { correct?: number; total?: number };
    const progress: GrammarTopicProgress = { state: 'done', correct: data.correct ?? 0, total: data.total ?? 0 };
    const sep = row.itemId.indexOf(':');
    if ((sep < 0 ? row.itemId : row.itemId.slice(0, sep)) in GRAMMAR_TOPIC_ALIAS) continue; // a merged-away lesson: see doneViaRemovedLessons
    if (sep < 0) {
      legacy.set(row.itemId, progress);
      continue;
    }
    const topicId = row.itemId.slice(0, sep);
    const kind = row.itemId.slice(sep + 1) as GrammarKind;
    const kinds = perKind.get(topicId) ?? new Map<GrammarKind, GrammarTopicProgress>();
    kinds.set(kind, progress);
    perKind.set(topicId, kinds);
  }

  const result = new Map(legacy);
  for (const [topicId, kinds] of perKind) {
    if (result.has(topicId)) continue; // the old row already means every kind is done
    const lesson = lessonFor(lang, topicId);
    // sentence writing is never required for the done state: lessons finished before it existed must stay done.
    const required = lesson ? requiredKinds(lesson) : [];
    if (required.length === 0 || !required.every((k) => kinds.has(k))) continue;
    let correct = 0;
    let total = 0;
    for (const k of required) {
      const p = kinds.get(k)!;
      correct += p.correct;
      total += p.total;
    }
    result.set(topicId, { state: 'done', correct, total });
  }
  // a merged lesson is also done when every lesson merged into it was done
  for (const target of new Set(Object.values(GRAMMAR_TOPIC_ALIAS))) {
    if (result.has(target)) continue;
    const via = doneViaRemovedLessons(target, rows);
    if (via) result.set(target, { state: 'done', ...via });
  }
  return result;
}

/**
 * The existing task kinds of the lesson in the order of the lesson page's buttons
 * (the "done" condition above requires all of them, including the trial
 * kinds, except `write`, which is never required): the lesson's % is the average of these, a kind not yet started counts as 0.
 */
const LESSON_KIND_ORDER: readonly GrammarKind[] = ['choice', 'article', 'match', 'form', 'why', 'transform', 'spot', 'order', 'dictation', 'noun', 'opencloze', 'fix', 'bank', 'write'];

// The button of the temporary (trial) kinds appears, but they do not
// pull down the lesson's % (until the developer approves them, they are not part of the lesson).
const TRIAL_KINDS: readonly GrammarKind[] = ['spot', 'order', 'dictation', 'noun', 'opencloze', 'fix', 'bank', 'write'];

// Never required for a lesson's done state (lessons finished before these kinds existed must stay done).
const OPTIONAL_KINDS: readonly GrammarKind[] = ['noun', 'opencloze', 'fix', 'bank', 'write'];

// Kinds added to a lesson after the 4.2.1 release (data/grammar/late-kinds.json): the button stays and the kind can be
// practised, but it is left out of the done state and the lesson %, so a lesson finished in 4.2.1 stays finished.
const LATE_KINDS: { kinds: Record<string, string[]> } = require('@/data/grammar/late-kinds.json');

function isLateKind(lesson: GrammarTopicData, kind: GrammarKind): boolean {
  return (LATE_KINDS.kinds[lesson.topic] ?? []).includes(kind);
}

/** The lesson's buttons: every kind that has items. */
function lessonButtonKinds(lesson: GrammarTopicData): GrammarKind[] {
  const counts = grammarKindCounts(lesson);
  return LESSON_KIND_ORDER.filter((k) => counts[k] > 0);
}

/** The kinds a lesson needs for the done state: the buttons, without the never-required kinds. */
export function requiredKinds(lesson: GrammarTopicData): GrammarKind[] {
  return lessonButtonKinds(lesson).filter((k) => !OPTIONAL_KINDS.includes(k) && !isLateKind(lesson, k));
}

/** The kinds that count toward the lesson's %: the kinds of the buttons, without the temporary (all-trial-item) kinds. */
export function scoredKinds(lesson: GrammarTopicData): GrammarKind[] {
  return lessonButtonKinds(lesson).filter(
    (k) => !isLateKind(lesson, k) && (!TRIAL_KINDS.includes(k) || lesson.items.some((it) => (it as { kind?: string; trial?: boolean }).kind === k && !(it as { trial?: boolean }).trial))
  );
}

export function lessonKinds(lang: string, topicId: string): GrammarKind[] {
  const lesson = lessonFor(lang, topicId);
  return lesson ? scoredKinds(lesson) : [];
}

/** How much of the syllabus is written, for the header line. */
export function lessonCoverage(lang: string): { written: number; planned: number } {
  const syllabus = syllabusOf(lang);
  const planned = syllabus.length;
  const written = syllabus.filter((t) => hasLesson(lang, t.id)).length;
  return { written, planned };
}

/**
 * Authored lessons that are NOT in the syllabus map. Any such topic would be
 * unreachable from the study screen, so the test suite fails on it rather than
 * letting the content go quietly missing.
 */
export function orphanLessons(lang: string): string[] {
  const ids = new Set(syllabusOf(lang).map((t) => t.id));
  return getGrammarTopicIds(lang).filter((id) => !ids.has(id));
}
