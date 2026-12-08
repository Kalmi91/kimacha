// A written-out subject pronoun in the Spanish typed gaps ("yo como" for "como"). Pure module, no React.
//
// `<pronoun> <rest>` is right only if ALL of these hold (otherwise today's behaviour stays):
//  1. the lesson's learned language is Spanish (the caller passes the lesson's context);
//  2. `<rest>` alone is one of the right answers (the caller's rule, the same accent switch);
//  3. the person of that form is KNOWN FROM DATA, never from its ending: lib/games/conjugate.ts when the item names the
//     infinitive (the "(infinitive)" hint right after the gap, or a bank item's `word`), otherwise the lesson's own verb
//     tables (a person-labelled table, verb columns only). No person found: no pronoun answer;
//  4. the pronoun belongs to one of those persons;
//  5. the gap has room for a subject: sentence start, after a comma, or directly after a word of SUBJECT_ROOM_WORDS.

import { strictAnswerMatch } from '@/lib/answerMatch';
import { conjugate, TENSES } from '@/lib/games/conjugate';
import type { LessonBlock } from '@/lib/grammar/lessonTypes';

export type SubjectPerson = 'yo' | 'tu' | 'el' | 'nosotros' | 'vosotros' | 'ellos';

/** What the typed kinds need to know about their lesson. Without it (or for another language) nothing changes. */
export interface SubjectContext {
  learnedLang: string;
  /** The lesson's body (its verb tables). */
  body?: readonly LessonBlock[];
  /** The lesson's topic id (imperative and impersonal lessons take no written subject). */
  topic?: string;
}

/** Where the gap stands: the text before it, and the infinitive its item names (if any). */
export interface GapInfo {
  before: string;
  infinitive?: string | null;
  /** The text inside the hint parentheses right after the gap, e.g. eber, ¡tú!. */
  hint?: string | null;
  /** The text after the gap (up to the next gap). */
  after?: string;
}

/** The closed list of words directly after which a subject can still stand (besides sentence start and a comma). */
export const SUBJECT_ROOM_WORDS: readonly string[] = ['y', 'e', 'o', 'pero', 'porque', 'cuando', 'si', 'que', 'aunque', 'mientras', 'hoy', 'ayer', 'manana', 'ahora', 'siempre'];

const PRONOUNS: Record<SubjectPerson, string[]> = {
  yo: ['yo'],
  tu: ['tú'],
  el: ['él', 'ella', 'usted'],
  nosotros: ['nosotros', 'nosotras'],
  vosotros: ['vosotros', 'vosotras'],
  ellos: ['ellos', 'ellas', 'ustedes'],
};

const LABEL_PERSON: Record<string, SubjectPerson> = {
  yo: 'yo', tu: 'tu', él: 'el', el: 'el', ella: 'el', usted: 'el', nosotros: 'nosotros', nosotras: 'nosotros',
  vosotros: 'vosotros', vosotras: 'vosotros', ellos: 'ellos', ellas: 'ellos', ustedes: 'ellos',
};
const LABEL_PERSON_ACCENTED: Record<string, SubjectPerson> = { tú: 'tu' };

const CONJ_PERSON = { yo: 'yo', tu: 'tu', el: 'el', nosotros: 'nosotros', ellos: 'ellos' } as const;

const INFINITIVE = /^[a-záéíóúüñ]*(ar|er|ir|ír|ér)(se)?$/;
const VERB_COLUMN = /^[a-záéíóúüñ]*(ar|er|ir|ír|ér)(se)?(\s|$)/i;

function plain(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Is there room for a subject right before the gap? `before` is everything up to the gap (earlier gaps as `___`). */
export function gapHasSubjectRoom(before: string): boolean {
  const t = before.replace(/[\s¿¡"'«“‘(]+$/, '');
  if (t === '') return true;
  if (/[.!?…]$/.test(t)) return true;
  if (t.endsWith(',')) return true;
  const last = plain(t.split(/\s+/).pop() ?? '');
  return SUBJECT_ROOM_WORDS.includes(last);
}

/** The hint right after an open cloze gap: the text inside its parentheses (null when there is none). */
export function clozeHint(textAfterGap: string): string | null {
  return /^\s*\(([^)]*)\)/.exec(textAfterGap)?.[1] ?? null;
}

/** The infinitive an open cloze gap names: `___ (comer)`, `___ (comer, yo)`; the first word of the hint right after the gap. */
export function clozeInfinitive(textAfterGap: string): string | null {
  const hint = /^\s*\(\s*([a-záéíóúüñ]+)\s*[,)]/i.exec(textAfterGap)?.[1]?.toLowerCase();
  return hint && INFINITIVE.test(hint) ? hint : null;
}

function labelPersons(label: string): SubjectPerson[] | null {
  const out: SubjectPerson[] = [];
  for (const raw of label.split('/')) {
    const tok = raw.trim().toLowerCase();
    const p = LABEL_PERSON_ACCENTED[tok] ?? LABEL_PERSON[tok];
    if (!p) return null;
    out.push(p);
  }
  return out;
}

/** The persons whose cell is exactly `form`, in the lesson's person-labelled verb tables. */
function tablePersons(body: readonly LessonBlock[], form: string): Set<SubjectPerson> {
  const out = new Set<SubjectPerson>();
  for (const b of body) {
    if (b.kind !== 'table') continue;
    const rows: { persons: SubjectPerson[]; cells: string[] }[] = [];
    for (const r of b.rows) {
      const persons = labelPersons(r[0] ?? '');
      if (persons) rows.push({ persons, cells: r.slice(1) });
    }
    if (rows.length < 3) continue;
    for (const row of rows) {
      row.cells.forEach((cell, j) => {
        const head = b.header[j + 1]?.es ?? '';
        if (!VERB_COLUMN.test(head) || /^gustar/i.test(head)) return;
        if (cell.split('/').some((c) => c.trim() === form)) row.persons.forEach((p) => out.add(p));
      });
    }
  }
  return out;
}

/** The persons for which conjugate.ts gives exactly `form`, over its tenses. */
function conjugatePersons(infinitive: string, form: string): Set<SubjectPerson> {
  const out = new Set<SubjectPerson>();
  for (const tense of TENSES) {
    for (const c of conjugate(infinitive, tense) ?? []) if (c.form === form) out.add(CONJ_PERSON[c.person]);
  }
  return out;
}

// R1/R4: lessons and verbs that take no written subject (commands, `haber`, weather verbs). Closed lists.
const NO_SUBJECT_TOPICS: readonly string[] = ['imperativo', 'haber-impersonal'];
const NO_SUBJECT_INFINITIVES: readonly string[] = ['haber', 'llover', 'nevar', 'granizar', 'tronar', 'amanecer', 'anochecer'];
// R5: `hacer` before one of these is weather (hace sol), not a verb with a subject. Closed list.
export const WEATHER_WORDS: readonly string[] = ['sol', 'calor', 'frio', 'viento', 'fresco', 'tiempo'];
const WEATHER_SKIP: readonly string[] = ['el', 'la', 'un', 'una', 'mucho', 'mucha', 'muy', 'buen', 'mal'];

function weatherFollows(after: string | undefined): boolean {
  const words = plain((after ?? '').replace(/^\s*\([^)]*\)/, '')).split(/[^a-zñ]+/).filter(Boolean);
  const next = words.find((w) => !WEATHER_SKIP.includes(w));
  return next !== undefined && WEATHER_WORDS.includes(next);
}

/** R3: the persons a hint such as `(vivir, yo)` names (empty when it names none). */
function hintPersons(hint: string | null | undefined): SubjectPerson[] {
  const out: SubjectPerson[] = [];
  for (const raw of (hint ?? '').split(/[\s,]+/)) {
    const tok = raw.replace(/[^a-záéíóúñ]/gi, '').toLowerCase();
    const p = LABEL_PERSON_ACCENTED[tok] ?? LABEL_PERSON[tok];
    if (p) out.push(p);
  }
  return out;
}

/** The persons of `form` from data (see the file header); empty when the data does not know. */
export function personsOfForm(form: string, gap: GapInfo, body: readonly LessonBlock[] | undefined): SubjectPerson[] {
  if (/[/()]/.test(form)) return [];
  const found = gap.infinitive ? [...conjugatePersons(gap.infinitive.toLowerCase(), form)] : body ? [...tablePersons(body, form)] : [];
  const named = hintPersons(gap.hint);
  return named.length > 0 ? found.filter((p) => named.includes(p)) : found;
}

export function pronounsOf(persons: readonly SubjectPerson[]): string[] {
  return persons.flatMap((p) => PRONOUNS[p]);
}

/** Is `typed` = a fitting pronoun + one of the right forms? `forms` are the answer and its accepted forms. */
export function writtenSubjectRight(typed: string, forms: readonly string[], gap: GapInfo, subject: SubjectContext | undefined, strictAccents: boolean): boolean {
  if (!subject || subject.learnedLang !== 'es') return false;
  if (typed.trim().split(/\s+/).length < 2) return false;
  if (NO_SUBJECT_TOPICS.some((x) => subject.topic?.startsWith(x))) return false;
  if (/[¡!]/.test(gap.hint ?? '')) return false;
  const inf = gap.infinitive?.toLowerCase();
  if (inf && NO_SUBJECT_INFINITIVES.includes(inf)) return false;
  if (inf === 'hacer' && weatherFollows(gap.after)) return false;
  if (!gapHasSubjectRoom(gap.before)) return false;
  return forms.some((form) =>
    pronounsOf(personsOfForm(form, gap, subject.body)).some((p) => strictAnswerMatch(typed, `${p} ${form}`, { strictAccents })),
  );
}
