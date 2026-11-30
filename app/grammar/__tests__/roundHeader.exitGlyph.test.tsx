// The Mistakes deck and the form check exit with a ✕ (not ←) in the brutal and the classic skin (the owner's Q8).
// Mock pattern: formCheck.play.test.tsx and app/mistakes/__tests__/deck.test.tsx.

jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({ topic: 'indefinido-irregular' }),
  useFocusEffect: (callback: () => void) => {
    const React = require('react');
    React.useEffect(callback, [callback]);
  },
}));

import { render, screen, within } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import { validateMistakesPayload } from '@/lib/mistakes/format';
import sample from '@/lib/mistakes/__fixtures__/sample.json';
import { ThemeProvider } from '@/lib/ThemeContext';
import MistakesDeckScreen from '../../mistakes/deck';
import FormCheckScreen from '../form-check/[topic]';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(5);

describe.each(['brand', 'classic'] as const)('exit glyph (%s palette)', (palette) => {
  beforeEach(async () => {
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
    await db.setGrammarPalette(palette);
  });

  it('mistakes deck: the exit shows ✕', async () => {
    const result = validateMistakesPayload(sample);
    if (!result.ok) throw new Error(result.error);
    await getDb().saveMistakeBatch(result.batch.batchId, JSON.stringify(result.batch), '2026-09-23T10:00:00.000Z');
    const view = render(
      <ThemeProvider>
        <MistakesDeckScreen />
      </ThemeProvider>
    );
    await flush();
    expect(within(screen.getByTestId('mistakes-deck-back')).getByText('✕')).toBeTruthy();
    expect(screen.queryByText('←')).toBeNull();
    view.unmount();
  });

  it('form check: the exit shows ✕', async () => {
    const view = render(
      <ThemeProvider>
        <FormCheckScreen />
      </ThemeProvider>
    );
    await flush();
    expect(within(screen.getByTestId('formcheck-back')).getByText('✕')).toBeTruthy();
    expect(screen.queryByText('←')).toBeNull();
    view.unmount();
  });
});
