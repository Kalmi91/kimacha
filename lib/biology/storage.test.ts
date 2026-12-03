import { getDb } from '@/lib/database';
import { sm2NewCard, sm2Review } from '@/lib/sm2';
import { applyBiologyEffect, getBiologyEnabled, loadBiologyProgress, setBiologyEnabled } from './storage';

describe('Biología storage ignores the learning pair', () => {
  it('switch and progress saved under en-es are still there under de-hu', async () => {
    await getDb().setOnboarding('en', 'es');
    expect(await getBiologyEnabled()).toBe(false);
    await setBiologyEnabled(true);
    const progress = await loadBiologyProgress();
    await applyBiologyEffect({ kind: 'advance', id: 'bio-x', step: 2 }, progress, '2026-12-10');
    await applyBiologyEffect({ kind: 'graduate', id: 'bio-y' }, progress, '2026-12-10');
    const expected = sm2Review(sm2NewCard('bio-y'), 'good', '2026-12-10', '2026-12-10');

    await getDb().setOnboarding('de', 'hu');
    expect(await getBiologyEnabled()).toBe(true);
    const again = await loadBiologyProgress();
    expect(again.get('bio-x')).toEqual({ id: 'bio-x', step: 2, card: undefined });
    expect(again.get('bio-y')?.card?.due).toBe(expected.due);
    expect(again.get('bio-y')?.step).toBe(3);
    // nothing leaked into the active pair's own game_progress
    expect(await getDb().getGameProgress('biologia')).toEqual([]);
  });
});
