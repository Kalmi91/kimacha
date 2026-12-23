// Pure helper for the LessonBody's
// table block. It decides whether a `table` block is a conjugation table
// (cells 2..n of the header are all infinitives, the row labels are personal pronouns),
// and if so, splits a form into stem and ending (the stem is faint, the
// ending is bold and colored by verb class in the LessonBody).
// For non-conjugation (reference) tables the old grid view stays.

import type { Lang4 } from './lessonTypes';

type VerbClass = 'ar' | 'er' | 'ir';

// The six persons + the split and merged variants that actually occur in
// data/games/grammar/es/*.json (usted/ustedes also separately). The keys here
// also feed isConjugationTable's person detection, so the two places do not
// drift apart.
const PERSON_GLOSS: Record<string, Lang4> = {
  yo: { en: 'I', es: 'yo', hu: 'én', de: 'ich' },
  'tú': { en: 'you', es: 'tú', hu: 'te', de: 'du' },
  usted: { en: 'you (formal)', es: 'usted', hu: 'ön (udvarias)', de: 'Sie (formell)' },
  ustedes: { en: 'you all', es: 'ustedes', hu: 'önök', de: 'ihr / Sie' },
  'él/ella': { en: 'he / she', es: 'él/ella', hu: 'ő', de: 'er / sie' },
  'él/ella/usted': { en: 'he / she / you (formal)', es: 'él/ella/usted', hu: 'ő / ön', de: 'er / sie / Sie' },
  nosotros: { en: 'we', es: 'nosotros', hu: 'mi', de: 'wir' },
  'nosotros/nosotras': { en: 'we', es: 'nosotros/nosotras', hu: 'mi', de: 'wir' },
  vosotros: { en: 'you all (Spain)', es: 'vosotros', hu: 'ti (Spanyolország)', de: 'ihr (Spanien)' },
  'vosotros/vosotras': { en: 'you all (Spain)', es: 'vosotros/vosotras', hu: 'ti (Spanyolország)', de: 'ihr (Spanien)' },
  'ellos/ellas': { en: 'they', es: 'ellos/ellas', hu: 'ők', de: 'sie' },
  'ellos/ellas/ustedes': { en: 'they / you all', es: 'ellos/ellas/ustedes', hu: 'ők / önök', de: 'sie / ihr / Sie' },
};

function normalizePerson(label: string): string {
  return label.trim().toLowerCase();
}

// A faint gloss next to the person, in the learner's language (contentLang). '' for an unknown
// label (no gloss line), we do not guess.
export function personGloss(label: string, contentLang: 'en' | 'es' | 'hu' | 'de'): string {
  const entry = PERSON_GLOSS[normalizePerson(label)];
  return entry ? (entry[contentLang] ?? entry.en) : '';
}

function isPersonLabel(label: string): boolean {
  return normalizePerson(label) in PERSON_GLOSS;
}

// One word, an infinitive ending in -ar/-er/-ir (or the accented -ír: oír, reír, freír), with an optional reflexive "se" suffix
// (levantarse). The stem part is `*`, because "ir" (to go) is an infinitive on its own
// (stem of length 0). A space or "+" in the cell (e.g. "ir a + infinitivo") rules it out.
const INFINITIVE_RE = /^[a-zàáâäèéêëìíîïòóôöùúûüñç]*(ar|er|ir|ír)(se)?$/i;

// exported, the table card uses it to know that the label is an infinitive
// (that stays hidden, shown via the hint button), not a column header (that is visible).
export function isInfinitive(word: string): boolean {
  return INFINITIVE_RE.test(word.trim());
}

// True if the `es` values of cells 2..n of the header are all infinitives AND the label of
// every row is a personal pronoun. False for reference tables (hay/estar, pronoun tables,
// "ir a + infinitivo"), because their header is not all infinitives or their
// row labels are not the six above (possibly without being recognised).
export function isConjugationTable(header: Lang4[], rows: string[][]): boolean {
  if (header.length < 2 || rows.length === 0) return false;
  const verbHeaders = header.slice(1);
  if (!verbHeaders.every((h) => isInfinitive(h.es))) return false;
  return rows.every((row) => isPersonLabel(row[0]));
}

// Kept for the lesson body's caption call site: now identical to isConjugationTable (the accented -ír
// infinitives are matched by INFINITIVE_RE itself, so the leer/creer/oír/caer table is a conjugation table everywhere).
export function isVerbTable(header: Lang4[], rows: string[][]): boolean {
  return isConjugationTable(header, rows);
}

// person table = the label of every row is a personal pronoun
// (yo, tú, él/ella/usted...), but cells 2..n of the header are NOT all infinitives
// (e.g. "Sujeto -> pronombre de objeto indirecto", "Persona -> ir a + infinitivo",
// "Persona -> Masculino singular | ..."). Such a table can be quizzed unambiguously
// (person x column -> the cell), so the table deck serves it, not the word-deck
// fallback (glossary + sentence words), which showed "unnecessary words".
export function isPersonTable(header: Lang4[], rows: string[][]): boolean {
  if (header.length < 2 || rows.length === 0) return false;
  if (isConjugationTable(header, rows)) return false;
  return rows.every((row) => isPersonLabel(row[0]));
}

// a reference table shaped like interrogativos.json's overview (row[0]
// = an English meaning, e.g. "what"/"who"; row[1] = the single Spanish term
// that means it, e.g. "qué"; further columns are extra reference context,
// e.g. an example question, not part of the quiz). Detected by the author's
// OWN English column label ("Meaning"), not by guessing from the row text,
// so it only ever fires where the lesson explicitly framed the table this
// way (interrogativos today; any future lesson with the same header wins
// the same treatment automatically). Deliberately narrow: a table with a
// different header (Person, Singular, Infinitive, ...) stays reference-only
// and falls back to the word-deck, per the spec ("if a table cannot
// be quizzed, don't force it").
export function isMeaningTable(header: Lang4[], rows: string[][]): boolean {
  if (header.length < 2 || rows.length === 0) return false;
  if (header[0].en.trim().toLowerCase() !== 'meaning') return false;
  return !isConjugationTable(header, rows);
}

// The verb class (ar/er/ir) from the last 2 letters of the infinitive;
// for a reflexive verb the "se" comes off first (levantarse -> levantar -> ar).
export function verbClassOf(infinitive: string): VerbClass | null {
  const base = infinitive.toLowerCase().endsWith('se') ? infinitive.slice(0, -2) : infinitive;
  const end = base.slice(-2).toLowerCase();
  if (end === 'ar' || end === 'er' || end === 'ir') return end;
  return null;
}

// The regular endings per verb class: present, pretérito indefinido, imperfecto,
// presente de subjuntivo, imperfecto de subjuntivo (all six persons each).
// splitStemEnding only splits on an ending that belongs here, otherwise null (soy,
// tengo, voy: the stem would fit, but the remainder is not a regular ending).
const REGULAR_ENDINGS: Record<VerbClass, string[]> = {
  ar: [
    'o', 'as', 'a', 'amos', 'áis', 'an',
    'é', 'aste', 'ó', 'asteis', 'aron',
    'aba', 'abas', 'ábamos', 'abais', 'aban',
    'e', 'es', 'emos', 'éis', 'en',
    'ara', 'aras', 'áramos', 'arais', 'aran',
  ],
  er: [
    'o', 'es', 'e', 'emos', 'éis', 'en',
    'í', 'iste', 'ió', 'imos', 'isteis', 'ieron',
    'ía', 'ías', 'íamos', 'íais', 'ían',
    'a', 'as', 'amos', 'áis', 'an',
    'iera', 'ieras', 'iéramos', 'ierais', 'ieran',
  ],
  ir: [
    'o', 'es', 'e', 'imos', 'ís', 'en',
    'í', 'iste', 'ió', 'isteis', 'ieron',
    'ía', 'ías', 'íamos', 'íais', 'ían',
    'a', 'as', 'amos', 'áis', 'an',
    'iera', 'ieras', 'iéramos', 'ierais', 'ieran',
  ],
};

// Future and conditional: the stem is the WHOLE infinitive (hablar + é, hablar + ía).
const FUTURE_CONDITIONAL_ENDINGS = ['é', 'ás', 'á', 'emos', 'éis', 'án', 'ía', 'ías', 'íamos', 'íais', 'ían'];

// The stem = the infinitive minus its last 2 letters (hablar -> habl; reflexive
// levantarse -> levant). If the form (case-insensitively) starts with the stem
// AND the remainder is a regular ending, it splits (hablamos -> habl + amos).
// For future/conditional the stem is the whole infinitive (hablaré -> hablar + é).
// If not, null (irregular: soy, tengo, voy), the UI shows the whole form
// in bold. For a multi-word cell (me levanto) the leading word(s) (the pronoun) go
// before the stem in the returned stem field: "me levant" + "o".
export function splitStemEnding(form: string, infinitive: string): { stem: string; ending: string } | null {
  const verbClass = verbClassOf(infinitive);
  if (!verbClass) return null;

  const words = form.trim().split(/\s+/);
  const lastWord = words[words.length - 1];
  const lead = words.slice(0, -1).join(' ');

  const base = infinitive.toLowerCase().endsWith('se') ? infinitive.slice(0, -2) : infinitive;
  const lowerWord = lastWord.toLowerCase();

  const tryStem = (stemLen: number, endings: string[]) => {
    if (!lowerWord.startsWith(base.slice(0, stemLen).toLowerCase())) return null;
    const ending = lastWord.slice(stemLen);
    if (!endings.includes(ending.toLowerCase())) return null;
    const stem = lastWord.slice(0, stemLen);
    return { stem: lead ? `${lead} ${stem}` : stem, ending };
  };

  return tryStem(base.length - 2, REGULAR_ENDINGS[verbClass]) ?? tryStem(base.length, FUTURE_CONDITIONAL_ENDINGS);
}

// every VERB (column) gets its own color by its column index,
// not by its verb class (hablar/comer/vivir used to be 3 separate colors
// by accident, but among tener/estar/poder/hacer, tener and poder and hacer are all
// -er class, so the same color went to 3 different verbs). At least 5
// colors, light/dark pairs, good contrast on the card background; the old 3 colors
// (ar/er/ir) are the first 3 indexes, so the feel of the existing tables does not change.
const VERB_COLUMN_COLORS: { light: string; dark: string }[] = [
  { light: '#1D4ED8', dark: '#7FA3FF' }, // blue
  { light: '#0F766E', dark: '#4FD1B9' }, // teal
  { light: '#7C3AED', dark: '#B899FF' }, // purple
  { light: '#B45309', dark: '#FBBF24' }, // amber
  { light: '#BE185D', dark: '#F472B6' }, // pink
  { light: '#4D7C0F', dark: '#A3E635' }, // lime
];

export function verbColumnColor(index: number, isDark: boolean): string {
  const pair = VERB_COLUMN_COLORS[index % VERB_COLUMN_COLORS.length];
  return isDark ? pair.dark : pair.light;
}

// ---- reference (grid) table layout (FB628)
// One width estimate for the grid table: 14.5 px text, about 7.6 px per character (bold header included),
// 7 px padding on each side of a cell. The pure part lives here so every lesson table can be checked in a test.
const GRID_CHAR_PX = 7.6;
const GRID_CELL_PAD = 14;
const GRID_MAX_COL_PX = 170;

export interface GridPlan {
  header: string[];
  rows: string[][];
  /** Rows and columns were swapped so the table fits the screen. */
  transposed: boolean;
  /** 'grid': a table whose columns share the width in `weights`. 'stack': does not fit as a grid, every row is drawn as its own small card. */
  mode: 'grid' | 'stack';
  weights: number[];
}

const longestWord = (text: string) => Math.max(0, ...text.split(/\s+/).map((w) => w.length));

function columnNeeds(header: string[], rows: string[][]): { min: number[]; ideal: number[] } {
  const cols = header.length;
  const min: number[] = [];
  const ideal: number[] = [];
  for (let c = 0; c < cols; c++) {
    const cells = [header[c], ...rows.map((r) => r[c] ?? '')];
    min.push(Math.max(...cells.map(longestWord)) * GRID_CHAR_PX + GRID_CELL_PAD);
    ideal.push(Math.min(Math.max(...cells.map((x) => x.length)) * GRID_CHAR_PX, GRID_MAX_COL_PX) + GRID_CELL_PAD);
  }
  return { min, ideal };
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/**
 * The shares of the columns in `available` px: in the ratio of the ideal widths, but a column that would get less than its
 * longest word needs keeps that much, and the others share the rest. Call it only when the minimums fit together.
 * GRID_CHAR_PX is an average, a word of wide letters or a bold label is up to a tenth wider, so that is kept too when there is room.
 */
function shareWidths({ min, ideal }: { min: number[]; ideal: number[] }, available: number): number[] {
  const safe = min.map((w) => w + (w - GRID_CELL_PAD) * 0.1);
  const need = sum(safe) <= available ? safe : min;
  const kept = new Set<number>();
  while (kept.size < ideal.length) {
    const free = ideal.map((_, i) => i).filter((i) => !kept.has(i));
    const room = available - sum([...kept].map((i) => need[i]));
    const share = sum(free.map((i) => ideal[i]));
    const widths = ideal.map((w, i) => (kept.has(i) ? need[i] : (w * room) / share));
    const short = free.filter((i) => widths[i] < need[i]);
    if (short.length === 0) return kept.size === 0 ? ideal : widths;
    short.forEach((i) => kept.add(i));
  }
  return need;
}

/**
 * Decides how a reference table is drawn in `available` px: as a grid when every column can hold its longest word,
 * swapped (rows become columns, the first column the header) when that makes it fit, otherwise as a stack of row cards
 * (the row label as the title, "column name: value" lines under it). Nothing is ever cut off or scrolled sideways.
 */
export function planGridTable(header: string[], rows: string[][], available: number): GridPlan {
  const direct = columnNeeds(header, rows);
  if (sum(direct.min) <= available) {
    return { header, rows, transposed: false, mode: 'grid', weights: shareWidths(direct, available) };
  }
  if (header.length >= 3 && rows.length >= 1) {
    const th = [header[0], ...rows.map((r) => r[0])];
    const tr = header.slice(1).map((h, ci) => [h, ...rows.map((r) => r[ci + 1] ?? '')]);
    const swapped = columnNeeds(th, tr);
    if (sum(swapped.min) <= available) {
      return { header: th, rows: tr, transposed: true, mode: 'grid', weights: shareWidths(swapped, available) };
    }
  }
  return { header, rows, transposed: false, mode: 'stack', weights: direct.ideal };
}
