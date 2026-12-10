// A word-form table (persons x words) as the screen draws it, and how many of its columns fit side by side.
// Pure, no React; the look is in components/grammar/FormTable.tsx.
import type { ContentLang, FormColumn, Lang4, LessonBlock } from './lessonTypes';
import { isConjugationTable, splitStemEnding, verbClassOf } from './tableShape';

type TableBlock = Extract<LessonBlock, { kind: 'table' }>;

export interface FormCell {
  form: string;
  mark?: string;
}

export interface FormViewColumn {
  /** The dictionary word, for the colouring of the cells. */
  verb: string;
  stem?: string;
  /** Learned-language words the cells repeat. */
  constant?: string;
  title: string;
  note?: string;
  meaning?: string;
  /** "-ar" / "-er" / "-ir" on a table whose every form is regular. */
  ending?: string;
  cells: FormCell[];
}

export interface FormModel {
  persons: string[];
  columns: FormViewColumn[];
  /** The first header when it says more than "Person" or "Pronoun" ("Who → whom"): shown in the corner. */
  corner?: string;
  /** The table has hand marks (`marks`). */
  marked: boolean;
}

const localized = (text: Lang4, contentLang: ContentLang) => text[contentLang] ?? text.en;

/** "ő (his, her)" -> "ő": a person header without its translation. */
const bare = (label: string) => label.replace(/\s*\([^)]*\)\s*$/, '');

/** The verb class tags, only when every form of the table is a regular one. */
function endingTags(columns: FormViewColumn[]): void {
  const regular = columns.every((c) => c.cells.every((cell) => splitStemEnding(cell.form, c.verb) !== null));
  if (!regular) return;
  for (const c of columns) {
    const cls = verbClassOf(c.verb);
    if (cls) c.ending = `-${cls}`;
  }
}

/** The view of a table block, or null when it is not a word-form table (it then stays a reference grid). */
export function formModel(block: TableBlock, contentLang: ContentLang, learnedLang: string): FormModel | null {
  const { header, rows, marks } = block;
  // a conjugation table without `forms` is drawn the same way, only without meanings
  const specs: FormColumn[] | undefined =
    block.forms ?? (isConjugationTable(header, rows) ? header.slice(1).map((h) => ({ verb: h.es })) : undefined);
  if (!specs) return null;
  const byRow = !!block.formsByRow;
  const persons = byRow ? header.slice(1).map((h) => bare(h.en)) : rows.map((r) => r[0]);
  const columns = specs.map((spec, i): FormViewColumn => {
    const cell = (r: number, c: number): FormCell => ({ form: rows[r][c], mark: marks?.[r]?.[c] || undefined });
    return {
      verb: spec.verb,
      stem: spec.stem,
      constant: spec.note,
      title: spec.head && !byRow ? localized(header[i + 1], contentLang) : spec.verb,
      note: spec.note,
      meaning: spec[contentLang] ?? spec.en,
      cells: byRow ? persons.map((_, p) => cell(i, p + 1)) : persons.map((_, p) => cell(p, i + 1)),
    };
  });
  if (learnedLang === 'es') endingTags(columns);
  const corner = /^(person|pronoun)$/i.test(header[0].en.trim()) ? undefined : localized(header[0], contentLang);
  return { persons, columns, corner, marked: !!marks };
}

/**
 * The column of every word drawn in the word-form tables of a lesson body, lower-case ("siguió" -> 3), so a marked
 * example can take its verb's colour. A word met again keeps the column it had first.
 */
export function formColumnsOf(blocks: LessonBlock[], contentLang: ContentLang, learnedLang: string): Map<string, number> {
  const columns = new Map<string, number>();
  for (const block of blocks) {
    const model = block.kind === 'table' ? formModel(block, contentLang, learnedLang) : null;
    model?.columns.forEach((column, ci) => {
      for (const cell of column.cells) {
        for (const word of cell.form.toLowerCase().split(/\s+/)) {
          if (word && !columns.has(word)) columns.set(word, ci);
        }
      }
    });
  }
  return columns;
}

// ---- layout

export const FORM_MAX_COLUMNS = 4;
const FONT_SIZES = [16, 15, 14, 13];
export const CELL_PAD = 4;
export const PERSON_PAD = 6;
const PERSON_MAX = 112;

/** Rough width of a text in em (system sans-serif). */
function emWidth(text: string): number {
  let w = 0;
  for (const ch of text) {
    if ('iíìjlI.,:;\'’|!'.includes(ch)) w += 0.28;
    else if ('ftr()[]-/ '.includes(ch)) w += 0.36;
    else if ('mwMW'.includes(ch)) w += 0.86;
    else if (ch !== ch.toLowerCase()) w += 0.68;
    else w += 0.56;
  }
  return w;
}

const widest = (parts: string[], px: number) => Math.ceil(parts.reduce((max, p) => Math.max(max, emWidth(p)), 0) * px);

/** The places a label may break: at spaces and after a "/". */
const breakable = (label: string) => label.split(/\s+|(?<=\/)/).filter(Boolean);

/** A label broken after its "/" into lines no wider than `max` ("ellos/ellas/" + "ustedes"). */
export function wrapSlashes(label: string, max: number, px: number): string {
  if (emWidth(label) * px <= max || !label.includes('/')) return label;
  const lines: string[] = [];
  for (const part of label.split(/(?<=\/)/)) {
    const last = lines[lines.length - 1];
    if (last !== undefined && emWidth(last + part) * px <= max) lines[lines.length - 1] = last + part;
    else lines.push(part);
  }
  return lines.join('\n');
}

export interface FormPlan {
  /** 'stack': not even one column fits beside the persons, every person is its own small card. */
  mode: 'table' | 'stack';
  fontSize: number;
  /** Column indexes shown together. */
  pages: number[][];
  personWidth: number;
  /** Width of every column on its own page, by column index. */
  widths: number[];
  /** Some form of several words does not fit on one line: every such form of the table is drawn on two. */
  breakCompounds: boolean;
}

/**
 * Up to four columns side by side in `available` px, in the largest type that holds them; fewer columns (the rest
 * on further pages) when they do not fit. `scale` and `extra` are the theme's type size settings.
 */
export function planFormTable(model: FormModel, available: number, scale = 1, extra = 0): FormPlan {
  const needs = (fontSize: number) => {
    const px = fontSize * scale + extra;
    const small = (fontSize - 4) * scale + extra;
    // the person labels are bold, about a tenth wider than the plain-weight estimate
    const corner = model.corner ? widest(breakable(model.corner), small) : 0;
    const person = {
      min: Math.max(widest(model.persons.flatMap(breakable), small * 1.16 + 1), corner) + 2 * PERSON_PAD,
      // a wide screen has room for long labels on one line
      ideal: Math.min(Math.max(PERSON_MAX, available * 0.3), widest(model.persons, small * 1.16 + 1) + 2 * PERSON_PAD),
    };
    const columns = model.columns.map((c) => {
      const forms = c.cells.map((x) => x.form);
      const head = Math.max(
        widest(breakable(c.title), px),
        widest(breakable([c.note, c.meaning, c.ending].filter(Boolean).join(' ')), small),
      );
      return {
        min: Math.max(widest(forms.flatMap(breakable), px * 1.02), head) + 2 * CELL_PAD + 1,
        ideal: Math.max(widest(forms, px * 1.02), head) + 2 * CELL_PAD + 1,
      };
    });
    return { person: { min: person.min, ideal: Math.max(person.min, person.ideal) }, columns };
  };

  const room = available - 2;
  const chunk = (size: number) => {
    const pages: number[][] = [];
    for (let i = 0; i < model.columns.length; i += size) pages.push(model.columns.map((_, c) => c).slice(i, i + size));
    return pages;
  };

  for (let size = Math.min(FORM_MAX_COLUMNS, model.columns.length); size >= 1; size--) {
    for (const fontSize of FONT_SIZES) {
      const { person, columns } = needs(fontSize);
      const pages = chunk(size);
      if (!pages.every((page) => person.min + page.reduce((sum, c) => sum + columns[c].min, 0) <= room)) continue;
      // the spare width: first the persons on one line, then the columns on one line, the rest shared
      const widths = columns.map((c) => c.min);
      let personWidth = person.ideal;
      for (const page of pages) {
        const spare = room - person.min - page.reduce((sum, c) => sum + columns[c].min, 0);
        personWidth = Math.min(personWidth, person.min + Math.min(spare, person.ideal - person.min));
      }
      for (const page of pages) {
        const spare = room - personWidth - page.reduce((sum, c) => sum + columns[c].min, 0);
        const wanted = page.reduce((sum, c) => sum + columns[c].ideal - columns[c].min, 0);
        for (const c of page) {
          const toIdeal = columns[c].ideal - columns[c].min;
          widths[c] += wanted > spare ? (spare * toIdeal) / wanted : toIdeal + (spare - wanted) / page.length;
        }
      }
      // a margin on the estimate: one form fitting by a hair beside others that wrap looks broken
      const breakCompounds = model.columns.some((column, c) =>
        column.cells.some((x) => x.form.includes(' ') && widest([x.form], (fontSize * scale + extra) * 1.1) + 2 * CELL_PAD > widths[c]),
      );
      return { mode: 'table', fontSize, pages, personWidth, widths, breakCompounds };
    }
  }
  const { columns } = needs(14);
  const pages = [model.columns.map((_, c) => c)];
  return { mode: 'stack', fontSize: 14, pages, personWidth: 0, widths: columns.map((c) => c.min), breakCompounds: false };
}
