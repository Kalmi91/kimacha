// The data behind the level test's result card (FB576-581, FB588, FB589): a readable form task, the translation, the
// "why not the others" texts, the table with the asked cell, the rule and the typed-mistake lookup. Pure, no React.
// lessonTest.ts calls these from `toQuestion`; every field is optional and the other screens ignore them.

import type { ContentLang, LessonBlock, FormItem, Lang4 } from '@/lib/grammar/lessonTypes';
import { formModel, type FormModel } from '@/lib/grammar/formTable';
import { currentLanguage, t } from '@/lib/i18n';
import { formTenseCue } from '@/lib/grammar/formTenseCue';

type TableBlock = Extract<LessonBlock, { kind: 'table' }>;
type Pick = (l: Record<string, string>) => string;

export interface ResultTable {
  title: string;
  header: string[];
  rows: string[][];
  /** The asked cell (row and column inside `rows`). */
  hl?: { row: number; col: number };
  /** Set on a word-form table: the same cut, drawn as the lesson draws it (`hl` of `form` counts word columns only). */
  form?: { model: FormModel; lang: string; hl: { row: number; col: number } };
}

export interface QuestionDetail {
  /** The filled sentence with the right word to show in green (gap and mark items). */
  filled?: { before: string; word: string; after: string };
  /** The translation, absent when it equals the sentence. */
  tr?: string;
  /** "Why this sentence" items: the right answer in plain words (FB913). */
  because?: string;
  /** Two example sentences of the rule (gap and mark items), for the Practice rule box. */
  examples?: string[];
  /** One entry per wrong option that has a text. */
  whyNot?: { option: string; text: string }[];
  /** Form items: the table (the asked person's column, or only the asked row) with the asked cell. */
  table?: ResultTable;
  /** Form items: the nearest text or tip block before the table in the lesson body. */
  rule?: string;
  /** Form items: what to say about a typed answer (the item's own `wrong` text, or which other form it is); null for none. */
  explainTyped?: (typed: string) => string | null;
}

/** Lowercase, accents and extra spaces removed: the key of the typed-mistake lookup. */
export const normTyped = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** How many accent marks a text has. */
const accentMarks = (s: string): number => (s.normalize('NFD').match(/[̀-ͯ]/g) ?? []).length;

const PERSON_HEADER = /^(person|persona|pronoun|pronombre)$/i;

/** A verb table: its first column is the person. */
export const isPersonTable = (table: TableBlock): boolean => {
  const h = table.header[0];
  return !!h && (PERSON_HEADER.test(h.en ?? '') || PERSON_HEADER.test(h.es ?? ''));
};

/** The column a form item asks: the header named by `verb` (the schema's rule), else a looser match, else the 2nd column of a 2-column table; -1 if none. */
export function askedColumn(table: TableBlock, verb: string): number {
  const cols = table.header.map((h) => Object.values(h));
  const same = (v: string) => cols.findIndex((vals, ci) => ci > 0 && vals.includes(v));
  let ci = same(verb);
  if (ci < 0) ci = cols.findIndex((vals, c) => c > 0 && vals.some((v) => v.startsWith(`${verb} (`) || v.endsWith(`(${verb})`)));
  if (ci < 0 && cols.length === 2) ci = 1;
  return ci;
}

const lowerFirst = (s: string) => (s.length > 1 && s[1] === s[1].toLowerCase() ? s[0].toLowerCase() + s.slice(1) : s);

export interface FormTask {
  /** The whole question: the one thing the level test shows above the input (FB642-646). */
  question: string;
  /** FB861: the grammar term as it stands inside `question` ("superlative"), for a tappable definition; absent when the question has no term of the item. */
  termText?: string;
}

/** The question of a form item: the item's own `q`, else one sentence generated from its verb, person and table. */
export function formTask(item: FormItem, table: TableBlock | undefined, pick: Pick): FormTask {
  if (item.q) {
    const question = pick(item.q);
    const ci = table && !isPersonTable(table) ? askedColumn(table, item.verb) : -1;
    const asked = table && ci > 0 ? pick(table.header[ci]) : undefined;
    const termText = asked && [asked, lowerFirst(asked)].find((text) => question.includes(text));
    return termText ? { question, termText } : { question };
  }
  const s = t().levelTest;
  // a sentence as the person (a gap in a sentence) must not end the question with ".?"
  const person = item.person.replace(/[.!?]+$/, '');
  if (!table || isPersonTable(table)) {
    const headerCell = table ? table.header.find((h) => h.es === item.verb) : undefined;
    const localized = headerCell ? pick(headerCell) : undefined;
    const verbLabel = localized && localized !== item.verb ? `${item.verb} (${localized})` : item.verb;
    // FB700 + FB705: a tense form item names the asked tense in everyday words and gives a sample sentence with a time adverb
    const cue = formTenseCue(item, pick);
    if (cue) return { question: `${s.formQuestionTense(cue.label, verbLabel, person)}\n${cue.sentence}`, termText: verbLabel };
    return { question: s.formQuestionVerb(verbLabel, person), termText: verbLabel };
  }
  const ci = askedColumn(table, item.verb);
  // the cell is not a row of the table (or the column is unknown): verb and person are all there is to ask about
  if (ci < 0 || !table.rows.some((r) => r[0] === item.person)) return { question: s.formQuestionVerb(item.verb, person) };
  const asked = pick(table.header[ci]);
  // German nouns keep their capital letter
  const askedShown = currentLanguage() === 'de' ? asked : lowerFirst(asked);
  return { question: s.formQuestionColumn(askedShown, person, pick(table.title)), termText: askedShown };
}

/** The nearest text or tip block before the table, or undefined. */
export function ruleBefore(body: LessonBlock[], table: TableBlock, pick: Pick): string | undefined {
  for (let i = body.indexOf(table) - 1; i >= 0; i--) {
    const b = body[i];
    if (b.kind === 'text' || b.kind === 'tip') return pick(b.text);
  }
  return undefined;
}

/**
 * The part of a word-form table the result card shows: the asked word's column with the persons of `shownRows`, or,
 * when the table's rows are not persons, the asked row. Undefined for a reference table.
 */
function formCut(table: TableBlock, shownRows: number[] | null, ri: number, ci: number, contentLang: ContentLang, learnedLang: string): ResultTable['form'] {
  const model = formModel(table, contentLang, learnedLang);
  if (!model) return undefined;
  // the rows of the model (persons) and its columns (words), and which of them was asked
  const [person, word] = table.formsByRow ? [ci - 1, ri] : [ri, ci - 1];
  const persons = table.formsByRow ? model.persons.map((_, i) => i) : (shownRows ?? [ri]);
  const words = table.formsByRow || shownRows ? [word] : model.columns.map((_, i) => i);
  return {
    lang: learnedLang,
    model: {
      marked: model.marked,
      corner: model.corner,
      persons: persons.map((p) => model.persons[p]),
      columns: words.map((w) => ({ ...model.columns[w], cells: persons.map((p) => model.columns[w].cells[p]) })),
    },
    hl: { row: persons.indexOf(person), col: words.indexOf(word) },
  };
}

/** The result data of a form item. */
export function formDetail(item: FormItem, table: TableBlock | undefined, body: LessonBlock[], pick: Pick, learnedLang = '', contentLang: ContentLang = 'en'): QuestionDetail {
  if (!table) return {};
  const detail: QuestionDetail = { rule: ruleBefore(body, table, pick) };
  const ci = askedColumn(table, item.verb);
  const ri = table.rows.findIndex((r) => r[0] === item.person);
  // the Mexican norm has no vosotros: such a row is not shown on the result card in Spanish
  const shown = learnedLang === 'es' ? table.rows.filter((r) => !/vosotr/i.test(r[0])) : table.rows;
  const title = pick(table.title);
  if (ri >= 0 && ci >= 0) {
    detail.table = isPersonTable(table)
      ? {
          title,
          header: [pick(table.header[0]), pick(table.header[ci])],
          rows: shown.map((r) => [r[0], r[ci]]),
          hl: { row: shown.findIndex((r) => r[0] === item.person), col: 1 },
        }
      : { title, header: table.header.map((h) => pick(h)), rows: [table.rows[ri]], hl: { row: 0, col: ci } };
    const shownRows = isPersonTable(table) ? table.rows.flatMap((r, i) => (shown.includes(r) ? [i] : [])) : null;
    if (ci > 0) detail.table!.form = formCut(table, shownRows, ri, ci, contentLang, learnedLang);
  }
  // the item's own texts: looked up with the accents kept first ("tú gusta" is not "tu gusta"), then accent-free
  const wrongExact = new Map<string, string>();
  const wrong = new Map<string, { text: string; marks: number }>();
  for (const [typed, texts] of Object.entries(item.wrong ?? {})) {
    const text = pick(texts);
    if (!text) continue;
    wrongExact.set(typed.toLowerCase().replace(/\s+/g, ' ').trim(), text);
    wrong.set(normTyped(typed), { text, marks: accentMarks(typed) });
  }
  detail.explainTyped = (typed) => {
    const key = normTyped(typed);
    if (key === '') return null;
    const exact = wrongExact.get(typed.toLowerCase().replace(/\s+/g, ' ').trim());
    if (exact) return exact;
    // accent-free: a forgotten accent still finds the text, an accent the key does not have does not ("mí" is not "mi")
    const own = wrong.get(key);
    if (own && accentMarks(typed) <= own.marks) return own.text;
    // what was typed is another cell of the same table: say which form it is
    for (const row of table.rows) {
      for (let c = 1; c < row.length; c++) {
        if (normTyped(row[c]) === key && normTyped(row[c]) !== normTyped(item.answer)) {
          return t().levelTest.otherForm(`${row[0]} · ${pick(table.header[c])}`);
        }
      }
    }
    return null;
  };
  return detail;
}

/** The translation to show, none when it only repeats the sentence (or the line already shown). */
export function trText(tr: Lang4 | undefined, pick: Pick, ...same: (string | undefined)[]): string | undefined {
  if (!tr) return undefined;
  const text = pick(tr);
  if (!text) return undefined;
  const key = normTyped(text);
  return same.some((x) => x !== undefined && normTyped(x) === key) ? undefined : text;
}

/** The wrong options of a choice item with their texts, in the shown order. */
export function whyNotOf(options: string[], correctIndex: number, textOf: (option: string, index: number) => string | undefined) {
  const out: { option: string; text: string }[] = [];
  options.forEach((option, i) => {
    if (i === correctIndex) return;
    const text = textOf(option, i);
    if (text) out.push({ option, text });
  });
  return out.length > 0 ? out : undefined;
}

/**
 * FB914: an explanation without its tail that only repeats the right sentence ("...; correctly: Hoy no hay ninguna clase."),
 * because the card shows that sentence anyway. The label may be one or two words; any other ending stays.
 */
export function withoutRepeat(text: string, ...shown: (string | undefined)[]): string {
  const key = (x: string) => bare(x.replace(/\s+/g, ' ').trim());
  // an example in brackets at the end that is a piece (two words or more) of what stands above
  const end = /^(.*\S)\s+\(([^()]+ [^()]+)\)\.?$/su.exec(text);
  const example = end ? key(end[2]) : '';
  if (end && example !== '' && shown.some((x) => x !== undefined && ` ${key(x)} `.includes(` ${example} `))) return `${end[1]}.`;
  const m = /^(.*\S)\s*[;.,]\s*[^\s;:.,]+(?: [^\s;:.,]+)?:\s+(\S.*)$/su.exec(text);
  if (!m) return text;
  const tail = key(m[2]);
  return tail !== '' && shown.some((x) => x !== undefined && key(x) === tail) ? `${m[1].replace(/[;,]$/, '')}.` : text;
}

/** The sentence cut at the n-th occurrence of `word` (mark items), or null if it is not there. */
export function splitAtWord(sentence: string, word: string, nth = 0): { before: string; word: string; after: string } | null {
  let from = -1;
  for (let k = 0; k <= nth; k++) {
    from = sentence.indexOf(word, from + 1);
    if (from < 0) return null;
  }
  return { before: sentence.slice(0, from), word, after: sentence.slice(from + word.length) };
}

export interface DiffWord {
  w: string;
  diff: boolean;
}

const bare = (w: string) => w.toLowerCase().replace(/^[.,;:!?¿¡"«»(]+|[.,;:!?¿¡"«»)]+$/g, '');

/** Marks the words of two answers that differ (same position when they have as many words, else the words the other lacks). */
export function diffWords(typed: string, right: string): { typed: DiffWord[]; right: DiffWord[] } {
  const a = typed.split(/\s+/).filter(Boolean);
  const b = right.split(/\s+/).filter(Boolean);
  if (a.length === b.length) {
    return {
      typed: a.map((w, i) => ({ w, diff: bare(w) !== bare(b[i]) })),
      right: b.map((w, i) => ({ w, diff: bare(w) !== bare(a[i]) })),
    };
  }
  const ina = new Set(a.map(bare));
  const inb = new Set(b.map(bare));
  return { typed: a.map((w) => ({ w, diff: !inb.has(bare(w)) })), right: b.map((w) => ({ w, diff: !ina.has(bare(w)) })) };
}
