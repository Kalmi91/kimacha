// The growing sentence and the conversation for learners of Hungarian (lib/sentenceSet.ts), from English and from Spanish.

import { findPcicItem, levelOfItem, pcicItemsForLevel, setPcicTarget } from '@/data/pcic';
import growHu from '@/data/sentences/grow-hu.json';
import growHuB1 from '@/data/sentences/grow-hu-b1.json';
import talksHu from '@/data/sentences/talks-hu.json';
import talksHuB1 from '@/data/sentences/talks-hu-b1.json';
import { normOrderKey } from '@/lib/huWordOrder';
import { unknownTokensIn } from '@/lib/knownSentence';
import { MIN_WORDS, START, maxWordsAt } from '@/lib/sentenceAdapt';
import { acceptedAnswers, checkTranslation, hungarianOrders, shownHungarian, withArticle } from '@/lib/sentenceAnswers';
import { withGrammarWords } from '@/lib/sentenceBelow';
import { buildGrowRound, newWordsIn, vocabularyOf, wordCount, type SentencePair } from '@/lib/sentenceGrow';
import { sentenceSetFor, type SentenceSet } from '@/lib/sentenceSet';
import { similarTo } from '@/lib/sentenceSimilar';
import { pickTalk } from '@/lib/sentenceTalk';
import { sm2NewCard, type Sm2Card } from '@/lib/sm2';

const DAY = '2026-12-28';
const learned = (id: string): Sm2Card => ({ ...sm2NewCard(id), state: 'review', reps: 2, interval: 3, due: DAY, lastReview: DAY, introducedAt: DAY });
const LEVELS = ['A1', 'A2', 'B1'] as const;
type Level = (typeof LEVELS)[number];
const levelItems = (level: Level) => LEVELS.slice(0, LEVELS.indexOf(level) + 1).flatMap((l) => pcicItemsForLevel(l));
const vocabOf = (cards: Sm2Card[], items = pcicItemsForLevel('A1')) => vocabularyOf(cards, items, findPcicItem, new Set(), 'hu');

beforeAll(() => setPcicTarget('hu', 'en'));
afterAll(() => setPcicTarget('es', 'en'));

const setOf = (source: 'en' | 'es'): SentenceSet => sentenceSetFor('hu', source)!;
/** Checks an answer the way the screen does. */
const check = (set: SentenceSet, [text, translations, english]: SentencePair, typed: string, into: boolean) =>
  into
    ? checkTranslation(typed, set.accepted(text, acceptedAnswers(translations)[0]), 'hu', english!)
    : checkTranslation(typed, translations, set.source, english!);

describe('which pairs have sentences', () => {
  it('Spanish from English, Hungarian from English and Spanish', () => {
    expect(sentenceSetFor('es', 'en')!.partner).toBe('Ana');
    expect(sentenceSetFor('es', 'hu')).toBeNull();
    expect(sentenceSetFor('es', 'de')).toBeNull();
    expect(sentenceSetFor('hu', 'de')).toBeNull();
    expect(setOf('es')).toMatchObject({ target: 'hu', source: 'es', partner: 'Anna' });
    expect(setOf('es')).toBe(setOf('es'));
  });
});

describe('the data', () => {
  type Row = [string, string, string];
  const grow = { ...growHu, ...growHuB1 } as unknown as Record<string, Row[]>;
  const shown = (hu: string) => shownHungarian(acceptedAnswers(hu)[0]);
  const talks = [...talksHu, ...talksHuB1] as unknown as { id: string; level: Level; turns: { who: string; lines: Row[] }[] }[];

  it('every sentence has 2 to 5 words, at B1 to 6, and only words of its level', () => {
    const knownAt = (level: Level) => withGrammarWords(level, vocabOf(levelItems(level).map((i) => learned(i.id)))).known;
    const known = { A1: knownAt('A1'), A2: knownAt('A2'), B1: knownAt('B1') };
    const bad: string[] = [];
    const sentence = (where: string, [hu, en, es]: Row, level: Level) => {
      const text = shown(hu);
      const unknown = unknownTokensIn(text, 'hu', known[level]);
      if (unknown.length > 0) bad.push(`${where}: ${text} [${unknown}]`);
      if (wordCount(text) < MIN_WORDS || wordCount(text) > maxWordsAt(level) || !en || !es) bad.push(`${where}: ${text} (${wordCount(text)} words)`);
    };
    for (const [id, rows] of Object.entries(grow)) {
      const level = levelOfItem(id) as Level;
      if (!LEVELS.includes(level)) bad.push(`${id}: ${level}`);
      if (rows.length < 2) bad.push(`${id}: too few`);
      for (const at of [1, 2]) if (new Set(rows.map((row) => acceptedAnswers(row[at])[0])).size !== rows.length) bad.push(`${id}: same translation twice`);
      const sizes = rows.map(([hu]) => wordCount(shown(hu)));
      if (sizes.some((n, i) => i > 0 && n < sizes[i - 1])) bad.push(`${id}: gets shorter (${sizes})`);
      for (const row of rows) sentence(id, row, level);
    }
    for (const talk of talks) {
      talk.turns.forEach((turn, i) => {
        if (turn.who !== (i % 2 === 0 ? 'ana' : 'me') || turn.lines.length !== 2) bad.push(`${talk.id}: turn ${i}`);
        for (const row of turn.lines) sentence(talk.id, row, talk.level);
      });
    }
    expect(bad).toEqual([]);
  });

  it('every written answer is right, in both directions', () => {
    const bad: string[] = [];
    const rows = [...Object.values(grow).flat(), ...talks.flatMap((talk) => talk.turns.flatMap((turn) => turn.lines))];
    for (const source of ['en', 'es'] as const) {
      for (const [hu, en, es] of rows) {
        const pair: SentencePair = [shown(hu), source === 'en' ? en : es, acceptedAnswers(en)[0]];
        for (const typed of acceptedAnswers(hu).map(shownHungarian)) if (!check(setOf(source), pair, typed, true).ok) bad.push(typed);
        for (const typed of acceptedAnswers(pair[1])) if (!check(setOf(source), pair, typed, false).ok) bad.push(typed);
      }
    }
    expect(bad).toEqual([]);
  });

  it('lists a word order only once', () => {
    const twice = [...Object.values(grow).flat(), ...talks.flatMap((talk) => talk.turns.flatMap((turn) => turn.lines))].filter(([hu]) => {
      const all = acceptedAnswers(hu).map(shownHungarian).map(normOrderKey);
      return new Set(all).size !== all.length;
    });
    expect(twice).toEqual([]);
  });
});

describe('the answers', () => {
  const water: SentencePair = ['Nem iszom kávét.', "I don't drink coffee.", "I don't drink coffee."];
  it.each([
    ['nem iszom kávét', true],
    ['Én nem iszom kávét', true],
    ['Kávét nem iszom', true],
    ['nem iszok kávét', true],
    ['nem iszom kavet', true],
    ['nem iszom teát', false],
    ['iszom kávét', false],
    ['iszom nem kávét', false],
    ['', false],
  ])('"%s" for "Nem iszom kávét."', (typed, ok) => expect(check(setOf('en'), water, typed, true).ok).toBe(ok));

  it.each([
    ['Öt alma a táskában van', 'A zacskóban öt alma van.', 'There are five apples in the bag.', true],
    ['a zacskóban öt alma van', 'A zacskóban öt alma van.', 'There are five apples in the bag.', true],
    ['A szatyorban van öt alma', 'A zacskóban öt alma van.', 'There are five apples in the bag.', true],
    ['A füzet a zacskóban van', 'A füzet a táskában van.', 'The notebook is in the bag.', true],
    ['A kenyér a táskában van', 'A kenyér a papírzacskóban van.', 'The bread is in the paper bag.', false],
    ['Hat alma a táskában van', 'A zacskóban öt alma van.', 'There are five apples in the bag.', false],
  ])('a bag is a táska, a zacskó or a szatyor: %s', (typed, hu, en, ok) => {
    expect(check(setOf('en'), [hu, en, en], typed, true).ok).toBe(ok);
  });

  it('takes every order of the parts, but no "Van a kulcs"', () => {
    expect(hungarianOrders('A kulcs ~ az asztalon ~ van.').map((o) => o.toLowerCase())).toEqual([
      'a kulcs az asztalon van.', 'a kulcs van az asztalon.', 'az asztalon a kulcs van.', 'az asztalon van a kulcs.',
    ]);
    expect(hungarianOrders('Egy kulcs ~ van ~ az asztalon.').map((o) => o.toLowerCase())).toContain('van egy kulcs az asztalon.');
    expect(hungarianOrders('Jó hír!')).toEqual(['Jó hír!']);
  });

  it('takes "egy" where the translation has an article, and only there', () => {
    expect(withArticle('Levelet ~ írok.', "I'm writing a letter.")).toEqual(['Levelet ~ írok.', 'Egy levelet ~ írok.']);
    expect(withArticle('Levelet ~ írok.', 'Escribo una carta.')).toContain('Egy levelet ~ írok.');
    expect(withArticle('Ez jó hír.', 'This is a good news.')).toContain('Ez egy jó hír.');
    expect(withArticle('Vizet ~ iszom.', 'I drink water.')).toEqual(['Vizet ~ iszom.']);
    expect(withArticle('Péter ~ szeret ~ főzni.', 'Péter likes a drink.')).toEqual(['Péter ~ szeret ~ főzni.']);
  });

  const letter: SentencePair = ['Írok egy levelet.', "I'm writing a letter.", "I'm writing a letter."];
  const sister: SentencePair = ['A nővérem alszik.', 'My sister is sleeping.', 'My sister is sleeping.'];
  const older: SentencePair = ['A nővérem alszik.', 'My older sister is sleeping.', 'My older sister is sleeping.'];
  const wish: SentencePair = ['Két almát kérek.', "I'd like two apples.", "I'd like two apples."];
  it.each<[SentencePair, string, boolean]>([
    [letter, 'írok levelet', true],
    [sister, 'a húgom alszik', true],
    [older, 'a húgom alszik', false],
    [wish, 'két almát szeretnék', true],
    [wish, 'három almát szeretnék', false],
    [['Hatkor ~ kelek.', 'I get up at six.', 'I get up at six.'], 'hat órakor kelek', true],
    [['Anna ~ Budapesten ~ lakik.', 'Anna lives in Budapest.', 'Anna lives in Budapest.'], 'Anna Budapesten él', true],
    [['Szárítom ~ a hajamat.', "I'm drying my hair.", "I'm drying my hair."], 'szárítom a hajam', true],
    [['Apa ~ soha nem főz.', 'Dad never cooks.', 'Dad never cooks.'], 'apa sosem főz', true],
    [['Hogyan mész haza?', 'How are you going home?', 'How are you going home?'], 'hogy mész haza', true],
  ])('%j: "%s"', (pair, typed, ok) => expect(check(setOf('en'), pair, typed, true).ok).toBe(ok));

  it('a time may open or close an English or Spanish sentence', () => {
    expect(checkTranslation('tomorrow I work', "I work tomorrow.", 'en', 'I work tomorrow.').ok).toBe(true);
    expect(checkTranslation('trabajo por la mañana', 'Por la mañana trabajo.', 'es', 'I work in the morning.').ok).toBe(true);
  });

  it('tells when only the order is another one', () => {
    expect(check(setOf('en'), water, 'iszom nem kávét', true)).toEqual({ ok: false, best: 'Nem iszom kávét.', sameWords: true });
  });

  it('takes kis for kicsi in front of a noun only', () => {
    const set = setOf('en');
    expect(checkTranslation('a kis macska itt alszik', set.accepted('A kicsi macska itt alszik.', 'The small cat sleeps here.'), 'hu', 'The small cat sleeps here.').ok).toBe(true);
    expect(checkTranslation('a ház kis', set.accepted('A ház kicsi.', 'The house is small.'), 'hu', 'The house is small.').ok).toBe(false);
  });

  it('takes no "está llevando" for wearing and no "estoy viajando" for next month', () => {
    expect(checkTranslation('estoy bebiendo café', 'Bebo café.', 'es', "I'm drinking coffee.").ok).toBe(true);
    expect(checkTranslation('está llevando lentes', 'Lleva lentes.', 'es', 'He is wearing glasses.').ok).toBe(false);
    expect(checkTranslation('estoy viajando a México el próximo mes', 'Viajo a México el próximo mes.', 'es', "I'm traveling to Mexico next month.").ok).toBe(false);
  });

  it('takes a Spanish answer with its pronoun and with the own gender', () => {
    const set = setOf('es');
    const coffee: SentencePair = ['Kávét iszom.', 'Bebo café. / Tomo café.', 'I drink coffee.'];
    expect(check(set, coffee, 'yo tomo café', false).ok).toBe(true);
    expect(check(set, coffee, 'él toma café', false).ok).toBe(false);
    expect(check(set, ['Fáradt vagyok.', 'Estoy cansado.', "I'm tired."], 'estoy cansada', false).ok).toBe(true);
  });
});

describe('the round', () => {
  it('a learner with no word yet gets the first words, with their meaning', () => {
    const vocab = vocabOf([]);
    const round = buildGrowRound({ cards: [], items: pcicItemsForLevel('A1'), vocab, day: DAY, level: 'A1', adapt: START, data: setOf('en').grow })!;
    expect(round.words).toHaveLength(3);
    expect(newWordsIn('A kutya jó.', vocab)).toEqual(['h6560', 'h6150']);
    // a suffixed form belongs to its word
    expect(newWordsIn('Vizet iszom.', vocab)).toEqual(['h6160']);
  });

  it.each(LEVELS)('there is a round at every point of %s, all of it readable', (level) => {
    const before = levelItems(level).filter((i) => levelOfItem(i.id) !== level);
    const items = pcicItemsForLevel(level);
    for (let n = 20; n <= items.length; n += 90) {
      const cards = [...before, ...items.slice(0, n)].map((i) => learned(i.id));
      const vocab = withGrammarWords(level, vocabOf(cards, items));
      const round = buildGrowRound({ cards, items, vocab, day: DAY, level, adapt: START, data: setOf('en').grow })!;
      expect([n, round?.words.length]).toEqual([n, 3]);
      for (const word of round.words) for (const [text] of word.steps) expect(unknownTokensIn(text, 'hu', vocab.wider)).toEqual([]);
    }
  });

  it('after a mistake a similar sentence keeps the missed word', () => {
    const set = setOf('en');
    const vocab = vocabOf(pcicItemsForLevel('A1').map((i) => learned(i.id)));
    const next = similarTo({ pair: ['Kávét kérek.', "I'd like coffee.", "I'd like coffee."], typed: 'vizet kérek', best: 'Kávét kérek.', dir: 'en-es', vocab, pairs: set.pairs, source: 'en' })!;
    expect(next[0]).toMatch(/kávét/i);
    expect(next[0]).not.toBe('Kávét kérek.');
  });

  it('has talks for both levels', () => {
    for (const level of ['A1', 'A2'] as const) {
      const talk = pickTalk(level, vocabOf([]), [], setOf('es').talks)!;
      expect(talk.level).toBe(level);
      expect(typeof talk.title).toBe('string');
    }
  });
});
