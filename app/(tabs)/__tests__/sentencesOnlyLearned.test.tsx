// The Sentences tab works with learned words only (Kálmán 2026-12-19: "a mondatok és a gyakorlásnak is csak az ismételt szavakat
// kellene nézniük, nem az új szavakat"). It reverses FB564: with nothing to practise the tab brings NO new word, writes no card
// and uses nothing of the Learn tab's daily budget; a saved round's new-word entry does not introduce a word either.
// Mock pattern: sentencesNewWord.test.tsx.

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

// 1: a sentence made of the word alone. 2: its sentence needs word 1. 3, 4: other words (new, not learned).
jest.mock('@/data/pcic', () => {
  const mk = (n: number, w: string[], ex: string[] | null) => ({
    id: `a1-n${n}`, es: w[0], en: w[1], hu: w[2], de: w[3], kind: 'word', section: 'Test', order: n,
    ...(ex ? { exampleEs: ex[0], exampleEn: ex[1], exampleHu: ex[2], exampleDe: ex[3] } : {}),
  });
  const ITEMS = [
    mk(1, ['libro', 'book', 'könyv', 'Buch'], ['Libro.', 'Book.', 'Könyv.', 'Buch.']),
    mk(2, ['mesa', 'table', 'asztal', 'Tisch'], ['Libro y mesa.', 'Book and table.', 'Könyv és asztal.', 'Buch und Tisch.']),
    mk(3, ['gato', 'cat', 'macska', 'Katze'], ['El perro come.', 'The dog eats.', 'A kutya eszik.', 'Der Hund isst.']),
    mk(4, ['casa', 'house', 'ház', 'Haus'], null),
  ];
  return {
    PCIC_LEVELS: ['A1'],
    PCIC_VIEW_LEVELS: ['A1'],
    pcicItemsForLevel: () => ITEMS,
    findPcicItem: (id: string) => ITEMS.find((i) => i.id === id),
    levelOfItem: () => 'A1',
    setPcicTarget: () => {},
  };
});

import { render } from '@testing-library/react-native';

import { getDb } from '@/lib/database';
import { LADDER_KEY } from '@/lib/sentenceLadder';
import { introduceNewWord } from '@/lib/sentenceNewWord';
import { clearSentenceRound, loadSentenceRound, saveSentenceRound, startRound } from '@/lib/sentenceRound';
import type { SentenceEntry } from '@/lib/sentenceTab';
import { DEFAULT_DAILY_NEW_LIMIT, localDateString } from '@/lib/usageStats';
import { makeFlush } from '@/test-utils/flush';
// The ladder itself: the tab shows it for the pairs with no sentence set and for the Practice tab's words.
import SentencesScreen from '@/components/sentences/SentenceLadder';

jest.setTimeout(30000);

const flush = makeFlush(14);

beforeEach(async () => {
  await getDb().resetPcicCards();
  await getDb().setOnboarding('en', 'es');
  await getDb().setPcicLevel('A1');
  await getDb().setGrammarPalette('classic');
  await getDb().setDailyNewLimit(DEFAULT_DAILY_NEW_LIMIT);
  await getDb().setPcicNewBonus(0, localDateString());
  await clearSentenceRound(getDb());
  await getDb().resetGameProgress(LADDER_KEY);
});

const introducedToday = async () => (await getDb().getPcicCards()).filter((c) => c.introducedAt === localDateString());

describe('the Sentences tab brings no new word', () => {
  it('(a) nothing to practise, new words in the level, budget left: the empty text, no card, nothing introduced', async () => {
    const r = render(<SentencesScreen />);
    await flush();
    expect(r.queryByTestId('new-word-word')).toBeNull();
    expect(r.queryByTestId('sentences-step')).toBeNull();
    expect(r.getByTestId('sentences-empty')).toBeTruthy();
    expect(r.getByText(/Nothing to practise right now/)).toBeTruthy();
    expect(await getDb().getPcicCards()).toHaveLength(0);
    expect(await introducedToday()).toHaveLength(0);
    expect(await loadSentenceRound(getDb())).toBeNull();
  });

  it('(b) a saved round whose entry is a new word (newWord: true) does not introduce the word when it is loaded back', async () => {
    const entry = (id: string): SentenceEntry => ({ itemId: id, source: '', target: '', wordCount: 0, wordIds: [], due: false, dueIds: [], staleness: '', slots: [], newWord: true });
    await saveSentenceRound(getDb(), startRound([entry('a1-n2')], localDateString(), 'es', '', {}));
    const r = render(<SentencesScreen />);
    await flush();
    expect(r.queryByTestId('new-word-word')).toBeNull();
    expect(r.queryByTestId('new-word-next')).toBeNull();
    expect(await getDb().getPcicCard('a1-n2')).toBeNull();
    expect(await introducedToday()).toHaveLength(0);
    expect((await loadSentenceRound(getDb()))?.entries.some((e) => e.newWord) ?? false).toBe(false);
  });

  it('(c) the sentences of learned words come as before', async () => {
    await introduceNewWord(getDb(), 'a1-n1', '2026-10-09');
    const r = render(<SentencesScreen />);
    await flush();
    expect(r.queryByTestId('sentences-empty')).toBeNull();
    expect(r.queryByTestId('new-word-word')).toBeNull();
    expect(String(r.getByTestId('sentences-step').props.children)).toMatch(/^Sentence 1 of \d+/);
    expect(r.getByText('Book.')).toBeTruthy();
    expect((await getDb().getPcicCards()).map((c) => c.itemId)).toEqual(['a1-n1']);
  });
});
