// The reworked tasks of the Spanish A1 practice exam (rows 487, 490, 492; plan JAVASLAT-vizsgak-487-490-492-1209, recommended points):
// reading task 1 is ONE longer story with five questions, writing task 1 is a made-up person's form filled in from their message
// (only the value of the message scores), listening task 2 is people in places with Spanish places as options. A2 keeps its tasks.

import { ES_A1_READING_STORIES } from '@/data/exams/mock/es-a1-reading-texts';
import { ES_A1_LISTENING_PLACES } from '@/data/exams/mock/es-a1-listening-texts';
import { ES_A1_APPLICANTS, ES_A1_FORM_FIELD_IDS } from '@/data/exams/mock/es-a1-writing-applicants';
import { findPcicItem, pcicItemsForLevel, setPcicTarget } from '@/data/pcic';
import { detectStructures } from '@/lib/grammar/tenseGate';
import { knownTokens, unknownTokensIn } from '@/lib/knownSentence';
import { learnedEntries } from '@/lib/sentenceCards';
import { sm2NewCard } from '@/lib/sm2';
import { MOCK_WRITING } from '../author';
import { buildMockExam } from '../build';
import { buildGlossaryIndex, mockGlossary } from '../glossary';
import { scoreMockTask } from '../score';
import { fold } from '../writing';
import type { MockExam, MockFormFillTask, MockLevel, MockMatchTask, MockPassageMcTask } from '../types';

afterAll(() => setPcicTarget('es'));

function es(level: MockLevel, seed: number): MockExam {
  setPcicTarget('es');
  return buildMockExam({ target: 'es', level, items: pcicItemsForLevel(level), seed, authored: [] });
}
const paper = (e: MockExam, id: string) => e.papers.find((p) => p.id === id)!.tasks;
const SEEDS = [1, 2, 3, 5, 7, 12];
const sentences = (text: string) => text.split(/(?<=[.!?])\s+/).filter(Boolean);
const wordsOf = (s: string) => s.toLowerCase().replace(/[¿?¡!.,;:]/g, ' ').split(/\s+/).filter(Boolean);
const FUNCTION_WORDS = new Set(['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'de', 'del', 'a', 'al', 'en', 'y', 'no', 'con', 'por', 'para']);

// Every word of the new texts is a word of the A1 deck (the learner of the level knows it, or the glossary explains it), apart from
// numbers, the names of people and places, and these few words the deck does not have yet. Only the present tense (and `ir a`).
const NOT_IN_DECK = new Set(['cumpleaños', 'mole', 'inglés', 'cocinero', 'tomás']);
function a1Unknown(texts: string[]): string[] {
  setPcicTarget('es');
  const cards = pcicItemsForLevel('A1').map((i) => ({ ...sm2NewCard(i.id), state: 'review' as const, interval: 4, reps: 2, due: '2026-10-23', lastReview: '2026-10-01', introducedAt: '2026-10-01' }));
  const known = knownTokens('es', { learned: learnedEntries(cards, 'es', findPcicItem), tenses: new Set(['presente'] as never[]), level: 'A1' });
  const out = new Set<string>();
  for (const t of texts) for (const u of unknownTokensIn(t, 'es', known)) if (!/^\d+$/.test(u) && !NOT_IN_DECK.has(u)) out.add(u);
  return [...out];
}
const structures = (texts: string[]) => new Set<string>(texts.flatMap((t) => [...detectStructures(t)]));
const checkMarks = (strings: string[]) => {
  for (const s of strings) {
    for (const part of sentences(s)) {
      if (part.includes('?')) expect(part).toContain('¿');
      if (part.includes('!')) expect(part).toContain('¡');
    }
    expect(s).not.toContain(String.fromCodePoint(0x2014));
    expect(s).not.toMatch(/Hungr|Budapest|Magyar|forint/i);
  }
};

describe('row 487: the A1 reading story (data)', () => {
  const all = ES_A1_READING_STORIES.flatMap((s) => [s.title, s.text, ...s.questions.flatMap((q) => [q.question, q.correct, ...q.wrong])]);

  it('4+ stories, unique ids, a title, 120-150 words, five questions with three different Spanish answers', () => {
    expect(ES_A1_READING_STORIES.length).toBeGreaterThanOrEqual(4);
    expect(new Set(ES_A1_READING_STORIES.map((s) => s.id)).size).toBe(ES_A1_READING_STORIES.length);
    for (const s of ES_A1_READING_STORIES) {
      expect(s.title.length).toBeGreaterThan(0);
      const n = s.text.split(/\s+/).length;
      expect([s.id, n >= 120 && n <= 150]).toEqual([s.id, true]);
      expect(s.questions).toHaveLength(5);
      for (const q of s.questions) {
        expect(q.question.startsWith('¿') && q.question.endsWith('?')).toBe(true);
        expect(new Set([q.correct, ...q.wrong]).size).toBe(3);
      }
    }
  });

  it('the right answer is not a whole sentence of the story; every word of a wrong answer is in the story (or a function word)', () => {
    const missing: string[] = [];
    for (const s of ES_A1_READING_STORIES) {
      const inText = new Set(wordsOf(s.text));
      for (const q of s.questions) {
        expect(sentences(s.text)).not.toContain(q.correct);
        for (const w of q.wrong) for (const word of wordsOf(w)) if (!inText.has(word) && !FUNCTION_WORDS.has(word)) missing.push(`${s.id}: "${w}" -> ${word}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('¿ and ¡ with every ? and !, no em dash, neutral content', () => checkMarks(all));

  it('A1 words and the present tense only', () => {
    expect(a1Unknown(all)).toEqual([]);
    expect([...structures(all)].every((s) => s === 'presente')).toBe(true);
  });
});

describe('row 487: reading task 1 on the A1 paper is one story with five questions', () => {
  it.each(SEEDS)('seed %i: reading-1 is a story of the data with its five questions in order, the answers shuffled', (seed) => {
    const r1 = paper(es('A1', seed), 'reading')[0] as MockPassageMcTask;
    expect(r1.id).toBe('reading-1');
    expect(r1.kind).toBe('passage_mc');
    expect(r1.skill).toBe('reading');
    expect(r1.instruction).toBe('TAREA 1. Lea el texto y conteste a las preguntas. Marque la opción correcta.');
    const src = ES_A1_READING_STORIES.find((s) => s.text === r1.text)!;
    expect(src).toBeDefined();
    expect(r1.title).toBe(src.title);
    expect(r1.audio).toBeUndefined();
    expect(r1.questions.map((q) => q.stem)).toEqual(src.questions.map((q) => q.question));
    r1.questions.forEach((q, i) => {
      expect(q.options[q.correct]).toBe(src.questions[i].correct);
      expect([...q.options].sort()).toEqual([src.questions[i].correct, ...src.questions[i].wrong].sort());
    });
  });

  it('the seed changes the story, and the right answer is not always in the same place', () => {
    const stories = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((s) => (paper(es('A1', s), 'reading')[0] as MockPassageMcTask).text));
    expect(stories.size).toBeGreaterThan(1);
    const places = new Set(SEEDS.flatMap((s) => (paper(es('A1', s), 'reading')[0] as MockPassageMcTask).questions.map((q) => q.correct)));
    expect(places.size).toBeGreaterThan(1);
  });

  it('the right answers score 5 / 5, wrong ones 0, and the glossary covers the story', () => {
    setPcicTarget('es');
    const r1 = paper(es('A1', 2), 'reading')[0] as MockPassageMcTask;
    expect(scoreMockTask(r1, Object.fromEntries(r1.questions.map((q, i) => [String(i), q.correct]))).correct).toBe(5);
    expect(scoreMockTask(r1, Object.fromEntries(r1.questions.map((q, i) => [String(i), (q.correct + 1) % 3]))).correct).toBe(0);
    const index = buildGlossaryIndex(pcicItemsForLevel('A1'), 'es', 'en');
    expect(mockGlossary(r1, index, new Set()).length).toBeGreaterThan(0);
  });

  it('A2 keeps its generated reading task 1', () => {
    expect(paper(es('A2', 1), 'reading')[0].kind).toBe('read_mc');
  });
});

describe('row 490: the made-up applicant of the A1 form (data)', () => {
  it('4+ people, unique ids, every field has an answer, and every answer is written in the message', () => {
    expect(ES_A1_APPLICANTS.length).toBeGreaterThanOrEqual(4);
    expect(new Set(ES_A1_APPLICANTS.map((a) => a.id)).size).toBe(ES_A1_APPLICANTS.length);
    for (const a of ES_A1_APPLICANTS) {
      const msg = fold(a.message);
      for (const id of ES_A1_FORM_FIELD_IDS) {
        expect([a.id, id, a.answers[id].length > 0]).toEqual([a.id, id, true]);
        expect([a.id, id, msg.includes(fold(a.answers[id][0]))]).toEqual([a.id, id, true]);
      }
    }
  });

  it('the people differ: no two have the same name, city or language', () => {
    for (const id of ['nombre', 'ciudad', 'idioma'] as const) {
      const values = ES_A1_APPLICANTS.map((a) => fold(a.answers[id][0]));
      expect(new Set(values).size).toBe(values.length);
    }
  });

  it('¿ and ¡ with every ? and !, no em dash, neutral content; A1 words and the present tense', () => {
    const all = ES_A1_APPLICANTS.map((a) => a.message);
    checkMarks(all);
    expect(a1Unknown(all)).toEqual([]);
    expect([...structures(all)].every((s) => s === 'presente')).toBe(true);
  });
});

describe('row 490: writing task 1 on the A1 paper is the form of the person in the message', () => {
  it.each(SEEDS)('seed %i: writing-1 shows a message of the data and asks its seven fields', (seed) => {
    const w1 = paper(es('A1', seed), 'writing')[0] as MockFormFillTask;
    expect(w1.kind).toBe('form_fill');
    expect(w1.instruction).toBe('TAREA 1. Lea el mensaje y complete la ficha.');
    const src = ES_A1_APPLICANTS.find((a) => a.message === w1.message)!;
    expect(src).toBeDefined();
    expect(w1.fields.map((f) => f.id)).toEqual([...ES_A1_FORM_FIELD_IDS]);
    for (const f of w1.fields) expect(f.answers).toEqual(src.answers[f.id as (typeof ES_A1_FORM_FIELD_IDS)[number]]);
  });

  it('the seed changes the person', () => {
    const people = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((s) => (paper(es('A1', s), 'writing')[0] as MockFormFillTask).message));
    expect(people.size).toBeGreaterThan(1);
  });

  it('only the values of the message score: the right ones 7 / 7, your own plausible data 0', () => {
    const w1 = paper(es('A1', 3), 'writing')[0] as MockFormFillTask;
    const right = Object.fromEntries(w1.fields.map((f) => [f.id, f.answers![0]]));
    expect(scoreMockTask(w1, right).correct).toBe(7);
    const own = { nombre: 'Ana Kovács', edad: '30', profesion: 'ingeniera', ciudad: 'Toluca', dia: 'viernes', horario: 'mediodía', idioma: 'chino' };
    expect(scoreMockTask(w1, own).correct).toBe(0);
    expect(scoreMockTask(w1, {}).correct).toBe(0);
  });

  it('case, accents, spaces and the article do not matter; the review shows the value of the message', () => {
    const laura = { ...(MOCK_WRITING['es:A1'][0] as Omit<MockFormFillTask, 'id' | 'skill'>), id: 'w1', skill: 'writing' } as MockFormFillTask;
    expect(laura.message).toBe(ES_A1_APPLICANTS[0].message);
    const r = scoreMockTask(laura, { nombre: 'laura  ruiz', edad: '34', profesion: 'Maestra', ciudad: 'PUEBLA', dia: 'los jueves', horario: 'por la tarde', idioma: 'ingles' });
    expect(r.correct).toBe(7);
    const wrong = scoreMockTask(laura, { ciudad: 'Puebla de los Ángeles', dia: 'martes' });
    expect(wrong.items.find((i) => i.label === laura.fields.find((f) => f.id === 'ciudad')!.label)).toMatchObject({ ok: false, expected: 'Puebla' });
    expect(wrong.items.find((i) => i.label === laura.fields.find((f) => f.id === 'dia')!.label)).toMatchObject({ ok: false, expected: 'jueves' });
  });

  it('the glossary covers the message', () => {
    setPcicTarget('es');
    const w1 = paper(es('A1', 1), 'writing')[0] as MockFormFillTask;
    const index = buildGlossaryIndex(pcicItemsForLevel('A1'), 'es', 'en');
    const terms = mockGlossary(w1, index, new Set()).map((g) => g.term.toLowerCase());
    expect(terms.some((t) => fold(w1.message!).includes(fold(t)) && !fold(w1.context).includes(fold(t)))).toBe(true);
  });
});

describe('listening task 2 of A1: people and places, Spanish options (plan point 3)', () => {
  it('data: 6+ entries, unique ids and places, ¿ ¡ marks, the line does not name its place; A1 words, present tense', () => {
    expect(ES_A1_LISTENING_PLACES.length).toBeGreaterThanOrEqual(6);
    expect(new Set(ES_A1_LISTENING_PLACES.map((p) => p.id)).size).toBe(ES_A1_LISTENING_PLACES.length);
    expect(new Set(ES_A1_LISTENING_PLACES.map((p) => p.place)).size).toBe(ES_A1_LISTENING_PLACES.length);
    for (const p of ES_A1_LISTENING_PLACES) {
      const noun = wordsOf(p.place).filter((w) => !FUNCTION_WORDS.has(w));
      for (const w of noun) expect([p.id, wordsOf(p.line).includes(w)]).toEqual([p.id, false]);
    }
    const all = ES_A1_LISTENING_PLACES.flatMap((p) => [p.line, p.place]);
    checkMarks(all);
    expect(a1Unknown(all)).toEqual([]);
    expect([...structures(all)].every((s) => s === 'presente')).toBe(true);
  });

  it.each(SEEDS)('seed %i: listening-2 reads four people of the data, the options are five Spanish places, the key is each line’s place', (seed) => {
    const l2 = paper(es('A1', seed), 'listening')[1] as MockMatchTask;
    expect(l2.id).toBe('listening-2');
    expect(l2.kind).toBe('listen_match');
    expect(l2.optionsInTarget).toBe(true);
    expect(l2.instruction).toBe('TAREA 2. Va a escuchar a unas personas. Cada persona se escucha dos veces. ¿Dónde está cada una? Relacione a cada persona con un lugar. Hay más lugares que personas.');
    expect(l2.audio).toHaveLength(4);
    expect(l2.prompts).toHaveLength(4);
    expect(l2.options).toHaveLength(5);
    const places = new Set(ES_A1_LISTENING_PLACES.map((p) => p.place));
    for (const o of l2.options) expect(places.has(o.text)).toBe(true);
    l2.prompts.forEach((pr, i) => {
      const src = ES_A1_LISTENING_PLACES.find((p) => p.line === l2.audio![i])!;
      expect(src).toBeDefined();
      expect(l2.options.find((o) => o.id === l2.answer[pr.id])!.text).toBe(src.place);
    });
    expect(scoreMockTask(l2, l2.answer).correct).toBe(4);
  });

  // The places are A1 words (the data test above), so the listening task keeps no glossary (glossary.test.ts: none for listening).
  it('the seed changes the people', () => {
    const sets = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((s) => (paper(es('A1', s), 'listening')[1] as MockMatchTask).audio!.join('|')));
    expect(sets.size).toBeGreaterThan(1);
  });

  it('A2 keeps its generated listening match (English meanings)', () => {
    const l = paper(es('A2', 1), 'listening').find((t) => t.kind === 'listen_match') as MockMatchTask;
    expect(l.optionsInTarget).toBeUndefined();
  });
});
