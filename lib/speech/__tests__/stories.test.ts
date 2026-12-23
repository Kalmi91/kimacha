import { CORPUS_NAMES } from '@/lib/corpusNames';
import { sentenceTokens } from '@/lib/knownSentence';
import type { Lang } from '@/lib/languagePair';
import { matchSpoken } from '@/lib/practice/situationMatch';
import {
  MAX_BACKS,
  MAX_TRIES,
  STORIES,
  answerTurn,
  backsOn,
  bubbleOf,
  closingOf,
  currentTurn,
  finishedProgress,
  judgeAnswer,
  longestPath,
  parseRun,
  progressById,
  progressOf,
  reviewItems,
  savedRun,
  setMode,
  skipTurn,
  speakable,
  splitBubble,
  startStory,
  storiesFor,
  storiesOfLevel,
  turnById,
  unknownWords,
  type SpeechStory,
  type StoryRun,
  type StoryText,
} from '../stories';

const story = STORIES[0];
// the first story walked on its first branch everywhere (the talk, then the two questions about her)
const FIRST_WAY = ['name', 'from', 'age', 'family1', 'family2', 'work', 'study', 'speak', 'learn', 'learn2', 'bye', 'recall1', 'recall2'];
const total = FIRST_WAY.length;
const right = (branch = 0, text = 'me llamo Ana') => ({ branch, text });
const wrong = (text = 'hola') => ({ branch: null, text });
// a run on the turn `id` of the first way, every earlier turn answered right at the first try on its first branch
const at = (id: string, run: StoryRun = startStory(story, 'voice')): StoryRun => {
  let state = run;
  while (currentTurn(story, state).id !== id) state = answerTurn(state, story, right());
  return state;
};

describe('storiesFor / storiesOfLevel', () => {
  it('Spanish has the stories, every other direction has none', () => {
    expect(storiesFor('es', 'en')).toEqual(STORIES);
    expect(storiesFor('en')).toEqual([]);
    expect(storiesFor('hu')).toEqual([]);
    expect(storiesFor('de')).toEqual([]);
  });

  it('a level lists its own stories only', () => {
    expect(storiesOfLevel('es', 'A1', 'hu').map((s) => s.id)).toContain('a1-presentacion');
    expect(storiesOfLevel('es', 'A2', 'hu')).toEqual([]);
    expect(storiesOfLevel('en', 'A1', 'hu')).toEqual([]);
  });

  it("a story without the learner's language is not offered (nothing of another language in its place)", () => {
    expect(storiesFor('es', 'fr' as unknown as Lang)).toEqual([]);
  });
});

describe('unknownWords', () => {
  it('the words none of whose forms is known, forms compared in lower case', () => {
    const known = new Set(['hola', 'soy', 'oaxaca']);
    const words = unknownWords(story, known).map((w) => w.es);
    expect(words).not.toContain('hola');
    expect(words).not.toContain('ser');
    expect(words).not.toContain('Oaxaca');
    expect(words).toContain('la vecina');
    expect(words).toContain('un poco');
  });

  it('everything known: nothing is new, nothing known: every word', () => {
    const everything = new Set(story.words.flatMap((w) => w.forms.map((f) => f.toLowerCase())));
    expect(unknownWords(story, everything)).toEqual([]);
    expect(unknownWords(story, new Set())).toHaveLength(story.words.length);
  });
});

describe('the run', () => {
  it('starts on the first turn with nothing counted', () => {
    expect(startStory(story, 'voice')).toEqual({ id: story.id, mode: 'voice', path: ['name'], tries: 0, firstTry: 0, answers: [], backs: [], misses: [], done: false });
    expect(startStory(story, 'type').mode).toBe('type');
  });

  it('a right answer at the first try: the text and the branch are kept, a point, the story goes on with the branch\'s next turn', () => {
    const next = answerTurn(startStory(story, 'voice'), story, right(0, 'me llamo Ana'));
    expect(next).toMatchObject({ path: ['name', 'from'], tries: 0, firstTry: 1, done: false, answers: [{ text: 'me llamo Ana', ok: true, branch: 0 }] });
  });

  it('the answer decides how the story goes on: every branch of a turn leads where its next says', () => {
    const work = at('work');
    expect(currentTurn(story, answerTurn(work, story, right(0))).id).toBe('study');
    expect(currentTurn(story, answerTurn(work, story, right(1))).id).toBe('speak');
    expect(currentTurn(story, answerTurn(work, story, right(2))).id).toBe('speak');
    expect(currentTurn(story, answerTurn(work, story, right(3))).id).toBe('like');
    expect(answerTurn(work, story, right(3)).answers[5]).toMatchObject({ ok: true, branch: 3 });
  });

  it('a wrong answer is one more try, kept with its turn, and nothing else', () => {
    const start = startStory(story, 'voice');
    expect(answerTurn(start, story, wrong())).toEqual({ ...start, tries: 1, misses: [{ at: 0, text: 'hola' }] });
    expect(answerTurn(answerTurn(start, story, wrong()), story, wrong())).toEqual({ ...start, tries: 2, misses: [{ at: 0, text: 'hola' }, { at: 0, text: 'hola' }] });
  });

  it('a right answer after a wrong one moves on without a point, and the tries start again', () => {
    const next = answerTurn(answerTurn(startStory(story, 'voice'), story, wrong()), story, right());
    expect(next).toMatchObject({ path: ['name', 'from'], tries: 0, firstTry: 0, answers: [{ ok: true }] });
  });

  it('Next is allowed from two wrong tries only: the first say line of the main branch goes in as given up, no point', () => {
    const start = startStory(story, 'voice');
    expect(skipTurn(start, story)).toBe(start);
    const one = answerTurn(start, story, wrong());
    expect(skipTurn(one, story)).toBe(one);
    const two = answerTurn(one, story, wrong());
    expect(two.tries).toBe(MAX_TRIES);
    expect(skipTurn(two, story)).toMatchObject({ path: ['name', 'from'], tries: 0, firstTry: 0, done: false, answers: [{ text: 'Me llamo ___.', ok: false, branch: 0 }] });
  });

  it('a given-up turn follows its `main` branch (work: the fourth, speak: the first one that is no ask-back)', () => {
    const giveUp = (run: StoryRun) => skipTurn(answerTurn(answerTurn(run, story, wrong()), story, wrong()), story);
    const work = giveUp(at('work'));
    expect(currentTurn(story, work).id).toBe('like');
    expect(work.answers[5]).toEqual({ text: 'Trabajo en una oficina.', ok: false, branch: 3 });
    expect(currentTurn(story, giveUp(at('speak'))).id).toBe('learn');
  });

  it('the last answer finishes the run, and a finished run does not change', () => {
    let state = startStory(story, 'type');
    for (let i = 0; i < total; i++) {
      expect(state.done).toBe(false);
      state = answerTurn(state, story, right(0, `answer ${i}`));
    }
    expect(state).toMatchObject({ path: FIRST_WAY, done: true, firstTry: total });
    expect(state.answers).toHaveLength(total);
    expect(answerTurn(state, story, right())).toBe(state);
    expect(answerTurn(state, story, wrong())).toBe(state);
    expect(skipTurn(state, story)).toBe(state);
  });

  it('the last turn given up also finishes the run', () => {
    let state = at('recall2');
    state = answerTurn(answerTurn(state, story, wrong()), story, wrong());
    state = skipTurn(state, story);
    expect(state).toMatchObject({ path: FIRST_WAY, done: true, firstTry: total - 1 });
    expect(state.answers[total - 1]).toEqual({ text: 'Es de Oaxaca.', ok: false, branch: 0 });
  });

  it('the way of answering changes the run only', () => {
    const start = startStory(story, 'voice');
    expect(setMode(start, 'type')).toEqual({ ...start, mode: 'type' });
    expect(setMode(start, 'voice')).toBe(start);
  });
});

describe('judging an answer', () => {
  const work = turnById(story, 'work')!;

  it('the first branch with a right match, in data order', () => {
    expect(judgeAnswer(work, 'no trabajo', { lang: 'es' }).branch).toBe(0);
    expect(judgeAnswer(work, 'soy estudiante', { lang: 'es' }).branch).toBe(1);
    expect(judgeAnswer(work, 'busco trabajo', { lang: 'es' }).branch).toBe(2);
    expect(judgeAnswer(work, 'soy maestra', { lang: 'es' }).branch).toBe(3);
    expect(judgeAnswer(work, 'trabajo en una oficina', { lang: 'es' }).branch).toBe(3);
  });

  it('a wrong answer: no branch, the red words come from the closest answer over all branches', () => {
    const { branch, match } = judgeAnswer(work, 'estudio', { lang: 'es' });
    expect(branch).toBeNull();
    expect(match.right).toBe(false);
    expect(match.best).toBe('Estudio *');
    expect(judgeAnswer(work, 'la mesa es azul', { lang: 'es' }).branch).toBeNull();
  });
});

describe('the counter, the bubbles and the voice', () => {
  it('the longest way from a turn counts the turns to an end, itself included', () => {
    // the way through like and like2 is the longest: name, from, age, family1, family2, work, like, like2, speak, learn, learn2, bye, recall1, recall2
    expect(longestPath(story, 'name')).toBe(14);
    expect(longestPath(story, 'work')).toBe(9);
    expect(longestPath(story, 'bye')).toBe(3);
    expect(longestPath(story, 'recall2')).toBe(1);
  });

  it('the longest way looks at each turn once: the restaurant story took millions of steps and froze the screen', () => {
    for (const s of STORIES) {
      let looked = 0;
      const turns = s.turns.map((turn) => new Proxy(turn, { get: (o, key) => (key === 'branches' && looked++, Reflect.get(o, key)) }));
      longestPath({ ...s, turns }, s.turns[0].id);
      expect(looked).toBeLessThanOrEqual(s.turns.length);
    }
  });

  it('answered + 1 over answered + the longest way ahead (6/14 on the work turn), a finished run: all of it', () => {
    expect(progressOf(story, startStory(story, 'voice'))).toEqual({ n: 1, total: 14 });
    expect(progressOf(story, at('work'))).toEqual({ n: 6, total: 14 });
    // the student answer skips like and like2 of the longest way
    expect(progressOf(story, answerTurn(at('work'), story, right(1)))).toEqual({ n: 7, total: 12 });
    let state = startStory(story, 'voice');
    for (let i = 0; i < total; i++) state = answerTurn(state, story, right());
    expect(progressOf(story, state)).toEqual({ n: 13, total: 13 });
  });

  it('her reaction to a right answer and the next line are one bubble, in every language; a given-up turn has no reaction', () => {
    const run = answerTurn(startStory(story, 'voice'), story, right());
    const second = turnById(story, 'from')!;
    expect(bubbleOf(story, run, 0, 'es')).toBe(story.turns[0].es);
    expect(bubbleOf(story, run, 1, 'es')).toBe(`Mucho gusto. ${second.es}`);
    expect(bubbleOf(story, run, 1, 'en')).toBe(`Nice to meet you. ${second.en}`);
    const gaveUp = skipTurn(answerTurn(answerTurn(startStory(story, 'voice'), story, wrong()), story, wrong()), story);
    expect(bubbleOf(story, gaveUp, 1, 'es')).toBe(second.es);
  });

  it('a blank is left out of what the voice reads', () => {
    expect(speakable('Me llamo ___.')).toBe('Me llamo .');
    expect(speakable('Tengo ___ años.')).toBe('Tengo  años.');
    expect(speakable('Hablo un poco.')).toBe('Hablo un poco.');
  });
});

describe('her closing words', () => {
  const text = (es: string): StoryText => ({ es, en: es, hu: es, de: es });
  const small: SpeechStory = {
    ...story,
    id: 'small',
    turns: [
      { id: 'a', ...text('a'), branches: [{ answers: ['Sí'], say: [text('Sí.')], reply: text('Gracias.'), next: 'b' }] },
      { id: 'b', ...text('b'), branches: [{ answers: ['Sí'], say: [text('Sí.')], reply: text('Adiós.') }, { answers: ['No'], say: [text('No.')] }] },
    ],
  };

  it('a last reply on a branch without next turn is the closing bubble; none without a reply or before the end', () => {
    let run = answerTurn(startStory(small, 'type'), small, right(0, 'sí'));
    expect(closingOf(small, run, 'es')).toBeNull();
    expect(closingOf(small, answerTurn(run, small, right(0, 'sí')), 'es')).toBe('Adiós.');
    expect(closingOf(small, answerTurn(run, small, right(1, 'no')), 'es')).toBeNull();
    run = startStory(story, 'type');
    for (let i = 0; i < total; i++) run = answerTurn(run, story, right());
    expect(closingOf(story, run, 'es')).toBeNull();
  });
});

describe('saving a run', () => {
  const open = answerTurn(answerTurn(startStory(story, 'type'), story, right(0, 'soy Ana')), story, wrong());

  it('round trip: an open run comes back as it was, also through JSON', () => {
    expect(parseRun(savedRun(open), STORIES)).toEqual(open);
    expect(parseRun(JSON.parse(JSON.stringify(savedRun(open))), STORIES)).toEqual(open);
    const branched = answerTurn(at('work'), story, right(1));
    expect(parseRun(savedRun(branched), STORIES)).toEqual(branched);
  });

  it('a finished run comes back finished', () => {
    let state = startStory(story, 'voice');
    for (let i = 0; i < total; i++) state = answerTurn(state, story, right());
    expect(parseRun(savedRun(state), STORIES)).toEqual(state);
  });

  it('a run saved by an older version (v 1, v 2) is dropped cleanly, the story starts from the beginning', () => {
    const old = { v: 1, id: story.id, mode: 'type', turn: 1, tries: 0, firstTry: 1, answers: [{ text: 'soy Ana', ok: true }], done: false };
    expect(parseRun(old, STORIES)).toBeNull();
    // v 2 had the same ids on the way: it must not be taken for a run of the new story
    expect(parseRun({ ...(savedRun(open) as object), v: 2 }, STORIES)).toBeNull();
    expect((savedRun(open) as { v: number }).v).toBe(3);
  });

  it('drops a broken run, one of a story that is gone, or one that does not fit the story\'s graph', () => {
    const saved = savedRun(open) as Record<string, unknown>;
    expect(parseRun(null, STORIES)).toBeNull();
    expect(parseRun('run', STORIES)).toBeNull();
    expect(parseRun({}, STORIES)).toBeNull();
    expect(parseRun(saved, [])).toBeNull();
    expect(parseRun({ ...saved, id: 'other' }, STORIES)).toBeNull();
    expect(parseRun({ ...saved, v: 4 }, STORIES)).toBeNull();
    expect(parseRun({ ...saved, mode: 'sing' }, STORIES)).toBeNull();
    expect(parseRun({ ...saved, tries: 'x' }, STORIES)).toBeNull();
    // the path
    expect(parseRun({ ...saved, path: [] }, STORIES)).toBeNull();
    expect(parseRun({ ...saved, path: ['from', 'age'] }, STORIES)).toBeNull();
    expect(parseRun({ ...saved, path: ['name', 'nowhere'] }, STORIES)).toBeNull();
    expect(parseRun({ ...saved, path: ['name', 'age'] }, STORIES)).toBeNull();
    expect(parseRun({ ...saved, path: 'name' }, STORIES)).toBeNull();
    // the answers are one per finished turn, each on a branch of its turn that leads to the next turn of the path
    expect(parseRun({ ...saved, answers: [] }, STORIES)).toBeNull();
    expect(parseRun({ ...saved, answers: [{ text: 1, ok: true, branch: 0 }] }, STORIES)).toBeNull();
    expect(parseRun({ ...saved, answers: [{ text: 'x', ok: true }] }, STORIES)).toBeNull();
    expect(parseRun({ ...saved, answers: [{ text: 'x', ok: true, branch: 5 }] }, STORIES)).toBeNull();
    expect(parseRun({ ...saved, answers: [null] }, STORIES)).toBeNull();
    // more points than right answers
    expect(parseRun({ ...saved, firstTry: 2 }, STORIES)).toBeNull();
    // done must agree with the path
    expect(parseRun({ ...saved, done: true }, STORIES)).toBeNull();
    let state = startStory(story, 'voice');
    for (let i = 0; i < total; i++) state = answerTurn(state, story, right());
    expect(parseRun({ ...(savedRun(state) as object), done: false }, STORIES)).toBeNull();
  });
});

describe('the progress row', () => {
  it('best and total are one pair of one run: only a run with a higher share of right answers replaces both, the others only move the date', () => {
    expect(finishedProgress({ best: 4, total: 5, at: '2026-11-01' }, { firstTry: 4 }, 7, '2026-11-03')).toEqual({ best: 4, total: 5, at: '2026-11-03' });
    expect(finishedProgress({ best: 4, total: 5, at: '2026-11-01' }, { firstTry: 3 }, 7, '2026-11-03')).toEqual({ best: 4, total: 5, at: '2026-11-03' });
    // 5 of 7 is not a better share than 4 of 5, however many points
    expect(finishedProgress({ best: 4, total: 5, at: '2026-11-01' }, { firstTry: 5 }, 7, '2026-11-03')).toEqual({ best: 4, total: 5, at: '2026-11-03' });
    expect(finishedProgress({ best: 4, total: 5, at: '2026-11-01' }, { firstTry: 6 }, 7, '2026-11-03')).toEqual({ best: 6, total: 7, at: '2026-11-03' });
    expect(finishedProgress({ best: 4 }, { firstTry: 3 }, 7, '2026-11-03')).toEqual({ best: 3, total: 7, at: '2026-11-03' });
  });

  it('a row saved before the stories grew (7/8) is beaten by a better share on the longer way, not by more points (7/17)', () => {
    const old = { best: 7, total: 8, at: '2026-11-01' };
    expect(finishedProgress(old, { firstTry: 7 }, 17, '2026-11-05')).toEqual({ best: 7, total: 8, at: '2026-11-05' });
    expect(finishedProgress(old, { firstTry: 14 }, 17, '2026-11-05')).toEqual({ best: 7, total: 8, at: '2026-11-05' });
    expect(finishedProgress(old, { firstTry: 15 }, 17, '2026-11-05')).toEqual({ best: 15, total: 17, at: '2026-11-05' });
    expect(finishedProgress({ best: 0, total: 0 }, { firstTry: 1 }, 17, '2026-11-05')).toEqual({ best: 1, total: 17, at: '2026-11-05' });
  });

  it('best keeps the higher value, the date is the last finish', () => {
    expect(finishedProgress(null, { firstTry: 4 }, 6, '2026-11-03')).toEqual({ best: 4, total: 6, at: '2026-11-03' });
    expect(finishedProgress({ best: 5, total: 6, at: '2026-11-01' }, { firstTry: 3 }, 6, '2026-11-03')).toEqual({ best: 5, total: 6, at: '2026-11-03' });
    expect(finishedProgress({ best: 2, total: 6, at: '2026-11-01' }, { firstTry: 6 }, 6, '2026-11-03').best).toBe(6);
    expect(finishedProgress({ best: 'x' }, { firstTry: 1 }, 6, '2026-11-03').best).toBe(1);
  });

  it('reads the finished stories from the rows, broken ones are ignored', () => {
    const rows = [
      { itemId: 'a1-presentacion', state: 'done', data: { best: 4, total: 6, at: '2026-11-03' } },
      { itemId: 'broken', state: 'done', data: { best: 'x' } },
      { itemId: 'open', state: 'open', data: { best: 1, total: 6 } },
      { itemId: 'none', state: 'done', data: null },
    ];
    expect([...progressById(rows)]).toEqual([['a1-presentacion', { best: 4, total: 6, at: '2026-11-03' }]]);
  });
});

// ---- the check every story of the file has to pass (the next stories are added to the same file) ----

const LANGS: Lang[] = ['en', 'es', 'hu', 'de'];
// what the learner says for the blank of a `say` line
const TEST_WORD = 'Ana';
const filled = (line: string) => line.replace(/_+/g, TEST_WORD);
const blanked = (line: string) => line.replace(/_+/g, ' ');

/** The ids a turn can lead to. */
const nextsOf = (s: SpeechStory, id: string): string[] => (turnById(s, id)?.branches ?? []).flatMap((b) => (b.next ? [b.next] : []));

/** A way back to a turn already on the way (a cycle), or null. */
function cycleIn(s: SpeechStory): string[] | null {
  const walk = (id: string, way: string[]): string[] | null => {
    if (way.includes(id)) return [...way, id];
    for (const next of nextsOf(s, id)) {
      const found = walk(next, [...way, id]);
      if (found) return found;
    }
    return null;
  };
  return walk(s.turns[0].id, []);
}

/** Every way through the story as the ids of its turns (there is no cycle: the check below). */
function waysOf(s: SpeechStory, id: string = s.turns[0].id): string[][] {
  const nexts = [...new Set(nextsOf(s, id))];
  return nexts.length === 0 ? [[id]] : nexts.flatMap((next) => waysOf(s, next).map((way) => [id, ...way]));
}

describe.each(STORIES.map((s) => [s.id, s] as const))('story check: %s', (_id, s) => {
  it('every next exists, there is no cycle, every turn is reached and the story ends', () => {
    const ids = s.turns.map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const turn of s.turns) {
      expect([turn.id, turn.branches.length > 0]).toEqual([turn.id, true]);
      for (const next of nextsOf(s, turn.id)) expect({ from: turn.id, next, exists: ids.includes(next) }).toMatchObject({ exists: true });
      if (turn.main !== undefined) expect(turn.branches[turn.main]).toBeDefined();
    }
    expect(cycleIn(s)).toBeNull();
    const reached = new Set<string>();
    const visit = (id: string) => {
      if (reached.has(id)) return;
      reached.add(id);
      nextsOf(s, id).forEach(visit);
    };
    visit(s.turns[0].id);
    expect(ids.filter((id) => !reached.has(id))).toEqual([]);
    // an end = a branch without next, and every way goes there (no cycle, so it has to)
    expect(s.turns.some((turn) => turn.branches.some((b) => !b.next))).toBe(true);
  });

  it('the answer changes the story: at least one turn has branches with different next turns', () => {
    expect(s.turns.some((turn) => new Set(turn.branches.map((b) => b.next ?? '')).size > 1)).toBe(true);
  });

  it('every turn shows at least two lines under "You can say"', () => {
    for (const turn of s.turns) expect([turn.id, turn.branches.reduce((n, b) => n + b.say.length, 0) >= 2]).toEqual([turn.id, true]);
    for (const turn of s.turns) for (const b of turn.branches) expect([turn.id, b.say.length > 0, b.answers.length > 0]).toEqual([turn.id, true, true]);
  });

  it.each([false, true])('every say line is accepted by its own branch and by no earlier branch that leads elsewhere or reacts differently (typed with strict accents: %s)', (strictAccents) => {
    for (const turn of s.turns) {
      turn.branches.forEach((b, j) => {
        for (const line of b.say) {
          const heard = filled(line.es);
          const own = matchSpoken(heard, b.answers, { lang: 'es', anyNumber: b.anyNumber, strictAccents }).right;
          expect({ turn: turn.id, heard, own }).toEqual({ turn: turn.id, heard, own: true });
          for (let i = 0; i < j; i++) {
            const earlier = turn.branches[i];
            const same = earlier.next === b.next && JSON.stringify(earlier.reply) === JSON.stringify(b.reply);
            const taken = matchSpoken(heard, earlier.answers, { lang: 'es', anyNumber: earlier.anyNumber, strictAccents }).right;
            if (!same) expect({ turn: turn.id, heard, earlier: i, taken }).toEqual({ turn: turn.id, heard, earlier: i, taken: false });
          }
          // the judge sends it to its own branch, or to an earlier one that is the same for the story
          const at = judgeAnswer(turn, heard, { lang: 'es', strictAccents }).branch;
          expect({ turn: turn.id, heard, at: at !== null && at <= j }).toEqual({ turn: turn.id, heard, at: true });
        }
      });
    }
  });

  it('every text exists in the four languages', () => {
    const texts: StoryText[] = [s.title, s.teaser, s.intro, s.outro, ...s.words, ...s.turns, ...s.turns.flatMap((turn) => (turn.scene ? [turn.scene] : [])), ...s.turns.flatMap((turn) => turn.branches.flatMap((b) => [...b.say, ...(b.reply ? [b.reply] : [])]))];
    for (const text of texts) for (const lang of LANGS) expect(text[lang].trim()).not.toBe('');
    for (const w of s.words) expect(w.forms.length).toBeGreaterThan(0);
  });

  it('the English texts are English: no Spanish letters or function words, and not the Spanish text', () => {
    const all: StoryText[] = [s.title, s.teaser, s.intro, s.outro, ...s.words, ...s.turns, ...s.turns.flatMap((turn) => (turn.scene ? [turn.scene] : [])), ...s.turns.flatMap((turn) => turn.branches.flatMap((b) => [...b.say, ...(b.reply ? [b.reply] : [])]))];
    const spanish = /[¿¡ñáéíóúü]|(^|[^\p{L}])(el|la|los|las|una|de|en|por|muy|qué|tu|mi|y)(?![\p{L}])/iu;
    const bad = all.filter((x) => spanish.test(x.en) || x.en === x.es).map((x) => x.en);
    expect(bad).toEqual([]);
  });

  it('every token of the lines and the say lines is a form of the story or a name', () => {
    const own = new Set(s.words.flatMap((w) => w.forms.map((f) => f.toLowerCase())));
    const names = new Set([...CORPUS_NAMES.es.flatMap((n) => sentenceTokens(n, 'es')), ...sentenceTokens(s.speaker, 'es')]);
    const unknown: string[] = [];
    for (const turn of s.turns) {
      const texts = [turn.es, ...turn.branches.flatMap((b) => [...b.say.map((x) => blanked(x.es)), ...(b.reply ? [b.reply.es] : [])])];
      for (const text of texts) for (const token of sentenceTokens(text, 'es')) if (!own.has(token) && !names.has(token)) unknown.push(token);
    }
    expect([...new Set(unknown)]).toEqual([]);
  });

  it('every way ends: no turn twice on it, and its last turn has a branch that ends the story', () => {
    const ways = waysOf(s);
    expect(ways.length).toBeGreaterThan(1);
    for (const way of ways) {
      expect(new Set(way).size).toBe(way.length);
      expect(turnById(s, way[way.length - 1])!.branches.some((b) => !b.next && !b.back)).toBe(true);
    }
  });

  it('every turn has at least three answer groups that share no answer (the ask-backs come on top)', () => {
    for (const turn of s.turns) {
      expect({ turn: turn.id, groups: turn.branches.filter((b) => !b.back).length >= 3 }).toEqual({ turn: turn.id, groups: true });
      const all = turn.branches.flatMap((b) => b.answers.map((a) => a.toLowerCase()));
      expect({ turn: turn.id, shared: all.filter((a, i) => all.indexOf(a) !== i) }).toEqual({ turn: turn.id, shared: [] });
    }
  });

  it('asking back: at least two turns have a branch that answers and returns (a reply that asks again, no next, never the first branch, all at the end)', () => {
    expect(s.turns.filter((turn) => turn.branches.some((b) => b.back)).length).toBeGreaterThanOrEqual(2);
    for (const turn of s.turns) {
      const first = turn.branches.findIndex((b) => b.back);
      expect({ turn: turn.id, firstIsBack: Boolean(turn.branches[0].back) }).toEqual({ turn: turn.id, firstIsBack: false });
      if (first >= 0) expect({ turn: turn.id, backsAtTheEnd: turn.branches.slice(first).every((b) => b.back) }).toEqual({ turn: turn.id, backsAtTheEnd: true });
      for (const b of turn.branches.filter((x) => x.back)) {
        expect({ turn: turn.id, reply: Boolean(b.reply), next: b.next }).toEqual({ turn: turn.id, reply: true, next: undefined });
        expect({ turn: turn.id, asksAgain: b.reply!.es.trim().endsWith('?') }).toEqual({ turn: turn.id, asksAgain: true });
      }
      if (turn.main !== undefined) expect(turn.branches[turn.main].back).toBeFalsy();
    }
  });

  it('at least three follow-up chains of two or more questions: every one is skipped by some way and gone through whole by another', () => {
    const chains = [...new Set(s.turns.flatMap((turn) => (turn.chain ? [turn.chain] : [])))];
    expect(chains.length).toBeGreaterThanOrEqual(3);
    const ways = waysOf(s);
    for (const chain of chains) {
      const ids = s.turns.filter((turn) => turn.chain === chain).map((turn) => turn.id);
      expect({ chain, questions: ids.length >= 2 }).toEqual({ chain, questions: true });
      expect({ chain, whole: ways.some((way) => ids.every((id) => way.includes(id))) }).toEqual({ chain, whole: true });
      expect({ chain, skipped: ways.some((way) => !ids.every((id) => way.includes(id))) }).toEqual({ chain, skipped: true });
    }
  });

  it('scene lines: the app tells what happens in between, in every language; the restaurant has its whole arc', () => {
    const scenes = s.turns.filter((turn) => turn.scene);
    expect(scenes.length).toBeGreaterThanOrEqual(s.id === 'a1-restaurante' ? 4 : 3);
    for (const turn of scenes) for (const lang of LANGS) expect({ turn: turn.id, lang, text: turn.scene![lang].trim() !== '' }).toEqual({ turn: turn.id, lang, text: true });
    if (s.id === 'a1-restaurante') {
      // greeting, ordering, the waiter leaves, the food comes (a scene), a question about it, the bill, goodbye
      const arc = ['table', 'menu', 'leave', 'food', 'bill', 'pay', 'bye'];
      const ways = waysOf(s);
      expect(ways.some((way) => arc.every((id, i) => way.indexOf(id) >= 0 && (i === 0 || way.indexOf(id) > way.indexOf(arc[i - 1]))))).toBe(true);
      expect(turnById(s, 'food')!.scene).toBeDefined();
      expect(turnById(s, 'pay')!.scene).toBeDefined();
    }
  });

  it("the learner's own life has free slots, and after the talk come at least two questions about her on facts that came up twice", () => {
    expect(s.turns.some((turn) => !turn.recall && turn.branches.some((b) => b.answers.some((a) => a.includes('*'))))).toBe(true);
    const recalls = s.turns.filter((turn) => turn.recall);
    expect(recalls.length).toBeGreaterThanOrEqual(2);
    const ways = waysOf(s);
    for (const way of ways) {
      const at = way.findIndex((id) => turnById(s, id)!.recall);
      expect(at).toBeGreaterThan(0);
      // only questions about her from there on, and the goodbye with its reason right before them
      expect(way.slice(at).every((id) => turnById(s, id)!.recall)).toBe(true);
      expect(way.length - at).toBeGreaterThanOrEqual(2);
      expect(turnById(s, way[at - 1])!.es).toMatch(/tengo que/i);
    }
    for (const turn of recalls) {
      const { key, seen } = turn.recall!;
      expect(new Set(seen).size).toBeGreaterThanOrEqual(2);
      for (const id of seen) {
        // a line every way goes through, that says the fact
        expect({ turn: turn.id, seen: id, everyWay: ways.every((way) => way.includes(id)) }).toEqual({ turn: turn.id, seen: id, everyWay: true });
        expect({ turn: turn.id, seen: id, says: turnById(s, id)!.es.toLowerCase().includes(key) }).toEqual({ turn: turn.id, seen: id, says: true });
        expect(turnById(s, id)!.recall).toBeUndefined();
      }
      // a free slot would take any answer
      expect({ turn: turn.id, free: turn.branches.some((b) => b.answers.some((a) => a.includes('*'))) }).toEqual({ turn: turn.id, free: false });
    }
  });
});

describe('the first story: broad answers (FB582, FB583)', () => {
  const speak = turnById(story, 'speak')!;
  const bye = turnById(story, 'bye')!;
  const branchOf = (turn: typeof speak, said: string) => judgeAnswer(turn, said, { lang: 'es' }).branch;

  it('FB582: "puedo hablar español", "sí", "no", "un poco" and "no mucho" are all answers to "¿Hablas español?"', () => {
    expect(branchOf(speak, 'puedo hablar español')).toBe(2);
    expect(branchOf(speak, 'sí')).toBe(2);
    expect(branchOf(speak, 'no')).toBe(1);
    expect(branchOf(speak, 'un poco')).toBe(0);
    expect(branchOf(speak, 'no mucho')).toBe(1);
    expect(branchOf(speak, 'Sí, hablo español')).toBe(2);
    expect(branchOf(speak, 'hablo un poco de español')).toBe(0);
  });

  it('the first turns take a bare name, a bare country, and an age as a bare number', () => {
    const name = turnById(story, 'name')!;
    const from = turnById(story, 'from')!;
    const age = turnById(story, 'age')!;
    expect(judgeAnswer(name, 'Ana', { lang: 'es' }).branch).toBe(2);
    expect(judgeAnswer(from, 'México', { lang: 'es' }).branch).toBe(2);
    expect(judgeAnswer(from, 'soy mexicano', { lang: 'es' }).branch).toBe(0);
    for (const said of ['35', 'treinta y cinco', 'cuarenta', 'tengo 35 años']) expect({ said, branch: judgeAnswer(age, said, { lang: 'es' }).branch }).toEqual({ said, branch: 0 });
    expect(judgeAnswer(age, 'prefiero no decirlo', { lang: 'es' }).branch).toBe(1);
  });

  it('FB583: "gracias", "adiós", "hasta luego" and "nos vemos" end the talk (the questions about her follow)', () => {
    const wanted: [string, number][] = [['gracias', 0], ['adiós', 1], ['adios', 1], ['hasta luego', 2], ['nos vemos', 2], ['gracias, adiós', 0], ['mucha suerte', 3]];
    for (const [said, branch] of wanted) expect({ said, branch: branchOf(bye, said) }).toEqual({ said, branch });
    for (const b of bye.branches) expect(b.next).toBe('recall1');
  });
});

describe('asking back', () => {
  const age = turnById(story, 'age')!;
  const BACK = 3;
  const text = (es: string): StoryText => ({ es, en: es, hu: es, de: es });
  // a turn whose first branch takes anything ("*") and whose last branch is an ask-back, then a recall question
  const small: SpeechStory = {
    ...story,
    id: 'small-back',
    turns: [
      {
        id: 'a',
        ...text('a'),
        branches: [
          { answers: ['*'], say: [text('Ana.')], reply: text('Hola.'), next: 'b' },
          { answers: ['Y tú'], say: [text('¿Y tú?')], reply: text('Bien. ¿Y tú?'), back: true },
        ],
      },
      { id: 'b', ...text('b'), recall: { key: 'b', seen: ['a', 'b'] }, branches: [{ answers: ['Sí'], say: [text('Sí.')] }] },
    ],
  };

  it('"Y tú" is the ask-back of the age turn and no answer; the others still judge as before', () => {
    expect(age.branches[BACK].back).toBe(true);
    for (const said of ['y tú', '¿Y tú?', 'cuántos años tienes tú']) expect({ said, branch: judgeAnswer(age, said, { lang: 'es' }).branch }).toEqual({ said, branch: BACK });
    expect(judgeAnswer(age, 'tengo 35 años', { lang: 'es' }).branch).toBe(0);
    expect(judgeAnswer(age, 'prefiero no decirlo', { lang: 'es' }).branch).toBe(1);
  });

  it('a real branch matches first: an ask-back fires only when nothing else matches and the whole utterance is its phrase', () => {
    const a = small.turns[0];
    // a free slot is a real answer
    expect(judgeAnswer(a, 'y tú', { lang: 'es' }).branch).toBe(0);
    expect(judgeAnswer(a, 'Ana', { lang: 'es' }).branch).toBe(0);
    // "Tengo 30 años, ¿y tú?" is the answer, not an ask-back
    for (const said of ['Tengo 30 años, ¿y tú?', 'tengo treinta años y tú', 'Más o menos 30, ¿y tú?']) expect({ said, branch: judgeAnswer(age, said, { lang: 'es' }).branch }).toEqual({ said, branch: 0 });
    // one word inside a real answer is not an ask-back
    const speak = turnById(story, 'speak')!;
    const backAt = speak.branches.findIndex((b) => b.back);
    expect(judgeAnswer(speak, 'cómo estás', { lang: 'es' }).branch).toBeNull();
    expect(judgeAnswer(speak, 'hablo un poco, ¿cómo?', { lang: 'es' }).branch).toBe(0);
    expect(judgeAnswer(speak, 'sí, hablo qué bien', { lang: 'es' }).branch).toBe(2);
    expect(judgeAnswer(speak, 'Cómo', { lang: 'es' }).branch).toBe(backAt);
    expect(judgeAnswer(speak, '¿Perdón?', { lang: 'es' }).branch).toBe(backAt);
    const like = turnById(story, 'like')!;
    expect(judgeAnswer(like, 'Sí, me gusta, ¿y a ti?', { lang: 'es' }).branch).toBe(1);
    expect(judgeAnswer(like, '¿Y a ti?', { lang: 'es' }).branch).toBe(like.branches.findIndex((b) => b.back));
    // accents never count for an ask-back, typed too (a real answer keeps strictAccents)
    for (const said of ['Y tu', 'y TÚ', 'Cuantos años tienes tu']) expect({ said, branch: judgeAnswer(age, said, { lang: 'es', strictAccents: true }).branch }).toEqual({ said, branch: BACK });
    expect(judgeAnswer(speak, 'Como', { lang: 'es', strictAccents: true }).branch).toBe(backAt);
    // and not at all after MAX_BACKS
    expect(judgeAnswer(age, 'y tú', { lang: 'es', noBack: true }).branch).toBeNull();
    // the closest answer for the red words never comes from an ask-back
    expect(judgeAnswer(age, 'la mesa es azul', { lang: 'es', noBack: true }).match.best).not.toBe('Y tú');
  });

  it('asking back is neither right nor wrong: the turn stands, no point is lost, nothing is counted', () => {
    const run = at('age');
    const asked = answerTurn(run, story, { branch: BACK, text: '¿y tú?' });
    expect(asked).toEqual({ ...run, backs: [{ at: 2, text: '¿y tú?', branch: BACK }] });
    expect(currentTurn(story, asked).id).toBe('age');
    expect(backsOn(asked)).toBe(1);
    const next = answerTurn(asked, story, right(0, 'tengo 35 años'));
    expect(next).toMatchObject({ path: ['name', 'from', 'age', 'family1'], firstTry: run.firstTry + 1, tries: 0, done: false });
    // the next turn starts with none
    expect(backsOn(next)).toBe(0);
    expect(next.backs).toHaveLength(1);
    // after a wrong try it changes neither the tries nor the Next rule
    const wrongThenBack = answerTurn(answerTurn(run, story, wrong()), story, { branch: BACK, text: 'y tú' });
    expect(wrongThenBack.tries).toBe(1);
  });

  it('a turn always ends: a third ask-back on the same turn is a wrong try', () => {
    let run = at('age');
    for (let i = 0; i < MAX_BACKS; i++) run = answerTurn(run, story, { branch: BACK, text: 'y tú' });
    expect(backsOn(run)).toBe(MAX_BACKS);
    const third = answerTurn(run, story, { branch: BACK, text: 'y tú' });
    expect(third).toEqual({ ...run, tries: 1, misses: [{ at: run.path.length - 1, text: 'y tú' }] });
    expect(judgeAnswer(age, 'y tú', { lang: 'es', noBack: backsOn(run) >= MAX_BACKS }).branch).toBeNull();
    // and Next is then allowed after two such tries, so even a learner who only asks back gets on
    expect(currentTurn(story, skipTurn(answerTurn(third, story, wrong()), story)).id).toBe('family1');
  });

  it('a given-up turn follows the first branch that is no ask-back', () => {
    const two = answerTurn(answerTurn(startStory(small, 'type'), small, wrong()), small, wrong());
    expect(skipTurn(two, small)).toMatchObject({ path: ['a', 'b'], answers: [{ text: 'Ana.', ok: false, branch: 0 }] });
  });

  it("a recall question is the app's: no reaction of hers before it", () => {
    const run = answerTurn(startStory(small, 'type'), small, right(0, 'Ana'));
    expect(bubbleOf(small, run, 1, 'es')).toBe('b');
    expect(small.turns[0].branches[0].reply?.es).toBe('Hola.');
  });

  it('saving a run keeps the ask-backs, also through JSON; a run saved without them has none', () => {
    const asked = answerTurn(answerTurn(at('age'), story, { branch: BACK, text: 'y tú' }), story, { branch: BACK, text: 'cuántos años tienes tú' });
    expect(parseRun(JSON.parse(JSON.stringify(savedRun(asked))), STORIES)).toEqual(asked);
    const { backs: _backs, ...old } = savedRun(at('age')) as Record<string, unknown>;
    expect(parseRun(old, STORIES)).toEqual(at('age'));
  });

  it('drops a run whose ask-backs do not fit: not a list, not an ask-back branch, not on the path, or more than MAX_BACKS on a turn', () => {
    const saved = savedRun(answerTurn(at('age'), story, { branch: BACK, text: 'y tú' })) as { backs: unknown[] };
    const make = (backs: unknown) => parseRun({ ...saved, backs }, STORIES);
    expect(make('x')).toBeNull();
    expect(make([null])).toBeNull();
    expect(make([{ at: 2, text: 1, branch: BACK }])).toBeNull();
    expect(make([{ at: 2, text: 'y tú', branch: 0 }])).toBeNull();
    expect(make([{ at: 9, text: 'y tú', branch: BACK }])).toBeNull();
    expect(make([{ at: 0, text: 'y tú', branch: BACK }])).toBeNull();
    expect(make(Array.from({ length: MAX_BACKS + 1 }, () => ({ at: 2, text: 'y tú', branch: BACK })))).toBeNull();
    expect(make(saved.backs)).not.toBeNull();
  });
});

describe('a scene never comes between an answer and her reaction', () => {
  it('a turn with a scene shows the reaction as its own bubble, any other turn is one bubble; the voice still reads reaction and line together', () => {
    const run = at('family1');
    const n = run.path.length - 1;
    const turn = turnById(story, 'family1')!;
    expect(turn.scene).toBeDefined();
    expect(splitBubble(story, run, n, 'es')).toEqual({ reply: 'Ah, muy bien.', line: turn.es });
    expect(splitBubble(story, run, n, 'en')).toEqual({ reply: 'Oh, very good.', line: turn.en });
    expect(bubbleOf(story, run, n, 'es')).toBe(`Ah, muy bien. ${turn.es}`);
    // no scene: the same as bubbleOf
    const second = answerTurn(startStory(story, 'type'), story, right());
    expect(splitBubble(story, second, 1, 'es')).toEqual({ reply: null, line: bubbleOf(story, second, 1, 'es') });
    // a given-up turn has no reaction to split
    expect(splitBubble(story, startStory(story, 'type'), 0, 'es')).toEqual({ reply: null, line: story.turns[0].es });
  });

  it('in every story: a scene turn reached by a branch with a reaction shows both, and no recall turn has a reaction before it', () => {
    for (const s of STORIES) {
      for (const turn of s.turns) {
        const into = s.turns.flatMap((x) => x.branches.filter((b) => b.next === turn.id));
        if (turn.recall) for (const b of into) expect({ story: s.id, turn: turn.id, reply: b.reply }).toEqual({ story: s.id, turn: turn.id, reply: undefined });
      }
    }
  });
});

describe('the mistakes of a finished story', () => {
  const finish = (state: StoryRun) => {
    let run = state;
    while (!run.done) run = answerTurn(run, story, right());
    return run;
  };

  it('a story without a wrong try has nothing to look at again', () => {
    expect(reviewItems(story, finish(startStory(story, 'voice')))).toEqual([]);
  });

  it('a turn is listed with its last two different wrong tries and the model closest to the right answer', () => {
    let run = startStory(story, 'voice');
    for (const text of ['uno', 'dos', 'dos', 'tres']) run = answerTurn(run, story, wrong(text));
    const branch = run.path.length && story.turns[0].branches[0];
    if (!branch) throw new Error('no branch');
    const last = branch.say[branch.say.length - 1];
    run = finish(answerTurn(run, story, { branch: 0, text: last.es.replace(/_{3}/g, 'Ana') }));
    expect(reviewItems(story, run)).toEqual([{ at: 0, turn: story.turns[0], wrong: ['dos', 'tres'], model: last }]);
  });

  it('a given-up turn shows the model that was filled in', () => {
    let run = startStory(story, 'voice');
    for (let i = 0; i < MAX_TRIES; i++) run = answerTurn(run, story, wrong());
    run = skipTurn(run, story);
    const said = run.answers[0].text;
    expect(reviewItems(story, finish(run))[0]).toMatchObject({ at: 0, wrong: ['hola'], model: { es: said } });
  });

  it('the wrong tries survive saving; an older run has none; a broken list drops the run', () => {
    const run = answerTurn(startStory(story, 'voice'), story, wrong());
    const saved = savedRun(run) as Record<string, unknown>;
    expect(parseRun(JSON.parse(JSON.stringify(saved)), STORIES)).toEqual(run);
    const { misses: _none, ...old } = saved;
    expect(parseRun(old, STORIES)).toEqual({ ...run, misses: [] });
    for (const misses of ['x', [null], [{ at: 5, text: 'a' }], [{ at: 0 }]]) expect(parseRun({ ...saved, misses }, STORIES)).toBeNull();
  });
});
