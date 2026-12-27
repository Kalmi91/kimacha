// E1: the entry link follows the missed-words rows live (no focus event), E2: singular strings.

const mockFocusCallbacks = new Set<() => void>();
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(() => {
      mockFocusCallbacks.add(cb);
      cb();
      return () => {
        mockFocusCallbacks.delete(cb);
      };
    }, [cb]);
  },
}));

import { render, waitFor } from '@testing-library/react-native';
import Colors from '@/constants/Colors';
import { pcicItemsForLevel, setPcicTarget } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { answerLog } from '@/lib/answerLog';
import { MISSED_GAME_ID, clearMissedWords, recordWordAnswer, resetMissedSeedCache, MISTAKES_MIN_MISSES } from '@/lib/missedWords';
import en from '@/lib/i18n/en';
import es from '@/lib/i18n/es';
import de from '@/lib/i18n/de';
import hu from '@/lib/i18n/hu';
import MistakesEntry from '../MistakesEntry';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(3);
const words = pcicItemsForLevel('A1').filter((i) => i.kind === 'word' && i.es && i.en);

describe('MistakesEntry follows the missed words live', () => {
  beforeEach(async () => {
    setPcicTarget('es');
    await getDb().setOnboarding('en', 'es');
    resetMissedSeedCache();
    await getDb().clearMistakes();
    await getDb().resetGameProgress(MISSED_GAME_ID);
    await getDb().setGameProgress(MISSED_GAME_ID, '__seeded', 'done');
    // one miss away from the report's list, which is what the link counts
    for (const w of words.slice(0, 3)) await getDb().setGameProgress(MISSED_GAME_ID, w.id, 'active', { misses: MISTAKES_MIN_MISSES - 1, streak: 0 });
  });
  afterEach(() => jest.restoreAllMocks());

  it('0. words the report does not list yet: no link to its empty page', async () => {
    const { toJSON } = render(<MistakesEntry colors={Colors.light} />);
    await flush();
    expect(toJSON()).toBeNull();
  });

  it('1. no word: no link; a miss recorded through the write path shows (1) without a focus event', async () => {
    const { queryByText, toJSON } = render(<MistakesEntry colors={Colors.light} />);
    await flush();
    expect(toJSON()).toBeNull();
    await recordWordAnswer(words[0].id, false, 'en→es');
    await waitFor(() => expect(queryByText('📕 My mistakes (1)')).toBeTruthy());
  });

  it('2. a second miss gives (2); a word answered right five times goes out and the number drops', async () => {
    const { queryByText } = render(<MistakesEntry colors={Colors.light} />);
    await flush();
    await recordWordAnswer(words[0].id, false, 'en→es');
    await waitFor(() => expect(queryByText('📕 My mistakes (1)')).toBeTruthy());
    await recordWordAnswer(words[1].id, false, 'en→es');
    await waitFor(() => expect(queryByText('📕 My mistakes (2)')).toBeTruthy());
    for (let i = 0; i < 5; i++) await recordWordAnswer(words[0].id, true, 'en→es');
    await waitFor(() => expect(queryByText('📕 My mistakes (1)')).toBeTruthy());
  });

  it('3. the list emptied: the link is gone without a focus event', async () => {
    await getDb().setGameProgress(MISSED_GAME_ID, words[0].id, 'active', { misses: MISTAKES_MIN_MISSES, streak: 0 });
    const { queryByText, toJSON } = render(<MistakesEntry colors={Colors.light} />);
    await flush();
    expect(queryByText('📕 My mistakes (1)')).toBeTruthy();
    await clearMissedWords();
    await waitFor(() => expect(toJSON()).toBeNull());
  });

  it('4. the signal never starts the seeding', async () => {
    const cards = jest.spyOn(getDb(), 'getPcicCards');
    const log = jest.spyOn(answerLog, 'recent');
    const { queryByText } = render(<MistakesEntry colors={Colors.light} />);
    await flush();
    await recordWordAnswer(words[0].id, false, 'en→es');
    await waitFor(() => expect(queryByText('📕 My mistakes (1)')).toBeTruthy());
    await clearMissedWords();
    await flush();
    expect(cards).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });
});

describe('My mistakes singular strings', () => {
  it('5. en: 1 and 2 cards, total and confirm', () => {
    expect(en.mistakes.total(1)).toBe('1 card in total');
    expect(en.mistakes.total(2)).toBe('2 cards in total');
    expect(en.mistakes.clearConfirm(1)).toBe('This deletes the 1 card from My mistakes, the missed word too. It cannot be undone.');
    expect(en.mistakes.clearConfirm(2)).toBe('This deletes all 2 cards from My mistakes, the missed words too. It cannot be undone.');
  });

  it('5b. es and de use their singular for 1, plural unchanged for 2', () => {
    expect(es.mistakes.total(1)).toBe('1 tarjeta en total');
    expect(es.mistakes.total(2)).toBe('2 tarjetas en total');
    expect(es.mistakes.clearConfirm(1)).toContain('la tarjeta');
    expect(es.mistakes.clearConfirm(2)).toContain('las 2 tarjetas');
    expect(de.mistakes.total(1)).toBe('1 Karte insgesamt');
    expect(de.mistakes.total(2)).toBe('2 Karten insgesamt');
    expect(de.mistakes.clearConfirm(1)).toContain('Die 1 Karte');
    expect(de.mistakes.clearConfirm(2)).toContain('Alle 2 Karten');
  });

  it('5c. hu keeps the noun after a number', () => {
    expect(hu.mistakes.total(1)).toBe('1 kártya összesen');
    expect(hu.mistakes.clearConfirm(1)).toContain('Mind a 1 kártya');
  });
});
