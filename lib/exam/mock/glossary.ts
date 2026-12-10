// The practice exam is made of the level's words, and an unknown word gets a glossary
// entry: under the task, the meanings of the words not yet learned (the UI opens it on
// tap). Pure module: the caller supplies the level's items and the ids of the learned items.
//
// The read-aloud (listening) text is not shown, so it has no glossary: that would
// give away the meaning of the sentence that was heard.

import type { PcicItem } from '@/data/pcic';
import { wordIn } from '@/lib/pcicItemText';
import { sentenceWords } from './build';
import type { MockTarget, MockTask } from './types';

export interface GlossaryEntry {
  itemId: string;
  /** The word in the text (the item's target-language form). */
  term: string;
  /** Its meaning in the source language. */
  meaning: string;
}

interface GlossaryIndex {
  singles: Map<string, { item: PcicItem; form: string }>;
  phrases: { words: string; item: PcicItem; form: string }[];
  target: MockTarget;
  /** Targets hu and de only: the learner's language the meaning is given in (hu: es or en; de: es, en or hu); es / en targets have their one counterpart. */
  source: 'es' | 'en' | 'hu';
}

const ARTICLE: Record<MockTarget, RegExp> = {
  es: /^(el|la|los|las|un|una)\s+/i,
  en: /^(to|the|a|an)\s+/i,
  hu: /^(a|az|egy)\s+/i,
  de: /^(der|die|das|ein|eine|sich)\s+/i,
};

/** The index of the level's items: single-word forms verbatim, multi-word ones as phrases. */
export function buildGlossaryIndex(items: PcicItem[], target: MockTarget, source: string | null = null): GlossaryIndex {
  const singles: GlossaryIndex['singles'] = new Map();
  const phrases: GlossaryIndex['phrases'] = [];
  for (const item of items) {
    const raw = wordIn(item, target) ?? '';
    for (const alt of raw.split(' / ')) {
      const form = alt.replace(/\(.*?\)/g, '').trim().replace(ARTICLE[target], '').trim().toLowerCase();
      const words = sentenceWords(form);
      if (words.length === 0) continue;
      if (words.length === 1) {
        if (words[0].length > 1 && !singles.has(words[0])) singles.set(words[0], { item, form: words[0] });
      } else {
        phrases.push({ words: words.join(' '), item, form });
      }
    }
  }
  return { singles, phrases, target, source: source === 'es' ? 'es' : source === 'hu' && target === 'de' ? 'hu' : 'en' };
}

/** The `{{n}}` gap marker of the authored texts. */
const GAP_MARK = /\{\{\d+\}\}/g;

/** The target-language texts of the task that are visible ON SCREEN (not the read-aloud lines, nor the instruction: for the instruction the UI gives a source-language translation). */
export function mockTaskTexts(task: MockTask): string[] {
  switch (task.kind) {
    case 'read_mc':
      // The authored A1 texts have a Spanish question and Spanish answers; the generated ones have source-language answers (not glossed).
      return task.passages.flatMap((p) => (p.question ? [p.text, p.question, ...p.options] : [p.text]));
    case 'match':
      return task.optionsInTarget ? [...task.prompts.map((p) => p.text), ...task.options.map((o) => o.text)] : task.prompts.map((p) => p.text);
    case 'true_false':
      return task.statementsInTarget ? [task.text, ...task.statements.map((x) => x.s)] : [task.text];
    case 'gap_mc':
      return task.gaps.flatMap((g) => [g.text.replace('___', ' '), ...g.options]);
    case 'gap_type':
      // The gap sentence is visible (the missing word is not); the read-aloud lines are not.
      return task.gaps.map((g) => g.text.replace('___', ' '));
    case 'listen_mc':
    case 'listen_dialogue':
      // The authored A1 listening shows its Spanish questions and options on screen (never the heard lines: the transcript is hidden).
      return task.prompts ? [...task.prompts, ...task.questions.flatMap((q) => q.options)] : [];
    case 'dictation':
    case 'listen_match':
      return [];
    case 'form_fill':
      return [task.context, ...(task.message ? [task.message] : []), ...task.fields.map((f) => f.label)];
    case 'short_message':
      return [task.prompt];
    // The authored kinds (B1-C1): the visible text only, the recordings are not shown.
    case 'passage_mc':
      return [task.title ?? '', task.text ?? '', ...task.questions.flatMap((q) => [q.stem, ...q.options])].filter(Boolean);
    case 'clips_mc':
      return task.clips.flatMap((c) => [c.text ?? '', ...c.questions.flatMap((q) => [q.stem, ...q.options])]).filter(Boolean);
    case 'match_pool':
      return [...task.prompts.map((p) => p.text ?? ''), ...task.options.flatMap((o) => [o.title ?? '', o.text])].filter(Boolean);
    case 'gapped_text':
      return [task.title ?? '', task.text.replace(GAP_MARK, ' '), ...task.fragments.map((f) => f.text)].filter(Boolean);
    case 'cloze':
      return [
        task.title ?? '',
        task.text.replace(GAP_MARK, ' '),
        ...task.gaps.flatMap((g) => ('options' in g ? g.options : g.stem ? [g.stem] : [])),
      ].filter(Boolean);
    case 'pick_statements':
      return [task.text ?? '', ...task.statements].filter(Boolean);
    case 'transform':
      return task.items.flatMap((it) => [it.first, it.key, it.before, it.after]);
    case 'essay':
      return task.choices.flatMap((c) => [c.title, c.prompt, c.input ?? '']).filter(Boolean);
    case 'speaking':
      // The sheet and the examiner's questions are on screen (the model answers and the keywords are not).
      return task.choices.flatMap((c) => [c.title, c.prompt, ...(c.bullets ?? []), c.input ?? '', ...c.turns.map((t) => t.ask)]).filter(Boolean);
  }
}

/** Meanings of the level words that appear in the task's texts and are NOT learned yet, in order of appearance. */
export function mockGlossary(task: MockTask, index: GlossaryIndex, learned: ReadonlySet<string>): GlossaryEntry[] {
  const out: GlossaryEntry[] = [];
  const seen = new Set<string>();
  const push = (item: PcicItem, form: string) => {
    if (learned.has(item.id) || seen.has(item.id)) return;
    const meaningSide = index.target === 'es' ? item.en : index.target === 'en' ? item.es : item[index.source];
    const meaning = (meaningSide ?? '').split(' / ')[0].trim();
    if (!meaning) return;
    seen.add(item.id);
    out.push({ itemId: item.id, term: form, meaning });
  };
  for (const text of mockTaskTexts(task)) {
    const words = sentenceWords(text).map((w) => w.toLowerCase());
    for (const w of words) {
      const hit = index.singles.get(w);
      if (hit) push(hit.item, hit.form);
    }
    const padded = ` ${words.join(' ')} `;
    for (const p of index.phrases) {
      if (padded.includes(` ${p.words} `)) push(p.item, p.form);
    }
  }
  return out;
}
