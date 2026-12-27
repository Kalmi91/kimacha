// PCIC entry link: reloads when the Learn tab gets focus, and counts the live missed words too.

const mockFocusCallbacks = new Set<() => void>();
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  // Focus is simulated: a mounted screen runs its callback on mount, `refocus()` runs them again.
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

import { act, render, waitFor } from '@testing-library/react-native';
import Colors from '@/constants/Colors';
import { pcicItemsForLevel, setPcicTarget } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { cardsForBatches } from '@/lib/mistakes/deck';
import { validateMistakesPayload } from '@/lib/mistakes/format';
import sample from '@/lib/mistakes/__fixtures__/sample.json';
import { answerLog } from '@/lib/answerLog';
import { MISSED_GAME_ID, resetMissedSeedCache, MISTAKES_MIN_MISSES } from '@/lib/missedWords';
import { sm2NewCard } from '@/lib/sm2';
import MistakesEntry from '../MistakesEntry';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(3);
const refocus = () => act(async () => {
  mockFocusCallbacks.forEach((cb) => cb());
  await flush();
});

const word = pcicItemsForLevel('A1').find((i) => i.kind === 'word' && i.es && i.en)!;

const batch = () => {
  const result = validateMistakesPayload(sample);
  if (!result.ok) throw new Error(result.error);
  return result.batch;
};

describe('MistakesEntry on focus', () => {
  beforeEach(async () => {
    setPcicTarget('es');
    await getDb().setOnboarding('en', 'es');
    resetMissedSeedCache();
    await getDb().clearMistakes();
    await getDb().resetGameProgress(MISSED_GAME_ID);
    await getDb().setGameProgress(MISSED_GAME_ID, '__seeded', 'done');
  });

  it('4. the count updates when the screen gets focus again', async () => {
    const b = batch();
    await getDb().saveMistakeBatch(b.batchId, JSON.stringify(b), '2026-09-23T10:00:00.000Z');
    const { getByText } = render(<MistakesEntry colors={Colors.light} />);
    await flush();
    expect(getByText('📕 My mistakes (7)')).toBeTruthy();

    // an answer pushed one card to a later day: one card less is due
    const first = cardsForBatches([b])[0].cardId;
    await getDb().upsertMistakeCard({ ...sm2NewCard(first), state: 'review', interval: 5, due: '2999-01-01', introducedAt: '2026-09-23', lastReview: '2026-09-23' });
    await refocus();
    await waitFor(() => expect(getByText('📕 My mistakes (6)')).toBeTruthy());
  });

  it('4b. after the report was emptied the entry goes away on focus', async () => {
    const b = batch();
    await getDb().saveMistakeBatch(b.batchId, JSON.stringify(b), '2026-09-23T10:00:00.000Z');
    const { queryByText, toJSON } = render(<MistakesEntry colors={Colors.light} />);
    await flush();
    expect(queryByText('📕 My mistakes (7)')).toBeTruthy();
    await getDb().clearMistakes();
    await refocus();
    await waitFor(() => expect(toJSON()).toBeNull());
  });

  it('9. rendered when there is no batch but at least one live missed word; the count is due + live', async () => {
    await getDb().setGameProgress(MISSED_GAME_ID, word.id, 'active', { misses: MISTAKES_MIN_MISSES, streak: 0 });
    const { getByText } = render(<MistakesEntry colors={Colors.light} />);
    await flush();
    expect(getByText('📕 My mistakes (1)')).toBeTruthy();
  });

  it('9b. a batch and a live word: the number is the due cards plus the live words', async () => {
    const b = batch();
    await getDb().saveMistakeBatch(b.batchId, JSON.stringify(b), '2026-09-23T10:00:00.000Z');
    await getDb().setGameProgress(MISSED_GAME_ID, word.id, 'active', { misses: MISTAKES_MIN_MISSES, streak: 0 });
    const { getByText } = render(<MistakesEntry colors={Colors.light} />);
    await flush();
    expect(getByText('📕 My mistakes (8)')).toBeTruthy();
  });
});

describe('MistakesEntry load rules', () => {
  beforeEach(async () => {
    setPcicTarget('es');
    await getDb().setOnboarding('en', 'es');
    resetMissedSeedCache();
    await getDb().clearMistakes();
    await getDb().resetGameProgress(MISSED_GAME_ID);
  });
  afterEach(() => jest.restoreAllMocks());

  it('R1. a Learn focus on a never-seeded pair reads no card table and no answer log, and writes no row', async () => {
    const cards = jest.spyOn(getDb(), 'getPcicCards');
    const log = jest.spyOn(answerLog, 'recent');
    const { toJSON } = render(<MistakesEntry colors={Colors.light} />);
    await flush();
    await refocus();
    expect(cards).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
    expect(await getDb().getGameProgress(MISSED_GAME_ID)).toEqual([]);
    expect(toJSON()).toBeNull();
  });

  it('R1b. existing missed-word rows without the marker are counted', async () => {
    await getDb().setGameProgress(MISSED_GAME_ID, word.id, 'active', { misses: MISTAKES_MIN_MISSES, streak: 0 });
    const { getByText } = render(<MistakesEntry colors={Colors.light} />);
    await flush();
    expect(getByText('📕 My mistakes (1)')).toBeTruthy();
  });

  it('R2. a Learn focus does not read the direction row (no learner refresh through the entry)', async () => {
    await getDb().setGameProgress(MISSED_GAME_ID, '__seeded', 'done');
    await getDb().setGameProgress(MISSED_GAME_ID, word.id, 'active', { misses: MISTAKES_MIN_MISSES, streak: 0 });
    const onboarding = jest.spyOn(getDb(), 'getOnboarding');
    const { getByText } = render(<MistakesEntry colors={Colors.light} />);
    await flush();
    await refocus();
    expect(onboarding).not.toHaveBeenCalled();
    expect(getByText('📕 My mistakes (1)')).toBeTruthy();
  });

  it('R3. a failing load keeps the last label and leaves no unhandled rejection', async () => {
    const b = batch();
    await getDb().saveMistakeBatch(b.batchId, JSON.stringify(b), '2026-09-23T10:00:00.000Z');
    const unhandled = jest.fn();
    process.on('unhandledRejection', unhandled);
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { getByText } = render(<MistakesEntry colors={Colors.light} />);
    await flush();
    expect(getByText('📕 My mistakes (7)')).toBeTruthy();
    jest.spyOn(getDb(), 'getMistakeBatches').mockRejectedValueOnce(new Error('db down'));
    await refocus();
    await new Promise((r) => setTimeout(r, 20));
    process.off('unhandledRejection', unhandled);
    expect(unhandled).not.toHaveBeenCalled();
    expect(getByText('📕 My mistakes (7)')).toBeTruthy();
  });
});
