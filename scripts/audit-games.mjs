#!/usr/bin/env node
/**
 * audit-games.mjs, the mechanical guard for the Game tab's
 * content-driven games (grammar-choice, confusables, and future kinds: story,
 * chat, myth), scoped to data/games/**.json. The
 * Spanish taught vocabulary is the open deck (data/words-open, A1-C1).
 *
 * Guarantee (the user's set-in-stone criterion): every
 * content word is EITHER already taught (in the target level's cumulative
 * Spanish vocabulary, built from the open deck: the `es`
 * field of every word card from A0 up to and including the content's own
 * `level`) OR carries an explicit gloss in the content JSON itself (a
 * confusables `members[].word`, or a `glossary[]` entry on the topic/set).
 *
 * P1 (build-blocking):
 *   - a why item that gives the answer away: a parenthesis in any option, or the target word in the right option
 *     only (scripts/whyGiveaway.cjs)
 *   - a target-language content word that is neither taught nor glossed
 *   - a Record<lang,string> field (title/rule/more/why/wrong/gloss/hint/
 *     mnemonic/explanation) missing one of the 2 active languages
 *     (en/es), or with an empty string for one
 *   - a grammar item whose `correct` index is out of range, or whose
 *     `sentence` has no "___" blank
 *   - a grammar item missing a `wrong[...]` explanation for one of its
 *     non-correct options
 *   - a match pair longer than 3 (es) / 4 (en) words in the es track, 4 / 4 in
 *     the en track (the legacy items are listed in
 *     audit-games-match-debt.json and audit-games-match-debt-en.json, P2, shrink-only)
 *   - an es-track drill item that names vosotros (pronoun, vuestro, a vosotros
 *     verb form; legacy items in audit-games-vosotros-debt.json, same rule)
 *   - an es-track lesson whose transform items (at least 10 name a target person in `why`) have yo and tú
 *     more than 1 apart, the same target person twice in a row, or a noun card in over 20% of the items
 *     (legacy lessons in audit-games-transform-debt.json, P2, shrink-only)
 *   - a confusables drill whose `correct` is not one of the set's own
 *     `members[].word`, or a 'gap'/'listening' drill with no `sentence`
 *   - a myth item missing an id/level/track/claim/verdict, or a `source`
 *     with no `label` (source discipline: `label` is required,
 *     `url` is intentionally OPTIONAL, an absent url is never a P1, a
 *     fabricated url would be far worse than none, see content.ts's MythItem)
 *   - a story scene missing text/translation, or a question with <2 options
 *     or no option marked `correct`
 *   - a chat node option with a dangling `next` (no such node id in the
 *     same chat) or an unknown `checklist` ref; a checklist item missing its
 *     `why`/`source.label`/4-language phrasing (`url` optional, same rule as
 *     myth); an ending with no id or an `if` that isn't `checklist<op>N` or
 *     `default`; a chat with zero endings
 *   - a ccat antonym/synonym item missing word/correct/distractors (<3), or
 *     where word/correct/a distractor repeat each other; a ccat word-problem
 *     with a non-`+`/`-` op, an `answer` that doesn't match `a op b`, <3
 *     numeric distractors, or a distractor equal to the answer
 *
 * P2 (reported, not build-blocking):
 *   - a sentence/example/claim longer than 12 words at level A1 or above
 *   - a duplicate item id (grammar items within one topic; confusables set
 *     ids across the whole `confusables/<lang>/` directory; myth item ids
 *     across the whole `myths/<lang>/` directory; story/scene ids; chat ids;
 *     ccat antonym/synonym/word-problem ids, each within their own file kind)
 *   - a chat option's `requires` referencing an unknown setup question id
 *   - a chat node with >=2 options where none is marked `good:true`
 *
 * Run: node scripts/audit-games.mjs
 * Exit 1 if any P1 is found (the F3 gate).
 */

import { readFileSync, readdirSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { createRequire } from 'module';
import { importTs } from './lib/importTs.mjs';

const { whyGiveaways } = createRequire(import.meta.url)('./whyGiveaway.cjs');

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const LANGS = ['en', 'es'];
// Target languages whose lessons get only the language-neutral schema checks (the Spanish tokenizer, the vosotros rule and the
// tense gate do not apply): the Hungarian course (word gate: the hu course check) and the German course (scripts/grammar-de-course-check.mjs).
const NEUTRAL_TARGETS = new Set(['hu', 'de']);
// words that can stand twice in a row in a correct sentence ("She had had enough."), for the fix-item check
const FIX_DOUBLED_OK = new Set(['had', 'that']);
// words that come twice in one correct sentence by design ("as tall as"), for the softer fix-item hint
const FIX_REPEAT_OK = new Set(['as']);
const LEVELS = ['A0', 'A1', 'A2', 'B1', 'B2', 'C1']; // C2 frozen, excluded

// ---------------------------------------------------------------------------
// Spanish taught-vocabulary matcher, adapted from scripts/audit-corpus.mjs.
// Deliberately WITHOUT that script's irregular-paradigm map: authored game
// content controls its own wording, so anything genuinely irregular goes in
// `glossary` instead of growing a second copy of that map to keep in sync.
// ---------------------------------------------------------------------------

const GLUE_WHITELIST = new Set([
  'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas',
  'yo', 'tu', 'él', 'el', 'ella', 'nosotros', 'nosotras', 'vosotros', 'vosotras',
  'ellos', 'ellas', 'usted', 'ustedes',
  'me', 'te', 'se', 'nos', 'le', 'les', 'lo', 'mi', 'ti', 'si', 'mí',
  'su', 'mis', 'tus', 'sus', 'nuestro', 'nuestra', 'nuestros', 'nuestras',
  'vuestro', 'vuestra', 'vuestros', 'vuestras',
  'a', 'ante', 'bajo', 'con', 'contra', 'de', 'desde', 'durante',
  'en', 'entre', 'hacia', 'hasta', 'mediante', 'para', 'por', 'según', 'segun',
  'sin', 'sobre', 'tras',
  'y', 'e', 'o', 'u', 'pero', 'sino', 'que', 'porque', 'aunque', 'cuando',
  'como', 'donde', 'mientras', 'ni', 'pues', 'ya', 'tanto', 'tan',
  'este', 'esta', 'estos', 'estas', 'ese', 'esa', 'esos', 'esas',
  'aquel', 'aquella', 'aquellos', 'aquellas', 'esto', 'eso', 'aquello',
  'es', 'son', 'somos', 'soy', 'eres', 'sois',
  'está', 'esta', 'están', 'estan', 'estoy', 'estás', 'estas', 'estamos', 'estáis', 'estais',
  'hay', 'ha', 'he', 'has', 'hemos', 'han',
  'algo', 'alguien', 'nada', 'nadie',
  'no', 'muy', 'bien', 'mal', 'aquí', 'aqui', 'allí', 'alli',
  'ahí', 'ahi', 'hoy', 'ayer', 'mañana', 'manana', 'ahora', 'luego', 'siempre', 'nunca',
  'también', 'tambien', 'tampoco', 'solo', 'sólo', 'cerca', 'lejos', 'antes', 'después', 'despues',
  'qué', 'que', 'quién', 'quien', 'quiénes', 'quienes', 'cuál', 'cual', 'cuáles', 'cuales',
  'cuánto', 'cuanto', 'cuánta', 'cuanta', 'cuántos', 'cuantos', 'cuántas', 'cuantas',
  'dónde', 'donde', 'cuándo', 'cuando', 'cómo', 'como',
  'claro', 'del', 'al', 'cada', 'conmigo', 'contigo', 'consigo',
]);
const GLUE_STRIPPED = new Set([...GLUE_WHITELIST].map((w) => removeAccents(w)));

// Culturally transparent proper nouns, not taught vocabulary cards. The
// character-name block is story/chat cast: a name is a
// name in any language, glossing "María" scene after scene would be noise,
// not a vocabulary lesson.
const PROPER_NOUNS = new Set([
  'méxico', 'mexico', 'españa', 'espana', 'madrid', 'barcelona', 'alemania', 'inglaterra', 'londres',
  'cdmx', 'coyoacán', 'coyoacan', 'condesa', 'roma', 'polanco',
  'maría', 'maria', 'ana', 'rosa', 'carlos', 'elena', 'sofía', 'sofia',
  'diego', 'luis', 'laura', 'nova', 'rex', 'javier', 'marco', 'lucía', 'lucia',
  'budapest', 'guadalajara', 'puebla', 'perú', 'peru', 'oaxaca', 'hungría', 'hungria',
]);

function removeAccents(str) {
  return str.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function normalize(str) {
  return String(str).toLowerCase().replace(/[¡!¿?.,;:'"()\-–_/]/g, ' ').replace(/___/g, ' ').trim();
}

function tokenize(str) {
  return normalize(str).split(/\s+/).filter((t) => t.length > 0);
}

// The endings the stem matcher knows. Present tense only until 2026-09-08,
// which meant every past and future form in a lesson was reported as an
// untaught word even when its infinitive is in the corpus: the guard was as
// present-tense-only as the course used to be. The longest ending has to come
// first, otherwise 'hablaría' would be cut at 'a' instead of 'aría'.
const VERB_ENDINGS = [
  // NOTE: verbStem() strips accents BEFORE matching, so every ending here is
  // written WITHOUT accents; an accented entry would never fire.
  // conditional and future
  'ariamos', 'eriamos', 'iriamos', 'aremos', 'eremos', 'iremos',
  'arian', 'erian', 'irian', 'arias', 'erias', 'irias', 'aria', 'eria', 'iria',
  'aran', 'eran', 'iran', 'aras', 'eras', 'iras', 'ara', 'era', 'ira', 'are', 'ere', 'ire',
  // imperfect
  'abamos', 'iamos', 'abais', 'aban', 'abas', 'aba', 'ian', 'ias', 'ia',
  // preterite (regular)
  'asteis', 'isteis', 'aron', 'ieron', 'aste', 'iste', 'amos', 'imos', 'io',
  // participle and gerund
  'andose', 'iendose', 'ando', 'iendo', 'ados', 'idos', 'adas', 'idas', 'ado', 'ida', 'ido', 'ada',
  // present
  'emos', 'ais', 'eis', 'an', 'en', 'is', 'ar', 'er', 'ir', 'as', 'es', 'o', 'a', 'e', 'i',
];

// Irregular forms the stem matcher cannot reach (a new stem, not a new ending).
// Each maps to its infinitive and only counts as known when THAT infinitive is
// taught, so this is a bridge over irregularity, not a free pass.
const IRREGULAR_FORMS = new Map(Object.entries({
  // ser / ir (shared preterite) and their imperfects
  fui: 'ser', fuiste: 'ser', fue: 'ser', fuimos: 'ser', fueron: 'ser',
  era: 'ser', eras: 'ser', eramos: 'ser', eran: 'ser',
  iba: 'ir', ibas: 'ir', ibamos: 'ir', iban: 'ir',
  // preterite stems
  tuve: 'tener', tuviste: 'tener', tuvo: 'tener', tuvimos: 'tener', tuvieron: 'tener',
  estuve: 'estar', estuviste: 'estar', estuvo: 'estar', estuvimos: 'estar', estuvieron: 'estar',
  hice: 'hacer', hiciste: 'hacer', hizo: 'hacer', hicimos: 'hacer', hicieron: 'hacer',
  dije: 'decir', dijiste: 'decir', dijo: 'decir', dijimos: 'decir', dijeron: 'decir',
  puse: 'poner', pusiste: 'poner', puso: 'poner', pusimos: 'poner', pusieron: 'poner',
  pude: 'poder', pudiste: 'poder', pudo: 'poder', pudimos: 'poder', pudieron: 'poder',
  supe: 'saber', supiste: 'saber', supo: 'saber', supimos: 'saber', supieron: 'saber',
  quise: 'querer', quisiste: 'querer', quiso: 'querer', quisimos: 'querer', quisieron: 'querer',
  vine: 'venir', viniste: 'venir', vino: 'venir', vinimos: 'venir', vinieron: 'venir',
  traje: 'traer', trajiste: 'traer', trajo: 'traer', trajimos: 'traer', trajeron: 'traer',
  di: 'dar', diste: 'dar', dio: 'dar', dimos: 'dar', dieron: 'dar',
  vi: 'ver', viste: 'ver', vimos: 'ver', vieron: 'ver',
  // shortened future / conditional stems
  tendre: 'tener', tendras: 'tener', tendra: 'tener', tendremos: 'tener', tendran: 'tener',
  pondre: 'poner', pondras: 'poner', pondra: 'poner', pondremos: 'poner', pondran: 'poner',
  vendre: 'venir', vendras: 'venir', vendra: 'venir', vendremos: 'venir', vendran: 'venir',
  saldre: 'salir', saldras: 'salir', saldra: 'salir', saldremos: 'salir', saldran: 'salir',
  podre: 'poder', podras: 'poder', podra: 'poder', podremos: 'poder', podran: 'poder',
  sabre: 'saber', sabras: 'saber', sabra: 'saber', sabremos: 'saber', sabran: 'saber',
  hare: 'hacer', haras: 'hacer', hara: 'hacer', haremos: 'hacer', haran: 'hacer',
  dire: 'decir', diras: 'decir', dira: 'decir', diremos: 'decir', diran: 'decir',
  habra: 'haber', habran: 'haber', habre: 'haber', habremos: 'haber',
  // irregular participles
  hecho: 'hacer', visto: 'ver', dicho: 'decir', escrito: 'escribir', puesto: 'poner',
  vuelto: 'volver', abierto: 'abrir', roto: 'romper', muerto: 'morir',
  sido: 'ser', ido: 'ir', dado: 'dar',
  // stem-changing present forms (e->ie, o->ue, e->i): the stem itself changes,
  // so no ending rule can connect them to their infinitive
  puedo: 'poder', puedes: 'poder', puede: 'poder', pueden: 'poder', pueda: 'poder', puedas: 'poder',
  tiene: 'tener', tienes: 'tener', tienen: 'tener', tengo: 'tener', tenga: 'tener',
  viene: 'venir', vienes: 'venir', vienen: 'venir', vengo: 'venir', ven: 'venir',
  quiero: 'querer', quieres: 'querer', quiere: 'querer', quieren: 'querer',
  empiezo: 'empezar', empiezas: 'empezar', empieza: 'empezar', empiezan: 'empezar',
  vuelvo: 'volver', vuelves: 'volver', vuelve: 'volver', vuelven: 'volver',
  duermo: 'dormir', duermes: 'dormir', duerme: 'dormir', duermen: 'dormir',
  pienso: 'pensar', piensas: 'pensar', piensa: 'pensar', piensan: 'pensar',
  juego: 'jugar', juegas: 'jugar', juega: 'jugar', juegan: 'jugar',
  pido: 'pedir', pides: 'pedir', pide: 'pedir', piden: 'pedir',
  sigo: 'seguir', sigues: 'seguir', sigue: 'seguir', siguen: 'seguir',
  cierro: 'cerrar', cierras: 'cerrar', cierra: 'cerrar', cierran: 'cerrar',
  llueve: 'llover', nieva: 'nevar',
  // short stems the 3-character floor in verbStem() cannot cut
  leo: 'leer', lees: 'leer', lee: 'leer', leemos: 'leer', leen: 'leer',
  leia: 'leer', leias: 'leer', leiamos: 'leer', leian: 'leer', lei: 'leer', leyo: 'leer', leyeron: 'leer',
  veo: 'ver', ves: 'ver', ve: 'ver', vemos: 'ver', veia: 'ver', veias: 'ver', veiamos: 'ver', veian: 'ver',
  doy: 'dar', das: 'dar', da: 'dar', damos: 'dar', dan: 'dar', daba: 'dar', dare: 'dar',
  voy: 'ir', vas: 'ir', va: 'ir', vamos: 'ir', van: 'ir', ire: 'ir', iras: 'ir', ira: 'ir',
}));

// An infinitive or gerund can carry object pronouns (llamarte, verme,
// dármelo, levantándose); the verb underneath is what the corpus teaches.
const ATTACHED_PRONOUNS = ['melo', 'mela', 'selo', 'sela', 'telo', 'tela', 'nos', 'les', 'los', 'las', 'me', 'te', 'se', 'le', 'lo', 'la'];

function stripAttachedPronouns(t) {
  for (const pron of ATTACHED_PRONOUNS) {
    if (t.endsWith(pron) && t.length - pron.length >= 4) {
      const base = t.slice(0, t.length - pron.length);
      if (/(ar|er|ir|ando|iendo)$/.test(base)) return base;
    }
  }
  return t;
}

// Several endings can fit the same token ("envia" is both envi+a and env+ia),
// and only one of them is the real one, so every candidate stem is kept and the
// matcher accepts if ANY of them lines up with a candidate stem of a taught
// word. Returning just the longest-ending stem used to break tokens that had
// always matched.
function verbStems(token) {
  const t = stripAttachedPronouns(removeAccents(token));
  const stems = new Set();
  for (const ending of VERB_ENDINGS) {
    if (t.endsWith(ending) && t.length - ending.length >= 3) stems.add(t.slice(0, t.length - ending.length));
  }
  return stems;
}

/** Exact match, plural/gender variant (+s/+es, o<->a, os<->as), or shared verb stem. */
function matches(token, taughtSet) {
  const ta = removeAccents(token);
  if (taughtSet.has(ta)) return true;

  for (const t of taughtSet) {
    if (ta === t) return true;
    if (ta + 's' === t || ta + 'es' === t) return true;
    if (t + 's' === ta || t + 'es' === ta) return true;
    if (ta.length > 1 && t.length > 1 && ta.slice(0, -1) === t.slice(0, -1)) {
      const e1 = ta.slice(-1), e2 = t.slice(-1);
      if ((e1 === 'o' && e2 === 'a') || (e1 === 'a' && e2 === 'o')) return true;
    }
    if (ta.length > 2 && t.length > 2 && ta.slice(0, -2) === t.slice(0, -2)) {
      const e1 = ta.slice(-2), e2 = t.slice(-2);
      if ((e1 === 'os' && e2 === 'as') || (e1 === 'as' && e2 === 'os')) return true;
    }
  }

  const stems = verbStems(ta);
  if (stems.size) {
    for (const t of taughtSet) {
      for (const other of verbStems(t)) {
        if (stems.has(other)) return true;
      }
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// Cumulative taught-token sets, built once from the open Spanish deck (data/words-open).
// ---------------------------------------------------------------------------

function loadLevelWords(level) {
  const p = join(ROOT, `data/words-open/${level.toLowerCase()}.json`);
  if (!existsSync(p)) return [];
  return JSON.parse(readFileSync(p, 'utf8'));
}

const taughtByLevel = {};
for (const lvl of LEVELS) {
  const set = new Set();
  for (const card of loadLevelWords(lvl)) {
    for (const tok of tokenize(card.es ?? '')) set.add(removeAccents(tok));
  }
  taughtByLevel[lvl] = set;
}

// An inflected form of a taught word (and the pronoun written onto the verb, verlo) is
// also taught, with the same form set that the app's gloss index uses (lib/esForms).
// The modules are pure TS, and words-open-check.mjs loads lib/games/conjugate.ts the same way
// (scripts/lib/importTs.mjs: transpiling, so it also runs on Node 20).
const libUrl = (f) => join(ROOT, 'lib', f);
const { formsOfCard, encliticBases } = await importTs(libUrl('esForms.ts'));
const { conjugate, TENSES } = await importTs(libUrl('games/conjugate.ts'));
const { esPlural, esFeminine } = await importTs(libUrl('esInflect.ts'));
const FORM_DEPS = { conjugate, TENSES, esPlural, esFeminine };

const formsByLevel = {};
for (const lvl of LEVELS) {
  const forms = new Set();
  for (const card of loadLevelWords(lvl)) {
    for (const f of formsOfCard(card.es ?? '', card.pos ?? '', FORM_DEPS)) forms.add(removeAccents(f));
  }
  formsByLevel[lvl] = forms;
}

function cumulativeTaught(level) {
  const idx = LEVELS.indexOf(level);
  const set = new Set();
  const forms = new Set();
  const upTo = idx === -1 ? LEVELS.length - 1 : idx; // unknown level: be generous, use everything loaded
  for (let i = 0; i <= upTo; i++) {
    for (const t of taughtByLevel[LEVELS[i]]) set.add(t);
    for (const f of formsByLevel[LEVELS[i]]) forms.add(f);
  }
  set.forms = forms; // inflected forms of the taught words (a separate set for O(1) lookup)
  return set;
}

function tokenKnown(tok, taughtSet, extra) {
  const stripped = removeAccents(tok);
  // A bare numeral (with an optional trailing %) is a digit, not Spanish
  // vocabulary, "400" or "10%" needs no gloss in any language. Fact-based
  // content (chat checklists, myth claims) cites real numbers routinely.
  if (/^\d+%?$/.test(tok)) return true;
  if (GLUE_WHITELIST.has(tok) || GLUE_STRIPPED.has(stripped)) return true;
  if (PROPER_NOUNS.has(stripped)) return true;
  if (extra?.has(stripped)) return true;
  // An irregular past/future form counts as known exactly when its own
  // infinitive is taught.
  const infinitive = IRREGULAR_FORMS.get(stripped);
  if (infinitive && (taughtSet.has(infinitive) || extra?.has(infinitive))) return true;
  // An inflected form of a taught word (the conjugation engine + the stem variants), or the verb form
  // or infinitive stem left after a pronoun written onto the verb (verlo, ayúdame).
  const forms = taughtSet.forms;
  if (forms) {
    if (forms.has(stripped)) return true;
    for (const base of encliticBases(stripped)) if (forms.has(base) || taughtSet.has(base)) return true;
    // the same final o<->a / os<->as tolerance as for the taught words (matches): the wrong answer option
    // (vo instead of voy/va) is a wrong form of the taught verb
    const swapped = stripped.replace(/o$/, 'a').replace(/os$/, 'as');
    const swappedBack = stripped.replace(/a$/, 'o').replace(/as$/, 'os');
    if (stripped.length > 1 && (forms.has(swapped) || forms.has(swappedBack))) return true;
  }
  // Glossary/member words can be conjugated forms of each other (a confusables
  // set's own infinitive member used inflected in an example), so stem-match
  // against them too, not just against the corpus.
  const combined = extra?.size ? new Set([...taughtSet, ...extra]) : taughtSet;
  return matches(tok, combined);
}

// ---------------------------------------------------------------------------
// English taught-vocabulary matcher (es→en direction: a Spanish speaker learns
// English). The learned word of a card in data/words/en/ is its `en` field.
// Function words play the role GLUE_WHITELIST plays for Spanish.
// ---------------------------------------------------------------------------

const LANG_NAMES = { es: 'Spanish', en: 'English' };

const GLUE_WHITELIST_EN = new Set([
  'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them',
  'my', 'your', 'his', 'its', 'our', 'their',
  'am', 'is', 'are', 'was', 'were', 'be', 'been', 'do', 'does', 'did', 'not',
  'a', 'an', 'the', 'this', 'that', 'these', 'those',
  'and', 'or', 'but', 'so', 'if', 'because',
  'to', 'of', 'in', 'on', 'at', 'from', 'with', 'for', 'by', 'about',
  'yes', 'no', 'there', 'here', 'very', 'too',
  'what', 'who', 'where', 'when', 'why', 'how',
  "i'm", "you're", "he's", "she's", "it's", "we're", "they're",
  "isn't", "aren't", "wasn't", "weren't", "don't", "doesn't", "that's", "there's", "what's",
]);

function normalizeEn(str) {
  return String(str)
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/[¡!¿?.,;:"()\-–_/]/g, ' ')
    .replace(/___/g, ' ')
    .trim();
}

function tokenizeEn(str) {
  return normalizeEn(str)
    .split(/\s+/)
    .map((t) => t.replace(/^'+|'+$/g, ''))
    .filter((t) => t.length > 0);
}

/** Exact match, or a regular plural / third-person / -ed / -ing variant of a taught word. */
function matchesEn(token, taughtSet) {
  if (taughtSet.has(token)) return true;
  const bases = [];
  if (token.endsWith('ies')) bases.push(token.slice(0, -3) + 'y');
  if (token.endsWith('es')) bases.push(token.slice(0, -2));
  if (token.endsWith('s')) bases.push(token.slice(0, -1));
  if (token.endsWith('ed')) bases.push(token.slice(0, -2), token.slice(0, -1));
  if (token.endsWith('ing')) bases.push(token.slice(0, -3), token.slice(0, -3) + 'e');
  return bases.some((b) => b.length >= 2 && taughtSet.has(b));
}

function tokenKnownEn(tok, taughtSet, extra) {
  if (/^\d+%?$/.test(tok)) return true;
  if (GLUE_WHITELIST_EN.has(tok)) return true;
  if (PROPER_NOUNS.has(removeAccents(tok))) return true;
  if (extra?.has(tok)) return true;
  const combined = extra?.size ? new Set([...taughtSet, ...extra]) : taughtSet;
  return matchesEn(tok, combined);
}

// Cumulative taught-token sets from the English track's corpus (data/words/en/).
const taughtByLevelEn = {};
for (const lvl of LEVELS) {
  const set = new Set();
  const p = join(ROOT, `data/words/en/${lvl.toLowerCase()}.json`);
  if (existsSync(p)) {
    for (const card of JSON.parse(readFileSync(p, 'utf8'))) {
      for (const tok of tokenizeEn(card.en ?? '')) set.add(tok);
    }
  }
  taughtByLevelEn[lvl] = set;
}

function cumulativeTaughtEn(level) {
  const idx = LEVELS.indexOf(level);
  const set = new Set();
  const upTo = idx === -1 ? LEVELS.length - 1 : idx;
  for (let i = 0; i <= upTo; i++) for (const t of taughtByLevelEn[LEVELS[i]]) set.add(t);
  return set;
}

// ---------------------------------------------------------------------------
// Language-completeness helpers
// ---------------------------------------------------------------------------

const p1 = [];
const p2 = [];

function checkLangs(obj, path) {
  if (!obj || typeof obj !== 'object') {
    p1.push({ path, issue: `missing translations object` });
    return;
  }
  for (const lang of LANGS) {
    const v = obj[lang];
    if (typeof v !== 'string' || v.trim().length === 0) {
      p1.push({ path, issue: `missing or empty '${lang}' translation` });
    }
  }
}

// the comparable form of the filled-in sentence (single spaces, no space before the closing punctuation / after the opening one);
// the same rule is in norm_space() of scripts/grammar-translate.py.
function normFilled(str) {
  return String(str ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\s+([.,;:!?»”)])/g, '$1')
    .replace(/([¿¡(«“])\s+/g, '$1');
}

function wordCount(str) {
  return normalize(str).split(/\s+/).filter(Boolean).length;
}

// searches for `target` in the sentence at a word boundary, so that a short target
// (e.g. "es") does not match inside a longer word (e.g. "profesor").
// The same logic is in lib/grammar/whyTarget.ts (this script does not
// import TS files).
function wholeWordIndex(haystack, needle) {
  if (!needle) return -1;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?<![\\p{L}\\p{M}])${escaped}(?![\\p{L}\\p{M}])`, 'u');
  const m = haystack.match(re);
  return m ? m.index : -1;
}

function checkLength(str, level, path) {
  const isA1Plus = level !== 'A0';
  const cap = isA1Plus ? 12 : 12;
  const n = wordCount(str);
  if (n > cap) p2.push({ path, issue: `sentence is ${n} words, longer than the ${cap}-word cap for ${level}` });
}

// ---------------------------------------------------------------------------
// grammar-choice (data/games/grammar/<lang>/<topic>.json)
// ---------------------------------------------------------------------------

function glossaryTokenSet(glossary, lang = 'es') {
  const set = new Set();
  for (const g of glossary ?? []) {
    if (lang === 'en') {
      for (const tok of tokenizeEn(g.word ?? '')) set.add(tok);
    } else {
      for (const tok of tokenize(g.word ?? '')) set.add(removeAccents(tok));
    }
  }
  return set;
}

function auditGrammarWord(tok, taughtSet, extra, path, lang = 'es') {
  const known = lang === 'en' ? tokenKnownEn(tok, taughtSet, extra) : tokenKnown(tok, taughtSet, extra);
  if (!known) {
    p1.push({ path, issue: `untaught/unglossed ${LANG_NAMES[lang] ?? lang} word: "${tok}"` });
  }
}

const GRAMMAR_WORD_CLASSES = ['noun', 'verb', 'adjective', 'adverb', 'article', 'pronoun', 'preposition'];

// object/reflexive pronouns and the bare negator are exempt from the
// self-revealing check below, see the comment at its call site.
const OBJECT_PRONOUN_WORDS = new Set(['me', 'te', 'se', 'nos', 'os', 'le', 'les', 'lo', 'los', 'la', 'las', 'no']);

// The words of the mark-type sentence, the same split as in lib/games/grammarMark.ts.
function markWords(sentence) {
  return (sentence.match(/[\p{L}\p{M}\d]+(?:['’-][\p{L}\p{M}\d]+)*/gu) ?? []).map((w) => normalize(w));
}

// ---------------------------------------------------------------------------
// LessonV2 (schema 2) body/speak/match/form check. For the
// old (rule/more, gap/mark-only) lessons this section does not run; they
// keep running exactly as before.
// ---------------------------------------------------------------------------

function tableIdsOf(topic) {
  const ids = new Set();
  for (const block of topic.body ?? []) {
    if (block?.kind === 'table' && block.id) ids.add(block.id);
  }
  return ids;
}

function auditExamplePairs(examples, path, minCount) {
  if (!Array.isArray(examples) || examples.length < minCount) {
    p1.push({ path, issue: `needs >=${minCount} examples` });
    return;
  }
  for (const ex of examples) {
    if (!ex?.es) p1.push({ path, issue: 'example missing es' });
    checkLangs(ex?.tr, `${path} example tr`);
    if (ex?.mark !== undefined) checkMark(ex.mark, ex.es, `${path} example mark`);
  }
}

// A hand-marked form ("s[i]guió"): brackets balanced (no nesting), none empty, and the text
// with the brackets removed is exactly the original.
function checkMark(mark, original, path) {
  if (typeof mark !== 'string') {
    p1.push({ path, issue: 'mark is not a string' });
    return;
  }
  if (!/^(?:[^[\]]|\[[^[\]]+\])*$/.test(mark)) {
    p1.push({ path, issue: `mark "${mark}" has unbalanced, nested or empty brackets` });
    return;
  }
  if (mark.replace(/[[\]]/g, '') !== original) {
    p1.push({ path, issue: `mark "${mark}" without brackets is not "${original}"` });
  }
}

// `forms` of a word-form table: one entry per word column (per row with formsByRow), each with the dictionary
// word and its meaning in every learner language of the course.
function checkForms(block, path, learned) {
  if (block.forms === undefined) {
    if (block.formsByRow) p1.push({ path, issue: 'formsByRow without forms' });
    return;
  }
  const words = block.formsByRow ? (block.rows?.length ?? 0) : (block.header?.length ?? 1) - 1;
  if (!Array.isArray(block.forms) || block.forms.length !== words) {
    p1.push({ path, issue: `forms needs ${words} entries, has ${block.forms?.length ?? 0}` });
    return;
  }
  block.forms.forEach((form, i) => {
    if (typeof form?.verb !== 'string' || !form.verb.trim()) p1.push({ path: `${path} forms[${i}]`, issue: 'forms entry missing verb' });
    for (const lang of ['en', 'es', 'hu', 'de']) {
      if (lang !== learned && (typeof form?.[lang] !== 'string' || !form[lang].trim())) {
        p1.push({ path: `${path} forms[${i}]`, issue: `forms entry "${form?.verb}" has no '${lang}' meaning` });
      }
    }
  });
}

function auditLessonBody(topic, path, learned) {
  if (!Array.isArray(topic.body) || topic.body.length === 0) {
    p1.push({ path, issue: 'V2 lesson missing body blocks' });
    return;
  }
  const seenTableIds = new Set();
  topic.body.forEach((block, i) => {
    const blockPath = `${path} body[${i}:${block?.kind ?? '?'}]`;
    switch (block?.kind) {
      case 'text':
      case 'tip':
        checkLangs(block.text, `${blockPath} text`);
        break;
      case 'list':
      case 'usage': {
        const points = block.kind === 'list' ? block.items : block.points;
        if (!Array.isArray(points) || points.length === 0) {
          p1.push({ path: blockPath, issue: `${block.kind} block has no points` });
          break;
        }
        points.forEach((point, pi) => {
          checkLangs(point?.text, `${blockPath} point[${pi}] text`);
          if (block.noExamples) {
            if (!Array.isArray(point?.examples) || point.examples.length > 0) p1.push({ path: `${blockPath} point[${pi}]`, issue: 'noExamples block: examples must be an empty array' });
          } else auditExamplePairs(point?.examples, `${blockPath} point[${pi}]`, block.tap ? 1 : 2); // a `tap` point shows its one sentence under its chip
        });
        break;
      }
      case 'table':
        if (!block.id) p1.push({ path: blockPath, issue: 'table missing id' });
        else if (seenTableIds.has(block.id)) p1.push({ path: blockPath, issue: `duplicate table id "${block.id}"` });
        seenTableIds.add(block.id);
        checkLangs(block.title, `${blockPath} title`);
        if (!Array.isArray(block.header) || block.header.length === 0) {
          p1.push({ path: blockPath, issue: 'table missing header' });
        } else {
          block.header.forEach((cell, ci) => checkLangs(cell, `${blockPath} header[${ci}]`));
        }
        if (!Array.isArray(block.rows) || block.rows.length < 1) {
          p1.push({ path: blockPath, issue: 'table needs >=1 row' });
        }
        checkForms(block, blockPath, learned);
        // marks, when present, has the shape of rows; a cell is '' or the form with
        // the changed letters in [brackets].
        if (block.marks !== undefined) {
          if (!Array.isArray(block.marks) || block.marks.length !== (block.rows?.length ?? 0)) {
            p1.push({ path: blockPath, issue: `marks needs ${block.rows?.length ?? 0} rows, has ${block.marks?.length ?? 0}` });
          } else {
            block.marks.forEach((row, ri) => {
              const rowLen = block.rows?.[ri]?.length ?? 0;
              if (!Array.isArray(row) || row.length !== rowLen) {
                p1.push({ path: `${blockPath} marks[${ri}]`, issue: `needs ${rowLen} cells, has ${row?.length ?? 0}` });
              } else {
                row.forEach((cell, ci) => {
                  if (cell !== '') checkMark(cell, block.rows[ri][ci], `${blockPath} marks[${ri}][${ci}]`);
                });
              }
            });
          }
        }
        // enPrompt, when present, is rows x verb-columns (rows minus
        // the person column), one English sentence per cell.
        if (block.enPrompt !== undefined) {
          const verbCols = (block.header?.length ?? 1) - 1;
          if (!Array.isArray(block.enPrompt) || block.enPrompt.length !== (block.rows?.length ?? 0)) {
            p1.push({ path: blockPath, issue: `enPrompt needs ${block.rows?.length ?? 0} rows, has ${block.enPrompt?.length ?? 0}` });
          } else {
            block.enPrompt.forEach((row, ri) => {
              if (!Array.isArray(row) || row.length !== verbCols) {
                p1.push({ path: `${blockPath} enPrompt[${ri}]`, issue: `needs ${verbCols} cells, has ${row?.length ?? 0}` });
              } else {
                row.forEach((cell, ci) => {
                  if (typeof cell !== 'string' || !cell.trim()) {
                    p1.push({ path: `${blockPath} enPrompt[${ri}][${ci}]`, issue: 'empty enPrompt cell' });
                  }
                });
              }
            });
          }
        }
        break;
      case 'contrast':
        if (!Array.isArray(block.pairs) || block.pairs.length === 0) {
          p1.push({ path: blockPath, issue: 'contrast block has no pairs' });
          break;
        }
        block.pairs.forEach((pair, pi) => {
          if (!pair?.a || !pair?.b) p1.push({ path: `${blockPath} pair[${pi}]`, issue: 'contrast pair missing a/b' });
          checkLangs(pair?.note, `${blockPath} pair[${pi}] note`);
          auditExamplePairs(pair?.examples, `${blockPath} pair[${pi}]`, 2);
        });
        break;
      case 'sounds': {
        checkLangs(block.title, `${blockPath} title`);
        const soundWord = (w, path) => {
          if (!w?.word) p1.push({ path, issue: 'sound word missing' });
          checkLangs(w?.tr, `${path} tr`);
        };
        const letter = (l, path) => {
          if (!block.ipa?.[l]) p1.push({ path, issue: `no IPA for the letter "${l}"` });
        };
        (block.words ?? []).forEach((w, wi) => {
          soundWord(w, `${blockPath} word[${wi}]`);
          if (w?.parts?.join('') !== w?.word) p1.push({ path: `${blockPath} word[${wi}]`, issue: 'the parts do not make up the word' });
          (w?.parts ?? []).forEach((l) => letter(l, `${blockPath} word[${wi}]`));
        });
        (block.groups ?? []).flat().forEach((l) => {
          soundWord(l, `${blockPath} group letter "${l?.letter}"`);
          letter(l?.letter, `${blockPath} groups`);
          if (!l?.letter || !l.word?.includes(l.letter)) p1.push({ path: `${blockPath} group letter "${l?.letter}"`, issue: 'the word does not contain its letter' });
        });
        (block.duels ?? []).forEach((d, di) => {
          if (!Array.isArray(d) || d.length !== 2 || d[0]?.word === d[1]?.word) p1.push({ path: `${blockPath} duel[${di}]`, issue: 'a duel is two different words' });
          else d.forEach((w) => soundWord(w, `${blockPath} duel[${di}]`));
        });
        if (!block.words?.length || !block.groups?.length || !block.duels?.length) p1.push({ path: blockPath, issue: 'sounds block needs words, groups and duels' });
        break;
      }
      case 'tableDrill':
        // a group practice button: it names tables that stand before it in this lesson
        if (!Array.isArray(block.tables) || block.tables.length === 0) {
          p1.push({ path: blockPath, issue: 'tableDrill block names no tables' });
        } else {
          for (const id of block.tables) {
            if (!seenTableIds.has(id)) p1.push({ path: blockPath, issue: `tableDrill table "${id}" is not a table before it` });
          }
        }
        break;
      default:
        p1.push({ path: blockPath, issue: `unknown body block kind "${block?.kind}"` });
    }
  });
}

// the read-aloud of the Spanish grammar lessons is spoken without any Spanish word
// (the Spanish sections marked «...» are left out of the text, the text is written so
// that it makes sense without them). So in Spanish lessons (lang 'es') there must be NO «...»
// marking; the read-aloud of the English target-language lessons (lang 'en') is unchanged: there at least one
// marked section is needed.
function auditLessonSpeak(topic, path, dirLang = 'es') {
  checkLangs(topic.speak, `${path} speak`);
  for (const lang of LANGS) {
    const text = topic.speak?.[lang];
    if (typeof text !== 'string') continue;
    const speakPath = `${path} speak[${lang}]`;
    const opens = (text.match(/«/g) ?? []).length;
    const closes = (text.match(/»/g) ?? []).length;
    if (dirLang === 'es' && opens > 0) {
      p1.push({ path: speakPath, issue: 'Spanish lessons must be read aloud without Spanish sections: no «...» marker allowed (FB414)' });
    }
    if (dirLang !== 'es' && opens === 0) p1.push({ path: speakPath, issue: 'no «...» marked segment (spec: at least one learned-language section)' });
    if (opens !== closes) p1.push({ path: speakPath, issue: 'unbalanced «» markers' });
    if (/[0-9]/.test(text)) p1.push({ path: speakPath, issue: 'digits not allowed in speak text' });
    if (/[()]/.test(text)) p1.push({ path: speakPath, issue: 'parentheses not allowed in speak text' });
  }
}

// the matching task pairs different words (tuve ~ I had), not whole sentences. One side of
// a pair is at most 3 (es) / 4 (en, because of "used to") words in the Spanish track; in the English track (es→en) both sides are at most 4 words (English: "she used to live", Spanish: "no había
// podido"). The earlier items that are still too long are on the `audit-games-match-debt.json` (es track) and
// `audit-games-match-debt-en.json` (en track) lists (P2, the lists can only shrink); whatever is not
// on a list is P1. If a listed item already complies, it is P1: it must be removed from the list.
const MATCH_MAX_WORDS = { es: { es: 3, en: 4 }, en: { es: 4, en: 4 } };
const MATCH_DEBT_FILES = { es: 'scripts/audit-games-match-debt.json', en: 'scripts/audit-games-match-debt-en.json' };
const MATCH_DEBT = new Set(
  Object.values(MATCH_DEBT_FILES).flatMap((f) => JSON.parse(readFileSync(join(ROOT, f), 'utf8'))),
);
const matchDebtSeen = { es: 0, en: 0 };
const shortWordCount = (s) => String(s ?? '').trim().split(/\s+/).filter(Boolean).length;

function auditMatchLength(item, itemPath, lang, debtKey) {
  const max = MATCH_MAX_WORDS[lang];
  if (!max) return;
  const long = (item.pairs ?? []).filter((p) => shortWordCount(p?.es) > max.es || shortWordCount(p?.en) > max.en);
  const inDebt = MATCH_DEBT.has(debtKey);
  if (long.length === 0) {
    if (inDebt) p1.push({ path: itemPath, issue: `match item is short now, remove "${debtKey}" from ${MATCH_DEBT_FILES[lang]}` });
    return;
  }
  if (inDebt) {
    matchDebtSeen[lang] += 1;
    return;
  }
  p1.push({
    path: itemPath,
    issue: `match pair longer than ${max.es} (es) / ${max.en} (en) words, pair the differing word only: "${long[0].es}"`,
  });
}

// Mexican norm, `vosotros` (pronoun, possessive, conjugated form) is not in the exercises of the Spanish track
// (the explanatory tables of the lesson are the exception, those are in the `body`, not in the `items`).
// The earlier items that still mention vosotros are on the `audit-games-vosotros-debt.json` list (P2, the
// list can only shrink); whatever is not on the list is P1. If a listed item is already clean, it is P1: it must be removed.
const VOSOTROS_WORD =
  /(?<![\p{L}\p{M}/])os(?![\p{L}\p{M}/])|(?<![\p{L}\p{M}])(?:vosotr[oa]s|vuestr[oa]s?|sois|vais|veis|dais|vivís|escribís|abrís|decís|salís|pedís|sentís|dormís|ofrecís|recibís|partís|hablad|comed|vivid|decid|haced|poned|venid|salid|tened|ved|estad|cantad|escuchad|abrid|escribid|mirad|tomad|bebed|leed|volved|pedid|seguid|(?!dieciséis|veintiséis)\p{L}+(?:áis|éis|abais|íais|asteis|isteis|arais|ierais|ríais|aseis|ieseis|areis|iereis))(?![\p{L}\p{M}])/iu;
const VOSOTROS_DEBT = new Set(JSON.parse(readFileSync(join(ROOT, 'scripts/audit-games-vosotros-debt.json'), 'utf8')));
let vosotrosDebtSeen = 0;

function firstVosotros(v) {
  if (typeof v === 'string') return VOSOTROS_WORD.exec(v)?.[0] ?? null;
  if (Array.isArray(v)) {
    for (const x of v) { const m = firstVosotros(x); if (m) return m; }
  } else if (v && typeof v === 'object') {
    for (const x of Object.values(v)) { const m = firstVosotros(x); if (m) return m; }
  }
  return null;
}

function auditVosotros(item, itemPath, lang, debtKey) {
  if (lang !== 'es') return;
  const hit = firstVosotros(item);
  const inDebt = VOSOTROS_DEBT.has(debtKey);
  if (!hit) {
    if (inDebt) p1.push({ path: itemPath, issue: `no vosotros left, remove "${debtKey}" from scripts/audit-games-vosotros-debt.json` });
    return;
  }
  if (inDebt) {
    vosotrosDebtSeen += 1;
    return;
  }
  p1.push({ path: itemPath, issue: `vosotros in a drill item ("${hit}"): Mexican norm, write it with ustedes or drop the item` });
}

function auditMatchItem(item, itemPath, lang = 'es', debtKey = '') {
  const pairs = item.pairs;
  if (!Array.isArray(pairs) || pairs.length < 5 || pairs.length > 6) {
    p1.push({ path: itemPath, issue: `match item needs 5-6 pairs, has ${pairs?.length ?? 0}` });
    return;
  }
  auditMatchLength(item, itemPath, lang, debtKey);
  const esSeen = new Set();
  const enSeen = new Set();
  for (const pair of pairs) {
    if (!pair?.es) p1.push({ path: itemPath, issue: 'match pair missing es' });
    if (!pair?.en) p1.push({ path: itemPath, issue: 'match pair missing en' });
    if (pair?.es) {
      if (esSeen.has(pair.es)) p1.push({ path: itemPath, issue: `duplicate match es "${pair.es}"` });
      esSeen.add(pair.es);
    }
    if (pair?.en) {
      if (enSeen.has(pair.en)) p1.push({ path: itemPath, issue: `duplicate match en "${pair.en}"` });
      enSeen.add(pair.en);
    }
    if (pair?.es && pair?.en && pair.es.toLowerCase() === pair.en.toLowerCase()) {
      p1.push({ path: itemPath, issue: `match pair es and en are identical: "${pair.es}"` });
    }
  }
}

// the pilot 3-member merged person ("él/ella/usted",
// "ellos/ellas/ustedes") is always written without spaces around the "/"; a 2-member
// label split by gender (pronombres-od "él / usted (masculino)")
// is deliberately a different form, this pattern does not touch it.
const FORM_PILOT_TRIO_TYPO = /\bél\s*\/\s*ella\s*\/\s*usted\b|\bellos\s*\/\s*ellas\s*\/\s*ustedes\b/i;

function auditFormItem(item, itemPath, topic, tableIds, lang = 'es') {
  if (!item.person) p1.push({ path: itemPath, issue: 'form item missing person' });
  else if (FORM_PILOT_TRIO_TYPO.test(item.person) && !['él/ella/usted', 'ellos/ellas/ustedes'].includes(item.person)) {
    p1.push({ path: itemPath, issue: `form item person "${item.person}" must use the pilot label with no spaces around "/"` });
  }
  if (!item.verb) p1.push({ path: itemPath, issue: 'form item missing verb' });
  if (!item.answer) p1.push({ path: itemPath, issue: 'form item missing answer' });
  if (item.accept !== undefined) {
    if (!Array.isArray(item.accept)) p1.push({ path: itemPath, issue: 'form accept must be an array' });
    else for (const alt of item.accept) if (alt === item.answer) p1.push({ path: itemPath, issue: `form accept entry equals answer: "${alt}"` });
  }
  // the old one-line hint is not shown any more: an item with an sk needs its q, or the instruction is lost
  if (item.ask !== undefined && item.q === undefined) p1.push({ path: itemPath, issue: 'form item has an ask but no q (the ask is not shown any more)' });
  // optional example sentences shown after the answer: non-empty strings, each with at least one *highlighted* pair
  if (item.examples !== undefined) {
    if (!Array.isArray(item.examples)) p1.push({ path: itemPath, issue: 'form examples must be an array' });
    else for (const ex of item.examples) if (typeof ex !== 'string' || !/\*[^*]+\*/.test(ex)) p1.push({ path: itemPath, issue: `form example needs a non-empty string with a *...* pair: ${JSON.stringify(ex)}` });
  }
  // optional whole question of the level test (FB642-646): { en, es }, a question that does not give the answer away
  if (item.q !== undefined) {
    checkLangs(item.q, `${itemPath} q`);
    const words = (str) => String(str ?? '').toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
    const answerWords = words(item.answer);
    // muy-mucho names its small set of words (muy, mucho, mucha...) in the question: that is the topic itself
    for (const lang of topic.topic === 'muy-mucho' ? [] : LANGS) {
      const qWords = words(item.q?.[lang]);
      if (answerWords.length > 0 && answerWords.every((w) => qWords.includes(w))) p1.push({ path: itemPath, issue: `form q (${lang}) contains the answer "${item.answer}"` });
    }
  }
  // optional typed-mistake texts for the level test's result card: typed answer -> { en, es }, never a right answer
  if (item.wrong !== undefined) {
    if (!item.wrong || typeof item.wrong !== 'object' || Array.isArray(item.wrong)) p1.push({ path: itemPath, issue: 'form wrong must be an object' });
    else {
      for (const [typed, texts] of Object.entries(item.wrong)) {
        if (typed.trim() === '') p1.push({ path: itemPath, issue: 'form wrong has an empty typed answer' });
        if (typed === item.answer || (item.accept ?? []).includes(typed)) p1.push({ path: itemPath, issue: `form wrong key is a right answer: "${typed}"` });
        checkLangs(texts, `${itemPath} wrong "${typed}"`);
      }
    }
  }
  if (!item.table || !tableIds.has(item.table)) {
    p1.push({ path: itemPath, issue: `form item references unknown table "${item.table}"` });
    return;
  }
  // hu/de: the table is a hint (suffix patterns), person is the slot ("-ban/-ben"), not necessarily a conjugation row/column to look up.
  if (NEUTRAL_TARGETS.has(lang)) return;
  const table = topic.body.find((b) => b.kind === 'table' && b.id === item.table);
  // Multi-verb table (header: Person | hablar | comer | vivir): the verb's column is given by the
  // `es` cell of the header; for a single-verb table (Person | ser) the second column.
  const verbCol = (table?.header ?? []).findIndex((h, ci) => ci > 0 && h?.es === item.verb);
  const col = verbCol > 0 ? verbCol : 1;
  const row = table?.rows?.find((r) => r[0] === item.person);
  if (!row) {
    p1.push({ path: itemPath, issue: `form item person "${item.person}" not found in table "${item.table}"` });
  } else if (row[col] !== item.answer) {
    p1.push({ path: itemPath, issue: `form item answer "${item.answer}" does not match table row form "${row[col]}"` });
  }
}

// "why this sentence", correctIndex valid, exactly 3
// options, option texts unique (in en), every option in both languages, the non-
// correct options have `wrong` in both languages, `es` is not empty and `tr.es` === `es`.
function auditWhyItem(item, itemPath, lang = 'es') {
  const options = Array.isArray(item.options) ? item.options : [];
  if (options.length !== 3) {
    p1.push({ path: itemPath, issue: `why item needs exactly 3 options, has ${options.length}` });
  }
  if (typeof item.correctIndex !== 'number' || item.correctIndex < 0 || item.correctIndex >= options.length) {
    p1.push({ path: itemPath, issue: `why item correctIndex ${item.correctIndex} out of range` });
  }
  if (!item.es) p1.push({ path: itemPath, issue: 'why item missing es' });
  // hu/de: tr holds the English and Spanish translations of the Hungarian or German sentence, so there is no tr.<lang> to equal es.
  if (!NEUTRAL_TARGETS.has(lang)) {
    if (item.es && item.tr?.[lang] !== item.es) p1.push({ path: itemPath, issue: `why item tr.${lang} must equal es` });
  } else {
    checkLangs(item.tr, `${itemPath} tr`);
  }

  // the `target` names what the
  // question refers to; its absence is P2, an existing target that is not found in the sentence is P1.
  if (!item.target) {
    p2.push({ path: itemPath, issue: 'why item missing target' });
  } else if (item.es && wholeWordIndex(item.es, item.target) === -1) {
    p1.push({ path: itemPath, issue: `why item target "${item.target}" not found as a whole word in es` });
  }

  // the answer must not be given away: no parenthesis in an option, and the right option does not carry the target word
  for (const issue of whyGiveaways(item, lang === 'es' || lang === 'en' ? lang : null, { lexical: /verbos-preposicion.json/.test(itemPath) })) p1.push({ path: itemPath, issue });

  const enSeen = new Set();
  options.forEach((opt, i) => {
    checkLangs(opt?.text, `${itemPath} option ${i} text`);
    if (opt?.text?.en) {
      if (enSeen.has(opt.text.en)) p1.push({ path: itemPath, issue: `duplicate why option text (en) "${opt.text.en}"` });
      enSeen.add(opt.text.en);
    }
    if (i !== item.correctIndex) {
      if (!opt?.wrong) {
        p1.push({ path: itemPath, issue: `why option ${i} missing wrong explanation` });
      } else {
        checkLangs(opt.wrong, `${itemPath} option ${i} wrong`);
      }
    }
  });
}

// a copy of TENSE_IDS from lessonTypes.ts, because
// this script cannot import the TS file.
const TENSE_IDS = [
  'presente',
  'indefinido',
  'imperfecto',
  'perfecto',
  'futuro-simple',
  'ir-a',
  'condicional',
  'subjuntivo-presente',
  'imperativo-negativo',
  'pluscuamperfecto',
  'subjuntivo-perfecto',
  'futuro-condicional-perfecto',
  'en-statement',
  'en-negative',
  'en-question',
  'en-i-you-we-they',
  'en-he-she-it',
];

// Card id (the `order` of words-open, as a string) -> level, built once from the words-open files, for the
// level check of the `wordIds` of transform items.
const wordLevelById = new Map();
const wordPosById = new Map(); // card id -> part of speech, for the noun-repeat check of the transform items
for (const lvl of LEVELS) {
  for (const card of loadLevelWords(lvl)) {
    wordLevelById.set(String(card.order), lvl); // words-open: the card id is the `order`
    wordPosById.set(String(card.order), card.pos);
  }
}

function auditTenseField(tense, itemPath) {
  if (!tense || typeof tense !== 'object') {
    p1.push({ path: itemPath, issue: 'missing tense field' });
    return;
  }
  if (!TENSE_IDS.includes(tense.from)) p1.push({ path: itemPath, issue: `unknown tense.from "${tense.from}"` });
  if (!TENSE_IDS.includes(tense.to)) p1.push({ path: itemPath, issue: `unknown tense.to "${tense.to}"` });
  if (tense.from === tense.to) p1.push({ path: itemPath, issue: 'tense.from must differ from tense.to' });
}

// the item kind of the tense-drill sentence rewrite. `wordIds` points to the
// cards of the sentence (this drives the unlock), each of them must exist and
// must not be of a higher level than the lesson's level.
// Check of the new task kinds (spot, order, dictation, write). The
// words of the sentences must be taught / provided with a glossary (checkWords), the
// explanations and translations in both languages, the wrong word and options of the error-spotting task consistent.
function auditNewKindItem(item, itemPath, topic, checkWords) {
  if (item.trial !== undefined && typeof item.trial !== 'boolean') p1.push({ path: itemPath, issue: 'trial must be a boolean' });
  const es = typeof item.es === 'string' ? item.es.trim() : '';
  if (!es) {
    p1.push({ path: itemPath, issue: `${item.kind} item missing es` });
    return;
  }
  const words = es.split(/\s+/).filter(Boolean);
  checkWords(es);
  checkLength(es, topic.level, itemPath);
  if (item.kind === 'spot') {
    if (!Number.isInteger(item.wrongIndex) || item.wrongIndex < 0 || item.wrongIndex >= words.length) {
      p1.push({ path: itemPath, issue: `spot wrongIndex ${item.wrongIndex} out of range (${words.length} words)` });
    }
    const options = Array.isArray(item.options) ? item.options : [];
    if (options.length !== 3) p1.push({ path: itemPath, issue: `spot item needs exactly 3 options, has ${options.length}` });
    if (!Number.isInteger(item.correctIndex) || item.correctIndex < 0 || item.correctIndex >= options.length) {
      p1.push({ path: itemPath, issue: `spot correctIndex ${item.correctIndex} out of range` });
    }
    if (new Set(options).size !== options.length) p1.push({ path: itemPath, issue: 'spot options must be unique' });
    const wrongWord = (words[item.wrongIndex] ?? '').replace(/[.,;:!?¡¿]+$/, '').toLowerCase();
    if (options.some((o) => o !== '' && o.toLowerCase() === wrongWord)) {
      p1.push({ path: itemPath, issue: 'a spot option equals the wrong word itself' });
    }
    for (const opt of options) checkWords(opt);
    checkLangs(item.explain, `${itemPath} explain`);
    checkLangs(item.tr, `${itemPath} tr`);
  } else if (item.kind === 'order') {
    if (words.length < 2) p1.push({ path: itemPath, issue: 'order item needs at least 2 words' });
    checkLangs(item.prompt, `${itemPath} prompt`);
    // further right word orders: only compared with what the learner builds, never shown (the data test checks the words).
    if (item.accept !== undefined) {
      if (!Array.isArray(item.accept)) {
        p1.push({ path: itemPath, issue: 'order accept must be an array' });
      } else {
        for (const alt of item.accept) {
          if (typeof alt !== 'string' || !alt.trim()) {
            p1.push({ path: itemPath, issue: 'order accept entry must be a non-empty string' });
            continue;
          }
          if (alt === item.es) p1.push({ path: itemPath, issue: `order accept entry equals es: "${alt}"` });
        }
      }
    }
    // fixed unneeded tiles (rows 820-821, the sibling verb form): at most 2 single words, none of them in the right
    // sentence; the data test (lib/grammar/__tests__/orderTiles.test.tsx) holds them to words of the lesson's other sentences.
    if (item.traps !== undefined) {
      const own = new Set(words.map(normalize));
      if (!Array.isArray(item.traps) || item.traps.length > 2) {
        p1.push({ path: itemPath, issue: 'order traps must be an array of at most 2 words' });
      } else {
        for (const w of item.traps) {
          if (typeof w !== 'string' || !w.trim() || /\s/.test(w.trim())) p1.push({ path: itemPath, issue: 'order trap must be one non-empty word' });
          else if (own.has(normalize(w))) p1.push({ path: itemPath, issue: `order trap is a word of the right sentence: "${w}"` });
          else checkWords(w);
        }
      }
    }
  } else if (item.kind === 'dictation') {
    checkLangs(item.tr, `${itemPath} tr`);
  } else if (item.kind === 'write') {
    // sentence writing: the sentence to write (prompt) and the rule (why) in both languages; the accepted
    // variants are only compared with what the learner typed, never shown, so the word gate does not apply to them.
    checkLangs(item.prompt, `${itemPath} prompt`);
    checkLangs(item.why, `${itemPath} why`);
    if (item.accept !== undefined) {
      if (!Array.isArray(item.accept)) {
        p1.push({ path: itemPath, issue: 'write accept must be an array' });
      } else {
        for (const alt of item.accept) {
          if (typeof alt !== 'string' || !alt.trim()) {
            p1.push({ path: itemPath, issue: 'write accept entry must be a non-empty string' });
            continue;
          }
          if (alt === item.es) p1.push({ path: itemPath, issue: `write accept entry equals es: "${alt}"` });
        }
      }
    }
  } else {
    p1.push({ path: itemPath, issue: `unknown new item kind "${item.kind}"` });
  }
}

// Check of the four typed task kinds of the grammar tests (noun, opencloze, fix, bank). The sentences the learner sees go
// through the word gate (checkWords) with the answers filled in; explanations and translations in both languages; the
// accepted variants are only compared with what the learner typed, never shown, so the word gate does not apply to them.
function auditTypedKindItem(item, itemPath, topic, checkWords) {
  const nonEmpty = (v) => typeof v === 'string' && v.trim() !== '';
  if (item.trial !== undefined && typeof item.trial !== 'boolean') p1.push({ path: itemPath, issue: 'trial must be a boolean' });
  const acceptList = (acc) => {
    if (acc === undefined) return;
    if (!Array.isArray(acc) || acc.some((a) => !nonEmpty(a))) p1.push({ path: itemPath, issue: `${item.kind} accept must be an array of non-empty strings` });
    else if (acc.includes(item.answer)) p1.push({ path: itemPath, issue: `${item.kind} accept entry equals answer` });
  };
  if (item.kind === 'noun') {
    if (!nonEmpty(item.base)) p1.push({ path: itemPath, issue: 'noun item missing base' });
    if (!nonEmpty(item.answer)) p1.push({ path: itemPath, issue: 'noun item missing answer' });
    if (item.base === item.answer) p1.push({ path: itemPath, issue: 'noun answer equals base' });
    checkLangs(item.ask, `${itemPath} ask`);
    checkLangs(item.why, `${itemPath} why`);
    acceptList(item.accept);
    if (nonEmpty(item.base)) checkWords(item.base);
    if (nonEmpty(item.answer)) checkWords(item.answer);
  } else if (item.kind === 'opencloze') {
    const text = typeof item.text === 'string' ? item.text : '';
    const gaps = text.split('___').length - 1;
    if (gaps < 1) p1.push({ path: itemPath, issue: 'opencloze text has no "___" gap' });
    const answers = Array.isArray(item.answers) ? item.answers : [];
    if (answers.length !== gaps || answers.some((a) => !nonEmpty(a))) {
      p1.push({ path: itemPath, issue: `opencloze needs one non-empty answer per gap (${gaps} gaps, ${answers.length} answers)` });
    }
    if (item.accept !== undefined) {
      if (!Array.isArray(item.accept) || item.accept.length > gaps || item.accept.some((a) => !Array.isArray(a) || a.some((x) => !nonEmpty(x)))) {
        p1.push({ path: itemPath, issue: 'opencloze accept must be one array of strings per gap' });
      }
    }
    checkLangs(item.tr, `${itemPath} tr`);
    checkLangs(item.why, `${itemPath} why`);
    let k = 0;
    checkWords(text.replace(/___/g, () => answers[k++] ?? ''));
  } else if (item.kind === 'fix') {
    const es = typeof item.es === 'string' ? item.es.trim() : '';
    const words = es.split(/\s+/).filter(Boolean);
    if (!es) p1.push({ path: itemPath, issue: 'fix item missing es' });
    if (!Number.isInteger(item.wrongIndex) || item.wrongIndex < 0 || item.wrongIndex >= words.length) {
      p1.push({ path: itemPath, issue: `fix wrongIndex ${item.wrongIndex} out of range (${words.length} words)` });
    }
    if (!nonEmpty(item.answer)) p1.push({ path: itemPath, issue: 'fix item missing answer (a deletion is a spot item)' });
    const wrongWord = (words[item.wrongIndex] ?? '').replace(/[.,;:!?¡¿]+$/, '');
    if (nonEmpty(item.answer) && item.answer.toLowerCase() === wrongWord.toLowerCase()) p1.push({ path: itemPath, issue: 'fix answer equals the wrong word' });
    // the word at wrongIndex must be the wrong one: in the corrected sentence (tr.es) that slot holds the answer
    // (in an English lesson the learned-language sentence is tr.en and tr.es is the Spanish translation)
    const learnedSide = itemPath.startsWith('grammar/en/') ? item.tr?.en : item.tr?.es;
    const fixedEs = typeof learnedSide === 'string' ? learnedSide.trim().split(/\s+/).filter(Boolean) : [];
    if (nonEmpty(item.answer) && fixedEs.length === words.length && words.length > 0) {
      const strip = (w) => (w ?? '').replace(/[.,;:!?¡¿]+$/, '').toLowerCase();
      if (strip(fixedEs[item.wrongIndex]) !== strip(item.answer)) {
        p1.push({ path: itemPath, issue: `fix wrongIndex ${item.wrongIndex} points at "${wrongWord}", but the corrected sentence has "${fixedEs[item.wrongIndex]}" there (answer "${item.answer}")` });
      }
    }
    // a one-word replacement cannot repair an extra or a missing word: then the answer lands next to
    // its own copy ("I can to swim." -> "I can swim swim."), and a corrected sentence built by the same
    // replacement hides it from the check above
    if (nonEmpty(item.answer) && Number.isInteger(item.wrongIndex) && item.wrongIndex >= 0 && item.wrongIndex < words.length) {
      const bare = (w) => (w ?? '').replace(/^[¡¿"'(]+|[.,;:!?"')]+$/g, '').toLowerCase();
      const answer = bare(item.answer);
      const left = item.wrongIndex > 0 ? words[item.wrongIndex - 1] : '';
      const right = item.wrongIndex < words.length - 1 ? words[item.wrongIndex + 1] : '';
      // a comma or a full stop between the two words makes it a real repetition ("No, no quiero.")
      const leftJoined = left !== '' && !/[.,;:!?]$/.test(left);
      const rightJoined = right !== '' && !/[.,;:!?]$/.test(item.answer) && !/[.,;:!?]$/.test(words[item.wrongIndex]);
      const doubled = (leftJoined && bare(left) === answer) || (rightJoined && bare(right) === answer);
      if (answer !== '' && doubled && !FIX_DOUBLED_OK.has(answer)) {
        p1.push({ path: itemPath, issue: `fix answer "${item.answer}" lands next to the same word: the corrected sentence reads "${answer} ${answer}"` });
      }
      // the same slip one word further away ("Do you can cook?" -> "Can you can cook?"): a hint to read the item
      // only inside the same clause: "¿La mochila? La lleva ella." and "While I was studying, my brother was playing." are fine
      let from = item.wrongIndex;
      while (from > 0 && !/[.,;:!?]$/.test(words[from - 1])) from -= 1;
      let to = item.wrongIndex;
      while (to < words.length - 1 && !/[.,;:!?]$/.test(words[to])) to += 1;
      const elsewhere = words.some((w, i) => i !== item.wrongIndex && i >= from && i <= to && bare(w) === answer);
      if (answer !== '' && !doubled && elsewhere && !FIX_REPEAT_OK.has(answer)) {
        p2.push({ path: itemPath, issue: `fix answer "${item.answer}" is already in the sentence: read the corrected sentence` });
      }
    }
    checkLangs(item.explain, `${itemPath} explain`);
    checkLangs(item.tr, `${itemPath} tr`);
    acceptList(item.accept);
    if (es) checkWords(es);
    if (nonEmpty(item.answer)) checkWords(item.answer);
  } else if (item.kind === 'bank') {
    const es = typeof item.es === 'string' ? item.es : '';
    if (es.split('___').length !== 2) p1.push({ path: itemPath, issue: 'bank sentence needs exactly one "___" gap' });
    const bank = Array.isArray(item.bank) ? item.bank : [];
    if (bank.length < 2 || bank.some((w) => !nonEmpty(w)) || new Set(bank).size !== bank.length) {
      p1.push({ path: itemPath, issue: 'bank needs at least 2 different non-empty words' });
    }
    if (!bank.includes(item.word)) p1.push({ path: itemPath, issue: `bank word "${item.word}" is not in the bank` });
    if (!nonEmpty(item.answer)) p1.push({ path: itemPath, issue: 'bank item missing answer' });
    checkLangs(item.tr, `${itemPath} tr`);
    checkLangs(item.why, `${itemPath} why`);
    acceptList(item.accept);
    for (const w of bank) if (nonEmpty(w)) checkWords(w);
    if (es) checkWords(es.replace('___', item.answer ?? ''));
  }
}

function auditTransformItem(item, itemPath, topic, lang = 'es') {
  auditTenseField(item.tense, itemPath);
  checkLangs(item.prompt, `${itemPath} prompt`);
  if (!item.answer) p1.push({ path: itemPath, issue: 'transform item missing answer' });
  // English lessons: the sentence to rewrite is prompt.en (the learned language), prompt.es its Spanish translation.
  const promptSentence = lang === 'en' ? item.prompt?.en : item.prompt?.es;
  if (promptSentence && item.answer && promptSentence === item.answer) {
    p1.push({ path: itemPath, issue: `transform prompt.${lang === 'en' ? 'en' : 'es'} must differ from answer` });
  }
  if (item.accept !== undefined) {
    if (!Array.isArray(item.accept)) {
      p1.push({ path: itemPath, issue: 'transform accept must be an array' });
    } else {
      for (const alt of item.accept) {
        if (alt === item.answer) p1.push({ path: itemPath, issue: `transform accept entry equals answer: "${alt}"` });
        if (promptSentence && alt === promptSentence) {
          p1.push({ path: itemPath, issue: `transform accept entry equals prompt.${lang === 'en' ? 'en' : 'es'}: "${alt}"` });
        }
      }
    }
  }
  // wordIds are the Spanish word cards of the tense drill; an English lesson has none (it must still be an array).
  if (lang === 'en') {
    if (!Array.isArray(item.wordIds)) p1.push({ path: itemPath, issue: 'transform wordIds must be an array' });
  } else if (!Array.isArray(item.wordIds) || item.wordIds.length === 0) {
    p1.push({ path: itemPath, issue: 'transform wordIds must be a non-empty array' });
  } else {
    const levelIdx = LEVELS.indexOf(topic.level);
    for (const id of item.wordIds) {
      const wordLevel = wordLevelById.get(String(id));
      if (wordLevel === undefined) {
        p1.push({ path: itemPath, issue: `wordIds references unknown card id "${id}"` });
      } else if (levelIdx !== -1 && LEVELS.indexOf(wordLevel) > levelIdx) {
        p1.push({
          path: itemPath,
          issue: `wordIds card "${id}" is level ${wordLevel}, above the lesson's level ${topic.level}`,
        });
      }
    }
  }
  checkLangs(item.why, `${itemPath} why`);
}

// Variety of the transform items of one lesson (FB716, FB717): the target person is read from the `why` text
// ("-AR verb, yo: hablo -> hable"), so only items that name a person count. A lesson with at least 10 such items
// needs (a) yo and tu within 1 of each other, (b) no two transform items in a row with the same target person,
// (c) no noun card (wordIds) in more than 20% of the transform items. The lessons that broke it before this gate
// are on `audit-games-transform-debt.json` (P2, shrink-only); whatever is not on the list is P1, and a listed
// lesson that is clean now is P1 too (remove it from the list).
const TRANSFORM_DEBT_FILE = 'scripts/audit-games-transform-debt.json';
const TRANSFORM_DEBT = new Set(JSON.parse(readFileSync(join(ROOT, TRANSFORM_DEBT_FILE), 'utf8')));
let transformDebtSeen = 0;
const PERSON_OF_LABEL = {
  yo: 'yo', 'tú': 'tú', 'él': 'él', ella: 'él', 'él/ella': 'él', usted: 'él',
  nosotros: 'nosotros', nosotras: 'nosotros',
  ellos: 'ellos', ellas: 'ellos', ustedes: 'ellos', 'ellos/ellas/ustedes': 'ellos',
};
const transformPerson = (item) => {
  const m = /, ([^,:]{1,40}): /.exec(item?.why?.en ?? '');
  return m ? (PERSON_OF_LABEL[m[1].trim().toLowerCase()] ?? null) : null;
};

function transformVarietyIssues(topic) {
  const tr = (topic.items ?? []).filter((i) => i.kind === 'transform');
  const persons = tr.map(transformPerson);
  if (persons.filter(Boolean).length < 10) return [];
  const issues = [];
  const count = (p) => persons.filter((x) => x === p).length;
  if (Math.abs(count('yo') - count('tú')) > 1) issues.push(`yo (${count('yo')}) and tú (${count('tú')}) differ by more than 1`);
  for (let i = 1; i < persons.length; i++) {
    if (persons[i] && persons[i] === persons[i - 1]) {
      issues.push(`${tr[i - 1].id} and ${tr[i].id} have the same target person (${persons[i]})`);
      break;
    }
  }
  const nounUses = new Map();
  for (const item of tr) {
    for (const id of new Set((item.wordIds ?? []).map(String))) {
      if (wordPosById.get(id) === 'noun') nounUses.set(id, (nounUses.get(id) ?? 0) + 1);
    }
  }
  const cap = Math.floor(tr.length * 0.2);
  for (const [id, n] of nounUses) {
    if (n > cap) {
      issues.push(`noun card ${id} is in ${n} of ${tr.length} transform items (at most ${cap})`);
      break;
    }
  }
  return issues;
}

function auditTransformVariety(topic, filePath, path) {
  const issues = transformVarietyIssues(topic);
  const inDebt = TRANSFORM_DEBT.has(filePath);
  if (issues.length === 0) {
    if (inDebt) p1.push({ path, issue: `transform items are varied now, remove "${filePath}" from ${TRANSFORM_DEBT_FILE}` });
    return;
  }
  if (inDebt) {
    transformDebtSeen += 1;
    return;
  }
  p1.push({ path, issue: `transform items not varied enough: ${issues.join('; ')}` });
}

function auditGrammarTopic(topic, filePath, lang = 'es') {
  const path = `grammar/${filePath}`;
  if (!topic.topic) p1.push({ path, issue: 'missing topic id' });
  if (!LEVELS.includes(topic.level)) p1.push({ path, issue: `missing/unknown level: ${topic.level}` });

  checkLangs(topic.title, `${path} title`);

  const isV2 = topic.schema === 2;
  if (isV2) {
    if ('rule' in topic) p1.push({ path, issue: 'V2 lesson (schema 2) must not have a rule field' });
    if ('more' in topic) p1.push({ path, issue: 'V2 lesson (schema 2) must not have a more field' });
    auditLessonBody(topic, path, lang);
    auditLessonSpeak(topic, path, lang);
  } else {
    checkLangs(topic.rule, `${path} rule`);
    if (topic.more) checkLangs(topic.more, `${path} more`);
  }
  const tableIds = isV2 ? tableIdsOf(topic) : null;

  const isEn = lang === 'en';
  // Hungarian and German (targets hu, de): only the language-neutral schema checks run. The word gate (known words, glossary) of
  // the hu course is C:AIai-workspacekimachahu-kurzuscheck.cjs, that of the de course is scripts/grammar-de-course-check.mjs; the Spanish
  // tokenizer, vosotros and the tense gate do not apply.
  const isHu = NEUTRAL_TARGETS.has(lang);
  const taughtSet = isHu ? new Set() : isEn ? cumulativeTaughtEn(topic.level ?? 'C1') : cumulativeTaught(topic.level ?? 'C1');
  const extra = isHu ? new Set() : glossaryTokenSet(topic.glossary, lang);
  const norm = isEn ? normalizeEn : normalize;
  const toks = isEn ? tokenizeEn : tokenize;

  const seenIds = new Set();
  for (const item of topic.items ?? []) {
    const itemPath = `${path} item ${item.id ?? '?'}`;
    if (seenIds.has(item.id)) p2.push({ path: itemPath, issue: `duplicate item id "${item.id}"` });
    seenIds.add(item.id);

    // the `tense` field may also appear on choice/form/why items (for the badge);
    // where it is present, the same from/to check runs as on the transform item.
    if (!isHu && item.kind !== 'transform' && item.tense) auditTenseField(item.tense, itemPath);
    auditVosotros(item, itemPath, lang, `${filePath}#${item.id}`);

    // match/form get their own checker, the gap/mark branch below it
    // is unchanged (the "as before" promise of the spec).
    if (item.kind === 'match') {
      auditMatchItem(item, itemPath, lang, `${filePath}#${item.id}`);
      continue;
    }
    if (item.kind === 'form') {
      auditFormItem(item, itemPath, topic, tableIds ?? new Set(), lang);
      continue;
    }
    if (item.kind === 'why') {
      auditWhyItem(item, itemPath, lang);
      continue;
    }
    if (item.kind === 'transform') {
      if (isHu) p1.push({ path: itemPath, issue: 'transform items (Spanish tense gate, wordIds) are not part of the hu course' });
      else auditTransformItem(item, itemPath, topic, lang);
      continue;
    }
    // error spotting / word order / dictation / sentence writing, temporary ("trial") items.
    if (item.kind === 'spot' || item.kind === 'order' || item.kind === 'dictation' || item.kind === 'write') {
      auditNewKindItem(item, itemPath, topic, (text) => {
        if (isHu) return;
        for (const tok of toks(text)) auditGrammarWord(tok, taughtSet, extra, itemPath, lang);
      });
      continue;
    }

    // the four typed kinds of the grammar tests: typed noun form, open cloze, error correction by typing, word bank.
    if (item.kind === 'noun' || item.kind === 'opencloze' || item.kind === 'fix' || item.kind === 'bank') {
      auditTypedKindItem(item, itemPath, topic, (text) => {
        if (isHu) return;
        for (const tok of toks(text)) auditGrammarWord(tok, taughtSet, extra, itemPath, lang);
      });
      continue;
    }

    // the mark item gives a finished sentence, and one of its words has to be
    // tapped, so there is neither a gap nor an option list in it.
    const isMark = item.kind === 'mark';
    if (isMark) {
      if (item.sentence?.includes('___')) p1.push({ path: itemPath, issue: 'mark item must not have a "___" blank' });
      if (!GRAMMAR_WORD_CLASSES.includes(item.target)) {
        p1.push({ path: itemPath, issue: `unknown mark target "${item.target}"` });
      }
      const words = markWords(item.sentence ?? '');
      const occurrences = words.filter((w) => w === normalize(item.answer ?? ''));
      const wanted = (item.answerIndex ?? 0) + 1;
      if (occurrences.length < wanted) {
        p1.push({ path: itemPath, issue: `mark answer "${item.answer}" not found in the sentence` });
      }
    } else {
      if (!item.sentence?.trim()) p1.push({ path: itemPath, issue: 'empty sentence' });
      else if (!item.sentence.includes('___')) p1.push({ path: itemPath, issue: 'sentence has no "___" blank' });
      if (!Array.isArray(item.options) || item.options.length < 2) p1.push({ path: itemPath, issue: 'needs >=2 options' });
      if (typeof item.correct !== 'number' || item.correct < 0 || item.correct >= (item.options?.length ?? 0)) {
        p1.push({ path: itemPath, issue: `correct index ${item.correct} out of range` });
      }
      if (Array.isArray(item.options)) {
        const seenOpts = new Set();
        for (const opt of item.options) {
          if (seenOpts.has(opt)) p1.push({ path: itemPath, issue: `duplicate option "${opt}"` });
          seenOpts.add(opt);
        }
        // A self-revealing item if the text of the correct answer
        // stands literally (as a whole word, not as part of another word, e.g.
        // "nos" in "nosotros") in the sentence outside the gap. The
        // object/indirect-object pronouns (lo/la/los/las/le/les/me/te/se/
        // nos/os) and the bare "no" are left out: these formally coincide
        // with determiners (e.g. pronombres-od "¿La mochila? La llevo
        // yo."), or negation is the subject of the lesson itself ("No, no como carne."),
        // this is the lesson's intended pattern, not an error.
        const correctText = item.options[item.correct];
        const correctNorm = norm(correctText ?? '');
        const restOfSentence = (item.sentence ?? '').replace('___', '');
        if (!isHu && correctText && !OBJECT_PRONOUN_WORDS.has(correctNorm) && toks(restOfSentence).includes(correctNorm)) {
          p1.push({ path: itemPath, issue: `self-revealing: correct answer "${correctText}" appears literally in the prompt` });
        }
      }
    }

    checkLangs(item.why, `${itemPath} why`);
    for (const opt of isMark ? [] : item.options ?? []) {
      if (opt === item.options[item.correct]) continue;
      if (!item.wrong?.[opt]) {
        p1.push({ path: itemPath, issue: `missing wrong[] explanation for option "${opt}"` });
      } else {
        checkLangs(item.wrong[opt], `${itemPath} wrong[${opt}]`);
      }
    }
    // The `wrong` keys of the mark item are words of the sentence: whatever is there must be given in both
    // languages, but it is not required to write one for every word (the screen has a
    // generic fallback text).
    for (const key of isMark ? Object.keys(item.wrong ?? {}) : []) {
      checkLangs(item.wrong[key], `${itemPath} wrong[${key}]`);
    }

    if (!isHu) {
      for (const tok of toks((item.sentence ?? '').replace('___', ''))) {
        auditGrammarWord(tok, taughtSet, extra, itemPath, lang);
      }
      for (const opt of item.options ?? []) {
        for (const tok of toks(opt)) auditGrammarWord(tok, taughtSet, extra, itemPath, lang);
      }
    }
    for (const ex of item.examples ?? []) {
      if (!isHu) for (const tok of toks(ex)) auditGrammarWord(tok, taughtSet, extra, itemPath, lang);
      checkLength(ex, topic.level, itemPath);
    }
    checkLength(item.sentence ?? '', topic.level, itemPath);

    // translation of the sentence (optional, written by scripts/grammar-translate.py): in both languages, and the learned
    // language side is the filled-in sentence itself (like tr.es === es for the why item).
    if (item.tr !== undefined) {
      checkLangs(item.tr, `${itemPath} tr`);
      const filled = isMark ? item.sentence : (item.sentence ?? '').replace('___', item.options?.[item.correct] ?? '');
      // hu: tr holds the English and Spanish translations of the Hungarian sentence (no hu side to compare).
      if (!isHu && normFilled(filled) !== normFilled(item.tr?.[lang])) {
        p1.push({ path: itemPath, issue: `tr.${lang} must equal the (filled) sentence` });
      }
    }
  }
  if (lang === 'es') auditTransformVariety(topic, filePath, path);
}

// ---------------------------------------------------------------------------
// Directory walkers
// ---------------------------------------------------------------------------

function jsonFilesIn(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith('.json'));
}

function runGrammar() {
  const base = join(ROOT, 'data/games/grammar');
  if (!existsSync(base)) return;
  for (const lang of readdirSync(base)) {
    const dir = join(base, lang);
    for (const file of jsonFilesIn(dir)) {
      const topic = JSON.parse(readFileSync(join(dir, file), 'utf8'));
      auditGrammarTopic(topic, `${lang}/${file}`, lang);
    }
  }
}

runGrammar();
if (vosotrosDebtSeen > 0) {
  p2.push({ path: 'grammar/es', issue: `${vosotrosDebtSeen} legacy drill items still name vosotros (scripts/audit-games-vosotros-debt.json)` });
}
if (transformDebtSeen > 0) {
  p2.push({ path: 'grammar/es', issue: `${transformDebtSeen} lessons still have unbalanced transform items (${TRANSFORM_DEBT_FILE})` });
}
for (const track of ['es', 'en']) {
  if (matchDebtSeen[track] > 0) {
    p2.push({ path: `grammar/${track}`, issue: `${matchDebtSeen[track]} legacy match items still pair whole sentences (${MATCH_DEBT_FILES[track]})` });
  }
}

// why items: the Hungarian/German overlays (data/games/grammar-hu|grammar-de/<course>/<lesson>.json, keyed by the English text)
// must not bring a parenthesis or bracket back; each course must stay below 45% unique-longest right options.
{
  const { overlayGiveaways, isUniqueLongestWhyOption, whyLengthIssue } = createRequire(import.meta.url)('./whyGiveaway.cjs');
  const info = [];
  for (const course of ['es', 'en', 'de', 'hu']) {
    const dir = join(ROOT, 'data', 'games', 'grammar', course);
    if (!existsSync(dir)) continue;
    let total = 0;
    let longest = 0;
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      const lesson = JSON.parse(readFileSync(join(dir, f), 'utf8'));
      const overlays = ['grammar-hu', 'grammar-de'].map((o) => join(ROOT, 'data', 'games', o, course, f)).filter((x) => existsSync(x)).map((x) => ({ name: x, map: JSON.parse(readFileSync(x, 'utf8')) }));
      for (const item of lesson.items ?? []) {
        if (item.kind !== 'why') continue;
        total += 1;
        if (isUniqueLongestWhyOption(item)) longest += 1;
        for (const ov of overlays) {
          for (const issue of overlayGiveaways(item, ov.map)) {
            p1.push({ path: `${ov.name.replace(ROOT, '')} item ${item.id}`, issue });
          }
        }
      }
    }
    if (total) info.push(`${course} ${((100 * longest) / total).toFixed(1)}%`);
    const issue = whyLengthIssue(longest, total);
    if (issue) p1.push({ path: `grammar/${course}`, issue });
  }
  console.log(`[gate <45%] why items whose right option is the unique longest one: ${info.join(', ')}`);
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

console.log(`audit-games: ${p1.length} P1, ${p2.length} P2`);
if (p1.length > 0) {
  console.log('\n--- P1 (must fix) ---');
  for (const issue of p1) console.log(`  [${issue.path}] ${issue.issue}`);
}
if (p2.length > 0) {
  console.log('\n--- P2 (reported) ---');
  for (const issue of p2) console.log(`  [${issue.path}] ${issue.issue}`);
}

process.exit(p1.length > 0 ? 1 : 0);
