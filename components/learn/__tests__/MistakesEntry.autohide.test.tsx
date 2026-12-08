// fb829: the "My mistakes" entry shows for 3 seconds only, then disappears (until the next screen focus).

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

// The change signal is module-private: capture the subscriber to fire it by hand.
const mockListeners: Array<() => void> = [];
jest.mock('@/lib/missedWords', () => ({
  ...jest.requireActual('@/lib/missedWords'),
  subscribeMissedChange: (fn: () => void) => { mockListeners.push(fn); return () => {}; },
}));

import { act, render } from '@testing-library/react-native';
import Colors from '@/constants/Colors';
import { getDb } from '@/lib/database';
import { validateMistakesPayload } from '@/lib/mistakes/format';
import sample from '@/lib/mistakes/__fixtures__/sample.json';
import MistakesEntry from '../MistakesEntry';

async function settle() {
  for (let i = 0; i < 20; i++) await act(async () => { await Promise.resolve(); });
}

describe('MistakesEntry auto-hide', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('is visible for 3 s, then gone, and a later missed-change does not bring it back', async () => {
    const result = validateMistakesPayload(sample);
    if (!result.ok) throw new Error(result.error);
    await getDb().saveMistakeBatch(result.batch.batchId, JSON.stringify(result.batch), '2026-09-23T10:00:00.000Z');

    const { queryByText, toJSON } = render(<MistakesEntry colors={Colors.light} />);
    await settle();
    expect(queryByText('📕 My mistakes (7)')).toBeTruthy();

    await act(async () => { jest.advanceTimersByTime(2900); });
    expect(queryByText('📕 My mistakes (7)')).toBeTruthy();

    await act(async () => { jest.advanceTimersByTime(100); });
    expect(toJSON()).toBeNull();

    await act(async () => { mockListeners.forEach((fn) => fn()); });
    await settle();
    expect(toJSON()).toBeNull();
  });
});
