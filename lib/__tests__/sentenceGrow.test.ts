import { PCIC_LEVELS, findPcicItem, levelOfItem, pcicItemsForLevel } from '@/data/pcic';
import { MAX_WORDS, START, adapt, maxWordsAt, parseAdapt, type Adapt } from '@/lib/sentenceAdapt';
import { GROW, newWordsIn, vocabularyOf, wordCount, type SentencePair } from '@/lib/sentenceGrow';
import { TALKS, answerTalk, currentLine, findTalk, lineFor, parseTalkRound, pickTalk, sameMeaning, spokenLines, startTalk } from '@/lib/sentenceTalk';
import similarData from '@/data/sentences/similar.json';
import { missedWords, similarTo, wordsToDrill } from '@/lib/sentenceSimilar';
import { isSentenceKnownIn, sentenceTokens } from '@/lib/knownSentence';
import { acceptedAnswers, checkTranslation } from '@/lib/sentenceAnswers';
import { tensesAt } from '@/lib/sentenceBelow';
import { sentenceSetFor } from '@/lib/sentenceSet';
import { sm2NewCard, type Sm2Card } from '@/lib/sm2';

const DAY = '2026-12-28';
const a1 = pcicItemsForLevel('A1');
const learned = (id: string, introducedAt = DAY): Sm2Card => ({ ...sm2NewCard(id), state: 'review', reps: 2, interval: 3, due: DAY, lastReview: introducedAt, introducedAt });
const vocabOf = (cards: Sm2Card[], items = a1) => vocabularyOf(cards, items, findPcicItem);
const all = (level: 'A1' | 'A2') => PCIC_LEVELS.slice(0, level === 'A1' ? 1 : 2).flatMap((l) => pcicItemsForLevel(l)).map((i) => learned(i.id));


describe('the length', () => {
  it('grows after two right answers in a row and never on a mistake', () => {
    let s: Adapt = START;
    s = adapt(s, true);
    expect(s.len).toBe(2);
    s = adapt(s, true);
    expect(s.len).toBe(3);
    s = adapt(s, true);
    s = adapt(s, false);
    expect(s).toEqual({ len: 3, streak: -1 });
    expect(adapt(s, true).len).toBe(3);
    expect(adapt(s, false).len).toBe(2);
  });
  it('stays between 2 and 5, also when read back', () => {
    let s: Adapt = { len: 5, streak: 1 };
    s = adapt(s, true);
    expect(s.len).toBe(MAX_WORDS);
    expect(adapt({ len: 2, streak: -1 }, false).len).toBe(2);
    expect(parseAdapt({ len: 9, streak: 5 })).toEqual({ len: 5, streak: 1 });
    expect(parseAdapt('x')).toEqual(START);
  });
  it('goes up to 6 at B1', () => {
    const max = maxWordsAt('B1');
    expect(maxWordsAt('A2')).toBe(MAX_WORDS);
    expect(adapt({ len: 5, streak: 1 }, true, max).len).toBe(6);
    expect(adapt({ len: 6, streak: 1 }, true, max).len).toBe(6);
    expect(parseAdapt({ len: 9, streak: 0 }, max).len).toBe(6);
  });
});

describe('the data', () => {
  it('every sentence has 2 to 5 words, gets no shorter and uses only words of its level', () => {
    const vocab = { A1: vocabOf(all('A1')).known, A2: vocabOf(all('A2')).known };
    const bad: string[] = [];
    for (const [id, steps] of Object.entries(GROW)) {
      const level = levelOfItem(id) as 'A1' | 'A2';
      if (steps.length < 2) bad.push(`${id}: too few`);
      // two steps never ask for the same English sentence ("No estoy" and "Yo no estoy" would)
      if (new Set(steps.map(([, en]) => en.split(' / ')[0])).size !== steps.length) bad.push(`${id}: same English twice`);
      let last = 2;
      for (const [es, en] of steps) {
        const n = wordCount(es);
        if (n < last || n > MAX_WORDS || !en) bad.push(`${id}: ${es}`);
        last = n;
        if (!isSentenceKnownIn(es, 'es', vocab[level])) bad.push(`${id}: ${es} [${sentenceTokens(es, 'es').filter((t) => !vocab[level].has(t))}]`);
      }
    }
    for (const [es, en] of similarData) if (wordCount(es) < 2 || wordCount(es) > MAX_WORDS || !en || !isSentenceKnownIn(es, 'es', vocab.A2)) bad.push(`similar: ${es}`);
    if (new Set(similarData.map(([es]) => es)).size !== similarData.length) bad.push('similar: a sentence twice');
    for (const talk of TALKS) {
      talk.turns.forEach((turn, i) => {
        if (turn.who !== (i % 2 === 0 ? 'ana' : 'me') || turn.lines.length !== 2) bad.push(`${talk.id}: turn ${i}`);
        for (const [es] of turn.lines) if (wordCount(es) > MAX_WORDS || !isSentenceKnownIn(es, 'es', vocab[talk.level as 'A1' | 'A2'])) bad.push(`${talk.id}: ${es}`);
      });
    }
    expect(bad).toEqual([]);
  });
});

describe('the B1 data', () => {
  const set = sentenceSetFor('es', 'en')!;
  const b1 = pcicItemsForLevel('B1');
  const tenses = tensesAt('B1', new Set());
  const knownFrom = (cards: Sm2Card[]) => vocabularyOf(cards, [], findPcicItem, tenses).known;
  const below = knownFrom(all('A2'));

  it('has 2 to 6 words, gets no shorter and uses only the word itself and the words of A1 and A2', () => {
    const bad: string[] = [];
    for (const { id, es } of b1) {
      const steps = set.grow[id] ?? [];
      if (steps.length < 2) bad.push(`${id} (${es}): too few`);
      if (new Set(steps.map(([, en]) => acceptedAnswers(en)[0])).size !== steps.length) bad.push(`${id}: same English twice`);
      const own = new Set([...below, ...knownFrom([learned(id)])]);
      let last = 2;
      for (const [text, en] of steps) {
        const n = wordCount(text);
        if (n < last || n > maxWordsAt('B1') || !en || text.includes(' / ') || !isSentenceKnownIn(text, 'es', own)) bad.push(`${id}: ${text}`);
        last = n;
      }
    }
    const words = knownFrom([...all('A2'), ...b1.map((i) => learned(i.id))]);
    const talks = set.talks.filter((t) => t.level === 'B1');
    expect(talks).toHaveLength(12);
    for (const talk of talks) {
      expect(talk.turns.map((t) => t.who)).toEqual(['ana', 'me', 'ana', 'me', 'ana', 'me', 'ana', 'me']);
      for (const [text] of talk.turns.flatMap((t) => t.lines)) if (wordCount(text) > maxWordsAt('B1') || !isSentenceKnownIn(text, 'es', words)) bad.push(`${talk.id}: ${text}`);
    }
    expect(bad).toEqual([]);
  });

  it('takes the other correct orders and words', () => {
    const right = (typed: string, text: string, shown: string) => checkTranslation(typed, set.accepted(text, shown), 'es', shown).ok;
    expect(right('este mes tengo tres retardos', 'Tengo tres retardos este mes.', 'I have three late arrivals this month.')).toBe(true);
    expect(right('anoche vimos el debate', 'Vimos el debate anoche.', 'We watched the debate last night.')).toBe(true);
    expect(right('vemos el debate anoche', 'Vimos el debate anoche.', 'We watched the debate last night.')).toBe(false);
  });
});

it('a learner with no word yet is shown the meaning of the new words', () => {
  expect(newWordsIn('Tengo hambre.', vocabOf([]))).toEqual(['o16', 'o17']);
});

describe('the conversation', () => {
  const talk = findTalk('hungry')!;
  it('takes the longer line only when the learner is that far', () => {
    expect(lineFor(talk.turns[0], 2)).toBe(0);
    expect(lineFor(talk.turns[0], 3)).toBe(1);
  });
  it('asks a mistake once more, then goes on, to the end', () => {
    let round = startTalk(talk, DAY, START);
    expect(currentLine(round, talk)).toMatchObject({ dir: 'es-en', turn: { who: 'ana' } });
    round = answerTalk(round, talk, false, START);
    expect(round).toMatchObject({ tries: 1, lines: [0] });
    round = answerTalk(round, talk, false, START);
    expect(currentLine(round, talk)).toMatchObject({ dir: 'en-es', turn: { who: 'me' } });
    expect(spokenLines(round, talk)).toEqual([{ who: 'ana', es: '¿Tienes hambre?' }]);
    for (let i = 0; i < 7; i++) round = answerTalk(round, talk, true, START);
    expect(round.done).toBe(true);
    expect(currentLine(round, talk)).toBeUndefined();
    expect(spokenLines(round, talk)).toHaveLength(8);
    expect(answerTalk(round, talk, true, START)).toBe(round);
  });
  it('picks a talk that was not played, with the fewest unknown words, then the oldest', () => {
    const vocab = vocabOf(all('A1'));
    const first = pickTalk('A1', vocab, [])!;
    expect(pickTalk('A1', vocab, [first.id])!.id).not.toBe(first.id);
    const ids = TALKS.filter((t) => t.level === 'A1').map((t) => t.id);
    expect(pickTalk('A1', vocab, [...ids.slice(1), ids[0]])!.id).toBe(ids[1]);
  });
  it('takes the other Spanish sentences that mean the same', () => {
    const accepted = sameMeaning('Estoy mal.', "I'm not well.");
    expect(accepted.split(' / ')[0]).toBe('Estoy mal.');
    expect(checkTranslation('no estoy bien', accepted, 'es', "I'm not well.").ok).toBe(true);
    expect(checkTranslation('estoy bien', accepted, 'es', "I'm not well.").ok).toBe(false);
  });
  it('continues a saved talk only when it still fits', () => {
    const round = startTalk(talk, DAY, START);
    expect(parseTalkRound(JSON.parse(JSON.stringify(round)), DAY, 'A1')).toEqual(round);
    expect(parseTalkRound({ ...round, talkId: 'gone' }, DAY, 'A1')).toBeNull();
    expect(parseTalkRound({ ...round, lines: [7] }, DAY, 'A1')).toBeNull();
    expect(parseTalkRound(round, '2026-12-29', 'A1')).toBeNull();
  });
});

describe('the similar sentence after a mistake', () => {
  const vocab = vocabOf(all('A1'));
  const milk: SentencePair = ['Bebo leche.', 'I drink milk.'];

  it('finds the word that went wrong', () => {
    expect(missedWords('bebo agua', 'Bebo leche.', 'es')).toEqual(['leche']);
    expect(missedWords("I'm drink water", 'I drink milk.', 'en')).toEqual(['milk']);
    // a small word counts only when it is the only one
    expect(missedWords('la casa grande', 'La casa es grande.', 'es')).toEqual(['es']);
  });

  it('keeps that word and changes something else', () => {
    const next = similarTo({ pair: milk, typed: 'bebo agua', best: milk[0], dir: 'en-es', vocab })!;
    expect(next[0]).not.toBe(milk[0]);
    expect(next[0]).toMatch(/leche/i);
    const other = similarTo({ pair: milk, typed: 'como leche', best: milk[0], dir: 'en-es', vocab })!;
    expect(other[0]).toMatch(/bebo/i);
    expect(similarTo({ pair: milk, typed: 'I drink water', best: 'I drink milk.', dir: 'es-en', vocab })![1]).toMatch(/milk/);
  });

  it('practises the words it is given, a word of the own language too', () => {
    expect(similarTo({ pair: milk, typed: milk[0], best: milk[0], words: ['agua'], dir: 'en-es', vocab })![0]).toMatch(/agua/i);
    expect(similarTo({ pair: milk, typed: 'x', best: 'I drink milk.', words: ['water'], dir: 'es-en', vocab })![1]).toMatch(/water/i);
  });

  it('practises a word in the shortest sentence, beside easy words', () => {
    const wide = vocabOf(all('A2'), pcicItemsForLevel('A2'));
    const { pairs } = sentenceSetFor('es', 'en')!;
    const practise = (pair: SentencePair, word: string) => similarTo({ pair, typed: 'x', best: pair[0], words: [word], dir: 'en-es', vocab: wide, pairs })![0];
    expect(sentenceTokens(practise(['¿Tienes fiebre o tos?', 'Do you have a fever or a cough?'], 'fiebre'), 'es')).toHaveLength(2);
    expect(sentenceTokens(practise(['Necesito un ventilador más grande.', 'I need a bigger fan.'], 'grande'), 'es')).toHaveLength(2);
  });

  it('the words to practise: what went wrong now, then what is still open and was not in this sentence', () => {
    expect(wordsToDrill('Gracis ya me siento bien', 'Gracias, ya me siento mejor.', 'es', false)).toEqual(['gracias', 'mejor']);
    expect(wordsToDrill('x', 'Gracias, mamá.', 'es', true, ['gracias', 'mejor'])).toEqual(['mejor']);
    expect(wordsToDrill('Do you have fiver', 'Do you have a fever?', 'en', false)).toContain('fever');
  });

  it('never asks the same words with other punctuation', () => {
    const pair: SentencePair = ['Felicidades, Ana.', 'Congratulations, Ana. / Happy birthday, Ana.'];
    const vocab2 = vocabOf(all('A2'), pcicItemsForLevel('A2'));
    for (const dir of ['en-es', 'es-en'] as const) {
      const best = dir === 'en-es' ? pair[0] : 'Congratulations, Ana.';
      const next = similarTo({ pair, typed: 'xyz', best, dir, vocab: vocab2 });
      expect(next && [...sentenceTokens(next[0], 'es')].sort()).not.toEqual([...sentenceTokens(pair[0], 'es')].sort());
    }
  });

  it('uses only words the learner has or that come next', () => {
    const cards = a1.slice(0, 80).map((i) => learned(i.id));
    const early = vocabOf(cards);
    for (const item of a1.slice(0, 80)) {
      for (const pair of GROW[item.id] ?? []) {
        if (!sentenceTokens(pair[0], 'es').every((w) => early.wider.has(w))) continue;
        const next = similarTo({ pair, typed: 'x', best: pair[0], dir: 'en-es', vocab: early });
        if (next) expect(sentenceTokens(next[0], 'es').filter((w) => !early.wider.has(w))).toEqual([]);
      }
    }
  });

  it('is asked in place of the missed one, then the talk goes on', () => {
    const alt: SentencePair = ['Compro leche.', 'I buy milk.'];
    const start = startTalk(findTalk('hungry')!, DAY, START);
    const again = answerTalk(start, findTalk('hungry')!, false, START, alt);
    expect(currentLine(again, findTalk('hungry')!)!.pair).toEqual(alt);
    expect(spokenLines(again, findTalk('hungry')!)).toHaveLength(1);
    expect(answerTalk(again, findTalk('hungry')!, true, START)).toMatchObject({ alt: null, tries: 0 });
  });
});
