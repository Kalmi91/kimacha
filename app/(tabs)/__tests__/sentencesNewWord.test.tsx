// The Sentences tab brings no new word (FB564, Kálmán 2026-11-03, reversed by Kálmán 2026-12-19: "a mondatok és a gyakorlásnak is
// csak az ismételt szavakat kellene nézniük, nem az új szavakat"; his yes to rewrite these tests: "Igen, átírjuk: a Mondatok soha
// nem ad új szót"). With nothing to practise the tab shows its empty line: no word card, no card written, nothing of the Learn tab's
// daily budget used. A saved round's new word whose card was not passed is dropped; one that was introduced keeps its sentence.
// Every pair (es, en, hu, de). Mock pattern: sentencesLevel.test.tsx.

jest.mock('@/lib/speech', () => ({ ...require('@/test-utils/mocks').speechMock(), stop: jest.fn() }));
jest.mock('expo-router', () => ({
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  useLocalSearchParams: () => ({}),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));
jest.mock('@/lib/buildFlavor', () => ({ IS_PLAY_BUILD: false, FEEDBACK_URL: 'https://example.test/feedback' }));

// A corpus with the words in all four languages. 1: a sentence made of the word alone. 2: its sentence needs word 1.
// 3: its sentence has words nobody knows. 4, 6, 7: no sentence. 5: a sentence-kind item.
jest.mock('@/data/pcic', () => {
  const mk = (n: number, w: string[], ex: string[] | null, kind: 'word' | 'sentence' = 'word') => ({
    id: `a1-n${n}`, es: w[0], en: w[1], hu: w[2], de: w[3], kind, section: 'Test', order: n,
    ...(ex ? { exampleEs: ex[0], exampleEn: ex[1], exampleHu: ex[2], exampleDe: ex[3] } : {}),
  });
  const ITEMS = [
    mk(1, ['libro', 'book', 'könyv', 'Buch'], ['Libro.', 'Book.', 'Könyv.', 'Buch.']),
    mk(2, ['mesa', 'table', 'asztal', 'Tisch'], ['Libro y mesa.', 'Book and table.', 'Könyv és asztal.', 'Buch und Tisch.']),
    mk(3, ['gato', 'cat', 'macska', 'Katze'], ['El perro come.', 'The dog eats.', 'A kutya eszik.', 'Der Hund isst.']),
    mk(4, ['casa', 'house', 'ház', 'Haus'], null),
    mk(5, ['Hola.', 'Hello.', 'Szia.', 'Hallo.'], ['Hola.', 'Hello.', 'Szia.', 'Hallo.'], 'sentence'),
    mk(6, ['pan', 'bread', 'kenyér', 'Brot'], null),
    mk(7, ['sol', 'sun', 'nap', 'Sonne'], null),
  ];
  return {
    PCIC_LEVELS: ['A1'],
    PCIC_VIEW_LEVELS: ['A1'],
    pcicItemsForLevel: () => ITEMS,
    findPcicItem: (id: string) => ITEMS.find((i) => i.id === id),
    levelOfItem: () => 'A1',
    getPcicTarget: () => 'es',
    setPcicTarget: () => {},
  };
});

import { render } from '@testing-library/react-native';

import { getDb } from '@/lib/database';
import { setLanguage } from '@/lib/i18n';
import { LADDER_KEY, loadLadder, saveStage } from '@/lib/sentenceLadder';
import { introduceNewWord } from '@/lib/sentenceNewWord';
import { answerStep, clearSentenceRound, loadSentenceRound, saveSentenceRound, startRound } from '@/lib/sentenceRound';
import type { SentenceEntry } from '@/lib/sentenceTab';
import { sm2NewCard, sm2Review } from '@/lib/sm2';
import { DEFAULT_DAILY_NEW_LIMIT, localDateString } from '@/lib/usageStats';
import { speak } from '@/lib/speech';
import { makeFlush } from '@/test-utils/flush';
// The ladder itself: the tab shows it for the pairs with no sentence set and for the Practice tab's words.
import SentencesScreen from '@/components/sentences/SentenceLadder';

jest.setTimeout(30000);

const flush = makeFlush(14);
const mockSpeak = speak as jest.Mock;

type R = ReturnType<typeof render>;
const stepText = (r: R) => String(r.getByTestId('sentences-step').props.children);
const noCard = (r: R) => {
  expect(r.queryByTestId('new-word-word')).toBeNull();
  expect(r.queryByTestId('new-word-next')).toBeNull();
};
const cardOf = async (n: number) => getDb().getPcicCard(`a1-n${n}`);
const introducedToday = async () => (await getDb().getPcicCards()).filter((c) => c.introducedAt === localDateString());

beforeEach(async () => {
  await getDb().resetPcicCards();
  await getDb().setOnboarding('en', 'es');
  await getDb().setPcicLevel('A1');
  await getDb().setGrammarPalette('classic');
  await getDb().setDailyNewLimit(DEFAULT_DAILY_NEW_LIMIT);
  await getDb().setPcicNewBonus(0, localDateString());
  await clearSentenceRound(getDb());
  await getDb().resetGameProgress(LADDER_KEY);
  mockSpeak.mockClear();
});
afterEach(() => {
  setLanguage('en');
});

// A saved round's new word: `passed` = its word card was passed (the word is introduced, its sentence step is next).
const newEntry = (id: string, source = '', target = ''): SentenceEntry => ({ itemId: id, source, target, wordCount: 0, wordIds: [], due: false, dueIds: [], staleness: '', slots: [], newWord: true });
const saveRound = async (entries: SentenceEntry[], passedIds: string[] = []) => {
  let round = startRound(entries, localDateString(), 'es', '', {});
  for (const id of passedIds) {
    await introduceNewWord(getDb(), id, localDateString());
    round = answerStep(round, true);
  }
  await saveSentenceRound(getDb(), round);
};

// [source, target, the word]
const PAIRS: [string, string, string][] = [
  ['en', 'es', 'libro'],
  ['es', 'en', 'book'],
  ['es', 'hu', 'könyv'],
  ['en', 'de', 'Buch'],
];

describe.each(PAIRS)('an empty tab, pair %s to %s', (source, target, w) => {
  beforeEach(async () => {
    await getDb().setOnboarding(source as 'en', target as 'es');
  });

  it('shows the empty line with no word card: nothing is read aloud, nothing is written, the Feedback button is there', async () => {
    const r = render(<SentencesScreen />);
    await flush();
    noCard(r);
    expect(r.queryByTestId('sentences-step')).toBeNull();
    expect(r.getByTestId('sentences-empty')).toBeTruthy();
    expect(r.getByLabelText('Feedback')).toBeTruthy();
    expect(mockSpeak.mock.calls.filter((c) => c[0] === w)).toHaveLength(0);
    expect(await getDb().getPcicCards()).toHaveLength(0);
    expect(await loadSentenceRound(getDb())).toBeNull();
  });
});

describe('the Sentences tab brings no new word (es)', () => {
  it('words in the level and budget left: the empty text, no round, no card written, no "N new words"', async () => {
    const r = render(<SentencesScreen />);
    await flush();
    noCard(r);
    expect(r.queryByTestId('sentences-new-words')).toBeNull();
    expect(r.getByText('Nothing to practise right now. Learn more words to unlock new sentences')).toBeTruthy();
    expect(await getDb().getPcicCards()).toHaveLength(0);
    expect(await introducedToday()).toHaveLength(0);
  });

  it('words learned and their sentences learned: the empty line, the words that have no sentence yet do not come as cards', async () => {
    for (const n of [1, 2]) await introduceNewWord(getDb(), `a1-n${n}`, '2026-10-09');
    await saveStage(getDb(), 'libro.', 'learned');
    await saveStage(getDb(), 'libro y mesa.', 'learned');
    await getDb().setPcicNewBonus(0, localDateString());
    const r = render(<SentencesScreen />);
    await flush();
    noCard(r);
    expect(r.getByTestId('sentences-empty')).toBeTruthy();
    expect(r.queryByTestId('sentences-round-done')).toBeNull();
    expect((await getDb().getPcicCards()).map((c) => c.itemId).sort()).toEqual(['a1-n1', 'a1-n2']);
    expect(await introducedToday()).toHaveLength(0);
    expect((await loadLadder(getDb())).has('')).toBe(false);
  });

  it('the Learn tab\'s budget is not touched: with a limit of 2 no word is introduced and the Learn tab still has all its new words', async () => {
    await getDb().setDailyNewLimit(2);
    const r = render(<SentencesScreen />);
    await flush();
    noCard(r);
    expect(await introducedToday()).toHaveLength(0);
    expect(await getDb().getPcicCards()).toHaveLength(0);
    expect(await getDb().getDailyNewLimit()).toBe(2);
  });

  it('the empty line is the same with the budget used up: no budget line, only "nothing to practise" (EN, ES, HU, DE)', async () => {
    await getDb().setDailyNewLimit(0);
    const r = render(<SentencesScreen />);
    await flush();
    expect(r.getByTestId('sentences-empty')).toBeTruthy();
    expect(r.getByText('Nothing to practise right now. Learn more words to unlock new sentences')).toBeTruthy();
    expect(r.queryByText(/new words are used up/)).toBeNull();
    noCard(r);
    expect(r.getByLabelText('Feedback')).toBeTruthy();
    r.unmount();
    for (const [lang, text] of [
      ['es', 'Nada que practicar por ahora. Aprende más palabras para desbloquear frases nuevas'],
      ['hu', 'Most nincs mit gyakorolni. Tanulj több szót az új mondatok feloldásához'],
      ['de', 'Gerade gibt es nichts zu üben. Lerne mehr Wörter, um neue Sätze freizuschalten'],
    ] as const) {
      setLanguage(lang);
      const again = render(<SentencesScreen />);
      await flush();
      expect(again.getByText(text)).toBeTruthy();
      again.unmount();
    }
  });

  it('the day\'s bonus (the Learn tab\'s "+N") does not bring a word either', async () => {
    await getDb().setDailyNewLimit(0);
    await getDb().setPcicNewBonus(1, localDateString());
    const r = render(<SentencesScreen />);
    await flush();
    noCard(r);
    expect(r.getByTestId('sentences-empty')).toBeTruthy();
    expect(await introducedToday()).toHaveLength(0);
  });

  it('leaving and coming back: a saved round\'s passed word keeps its sentence, the word whose card was not passed drops out and is not introduced', async () => {
    await saveRound([newEntry('a1-n1', 'Book.', 'Libro.'), newEntry('a1-n2', 'Book and table.', 'Libro y mesa.')], ['a1-n1']);
    const r = render(<SentencesScreen />);
    await flush();
    noCard(r);
    expect(r.getByText('Book.')).toBeTruthy(); // the introduced word's own sentence goes on
    expect(stepText(r)).toMatch(/Step 1 of/);
    expect((await cardOf(1))?.state).toBe('review');
    expect(await cardOf(2)).toBeNull();
    expect((await loadSentenceRound(getDb()))?.entries.map((e) => e.itemId)).toEqual(['a1-n1']);
    r.unmount();
    const back = render(<SentencesScreen />);
    await flush();
    noCard(back);
    expect(back.getByText('Book.')).toBeTruthy();
    expect(await cardOf(2)).toBeNull();
  });

  // The Learn tab (or a saved round resumed later) may have used the day's words since the round was saved.
  it('a saved round of unpassed word cards is dropped whatever the budget: no card, nothing introduced, the empty line', async () => {
    await getDb().setDailyNewLimit(2);
    await saveRound([newEntry('a1-n1'), newEntry('a1-n2')]);
    // the Learn tab introduced a word meanwhile
    await getDb().upsertPcicCard(sm2Review(sm2NewCard('a1-n6'), 'good', localDateString()));
    const r = render(<SentencesScreen />);
    await flush();
    noCard(r);
    expect(r.getByTestId('sentences-empty')).toBeTruthy();
    expect(await cardOf(1)).toBeNull();
    expect(await cardOf(2)).toBeNull();
    expect(await introducedToday()).toHaveLength(1); // only the Learn tab's word
    expect(await loadSentenceRound(getDb())).toBeNull();
  });

  it('with the budget gone and a saved round of one unpassed word card the round is no round: the empty line, nothing is introduced', async () => {
    await getDb().setDailyNewLimit(1);
    await saveRound([newEntry('a1-n1')]);
    await getDb().upsertPcicCard(sm2Review(sm2NewCard('a1-n6'), 'good', localDateString()));
    const r = render(<SentencesScreen />);
    await flush();
    noCard(r);
    expect(r.getByTestId('sentences-empty')).toBeTruthy();
    expect(await cardOf(1)).toBeNull();
    expect(await loadSentenceRound(getDb())).toBeNull();
  });

  // A saved round of the same day whose word is no longer in the corpus (an update in between): no blank card.
  describe('a saved round whose word left the corpus', () => {
    it('the gone word is dropped with its steps, the introduced word\'s sentence goes on, nothing is introduced', async () => {
      await saveRound([newEntry('a1-n1', 'Book.', 'Libro.'), newEntry('a1-gone')], ['a1-n1']);
      const r = render(<SentencesScreen />);
      await flush();
      noCard(r);
      expect(r.getByText('Book.')).toBeTruthy();
      expect((await loadSentenceRound(getDb()))?.entries.map((e) => e.itemId)).toEqual(['a1-n1']); // saved without the gone word
      expect(await getDb().getPcicCard('a1-gone')).toBeNull();
    });

    it('a round with nothing left is not resumed: a fresh round of the learned words is built, with no new word in it', async () => {
      await introduceNewWord(getDb(), 'a1-n1', '2026-10-09');
      await saveRound([newEntry('a1-gone')]);
      const r = render(<SentencesScreen />);
      await flush();
      noCard(r);
      expect(r.getByText('Book.')).toBeTruthy();
      expect((await loadSentenceRound(getDb()))?.entries.map((e) => e.itemId)).toEqual(['a1-n1']);
      expect((await loadSentenceRound(getDb()))?.entries.some((e) => e.newWord) ?? false).toBe(false);
    });
  });
});
