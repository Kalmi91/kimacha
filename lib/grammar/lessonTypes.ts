// The lesson schema, with a block-based body and the two new task
// kinds (match, form). The structure is data, not made up from prose; every
// lesson looks like this (`GrammarTopicData = LessonV2`, lib/games/content.ts).
//
// `Level` and the gap/mark item types come from content.ts (where the old
// types keep their "body"), so there is no second place where the shape
// of a gap item is defined.

import type { Level } from '@/data/words';
import type { GrammarGapItem, GrammarMarkItem } from '../games/content';

// (the name is historical: the app has two content languages now, English and Spanish)
// A lesson field is written in English and Spanish; a Hungarian or German text may follow (optional), and every display falls
// back to English with `field[lang] ?? field.en`.
export type Lang4 = Record<'en' | 'es', string> & { hu?: string; de?: string };

/**
 * The language a lesson is explained in: the learner's own (the pair's source). `en` / `es` are authored in every lesson,
 * `hu` / `de` come from the sidecar overlays (lib/grammar/overlay.ts); read a text as `field[contentLang] ?? field.en`.
 */
export type ContentLang = 'en' | 'es' | 'hu' | 'de';

// The tenses of the tense drill (8 + the 4 added later). The order here is the
// source of TENSE_IDS, do not swap it.
export type TenseId =
  | 'presente'
  | 'indefinido'
  | 'imperfecto'
  | 'perfecto'
  | 'futuro-simple'
  | 'ir-a'
  | 'condicional'
  | 'subjuntivo-presente'
  | 'imperativo-negativo'
  | 'pluscuamperfecto'
  | 'subjuntivo-perfecto'
  | 'futuro-condicional-perfecto'
  // Spanish sentence rewrites that are not a change of tense (number, voice, one sentence out of two ...)
  | 'singular'
  | 'plural'
  | 'afirmativa'
  | 'negativa'
  | 'activa'
  | 'pasiva'
  | 'se'
  | 'subjuntivo-imperfecto'
  | 'dos-frases'
  | 'una-frase'
  | 'oracion'
  | 'infinitivo'
  | 'gerundio'
  | 'participio'
  | 'sustantivo'
  | 'pronombre'
  | 'neutra'
  | 'enfasis'
  // English lessons (E195): the forms a sentence is rewritten between
  | 'en-statement'
  | 'en-negative'
  | 'en-question'
  | 'en-i-you-we-they'
  | 'en-he-she-it';

export const TENSE_IDS: readonly TenseId[] = [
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
  'singular',
  'plural',
  'afirmativa',
  'negativa',
  'activa',
  'pasiva',
  'se',
  'subjuntivo-imperfecto',
  'dos-frases',
  'una-frase',
  'oracion',
  'infinitivo',
  'gerundio',
  'participio',
  'sustantivo',
  'pronombre',
  'neutra',
  'enfasis',
  'en-statement',
  'en-negative',
  'en-question',
  'en-i-you-we-they',
  'en-he-she-it',
];

// The tense name shown on the badge; `es` is the Spanish grammatical term, the others
// are the everyday name (as in the syllabus topic titles).
export const TENSE_NAMES: Record<TenseId, Lang4> = {
  presente: { en: 'present tense', es: 'Presente', hu: 'jelen idő', de: 'Präsens' },
  indefinido: { en: 'preterite', es: 'Pretérito perfecto simple', hu: 'befejezett múlt', de: 'Indefinido (abgeschlossene Vergangenheit)' },
  imperfecto: { en: 'imperfect', es: 'Pretérito imperfecto', hu: 'folyamatos múlt', de: 'Imperfecto (andauernde Vergangenheit)' },
  perfecto: { en: 'present perfect', es: 'Pretérito perfecto compuesto', hu: 'összetett múlt', de: 'Perfekt' },
  'futuro-simple': { en: 'simple future', es: 'Futuro simple', hu: 'egyszerű jövő idő', de: 'Futur I' },
  'ir-a': { en: '"ir a" future', es: 'Ir a + infinitivo', hu: '„ir a” jövő idő', de: '„ir a“-Futur' },
  condicional: { en: 'conditional', es: 'Condicional simple', hu: 'feltételes mód', de: 'Konditional' },
  'subjuntivo-presente': {
    en: 'present subjunctive',
    es: 'Presente de subjuntivo',
    hu: 'jelen idejű kötőmód',
    de: 'Subjuntivo (Präsens)',
  },
  'imperativo-negativo': { en: 'negative imperative', es: 'Imperativo negativo', hu: 'tagadó felszólító mód', de: 'verneinter Imperativ' },
  pluscuamperfecto: { en: 'past perfect', es: 'Pretérito pluscuamperfecto', hu: 'régmúlt', de: 'Plusquamperfekt' },
  'subjuntivo-perfecto': {
    en: 'present perfect subjunctive',
    es: 'Pretérito perfecto de subjuntivo',
    hu: 'összetett múlt idejű kötőmód',
    de: 'Subjuntivo (Perfekt)',
  },
  'futuro-condicional-perfecto': {
    en: 'future perfect and conditional perfect',
    es: 'Futuro perfecto y condicional perfecto',
    hu: 'befejezett jövő idő és feltételes múlt',
    de: 'Futur II und Konditional II',
  },
  singular: { en: 'singular', es: 'singular', hu: 'egyes szám', de: 'Singular' },
  plural: { en: 'plural', es: 'plural', hu: 'többes szám', de: 'Plural' },
  afirmativa: { en: 'affirmative form', es: 'forma afirmativa', hu: 'állító alak', de: 'bejahte Form' },
  negativa: { en: 'negative form', es: 'forma negativa', hu: 'tagadó alak', de: 'verneinte Form' },
  activa: { en: 'active voice', es: 'voz activa', hu: 'cselekvő alak', de: 'Aktiv' },
  pasiva: { en: 'passive voice with ser', es: 'voz pasiva con ser', hu: 'szenvedő alak (ser)', de: 'Passiv mit ser' },
  se: { en: 'form with se', es: 'forma con se', hu: 'se-szerkezet', de: 'Form mit se' },
  'subjuntivo-imperfecto': { en: 'imperfect subjunctive', es: 'Pretérito imperfecto de subjuntivo', hu: 'múlt idejű kötőmód', de: 'Subjuntivo (Imperfekt)' },
  'dos-frases': { en: 'form with two sentences', es: 'dos frases', hu: 'két mondat', de: 'zwei Sätze' },
  'una-frase': { en: 'form of one sentence', es: 'una sola frase', hu: 'egyetlen mondat', de: 'ein einziger Satz' },
  oracion: { en: 'form with a full clause', es: 'oración con verbo conjugado', hu: 'ragozott igés mondatrész', de: 'Form mit konjugiertem Verb' },
  infinitivo: { en: 'form with an infinitive', es: 'forma con infinitivo', hu: 'főnévi igeneves alak', de: 'Form mit Infinitiv' },
  gerundio: { en: 'form with a gerund', es: 'forma con gerundio', hu: 'gerundiumos alak', de: 'Form mit Gerundium' },
  participio: { en: 'form with a participle', es: 'forma con participio', hu: 'melléknévi igeneves alak', de: 'Form mit Partizip' },
  sustantivo: { en: 'form with a noun', es: 'forma con sustantivo', hu: 'főneves alak', de: 'Form mit Substantiv' },
  pronombre: { en: 'form with a pronoun', es: 'forma con pronombre', hu: 'névmásos alak', de: 'Form mit Pronomen' },
  neutra: { en: 'neutral form', es: 'forma neutra', hu: 'semleges alak', de: 'neutrale Form' },
  enfasis: { en: 'emphatic form', es: 'forma enfática', hu: 'nyomatékos alak', de: 'betonte Form' },
  'en-statement': { en: 'statement', es: 'afirmación', hu: 'állító mondat', de: 'Aussagesatz' },
  'en-negative': { en: 'negative sentence', es: 'negación', hu: 'tagadó mondat', de: 'verneinter Satz' },
  'en-question': { en: 'question', es: 'pregunta', hu: 'kérdő mondat', de: 'Fragesatz' },
  'en-i-you-we-they': { en: 'I / you / we / they', es: 'I / you / we / they', hu: 'I / you / we / they', de: 'I / you / we / they' },
  'en-he-she-it': { en: 'he / she / it', es: 'he / she / it', hu: 'he / she / it', de: 'he / she / it' },
};

// A Spanish sentence + translation; `es` is the sentence itself (or a paraphrase of it when
// the block point is not itself a sentence but the description of a phenomenon).
// Field convention for an English target language (es->en direction): `ExamplePair.es` and
// `WhyItem.es` hold the sentence in the LEARNED language (English), `tr` holds the translations
// (tr.en === the sentence itself); `MatchItem.pairs` {es, en} stays literal (es = Spanish,
// en = English), the renderer picks the learned-language side by learnedLang.
export interface ExamplePair {
  es: string;
  tr: Lang4;
  // optional: `es` with the changed letters in square brackets ("S[i]guió el camino."),
  // drawn highlighted; brackets removed it equals `es`.
  mark?: string;
}

// One column of a word-form table (persons x words). Not a Lang4 (it has `verb`), so the overlays leave it alone:
// the meanings of all learner languages of the course are authored here.
export interface FormColumn {
  /** The dictionary word the forms come from, in the learned language. */
  verb: string;
  /** The bold header line is the table's own (localized) header text, not `verb` ("short form"). */
  head?: boolean;
  /** A learned-language qualifier under the verb ("indefinido", "+ a kutyát"). */
  note?: string;
  /** The stem, where it cannot be derived from `verb`. */
  stem?: string;
  // the meaning, per learner language of the course
  en?: string;
  es?: string;
  hu?: string;
  de?: string;
}

/** A word in the learned language with its meaning. */
export type LessonBlock =
  | { kind: 'text'; text: Lang4 }
  // `noExamples`: the points are short rules on their own, every `examples` is an empty array on purpose (never missing:
  // installed apps read the array without a fallback).
  | { kind: 'list'; title?: Lang4; noExamples?: boolean; items: { text: Lang4; examples: ExamplePair[] }[] }
  | {
      kind: 'table';
      id: string;
      title: Lang4;
      header: Lang4[];
      rows: string[][];
      // optional, same shape as `rows`: a cell is '' (no change in that form) or the form with
      // the changed letters in square brackets ("s[i]guió"). Display only, never read as an answer.
      marks?: string[][];
      // set on a word-form table: one entry per word column, it is drawn as a persons x words table
      // (components/grammar/FormTable.tsx). With `formsByRow` the rows are the words and the header the
      // persons; the screen turns it around.
      forms?: FormColumn[];
      formsByRow?: boolean;
      // english prompt per cell (rows x verb-columns, same shape as
      // `rows` minus the person column), for the table-deck's "translate the
      // English sentence" mode; a table without it keeps the person·verb prompt.
      enPrompt?: string[][];
      // the table stays in the lesson reference and the word deck, but gives no table-deck cards (FB518-519).
      noTableDeck?: boolean;
      // consecutive `verbChips` tables are ONE card, their verbs are chips (components/grammar/VerbChipsTable.tsx); an older app ignores it and draws the plain tables.
      verbChips?: boolean;
    }
  | {
      kind: 'usage';
      title?: Lang4;
      // the points are tappable chips of one card (components/grammar/TapUsage.tsx); an older app ignores it and draws the list.
      tap?: boolean;
      // `word` = the chip text of a point (the signal word), used with `tap`.
      points: { text: Lang4; word?: string; examples: ExamplePair[] }[];
    }
  | {
      kind: 'contrast';
      title?: Lang4;
      // the pairs are tappable chips of one card (components/grammar/TapUsage.tsx); an older app ignores it and draws the list.
      tap?: boolean;
      // `aText` / `bText` = what `a` / `b` means, shown under the form in the tapped view.
      pairs: { a: string; b: string; aText?: Lang4; bText?: Lang4; note: Lang4; examples: ExamplePair[] }[];
      confusables?: string;
    }
  | { kind: 'tip'; text: Lang4 }
  // the board of the letters and the sound lessons behind it (components/grammar/sounds/SoundBoard.tsx,
  // data/grammar/sounds-<lang>.json). An older app ignores the block.
  | { kind: 'sounds'; id: string; title: Lang4 }
  // a "practice these tables" button (app/grammar/[topic].tsx): the table deck with only the cells of the named tables
  // (their `id`s), progress kept apart from the full-lesson deck. Put right after the last of its tables.
  | { kind: 'tableDrill'; tables: string[] };

// Matching, English <-> Spanish.
export interface MatchItem {
  kind: 'match';
  id: string;
  pairs: { es: string; en: string }[]; // 5-6 pairs
}

// Conjugation drill; the `table` field refers to the id of one of the body's `table`
// blocks (the possible forms come from there).
export interface FormItem {
  kind: 'form';
  id: string;
  verb: string;
  person: string;
  answer: string;
  // further accepted forms (where two forms are correct: hablara / hablase).
  accept?: string[];
  table: string; // id of one of the body's `table` blocks
  tense?: { from: TenseId; to: TenseId };
  // legacy: the old one-line hint of the level test. It is no longer shown (the question `q` replaced it, FB642-646);
  // the items that still have it wait for their own `q`.
  ask?: Lang4;
  // optional: the whole question of the level test as ONE properly written sentence ("What is the indirect object pronoun
  // for él / usted?"); when it exists the level test shows only it. Without it a question is generated from verb, person
  // and table (lib/grammar/resultDetail.ts, formTask). It must not contain the answer.
  q?: Lang4;
  // optional: a typical wrong typed answer -> why it is wrong ({en, es}); the level test's result card looks the
  // typed answer up here (lowercase, accents removed). Where it is missing the card shows the table and the rule.
  wrong?: Record<string, Record<string, string>>;
  // optional: example sentences in the lesson's target language shown after the answer; `*...*` marks the form to highlight.
  examples?: string[];
}

// "Why this sentence": the
// learner does not pick the missing word but WHICH RULE makes the
// sentence the way it is (e.g. "Soy profesor." -> "occupation / identity").
export interface WhyItem {
  kind: 'why';
  id: string;
  es: string; // the sentence in Spanish, e.g. "Soy profesor."
  // the exact part of the sentence the question is about (e.g. "perro",
  // can be several words: "está cansado"); it must appear in the
  // `es` field at a word boundary, see lib/grammar/whyTarget.ts.
  target?: string;
  tr: Lang4; // translation of the sentence; tr.es === es, uniform for the read-aloud
  // optional: the right answer in one or two plain sentences, without grammar terms where possible; shown after the answer (FB913).
  because?: Lang4;
  options: { text: Lang4; wrong?: Lang4 }[]; // 3 rule names; `wrong` is mandatory on the incorrect options
  correctIndex: number;
  tense?: { from: TenseId; to: TenseId };
}

// the item kind of the tense drill, sentence rewriting from one tense into
// another. The `wordIds` refer to the sentence's cards; this drives
// the unlock.
export interface TransformItem {
  kind: 'transform';
  id: string;
  tense: { from: TenseId; to: TenseId };
  prompt: Lang4;
  answer: string;
  accept?: string[];
  wordIds: string[];
  why: Lang4;
}

// three new task kinds, FOR NOW only in two
// lessons, marked `trial: true` so the developer can try them out and approve them; trial items
// do not count toward the lesson % and are left out of the lesson test.

/** Error finder: the sentence contains one typical mistake; the learner taps the wrong word, then picks the right fix from 3 options. */
export interface SpotItem {
  kind: 'spot';
  id: string;
  trial?: boolean;
  /** The faulty sentence, split by spaces into tappable words (punctuation is part of the word). */
  es: string;
  /** Index of the faulty word in the sentence (0-based). */
  wrongIndex: number;
  /** 3 correction options; the empty text means deleting the word. */
  options: string[];
  correctIndex: number;
  /** Short explanation in both content languages. */
  explain: Lang4;
  /** Translation of the CORRECT sentence. */
  tr: Lang4;
}

/** Word order: the sentence in the interface language on top, the shuffled Spanish word tiles below; tapping puts them in order. */
export interface OrderItem {
  kind: 'order';
  id: string;
  trial?: boolean;
  /** The sentence in the interface language. */
  prompt: Lang4;
  /** The correct Spanish sentence (the tiles are made from its words). */
  es: string;
  /** Further correct sentences made of the same words in another order; never shown (the answer shown stays `es`). */
  accept?: string[];
  /** Unneeded tiles that are always in the bank (e.g. the sibling verb form, rows 820-821); at most 2, each a word of
   *  another sentence of the lesson. The rest of the 2 or 3 unneeded tiles is picked as usual (lib/grammar/orderTiles.ts). */
  traps?: string[];
}

/** Dictation: the sentence is played (replayable, also slower), the learner types it in. */
export interface DictationItem {
  kind: 'dictation';
  id: string;
  trial?: boolean;
  es: string;
  /** Translation of the sentence, shown after the answer. */
  tr: Lang4;
}

/** Sentence writing: the sentence in the learner's language on top, the learner types the whole sentence in the learned language. */
export interface WriteItem {
  kind: 'write';
  id: string;
  trial?: boolean;
  /** The sentence to write, in the content languages. */
  prompt: Lang4;
  /** The correct sentence. */
  es: string;
  /** Further accepted forms: another natural word order or wording that is also right for the prompt. Never shown. */
  accept?: string[];
  /** Short explanation of the rule, shown after the answer. */
  why: Lang4;
}

/** Open cloze: a short text with gaps (`___`), no options; the learner types every gap. One item = one text, right only if every gap is right. */
export interface ClozeItem {
  kind: 'opencloze';
  id: string;
  trial?: boolean;
  /** The text with one `___` per gap. */
  text: string;
  /** The right word per gap, in order (as many as `___` in `text`). */
  answers: string[];
  /** Further accepted forms per gap (same index as `answers`), never shown. */
  accept?: string[][];
  /** Translation of the whole text. */
  tr: Lang4;
  /** Short explanation of the rule, shown after the answer. */
  why: Lang4;
}

/** Error correction: find the wrong word (tap), then TYPE the fix (the `spot` kind picks the fix from options instead). */
export interface FixItem {
  kind: 'fix';
  id: string;
  trial?: boolean;
  /** The faulty sentence, split by spaces into tappable words. */
  es: string;
  /** Index of the faulty word (0-based). */
  wrongIndex: number;
  /** The word that replaces the faulty one (not empty: a deletion is a `spot` item). */
  answer: string;
  /** Further accepted fixes, never shown. */
  accept?: string[];
  explain: Lang4;
  /** Translation of the CORRECT sentence. */
  tr: Lang4;
}

/** Word bank: the given word (in its base form) goes into the sentence in the right, agreed form; the learner types it. */
export interface BankItem {
  kind: 'bank';
  id: string;
  trial?: boolean;
  /** The words offered (base forms), shown above the sentence. */
  bank: string[];
  /** The sentence with ONE `___`. */
  es: string;
  /** The bank word this sentence needs (must be in `bank`). */
  word: string;
  /** The word in its agreed form. */
  answer: string;
  accept?: string[];
  /** Translation of the completed sentence. */
  tr: Lang4;
  why: Lang4;
}

/** Typed noun form: article + plural ("la ciudad" -> "las ciudades"); the learner types the whole form. */
export interface NounItem {
  kind: 'noun';
  id: string;
  trial?: boolean;
  /** The given form, e.g. "la ciudad". */
  base: string;
  /** What is asked, e.g. plural. */
  ask: Lang4;
  /** The right form with the article, e.g. "las ciudades". */
  answer: string;
  accept?: string[];
  why: Lang4;
}

export interface LessonV2 {
  schema: 2;
  topic: string;
  level: Level;
  title: Lang4;
  body: LessonBlock[];
  speak: Lang4; // text written for the read-aloud, the Spanish stretches between «...»
  glossary?: { word: string; gloss: Lang4 }[];
  items: (GrammarGapItem | GrammarMarkItem | MatchItem | FormItem | WhyItem | TransformItem | SpotItem | OrderItem | DictationItem | WriteItem | ClozeItem | FixItem | BankItem | NounItem)[];
  focusTopic?: string; // word topic whose cards belong to the lesson's word set alongside the transform words
  noWordDeck?: boolean; // this lesson has no "Practice the words" deck (switches off the automatic word deck)
  deckPrompts?: { hu?: Record<string, string>; de?: Record<string, string> }; // table-deck prompts by cell id, never in the lesson JSON: laid over it from the sidecars (lib/grammar/overlay.ts)
}
