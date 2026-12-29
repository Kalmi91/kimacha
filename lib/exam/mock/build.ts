// Builder of the practice exam task set.
// The old (4afeb8c^) lib/exam/buildMockExam.ts built from hand-written JSON and the old vocabulary;
// this one builds from the level's words (the caller supplies the `pcicItemsForLevel` items) and the
// items' example sentences. The learned state does NOT matter: the task set is made of the level's words, and for an
// unknown word the UI gives a glossary (lib/exam/mock/glossary.ts). The same seed
// gives the same exam (part-by-part saving can resume from it).
//
// The task allocation comes from the blueprint `plan` (lib/exam/mock/blueprint.ts): the official Spanish
// shape, English A1 and English A2 each ask for different tasks and paper layouts. The speaking paper of every level is
// authored (data/exams/mock/<target>-<level>-speaking.json) and picks its own form; with no task it is a placeholder.
//
// Pure module: no database, no loaded corpus, the caller supplies the data.

import { ES_A1_READING_SIGNS, ES_A1_READING_STORIES, ES_A1_TRUE_FALSE_TEXTS } from '@/data/exams/mock/es-a1-reading-texts';
import { ES_A1_LISTENING_DIALOGUES, ES_A1_LISTENING_PLACES, ES_A1_LISTENING_TEXTS, type A1ListeningText } from '@/data/exams/mock/es-a1-listening-texts';
import { ES_A1_APPLICANTS } from '@/data/exams/mock/es-a1-writing-applicants';
import type { PcicItem } from '@/data/pcic';
import { sourceFor } from '@/lib/languagePair';
import { exampleIn, wordIn } from '@/lib/pcicItemText';
import { hashString, shuffleArray, shuffleOptions } from '@/lib/shuffle';
import { esA1ApplicationForm, mockInstruction, MOCK_WRITING, type MockInstructionKind } from './author';
import { authoredFormCount, authoredTasks } from './authored';
import { getMockBlueprint } from './blueprint';
import {
  DEFAULT_PLAYS,
  TASK_PREFIX,
  TASK_WORD,
  type AuthoredPaperFile,
  type MockExam,
  type MockGapMcTask,
  type MockLevel,
  type MockListenTask,
  type MockMatchTask,
  type MockPaper,
  type MockPassageMcTask,
  type MockReadMcTask,
  type MockSkill,
  type MockTarget,
  type MockTask,
  type MockTrueFalseTask,
} from './types';

interface MockBuildInput {
  target: MockTarget;
  level: MockLevel;
  /** The level's cards (`pcicItemsForLevel`, those of the active direction). */
  items: PcicItem[];
  /** The learner's language, in which the answers of the generated A1 / A2 tasks are written (default: the target's counterpart). */
  source?: string | null;
  seed: number;
  /** The authored paper files of B1-C1 (default: the registry data/exams/mock; tests inject their own). */
  authored?: AuthoredPaperFile[];
}

interface Sentence {
  itemId: string;
  source: string;
  target: string;
}

const MIN_WORDS = 3;
const PUNCT = /[¿?¡!.,;:()"«»]/g;
const ARTICLE: Record<MockTarget, RegExp> = {
  es: /^(el|la|los|las|un|una)\s+/i,
  en: /^(to|the|a|an)\s+/i,
  hu: /^(a|az|egy)\s+/i,
  de: /^(der|die|das|ein|eine|sich)\s+/i,
};
// Numerals, pronouns, prepositions and conjunctions would fit several answers: they are neither a host nor a trap in the gaps.
const AMBIGUOUS_POS = new Set(['num', 'pron', 'prep', 'conj']);

export function sentenceWords(sentence: string): string[] {
  return sentence.replace(PUNCT, ' ').split(/\s+/).filter(Boolean);
}

/** The item's target-language form without article / "to" and parentheses, as a single word; otherwise null. */
export function singleWordForm(item: PcicItem, target: MockTarget): string | null {
  const raw = (wordIn(item, target) ?? '').split(' / ')[0].replace(/\(.*?\)/g, '').trim();
  const bare = raw.replace(ARTICLE[target], '').trim().toLowerCase();
  if (!bare || /\s/.test(bare) || bare.length < MIN_WORDS) return null;
  return bare;
}

/** The sentence with the word's single occurrence replaced by `___`; null if it is absent or occurs more than once. */
function gapSentence(sentence: string, word: string): string | null {
  const tokens = sentence.split(/\s+/);
  const hits: number[] = [];
  tokens.forEach((tok, i) => {
    if (tok.replace(PUNCT, '').toLowerCase() === word) hits.push(i);
  });
  if (hits.length !== 1) return null;
  const m = tokens[hits[0]].match(/^([¿¡"«(]*)(.*?)([?!.,;:)"»]*)$/);
  if (!m) return null;
  tokens[hits[0]] = `${m[1]}___${m[3]}`;
  return tokens.join(' ');
}

/** A gap sentence: the host sentence, the gapped text, the omitted word and (if requested) the 3 answers. */
interface GapEntry {
  sentence: Sentence;
  text: string;
  word: string;
  options?: string[];
  correct?: number;
}

type MockBody = MockTask extends infer T ? (T extends MockTask ? Omit<T, 'id' | 'instruction' | 'skill'> : never) : never;

/** The finished skeleton of a task: the id and the instruction come from the paper assembly (the number comes from its position within the paper). */
interface Draft {
  skill: MockSkill;
  /** The kind of instruction; null for an authored task (the authored text stays there). */
  instruction: MockInstructionKind | null;
  task: MockTask;
}

export function buildMockExam(input: MockBuildInput): MockExam {
  const { target, level, items, seed } = input;
  const bp = getMockBlueprint(target, level);
  // The speaking paper (every level) is always authored: its own form count (`seed % n`), independent of the other papers';
  // no file or an empty one = no task = the paper stays a placeholder (reserve).
  const speakingTasks = (id: string): MockTask[] => authoredTasks(target, level, id, seed, authoredFormCount(target, level, [id], input.authored), input.authored);
  if (bp.plan === 'authored') {
    // B1-C1: the tasks are written, not built from the words; the seed picks one form (lib/exam/mock/authored.ts).
    const formCount = authoredFormCount(target, level, bp.papers.filter((p) => !p.placeholder).map((p) => p.id), input.authored);
    const papers: MockPaper[] = bp.papers.map((spec) => {
      const tasks = spec.placeholder ? speakingTasks(spec.id) : authoredTasks(target, level, spec.id, seed, formCount, input.authored);
      return { id: spec.id, name: spec.name, minutes: spec.minutes, points: spec.skills.length * 25, placeholder: !!spec.placeholder && tasks.length === 0, tasks };
    });
    return { target, level, seed, official: bp.official, papers, skillNames: bp.skillNames, rule: bp.rule };
  }
  // hu and de have only the authored plan (getMockBlueprint); the generator below builds the es / en A1 / A2 papers from the deck's sentences.
  if (target === 'hu' || target === 'de') return { target, level, seed, official: bp.official, papers: [], skillNames: bp.skillNames, rule: bp.rule };
  const c = bp.counts;
  const source = sourceFor(target, input.source);
  const key = `${target}:${level}:${seed}`;
  const rank = (part: string) => hashString(`${key}:${part}`);

  // Sentence pool: the example sentences of the level's cards, within the level's grammar (word-count cap),
  // the source-language sentences are unique (no two identical answer options).
  const seenSource = new Set<string>();
  const pool: Sentence[] = [];
  for (const it of shuffleArray(items, rank('pool'))) {
    const tgt = exampleIn(it, target)?.trim();
    const src = exampleIn(it, source)?.trim();
    if (!tgt || !src) continue;
    const n = sentenceWords(tgt).length;
    if (n < MIN_WORDS || n > c.maxWords) continue;
    const dedupe = src.toLowerCase();
    if (seenSource.has(dedupe)) continue;
    seenSource.add(dedupe);
    pool.push({ itemId: it.id, source: src, target: tgt });
  }

  const used = new Set<string>();
  const take = (n: number): Sentence[] => {
    const out: Sentence[] = [];
    for (const s of pool) {
      if (out.length >= n) break;
      if (used.has(s.itemId)) continue;
      used.add(s.itemId);
      out.push(s);
    }
    return out;
  };
  // Wrong answer options: the source-language form of any other sentence (it need not be "used up").
  const decoys = (avoid: Sentence[], n: number, part: string): Sentence[] => {
    const skip = new Set(avoid.map((s) => s.itemId));
    return shuffleArray(
      pool.filter((s) => !skip.has(s.itemId)),
      rank(part),
    ).slice(0, n);
  };
  const choice = (correct: string, wrong: string[], part: string) => {
    const { options, correctIndex } = shuffleOptions([correct, ...wrong], 0, rank(part));
    return { options, correct: correctIndex };
  };

  // --- Gap sentences: reserved up front, because few sentences qualify (single-word, a target word that occurs once).
  const gapWordOf = new Map<string, string>();
  for (const it of items) {
    const w = singleWordForm(it, target);
    if (w) gapWordOf.set(it.id, w);
  }
  const byId = new Map(items.map((i) => [i.id, i]));
  const reserveGaps = (n: number, withOptions: boolean): GapEntry[] => {
    const out: GapEntry[] = [];
    for (const s of pool) {
      if (out.length >= n) break;
      if (used.has(s.itemId)) continue;
      const word = gapWordOf.get(s.itemId);
      const text = word ? gapSentence(s.target, word) : null;
      if (!word || !text) continue;
      const host = byId.get(s.itemId);
      if (host?.pos && AMBIGUOUS_POS.has(host.pos)) continue;
      if (!withOptions) {
        used.add(s.itemId);
        out.push({ sentence: s, text, word });
        continue;
      }
      const inSentence = new Set(sentenceWords(s.target).map((w) => w.toLowerCase()));
      const others = shuffleArray(
        items.filter(
          (i) =>
            i.id !== s.itemId &&
            gapWordOf.has(i.id) &&
            !(i.pos && AMBIGUOUS_POS.has(i.pos)) &&
            gapWordOf.get(i.id) !== word &&
            !inSentence.has(gapWordOf.get(i.id)!),
        ),
        rank(`gapw:${s.itemId}`),
      );
      // One trap has the same part of speech (plausible), the other a different one (does not fit grammatically), so
      // that there are not two equally good answers.
      const same = others.filter((i) => host?.pos && i.pos === host.pos);
      const diff = others.filter((i) => !(host?.pos && i.pos === host.pos));
      const picked = [same[0], diff[0], same[1], diff[1]].filter((i): i is PcicItem => !!i).slice(0, 2);
      const wrong = picked.map((i) => gapWordOf.get(i.id)!);
      if (wrong.length < 2 || new Set(wrong).size < 2) continue;
      used.add(s.itemId);
      out.push({ sentence: s, text, word, ...choice(word, wrong, `gap:${s.itemId}`) });
    }
    return out;
  };
  const gapMcHosts = reserveGaps(c.readGaps, true);
  const gapTypeHosts = reserveGaps(c.readGapType, false);
  const gapListenHosts = reserveGaps(c.listenFill, false);

  // --- Task skeletons (the id and the instruction come from the assembly).
  const draft = (skill: MockSkill, instruction: MockInstructionKind, task: MockBody): Draft => ({
    skill,
    instruction,
    task: { id: '', instruction: '', skill, ...task } as MockTask,
  });

  // Reading: a two-sentence text, the right answer is the source-language translation of the two sentences.
  const readMc = (): Draft | null => {
    const passages: MockReadMcTask['passages'] = [];
    for (let k = 0; k < c.readPassages; k++) {
      const [a, b] = take(2);
      if (!a || !b) break;
      const [x, y] = decoys([a, b], 2, `rp:${k}`);
      if (!x || !y) break;
      passages.push({ text: `${a.target} ${b.target}`, ...choice(`${a.source} ${b.source}`, [`${a.source} ${x.source}`, `${y.source} ${b.source}`], `rpo:${k}:${a.itemId}`) });
    }
    return passages.length ? draft('reading', 'read_mc', { kind: 'read_mc', passages }) : null;
  };

  // The authored A1 reading task 1 (es, row 487): ONE longer story, its Spanish questions in the order of the text.
  const authoredReadStory = (): Draft => {
    const story = shuffleArray(ES_A1_READING_STORIES, rank('a1story'))[0];
    const questions: MockPassageMcTask['questions'] = story.questions
      .slice(0, c.readPassages)
      .map((q, i) => ({ stem: q.question, ...choice(q.correct, q.wrong, `a1so:${story.id}:${i}`) }));
    return draft('reading', 'read_story', { kind: 'passage_mc', title: story.title, text: story.text, questions });
  };

  // The authored A1 match: Spanish signs matched to the Spanish sentence that says what they mean (one meaning too many).
  const authoredMatch = (): Draft => {
    const picked = shuffleArray(ES_A1_READING_SIGNS, rank('a1sign')).slice(0, c.readMatch + 1);
    const used = picked.slice(0, c.readMatch);
    const texts = shuffleArray(picked.map((x) => x.meaning), rank('a1sign:order'));
    const options = texts.map((text, i) => ({ id: String.fromCharCode(97 + i), text }));
    const answer: Record<string, string> = {};
    const prompts = used.map((x, i) => {
      const pid = `p${i + 1}`;
      answer[pid] = options.find((o) => o.text === x.meaning)!.id;
      return { id: pid, text: x.sign };
    });
    return draft('reading', 'match', { kind: 'match', prompts, options, answer, optionsInTarget: true });
  };

  // Matching sentences to their meanings (one extra meaning), read or heard.
  const matchDraft = (kind: 'match' | 'listen_match', n: number, part: string, plays?: number): Draft | null => {
    const picked = take(n);
    if (picked.length < 3) return null;
    const extra = decoys(picked, 1, part);
    const texts = shuffleArray([...picked.map((s) => s.source), ...extra.map((s) => s.source)], rank(`${part}:order`));
    const options = texts.map((text, i) => ({ id: String.fromCharCode(97 + i), text }));
    const answer: Record<string, string> = {};
    const prompts = picked.map((s, i) => {
      const pid = `p${i + 1}`;
      answer[pid] = options.find((o) => o.text === s.source)!.id;
      return { id: pid, text: kind === 'match' ? s.target : '' };
    });
    const body: Omit<MockMatchTask, 'id' | 'instruction' | 'skill'> = {
      kind,
      ...(kind === 'listen_match' ? { audio: picked.map((s) => s.target), plays: plays ?? DEFAULT_PLAYS } : {}),
      prompts,
      options,
      answer,
    };
    return draft(kind === 'match' ? 'reading' : 'listening', kind, body);
  };

  // The authored A1 listening task 2 (es): people say something in a place without naming it, the options are Spanish places (one too many).
  const authoredListenPlaces = (): Draft => {
    const picked = shuffleArray(ES_A1_LISTENING_PLACES, rank('a1place')).slice(0, c.listenMatch + 1);
    const heard = picked.slice(0, c.listenMatch);
    const texts = shuffleArray(picked.map((x) => x.place), rank('a1place:order'));
    const options = texts.map((text, i) => ({ id: String.fromCharCode(97 + i), text }));
    const answer: Record<string, string> = {};
    const prompts = heard.map((x, i) => {
      const pid = `p${i + 1}`;
      answer[pid] = options.find((o) => o.text === x.place)!.id;
      return { id: pid, text: '' };
    });
    const body: Omit<MockMatchTask, 'id' | 'instruction' | 'skill'> = {
      kind: 'listen_match',
      audio: heard.map((x) => x.line),
      plays: DEFAULT_PLAYS,
      prompts,
      options,
      answer,
      optionsInTarget: true,
    };
    return draft('listening', 'listen_place', body);
  };

  // A three-line text and statements (a true one is the translation of a sentence from the text, a false one of another).
  const trueFalse = (): Draft | null => {
    const text = take(c.readTextSentences);
    if (text.length < 2) return null;
    const nTrue = Math.min(c.readTrue, text.length);
    const wrong = decoys(text, c.readTrueFalse - nTrue, 'rtf');
    const statements = shuffleArray(
      [...text.slice(0, nTrue).map((s) => ({ s: s.source, answer: true })), ...wrong.map((s) => ({ s: s.source, answer: false }))],
      rank('rtf:order'),
    );
    const body: Omit<MockTrueFalseTask, 'id' | 'instruction' | 'skill'> = { kind: 'true_false', text: text.map((s) => s.target).join(' '), statements };
    return draft('reading', 'true_false', body);
  };

  // The authored A1 true / false: a Spanish text of several sentences and Spanish statements decidable from it (2 true, 2 false).
  const authoredTrueFalse = (): Draft => {
    const t = shuffleArray(ES_A1_TRUE_FALSE_TEXTS, rank('a1tf'))[0];
    const pick = (answer: boolean, n: number) => shuffleArray(t.statements.filter((x) => x.answer === answer), rank(`a1tf:${answer}`)).slice(0, n);
    const statements = shuffleArray([...pick(true, c.readTrue), ...pick(false, c.readTrueFalse - c.readTrue)], rank('a1tf:order'));
    return draft('reading', 'true_false', { kind: 'true_false', text: t.text, statements, statementsInTarget: true });
  };

  const gapMc = (): Draft | null => {
    if (gapMcHosts.length < 2) return null;
    const gaps: MockGapMcTask['gaps'] = gapMcHosts.map((g) => ({ text: g.text, options: g.options!, correct: g.correct!, itemId: g.sentence.itemId }));
    return draft('reading', 'gap_mc', { kind: 'gap_mc', gaps });
  };

  const gapType = (): Draft | null =>
    gapTypeHosts.length >= 2 ? draft('reading', 'gap_type', { kind: 'gap_type', gaps: gapTypeHosts.map((g) => ({ text: g.text, answer: g.word, hint: g.word[0], itemId: g.sentence.itemId })) }) : null;

  // Gap filled after listening: the sentences are read aloud, the gapped text is on screen.
  const listenFill = (plays: number): Draft | null =>
    gapListenHosts.length >= 2
      ? draft('listening', 'listen_fill', {
          kind: 'gap_type',
          audio: gapListenHosts.map((g) => g.sentence.target),
          plays,
          gaps: gapListenHosts.map((g) => ({ text: g.text, answer: g.word, itemId: g.sentence.itemId })),
        })
      : null;

  // Short announcements / dialogue: one question per line ("what did you hear").
  const listenDraft = (kind: 'listen_mc' | 'listen_dialogue', n: number, part: string, plays: number): Draft | null => {
    const picked = take(n);
    if (picked.length < 2) return null;
    const questions = picked.map((s, i) => {
      const wrong = decoys([s], 2, `${part}:${i}`).map((d) => d.source);
      return choice(s.source, wrong, `${part}o:${i}:${s.itemId}`);
    });
    const body: Omit<MockListenTask, 'id' | 'instruction' | 'skill'> = { kind, audio: picked.map((s) => s.target), plays, questions };
    return draft('listening', kind, body);
  };

  // The authored A1 listening (es): ONE coherent text is read aloud and the Spanish questions follow its order (not a translation per line).
  const authoredListen = (kind: 'listen_mc' | 'listen_dialogue', texts: A1ListeningText[], n: number, part: string): Draft => {
    const t = shuffleArray(texts, rank(part))[0];
    const picked = t.questions.slice(0, n);
    const body: Omit<MockListenTask, 'id' | 'instruction' | 'skill'> = {
      kind,
      audio: t.lines,
      plays: DEFAULT_PLAYS,
      questions: picked.map((q, i) => choice(q.correct, q.wrong, `${part}o:${t.id}:${i}`)),
      prompts: picked.map((q) => q.question),
      lineOf: picked.map((q) => q.line),
    };
    return draft('listening', kind === 'listen_mc' ? 'listen_mc_q' : kind, body);
  };
  const authoredListenMc = (): Draft => authoredListen('listen_mc', ES_A1_LISTENING_TEXTS, c.listenMc, 'a1lm');
  const authoredListenDialogue = (): Draft => authoredListen('listen_dialogue', ES_A1_LISTENING_DIALOGUES, c.listenDialogue, 'a1ld');

  // Dictation: the sentences must be written down verbatim (counts as a listening AND a writing mark).
  const dictation = (plays: number): Draft | null => {
    if (c.dictationSentences <= 0) return null;
    const picked = take(c.dictationSentences);
    if (picked.length < c.dictationSentences) return null;
    return draft('listening', 'dictation', { kind: 'dictation', audio: picked.map((s) => s.target), plays, text: picked.map((s) => s.target).join(' ') });
  };

  // --- Writing: the authored tasks (with instruction and content points); the number comes from the assembly. The Spanish A1
  // form belongs to a made-up person (row 490): the seed picks the person.
  const applicant = shuffleArray(ES_A1_APPLICANTS, rank('a1form'))[0];
  const writing: Draft[] = (MOCK_WRITING[`${target}:${level}`] ?? []).map((spec) => (target === 'es' && level === 'A1' && spec.kind === 'form_fill' ? esA1ApplicationForm(applicant) : spec)).map((w) => ({
    skill: 'writing' as const,
    instruction: null,
    task: { ...w, id: '', skill: 'writing', instruction: w.instruction.replace(TASK_PREFIX, '') } as MockTask,
  }));

  const drafts: Record<MockSkill, (Draft | null)[]> = { reading: [], writing, listening: [], speaking: [], use: [] };
  if (bp.plan === 'es-official') {
    const a1 = level === 'A1';
    drafts.reading = [a1 ? authoredReadStory() : readMc(), a1 ? authoredMatch() : matchDraft('match', c.readMatch, 'rm'), a1 ? authoredTrueFalse() : trueFalse(), gapMc()];
    drafts.listening = [
      a1 ? authoredListenMc() : listenDraft('listen_mc', c.listenMc, 'lm', DEFAULT_PLAYS),
      a1 ? authoredListenPlaces() : matchDraft('listen_match', c.listenMatch, 'lx'),
      a1 ? authoredListenDialogue() : listenDraft('listen_dialogue', c.listenDialogue, 'ld', DEFAULT_PLAYS),
    ];
  } else if (bp.plan === 'en-a1') {
    // The first part of listening can be heard once, the dictation and the gaps twice; paper order: listening, reading, writing.
    drafts.listening = [listenDraft('listen_mc', c.listenMc, 'lm', 1), dictation(DEFAULT_PLAYS), listenFill(DEFAULT_PLAYS)];
    drafts.reading = [gapMc(), readMc(), gapType()];
  } else {
    drafts.reading = [readMc(), matchDraft('match', c.readMatch, 'rm'), trueFalse(), gapMc(), gapType()];
    drafts.listening = [
      listenDraft('listen_mc', c.listenMc, 'lm', DEFAULT_PLAYS),
      listenFill(DEFAULT_PLAYS),
      listenDraft('listen_dialogue', c.listenDialogue, 'ld', DEFAULT_PLAYS),
      matchDraft('listen_match', c.listenMatch, 'lx'),
    ];
  }

  // --- Papers: the tasks of the paper's skills one after another, a task's number is its position within the paper.
  const papers: MockPaper[] = bp.papers.map((spec) => {
    // The speaking paper is not built from the words (drafts.speaking stays empty): its tasks are the speaking file's.
    const tasks: MockTask[] = spec.placeholder ? speakingTasks(spec.id) : [];
    for (const skill of spec.skills) {
      for (const d of drafts[skill]) {
        if (!d) continue;
        const n = tasks.length + 1;
        const plays = 'plays' in d.task && typeof d.task.plays === 'number' ? d.task.plays : DEFAULT_PLAYS;
        const instruction = d.instruction ? mockInstruction(target, d.instruction, n, plays) : `${TASK_WORD[target]} ${n}. ${d.task.instruction}`;
        tasks.push({ ...d.task, id: `${spec.id}-${n}`, instruction } as MockTask);
      }
    }
    return { id: spec.id, name: spec.name, minutes: spec.minutes, points: spec.skills.length * 25, placeholder: !!spec.placeholder && tasks.length === 0, tasks };
  });

  return { target, level, seed, official: bp.official, papers, skillNames: bp.skillNames, rule: bp.rule };
}

/** The content fingerprint of the task set: a saved exam can be resumed only if we get this same set back. */
export function mockExamSignature(exam: MockExam): string {
  return String(hashString(JSON.stringify(exam.papers.map((p) => p.tasks))));
}
