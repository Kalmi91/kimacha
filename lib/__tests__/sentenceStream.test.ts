// The running sentences on the real word lists: the order (well known, fresh, new), the grammar pairs, and that there is always a next one.
import { PCIC_LEVELS, findPcicItem, pcicItemsForLevel, setPcicTarget, type PcicLevel, type PcicTarget } from '@/data/pcic';
import { isSentenceKnownIn } from '@/lib/knownSentence';
import { START } from '@/lib/sentenceAdapt';
import { acceptedAnswers, checkTranslation } from '@/lib/sentenceAnswers';
import { tensesAt, withGrammarWords } from '@/lib/sentenceBelow';
import { TOPICS, findTopic, mixedUp, sideOf } from '@/lib/sentenceGrammar';
import { vocabularyOf, wordCount, type ModeLang } from '@/lib/sentenceGrow';
import { sentenceSetFor } from '@/lib/sentenceSet';
import { EASY_BEFORE_HARD } from '@/lib/practice/difficulty';
import { BACK_AFTER, MET_MAX, PRACTICE_MAX, answerStream, cardsWithBelow, cardsWithMet, firstSmallWords, hasEnough, isEasyCard, nextKind, parseStream, similarGrammar, startStream, withNextTask, type Stream, type StreamDeps, type Task } from '@/lib/sentenceStream';
import { isSlip, withoutSlips } from '@/lib/sentenceTypo';
import { mulberry32 } from '@/lib/shuffle';
import { sm2NewCard, type Sm2Card } from '@/lib/sm2';

const DAY = '2026-12-30';
const learned = (id: string, interval: number): Sm2Card => ({ ...sm2NewCard(id), state: 'review', reps: 3, interval, due: '2099-01-01', lastReview: DAY, introducedAt: DAY });

// Learned today on the beginner cards ("I learned it"), not asked yet.
const met = (id: string): Sm2Card => ({ ...sm2NewCard(id), introducedAt: DAY, lastReview: DAY });
const missed = (id: string): Sm2Card => ({ ...sm2NewCard(id), state: 'learning', reps: 1, due: DAY, introducedAt: DAY, lastReview: DAY });

function learner(target: ModeLang, source: 'en' | 'hu', level: PcicLevel, words: number, len = START.len, card?: (id: string) => Sm2Card) {
  setPcicTarget(target as PcicTarget, source);
  const set = sentenceSetFor(target, source)!;
  const items = pcicItemsForLevel(level);
  const real = items.slice(0, words).map((i, n) => card?.(i.id) ?? learned(i.id, n < words * 0.7 ? 20 : 2));
  const random = mulberry32(words + 1);
  const tenses = tensesAt(level, new Set());
  const vocab = (cards: readonly Sm2Card[], next = items) => withGrammarWords(level, vocabularyOf(cards, next, findPcicItem, tenses, target));
  let built: { key: string; words: Pick<StreamDeps, 'cards' | 'easy' | 'vocab'> } | undefined;
  const depsOf = (own: readonly Sm2Card[], state: Stream): StreamDeps => {
    const key = JSON.stringify([own.length, state.met, state.done]);
    if (built?.key !== key) {
      const cards = cardsWithMet(own, state);
      built = { key, words: { cards, easy: vocab(cards.filter(isEasyCard), []), vocab: vocab(cards) } };
    }
    return { ...built.words, lang: target, level, items, srsDay: DAY, len, steps: (id) => set.grow[id] ?? [], grammar: set.grammar, random };
  };
  const below = PCIC_LEVELS.slice(0, PCIC_LEVELS.indexOf(level)).flatMap((l) => pcicItemsForLevel(l));
  const cards = cardsWithBelow(real, below, (own) => hasEnough(depsOf(own, startStream(DAY))));
  return { set, items, deps: (state: Stream) => depsOf(cards, state) };
}

/** Plays `count` sentences; `wrong(n)` = the n-th one goes wrong at first. */
function play(who: ReturnType<typeof learner>, count: number, wrong: (n: number) => boolean = () => false): { tasks: Task[]; state: Stream } {
  const tasks: Task[] = [];
  let state = withNextTask(startStream(DAY), who.deps(startStream(DAY)));
  for (let n = 0; n < count; n++) {
    tasks.push(state.task!);
    if (wrong(n)) state = answerStream(state, { right: false }).state;
    const { state: after } = answerStream(state, { right: true });
    state = withNextTask(after, who.deps(after));
  }
  return { tasks, state };
}

afterAll(() => setPcicTarget('es', 'en'));

describe('after a mistake', () => {
  const who = () => learner('es', 'en', 'A1', 200);
  const other: [string, string] = ['Gracias, mamá.', 'Thanks, mom.'];
  const wrong = (state: Stream, words = ['gracias', 'mejor']) => answerStream(state, { right: false, similar: other, words });

  it('similar sentences come until every word went well', () => {
    let { state, next } = wrong(play(who(), 3).state);
    expect([next, state.alt, state.drill, state.tries]).toEqual([false, other, ['gracias', 'mejor'], 1]);
    ({ state, next } = wrong(state));
    expect([next, state.tries]).toEqual([false, 2]);
    // one word went well, the other one still has to
    ({ state, next } = answerStream(state, { right: true, similar: other, words: ['mejor'] }));
    expect([next, state.drill]).toEqual([false, ['mejor']]);
    ({ state, next } = answerStream(state, { right: true, words: [] }));
    expect(next).toBe(true);
    expect(state.back).toHaveLength(1);
  });

  it('but not without end', () => {
    let step = wrong(play(who(), 3).state);
    let asked = 1;
    for (; !step.next; asked++) step = wrong(step.state);
    expect(asked).toBe(PRACTICE_MAX);
  });

  it('the sentence comes back after 4, 8 and 16 others while it goes well', () => {
    const { tasks, state } = play(who(), 40, (n) => n === 2);
    const same = tasks.map((task, n) => (task.pair[0] === tasks[2].pair[0] ? n : -1)).filter((n) => n >= 0);
    expect(same).toEqual([2, 7, 16, 33]);
    expect(state.back).toEqual([]);
    expect(tasks[same[1]]).toMatchObject({ again: true, dir: tasks[2].dir });
    // it is the hard one of its run: easy ones follow, no second hard one
    expect(tasks.slice(same[1] + 1, same[1] + 3).map((task) => task.kind)).toEqual(['easy', 'easy']);
  });

  it('a sentence that goes wrong again starts over', () => {
    const { tasks } = play(who(), 14, (n) => n === 2 || n === 7);
    expect(tasks.map((task, n) => (task.pair[0] === tasks[2].pair[0] ? n : -1)).filter((n) => n >= 0)).toEqual([2, 7, 7 + BACK_AFTER + 1]);
  });

  it('a saved run from before this goes on', () => {
    const { back: _back, drill: _drill, ...old } = play(who(), 3).state;
    expect(parseStream(old, DAY, 'es')).toMatchObject({ back: [], drill: [], task: old.task });
  });
});

describe('the order', () => {
  it('four well-known sentences, then one hard one: a fresh word and a new one in turn; who gets all right meets them sooner', () => {
    const who = learner('es', 'en', 'A1', 300);
    const { tasks } = play(who, 16);
    const kinds = tasks.map((t) => t.kind);
    expect(kinds.slice(0, 10)).toEqual(['easy', 'easy', 'easy', 'easy', 'fresh', 'easy', 'easy', 'easy', 'easy', 'new']);
    expect(kinds.slice(10)).toEqual(['easy', 'easy', 'fresh', 'easy', 'easy', 'new']);
    const deps = who.deps(startStream(DAY));
    expect(tasks[4].wordId && deps.cards.find((c) => c.itemId === tasks[4].wordId)?.interval).toBe(2);
    expect(deps.cards.some((c) => c.itemId === tasks[9].wordId)).toBe(false);
    // the new word is read first, not written
    expect(tasks[9].dir).toBe('es-en');
  });

  it('a mistake goes back to the well-known ones, and the sentence that comes back is the hard one after them', () => {
    const { tasks } = play(learner('es', 'en', 'A1', 300), 13, (n) => n === 2);
    expect(tasks.slice(0, 12).map((t) => (t.again ? 'again' : t.kind))).toEqual([...Array(7).fill('easy'), 'again', ...Array(3).fill('easy'), tasks[11].kind]);
    expect(tasks.slice(8).some((t) => t.kind !== 'easy')).toBe(true);
  });

  it('someone who makes many mistakes gets more easy ones before a hard one', () => {
    const state: Stream = { ...startStream(DAY), easyRun: 4, firsts: Array.from({ length: 30 }, (_, n) => n % 2 === 0) };
    expect(nextKind(state)).toBe('easy');
    expect(nextKind({ ...state, easyRun: 6 })).toBe('fresh');
    expect(nextKind({ ...state, easyRun: 6, lastHard: 'fresh' })).toBe('new');
  });

  it('a state saved by an older version goes on', () => {
    const { firsts: _f, lastHard: _l, ...old } = { ...startStream(DAY), right: 7 };
    expect(parseStream(old, DAY, 'es')).toEqual({ ...startStream(DAY), right: 7 });
  });

  it('a missed word comes first among the fresh ones', () => {
    const who = learner('es', 'en', 'A1', 300);
    const state: Stream = { ...startStream(DAY), easyRun: EASY_BEFORE_HARD, missed: ['o30'] };
    const next = withNextTask(state, who.deps(state));
    expect(next.task).toMatchObject({ kind: 'fresh', wordId: 'o30', dir: 'en-es' });
    const right = answerStream(next, { right: true }).state;
    expect(right.missed).toEqual([]);
  });

  it('a new word comes back until it sits, and no more than three are open', () => {
    const who = learner('es', 'en', 'A1', 300);
    const { tasks, state } = play(who, 60);
    const met = tasks.find((t) => t.kind === 'new')!.wordId!;
    expect(tasks.filter((t) => t.wordId === met).map((t) => t.kind)).toEqual(['new', 'fresh', 'fresh']);
    expect(state.done).toContain(met);
    expect(Object.keys(state.met).length).toBeLessThanOrEqual(MET_MAX);
  });

  it('the mixed-up forms come again in another sentence', () => {
    const who = learner('es', 'en', 'A1', 300);
    const state = withNextTask(startStream(DAY), who.deps(startStream(DAY)));
    const topic = findTopic('es', state.task!.topic)!;
    const other = similarGrammar(who.deps(state), state, topic, state.task!.side)!;
    expect(other[0]).not.toBe(state.task!.pair[0]);
    expect(sideOf(topic, other[0])).toBe(state.task!.side);
    const { state: wrong, next } = answerStream(state, { right: false, mixed: topic.id, similar: other });
    expect(next).toBe(false);
    expect(wrong).toMatchObject({ tries: 1, alt: other, run: 0, weak: { [topic.id]: 3 } });
    // it was on screen too: it does not come right back
    expect(wrong.recent).toContain(other[0]);
  });

  it('what is due today comes first, then what is due tomorrow, and a new word only when both had their two turns', () => {
    const day = (id: string): Sm2Card | undefined => (['o30', 'o31'].includes(id) ? { ...learned(id, 20), due: '2026-12-29', lastReview: '2026-12-01' } : ['o33', 'o34'].includes(id) ? { ...learned(id, 20), due: '2026-12-31', lastReview: '2026-12-01' } : undefined);
    const who = learner('es', 'en', 'A1', 300, START.len, (id) => day(id) ?? learned(id, 20));
    const { tasks } = play(who, 40);
    const order = tasks.filter((t) => t.kind !== 'easy').map((t) => t.wordId!);
    const firstNew = tasks.findIndex((t) => t.kind === 'new');
    const repeated = order.slice(0, 8);
    expect(repeated.slice(0, 4).sort()).toEqual(['o30', 'o31', 'o33', 'o34']);
    expect(repeated.slice(0, 2).sort()).toEqual(['o30', 'o31']);
    expect(repeated.slice(4).sort()).toEqual(['o30', 'o31', 'o33', 'o34']);
    expect(firstNew).toBeGreaterThan(tasks.map((t) => t.wordId).lastIndexOf(repeated[7]));
  });

  it('a word learned today is not hurried on for tomorrow', () => {
    const who = learner('es', 'en', 'A1', 300, START.len, (id) => ({ ...learned(id, 20), due: id === 'o30' ? '2026-12-31' : '2099-01-01' }));
    expect(play(who, 5).tasks.map((t) => t.kind)[4]).toBe('new');
  });

  it('two sentences with the same translation do not come one after the other', () => {
    const who = learner('es', 'en', 'A1', 300);
    const twins: [string, string][] = [['No estoy bien.', "I'm not well."], ['Yo no estoy bien.', "I'm not well."]];
    const other: [string, string] = ['Ella no está bien aquí.', "She's not well here."];
    const deps = (state: Stream): StreamDeps => ({ ...who.deps(state), grammar: () => ({}), steps: () => [...twins, other] });
    let state = withNextTask(startStream(DAY), deps(startStream(DAY)));
    for (let n = 0; n < 12; n++) {
      const last = state.task!.pair[1];
      const after = answerStream(state, { right: true }).state;
      state = withNextTask(after, deps(after));
      expect(state.task!.pair[1]).not.toBe(last);
    }
  });

  it('uses the lines of the conversation that comes next', () => {
    const who = learner('es', 'en', 'A1', 300);
    const state: Stream = { ...startStream(DAY), easyRun: 2 };
    const talk = who.set.talks[0].turns.flatMap((turn) => turn.lines);
    const next = withNextTask(state, { ...who.deps(state), talk });
    expect(next.task).toMatchObject({ kind: 'easy', talk: true });
    expect(talk).toContain(next.task!.pair);
  });
});

describe('a beginner', () => {
  it.each([['met', met], ['missed', missed]] as const)('with ten words only %s today starts with them, and gets grammar too', (_, card) => {
    const who = learner('es', 'en', 'A1', 10, START.len, card);
    const { tasks } = play(who, 20);
    expect(tasks.slice(0, 5).map((t) => t.kind)).toEqual(['easy', 'easy', 'easy', 'easy', 'fresh']);
    expect(tasks.some((t) => t.topic === 'ser-estar')).toBe(true);
    expect(new Set(tasks.map((t) => t.pair[0])).size).toBe(20);
  });

  it('is not asked "Como mucho." before comer, "Es la una." before uno, nor muy / mucho before both were met', () => {
    const texts = (words: number) => [1, 2, 3].flatMap((n) => play(learner('es', 'en', 'A1', words, START.len + n - 1, met), 40).tasks);
    const first = texts(10);
    expect(first.map((t) => t.pair[0]).filter((text) => /^(No )?como (?!tú)|la una\./i.test(text))).toEqual([]);
    expect(first.map((t) => t.topic)).not.toContain('muy-mucho');
    expect(texts(70).map((t) => t.topic)).toContain('muy-mucho');
    expect(texts(70).some((t) => /^(No )?como \p{L}/iu.test(t.pair[0]))).toBe(true);
  });

  it('is told the small words that need no card, the first time only', () => {
    setPcicTarget('es', 'en');
    const small = (lang: ModeLang, text: string, recent: string[] = [], cards: Sm2Card[] = []) =>
      firstSmallWords(text, { lang, cards, items: pcicItemsForLevel('A1'), recent: [...recent, text] });
    expect(small('es', 'Él no es feliz.')).toEqual(['o12', 'o5']);
    expect(small('es', 'Él no es feliz.', ['No estoy aquí.'])).toEqual(['o12']);
    expect(small('es', 'Él no es feliz.', [], [met('o12'), met('o5')])).toEqual([]);
    setPcicTarget('hu', 'en');
    // here "az" is the article, not the "that" of its card
    expect(small('hu', 'Ez az anya.')).toEqual(['h6206']);
    expect(small('hu', 'Ez nem kávé.')).toEqual(['h6206', 'h6117']);
  });

  it.each([['es', 'en'], ['hu', 'en'], ['de', 'hu'], ['en', 'hu']] as const)('%s from %s: with no word yet the same few do not go round, and "Yo no." is not asked', (target, source) => {
    const { tasks } = play(learner(target, source, 'A1', 0), 12);
    expect(new Set(tasks.map((t) => t.pair[0])).size).toBeGreaterThanOrEqual(6);
    expect(tasks.map((t) => t.pair[0])).not.toEqual(expect.arrayContaining([expect.stringMatching(/^(Yo no|Tú no|Como tú|Ich nicht)\.$/)]));
  });
});

describe.each([['es', 'en'], ['hu', 'en'], ['de', 'hu'], ['en', 'hu']] as const)('%s from %s', (target, source) => {
  it.each([['A1', 0], ['A1', 15], ['A1', 200], ['A2', 0], ['A2', 60], ['A2', 400]] as const)('at %s with %i words there is always a next sentence, all of it readable', (level, words) => {
    const who = learner(target, source, level, words);
    const { tasks, state } = play(who, 40, (n) => n % 9 === 8);
    const { vocab } = who.deps(state);
    for (const { pair, kind, wordId } of tasks) {
      expect(isSentenceKnownIn(pair[0], target, vocab.wider, level as 'A1' | 'A2')).toBe(true);
      if (kind === 'new') expect(wordId).toBeTruthy();
    }
    for (let n = 1; n < tasks.length; n++) expect(tasks[n].pair[0]).not.toBe(tasks[n - 1].pair[0]);
    if (words >= 60) expect(new Set(tasks.map((t) => t.topic).filter(Boolean)).size).toBeGreaterThan(1);
  });
});

describe('the Spanish grammar sentences', () => {
  setPcicTarget('es', 'en');
  const set = sentenceSetFor('es', 'en')!;
  it('stand on their side, use only words of A1 and A2 (the past B1), and no accepted answer is on the other side', () => {
    const cards = [...pcicItemsForLevel('A1'), ...pcicItemsForLevel('A2')].map((i) => learned(i.id, 20));
    const known = (level: string) => vocabularyOf(cards, [], findPcicItem, tensesAt(level, new Set())).known;
    const words = { A1: known('A1'), A2: known('A2'), B1: known('B1') };
    const bad: string[] = [];
    for (const topic of TOPICS.es) {
      const sides = set.grammar(topic);
      expect(Object.keys(sides).sort()).toEqual(Object.keys(topic.sides).sort());
      for (const [side, pairs] of Object.entries(sides)) {
        if (pairs.length < 12) bad.push(`${topic.id} ${side}: too few`);
        if (new Set(pairs.map(([es]) => es)).size !== pairs.length) bad.push(`${topic.id} ${side}: one twice`);
        for (const [es, en] of pairs) {
          if (sideOf(topic, es) !== side) bad.push(`${topic.id} ${side}: ${es} is on ${sideOf(topic, es)}`);
          if (!isSentenceKnownIn(es, 'es', words[topic.level as 'A1' | 'A2' | 'B1'])) bad.push(`${topic.id}: unknown word in ${es}`);
          if (wordCount(es) > 7) bad.push(`${topic.id}: long ${es}`);
          const shown = acceptedAnswers(en)[0];
          const accepted = set.accepted(es, shown);
          // "Tengo sueño" is right for "I'm tired" too; the other form in the same sentence never is
          const other = (one: string) => ![side, undefined].includes(sideOf(topic, one));
          if (!/^(tener-estar|muy-mucho)$/.test(topic.id)) for (const one of acceptedAnswers(accepted)) if (other(one)) bad.push(`${topic.id}: ${one} for ${shown}`);
          if (!checkTranslation(es, accepted, 'es', shown).ok) bad.push(`${topic.id}: refuses ${es}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('the wrong form is told', () => {
    expect(mixedUp('es', 'Estoy cansado.', 'soy cansado')?.id).toBe('ser-estar');
    expect(mixedUp('es', 'Gracias por el café.', 'gracias para el café')?.id).toBe('por-para');
    expect(mixedUp('es', 'Tengo hambre.', 'estoy hambre', 'tener-estar')?.id).toBe('tener-estar');
    expect(mixedUp('es', 'Veo a Ana.', 'veo Ana', 'personal-a')?.id).toBe('personal-a');
    expect(mixedUp('es', 'Estoy cansado.', 'estoy triste')).toBeUndefined();
    // typed without its accent it is the same mistake
    expect(mixedUp('es', 'La casa es de mi abuela.', 'La casa esta de mi abuela')?.id).toBe('ser-estar');
    expect(mixedUp('es', 'Conozco a Ana.', 'se a Ana', 'saber-conocer')?.id).toBe('saber-conocer');
    expect(mixedUp('es', 'Comí pan ayer.', 'comia pan ayer', 'pasado')?.id).toBe('pasado');
    expect(mixedUp('es', 'Antes comía pan.', 'antes comi pan', 'pasado')?.id).toBe('pasado');
    expect(mixedUp('es', 'Está en casa.', 'esta en mi casa')).toBeUndefined();
    expect(mixedUp('es', 'Esta casa es grande.', 'esta casa grande')).toBeUndefined();
    expect(mixedUp('es', 'Fui a la tienda.', 'voy a la farmacia', 'pasado')).toBeUndefined();
    expect(mixedUp('es', 'Es de mi hermana.', 'es de esta hermana')).toBeUndefined();
    expect(mixedUp('hu', 'A boltba megyek.', 'a boltban megyek')?.id).toBe('ban-ba');
    expect(mixedUp('de', 'Ich habe kein Geld.', 'Ich habe nicht Geld')?.id).toBe('nicht-kein');
  });
});

describe('a slip of the finger', () => {
  it('is forgiven inside a longer word, not at its end and not in a short one', () => {
    expect(isSlip('hermnao', 'hermano', 'es')).toBe(true);
    expect(isSlip('refigerador', 'refrigerador', 'es')).toBe(true);
    expect(isSlip('hermana', 'hermano', 'es')).toBe(false);
    expect(isSlip('habla', 'hablo', 'es')).toBe(false);
    expect(isSlip('pero', 'perro', 'es')).toBe(true);
    expect(isSlip('soi', 'soy', 'es')).toBe(false);
    // a missing accent is the accent rule's business
    expect(isSlip('telefono', 'teléfono', 'es')).toBe(false);
  });

  it('another real word is no slip', () => {
    setPcicTarget('es', 'en');
    const { pairs } = sentenceSetFor('es', 'en')!;
    expect(withoutSlips('el pero es negro', 'El perro es negro.', 'es', pairs, false)).toBeNull();
    expect(withoutSlips('mi hermnao es alto', 'Mi hermano es alto.', 'es', pairs, false)).toEqual({ text: 'mi hermano es alto', words: ['hermano'] });
    expect(withoutSlips('my borther is tall', 'My brother is tall.', 'en', pairs, true)).toEqual({ text: 'my brother is tall', words: ['brother'] });
  });
});

describe('the saved state', () => {
  it('goes on, on another day with the counter at zero', () => {
    const { state } = play(learner('es', 'en', 'A1', 300), 6);
    const raw = JSON.parse(JSON.stringify(state));
    expect(parseStream(raw, DAY, 'es')).toEqual(raw);
    expect(parseStream(raw, '2026-12-31', 'es')).toEqual({ ...raw, day: '2026-12-31', right: 0, repeated: {} });
  });
  it('a broken one starts again', () => {
    expect(parseStream(null, DAY, 'es')).toEqual(startStream(DAY));
    expect(parseStream({ v: 1, met: 3 }, DAY, 'es')).toEqual(startStream(DAY));
    expect(parseStream({ ...startStream(DAY), task: { pair: ['x'] } }, DAY, 'es').task).toBeNull();
  });
});
