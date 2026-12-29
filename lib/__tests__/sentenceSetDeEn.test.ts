// The growing sentence and the conversation for learners of German and of English (lib/sentenceSet.ts, data/sentences/modes-de-en.json, modes-de-en-words.json):
// one text in four languages for all six pairs.

import { findPcicItem, levelOfItem, pcicItemsForLevel, setPcicTarget } from '@/data/pcic';
import { unknownTokensIn } from '@/lib/knownSentence';
import { MAX_WORDS, MIN_WORDS, START } from '@/lib/sentenceAdapt';
import { acceptedAnswers, checkTranslation } from '@/lib/sentenceAnswers';
import { buildGrowRound, newWordsIn, vocabularyOf, wordCount, type SentencePair } from '@/lib/sentenceGrow';
import { sentenceSetFor, type SentenceSet } from '@/lib/sentenceSet';
import { similarTo } from '@/lib/sentenceSimilar';
import { pickTalk } from '@/lib/sentenceTalk';
import { sm2NewCard, type Sm2Card } from '@/lib/sm2';

const DAY = '2026-12-28';
const SOURCES = { de: ['en', 'hu', 'es'], en: ['hu', 'es', 'de'] } as const;
type Target = keyof typeof SOURCES;
type Source = 'en' | 'hu' | 'es' | 'de';

const learned = (id: string): Sm2Card => ({ ...sm2NewCard(id), state: 'review', reps: 2, interval: 3, due: DAY, lastReview: DAY, introducedAt: DAY });
const itemsUpTo = (level: string) => [...pcicItemsForLevel('A1'), ...(level === 'A2' ? pcicItemsForLevel('A2') : [])];
const vocabOf = (target: Target, cards: Sm2Card[], items = pcicItemsForLevel('A1')) => vocabularyOf(cards, items, findPcicItem, new Set(), target);

const setOf = (target: Target, source: Source): SentenceSet => sentenceSetFor(target, source)!;
const linesOf = (set: SentenceSet): SentencePair[] => [...Object.values(set.grow).flat(), ...set.talks.flatMap((talk) => talk.turns.flatMap((turn) => turn.lines))];
/** Checks an answer the way the screen does. */
const check = (set: SentenceSet, [text, translations, english]: SentencePair, typed: string, into: boolean) =>
  into
    ? checkTranslation(typed, set.accepted(text, acceptedAnswers(translations)[0]), set.target, english!, false, { own: false })
    : checkTranslation(typed, translations, set.source, english!, false, { own: true });
/** Is `typed` right for the sentence of the data that is shown as `shown`? */
const rightFor = (target: Target, source: Source, shown: string, typed: string, into = true): boolean => {
  const set = setOf(target, source);
  const pair = linesOf(set).find(([text, translations]) => (into ? acceptedAnswers(translations)[0] : text) === shown);
  if (!pair) throw new Error(`no such sentence: ${shown}`);
  return check(set, pair, typed, into).ok;
};

afterAll(() => setPcicTarget('es', 'en'));

describe.each(['de', 'en'] as const)('the sentences for learners of %s', (target) => {
  beforeAll(() => setPcicTarget(target, SOURCES[target][0]));

  it('have 2 to 5 words of their level, two or more for every word, the shortest first', () => {
    const known = { A1: vocabOf(target, itemsUpTo('A1').map((i) => learned(i.id))).known, A2: vocabOf(target, itemsUpTo('A2').map((i) => learned(i.id))).known };
    const bad: string[] = [];
    const sentence = (where: string, [text]: SentencePair, level: 'A1' | 'A2') => {
      const unknown = unknownTokensIn(text, target, known[level]);
      if (unknown.length > 0) bad.push(`${where}: ${text} [${unknown}]`);
      if (wordCount(text) < MIN_WORDS || wordCount(text) > MAX_WORDS) bad.push(`${where}: ${text} (${wordCount(text)} words)`);
    };
    for (const source of SOURCES[target]) {
      const set = setOf(target, source);
      expect(Object.keys(set.grow).length).toBeGreaterThan(target === 'de' ? 3100 : 1950);
      for (const [id, steps] of Object.entries(set.grow)) {
        const level = levelOfItem(id) as 'A1' | 'A2';
        if (level !== 'A1' && level !== 'A2') bad.push(`${id}: ${level}`);
        if (steps.length < 2 || new Set(steps.map(([, shown]) => acceptedAnswers(shown)[0])).size !== steps.length) bad.push(`${id}: too few, or the same translation twice`);
        if (steps.some(([text], i) => i > 0 && wordCount(text) < wordCount(steps[i - 1][0]))) bad.push(`${id}: gets shorter`);
        for (const step of steps) sentence(id, step, level);
      }
      for (const talk of set.talks) {
        if (talk.turns.length !== 8 || talk.turns.some((turn) => turn.lines.length === 0)) bad.push(talk.id);
        for (const line of talk.turns.flatMap((turn) => turn.lines)) sentence(talk.id, line, talk.level as 'A1' | 'A2');
      }
      if (linesOf(set).some(([text, shown]) => text === '' || shown === '' || `${text}${shown}`.includes('+'))) bad.push(`${source}: an empty text or a mark left in`);
    }
    expect(bad).toEqual([]);
  });

  it.each(SOURCES[target])('every written answer is right in both directions, from %s', (source) => {
    const set = setOf(target, source);
    const bad: string[] = [];
    for (const pair of new Set(linesOf(set))) {
      for (const typed of acceptedAnswers(set.accepted(pair[0], acceptedAnswers(pair[1])[0]))) if (!check(set, pair, typed, true).ok) bad.push(typed);
      for (const typed of acceptedAnswers(pair[1])) if (!check(set, pair, typed, false).ok) bad.push(typed);
      if (check(set, pair, 'xyz', true).ok || check(set, pair, '', false).ok) bad.push(pair[0]);
    }
    expect(bad).toEqual([]);
  });

  it('there is a round at every point of A1 and A2, all of it readable', () => {
    const set = setOf(target, SOURCES[target][0]);
    const all = itemsUpTo('A2');
    for (let n = 0; n <= all.length; n += 150) {
      const cards = all.slice(0, n).map((i) => learned(i.id));
      const level = n < pcicItemsForLevel('A1').length ? 'A1' : 'A2';
      const items = pcicItemsForLevel(level);
      const vocab = vocabOf(target, cards, items);
      const round = buildGrowRound({ cards, items, vocab, day: DAY, level, adapt: START, data: set.grow });
      expect([n, round?.words.length]).toEqual([n, 3]);
      expect(new Set(round!.words.map((w) => w.steps[0][0])).size).toBe(3);
      for (const word of round!.words) for (const [text] of word.steps) expect(unknownTokensIn(text, target, vocab.wider)).toEqual([]);
    }
  });

  it('has talks for both levels, and the title in the own language', () => {
    for (const level of ['A1', 'A2'] as const) expect(pickTalk(level, vocabOf(target, []), [], setOf(target, 'es').talks)!.level).toBe(level);
    expect(setOf(target, 'hu').talks.map((t) => t.title)).toContain('A hétvége');
    expect(setOf(target, 'es').talks.map((t) => t.title)).toContain('El fin de semana');
  });
});

describe('the answers in German', () => {
  beforeAll(() => setPcicTarget('de', 'en'));

  it.each([
    ['I work today.', 'Heute arbeite ich'],
    ['I read in bed at night.', 'Ich lese im Bett am Abend'],
    ['I drink coffee every day.', 'Jeden Tag trinke ich Kaffee'],
    ["Today I'm at home.", 'Ich bin heute zuhause'],
    ['I want to sleep.', 'ich will schlafen'],
    ['It isn\'t raining today.', 'Es regnet heute nicht'],
    ['The store opens at nine.', 'Der Laden öffnet um 9 Uhr'],
    ['The store opens at nine.', 'Um neun öffnet der Laden'],
    ['I live here.', 'Hier wohne ich'],
    ['I live here.', 'ich lebe hier'],
    ['My grandmother lives here.', 'Meine Oma wohnt hier'],
    ['This is my house.', 'Dies ist mein Haus'],
    ['The dress is beautiful.', 'Das Kleid ist hübsch'],
    ['What are you drinking?', 'Was trinken Sie'],
    ['What are you drinking?', 'Was trinkt ihr'],
    ['Where is my phone?', 'Wo ist mein Handy?'],
    ['The door is open.', 'Die Tuer ist geoeffnet'],
    ['We swim in the lake.', 'Im See schwimmen wir'],
    ['Tom has to work today.', 'Heute muss Tom arbeiten'],
    ['I can\'t come today.', 'Heute kann ich nicht kommen'],
    ['I get up at six.', 'Um sechs stehe ich auf'],
    ['Call me tomorrow!', 'Ruf mich morgen an!'],
    ['There are many trees here.', 'Es gibt hier viele Bäume'],
    ['The baby has blue eyes.', 'Blaue Augen hat das Baby'],
    ['I feel better today.', 'Es geht mir heute besser'],
    ['What are you doing?', 'Was machst du gerade'],
    ['I need help.', 'Ich benötige Hilfe'],
  ])('%s -> %s', (shown, typed) => expect(rightFor('de', 'en', shown, typed)).toBe(true));

  it.each([
    ['I work today.', 'Heute ich arbeite'],
    ['I work today.', 'Ich heute arbeite'],
    ['The cat drinks milk.', 'Der Katze trinkt Milch'],
    ['I drink coffee every day.', 'Jeden Tag ich trinke Kaffee'],
    ["I don't have a car.", 'Ich habe nicht Auto'],
    ['My bag is heavy.', 'Meine Tasche ist schwierig'],
    ['Where is Anna?', 'Wo Anna ist'],
    ['I need a fork.', 'Ich brauche einen Gabel'],
    ["I'm waiting for the bus.", 'Ich warte für den Bus'],
    ['I can swim.', 'Ich schwimmen kann'],
    ['Are you tired now?', 'Du bist jetzt müde'],
    ['Tom helps his father.', 'Tom hilft seinen Vater'],
    ['I get up at six.', 'Ich aufstehe um sechs'],
    ['It isn\'t raining today.', 'Heute regnet es'],
  ])('%s is not %s', (shown, typed) => expect(rightFor('de', 'en', shown, typed)).toBe(false));

  it('"you" is Sie and ihr for English only', () => {
    expect(rightFor('de', 'hu', 'Mit iszol?', 'Was trinkst du?')).toBe(true);
    expect(rightFor('de', 'hu', 'Mit iszol?', 'Was trinken Sie?')).toBe(false);
  });

  it('a statement is no question', () => {
    expect(setOf('de', 'hu').accepted('Es regnet.', 'Esik az eső.')).not.toContain('?');
  });

  it('takes he and she when the sentence does not tell', () => {
    expect(rightFor('de', 'hu', 'Az anyukája orvos.', 'Ihre Mutter ist Ärztin')).toBe(true);
    expect(rightFor('de', 'hu', 'Ő beteg.', 'Sie ist krank')).toBe(true);
    expect(rightFor('de', 'en', "He's sick.", 'Sie ist krank')).toBe(false);
    expect(rightFor('de', 'hu', 'Ők fáradtak?', 'Sind er müde?')).toBe(false);
  });

  it('after a mistake a similar sentence keeps the missed word', () => {
    const set = setOf('de', 'hu');
    const vocab = vocabOf('de', pcicItemsForLevel('A1').map((i) => learned(i.id)));
    const pair = linesOf(set).find(([text]) => text === 'Tom trinkt Milch.')!;
    const next = similarTo({ pair, typed: 'Tom trinkt Wasser', best: 'Tom trinkt Milch.', dir: 'en-es', vocab, pairs: set.pairs, source: 'hu' })!;
    expect(next[0]).toMatch(/milch/i);
    expect(next[0]).not.toBe('Tom trinkt Milch.');
  });
});

describe('the answers in English', () => {
  beforeAll(() => setPcicTarget('en', 'hu'));

  it.each([
    ['Ma dolgozom.', 'Today I am working'],
    ['Ma nem tudok jönni.', "Today I can't come"],
    ['Szombaton teniszezünk.', "On Saturday we're playing tennis"],
    ['Ez az én házam.', "It's my house"],
    ['Tomnak ma dolgoznia kell.', 'Tom must work today'],
    ['Nincs autóm.', "I've got no car"],
    ['Nincs autóm.', "I don't have any car"],
    ['Tomnak van egy kutyája.', 'Tom has got a dog'],
    ['Anna is jön.', 'Anna is coming as well'],
    ['Ő beteg.', 'She is ill'],
    ['Kicsi a lakás.', 'The flat is small'],
    ['Hatkor kelek.', "I get up at 6 o'clock"],
    ['Tom focizik.', 'Tom plays football'],
    ['Nincs pénzem.', "I haven't got any money"],
    ['Szeretem a kutyákat.', 'I love dogs'],
    ['Kész az étel.', "The food's ready"],
    ['Itt sok fa van.', 'There are lots of trees here'],
    ['Hatkor kelek.', 'At six I get up'],
  ])('%s -> %s', (shown, typed) => expect(rightFor('en', 'hu', shown, typed)).toBe(true));

  it.each([
    ['Tomnak ma dolgoznia kell.', 'Tom have to work today'],
    ['Anna új biciklit szeretne.', 'Anna want a new bicycle'],
    ['Esik az eső.', 'This is raining'],
    ['Esik az eső.', 'It raining'],
    ['Anna egyedül lakik.', 'Anna live alone'],
    ['Mit iszol?', 'What you are drinking'],
    ['Nincs autóm.', 'I have a car'],
    ['Két macskám van.', 'I have two cat'],
    ['Ő beteg.', 'They are sick'],
    ['Nincs pénzem.', "I doesn't have money"],
    ['Két macskám van.', "I'm having two cats"],
  ])('%s is not %s', (shown, typed) => expect(rightFor('en', 'hu', shown, typed)).toBe(false));
});

describe('the new words of a sentence', () => {
  it('explains a word only with a card that shows it', () => {
    setPcicTarget('en', 'hu');
    const vocab = vocabOf('en', []);
    const shown = (text: string) => newWordsIn(text, vocab).map((id) => findPcicItem(id)!.en);
    expect(shown('My name is Alex.')).toEqual([]);
    expect(shown('Good morning, Anna!')).toEqual(['good morning']);
    expect(shown('Hello, Anna!')).toEqual(['hello / hi']);
  });
});

describe('the answers in the own language', () => {
  it.each([
    ['en', 'hu', "I don't have a car.", 'nekem nincs kocsim', true],
    ['en', 'hu', "I don't have a car.", 'kocsim nincs', true],
    ['en', 'hu', "I'm not tired.", 'Én nem vagyok fáradt', true],
    ['en', 'hu', "I'm not tired.", 'fáradt vagyok', false],
    ['en', 'hu', 'My mother cooks.', 'főz az édesanyám', true],
    ['en', 'hu', 'What are you drinking?', 'Mit isztok?', true],
    ['de', 'hu', 'Was trinkst du?', 'Mit isztok?', false],
    ['de', 'hu', 'Tom hat einen Hund.', 'Tomnak egy kutyája van', true],
    ['de', 'hu', 'Tom hat einen Hund.', 'Tomnak van egy macskája', false],
    ['de', 'es', 'Der Hund schläft.', 'el perro está durmiendo', true],
    ['de', 'es', 'Ich arbeite heute.', 'Yo hoy trabajo', true],
    ['de', 'es', 'Ich bin allein.', 'estoy sola', true],
    ['de', 'es', 'Tom hilft seinem Vater.', 'Su padre ayuda a Tom', false],
    ['de', 'hu', 'Tee ist besser als Kaffee.', 'A kávé jobb, mint a tea', false],
    ['de', 'hu', 'Der Hund ist groß.', 'A nagy kutya', false],
    ['de', 'hu', 'Der Hund ist groß.', 'Nagy a kutya', true],
    ['de', 'hu', 'Die Katze trinkt Milch.', 'A cica tejet iszik', true],
    ['de', 'es', 'Tee ist besser als Kaffee.', 'El café es mejor que el té', false],
    ['de', 'es', 'Ich nehme den Bus.', 'Bebo el autobús', false],
    ['de', 'es', 'Ich bin allein.', 'Estoy solo', true],
    ['en', 'de', 'I work today.', 'Heute arbeite ich', true],
    ['en', 'de', 'I work today.', 'Heute arbeitest du', false],
    ['de', 'en', 'Ich arbeite heute.', "Today I'm working", true],
  ] as const)('%s from %s: %s = %s: %s', (target, source, shown, typed, ok) => {
    setPcicTarget(target, source);
    expect(rightFor(target, source, shown, typed, false)).toBe(ok);
  });
});
