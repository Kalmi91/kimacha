// the Check/grade flow, preselected
// Knew it / Didn't know, "You said:" with the old wrong sentence, "All done for now"
// when the deck is empty. Mock pattern: pcicCardShell.test.tsx.

jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: mockPush }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));

import { fireEvent, render } from '@testing-library/react-native';
import { Animated, StyleSheet, TextInput } from 'react-native';

import { PALETTE_FILLS } from '@/constants/GrammarPalettes';
import { getDb } from '@/lib/database';
import { validateMistakesPayload } from '@/lib/mistakes/format';
import sample from '@/lib/mistakes/__fixtures__/sample.json';
import { sm2NewCard, sm2Review } from '@/lib/sm2';
import { ThemeProvider } from '@/lib/ThemeContext';
import { localDateString } from '@/lib/usageStats';
import MistakesDeckScreen from '../deck';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(4);

async function seedBatch() {
  const result = validateMistakesPayload(sample);
  if (!result.ok) throw new Error(result.error);
  await getDb().saveMistakeBatch(result.batch.batchId, JSON.stringify(result.batch), '2026-09-23T10:00:00.000Z');
}

describe('Deck (app/mistakes/deck.tsx)', () => {
  it('empty deck (no batch loaded) -> "All done for now"', async () => {
    const { getByText } = render(<MistakesDeckScreen />);
    await flush();
    expect(getByText('All done for now')).toBeTruthy();
  });

  it('the word card chip is "Word", after Check "Knew it" is preselected on an exact match', async () => {
    await seedBatch();
    const { getByText, UNSAFE_getByType } = render(<MistakesDeckScreen />);
    await flush();

    // The first card (file order: sentences, then words, then drills) is the s1 sentence.
    expect(getByText('Sentence')).toBeTruthy();
    fireEvent.changeText(UNSAFE_getByType(TextInput), 'No tengo tomate.');
    fireEvent.press(getByText('✓ Check'));
    await flush();

    expect(getByText('Next → Knew it')).toBeTruthy();
    expect(getByText('Knew it')).toBeTruthy();
    expect(getByText("Didn't know")).toBeTruthy();
    // "You said:" with the old wrong sentence.
    expect(getByText('You said:')).toBeTruthy();
    expect(getByText('Pero no tienes tomate.')).toBeTruthy();
  });

  it('wrong answer -> "Didn\'t know" preselected, tapping goes to the next card', async () => {
    await seedBatch();
    const { getByText, UNSAFE_getByType } = render(<MistakesDeckScreen />);
    await flush();

    fireEvent.changeText(UNSAFE_getByType(TextInput), 'algo mal');
    fireEvent.press(getByText('✓ Check'));
    await flush();

    expect(getByText("Next → Didn't know")).toBeTruthy();
    fireEvent.press(getByText("Didn't know"));
    await flush();

    // It goes back to the end of the queue (due === today), the next card comes: s2.
    expect(getByText('✓ Check')).toBeTruthy();
  });

  it('Knew it saves the card through the shared grading step (lib/mistakes/grade.ts, which the Sentences tab also uses)', async () => {
    await seedBatch();
    const id = `${sample.batchId}:s:s1`;
    await getDb().upsertMistakeCard(sm2NewCard(id)); // earlier tests of this file graded it
    const { getByText, UNSAFE_getByType } = render(<MistakesDeckScreen />);
    await flush();

    fireEvent.changeText(UNSAFE_getByType(TextInput), 'No tengo tomate.');
    fireEvent.press(getByText('✓ Check'));
    await flush();
    fireEvent.press(getByText('Knew it'));
    await flush();

    expect((await getDb().getMistakeCards()).find((c) => c.itemId === id)).toEqual(sm2Review(sm2NewCard(id), 'good', localDateString()));
  });

  it('FB656: the sound button next to the checked answer flashes when tapped', async () => {
    await seedBatch();
    const { getByText, getByTestId, UNSAFE_getByType } = render(<MistakesDeckScreen />);
    await flush();
    fireEvent.changeText(UNSAFE_getByType(TextInput), 'algo mal');
    fireEvent.press(getByText('✓ Check'));
    await flush();
    const timing = jest.spyOn(Animated, 'timing');
    expect(getByTestId('mistake-answer-speak-flash')).toBeTruthy();
    fireEvent.press(getByTestId('mistake-answer-speak'));
    expect(timing).toHaveBeenCalledTimes(1);
    timing.mockRestore();
  });

  it("brand palette: Knew it is filled with the b (blue) colour, Didn't know with the a (pink) one", async () => {
    await getDb().setGrammarPalette('brand');
    await seedBatch();
    const { getByText, getByTestId, UNSAFE_getByType } = render(<ThemeProvider><MistakesDeckScreen /></ThemeProvider>);
    await flush();
    fireEvent.changeText(UNSAFE_getByType(TextInput), 'No tengo tomate.');
    fireEvent.press(getByText('✓ Check'));
    await flush();
    const bg = (id: string) => StyleSheet.flatten(getByTestId(id).props.style).backgroundColor;
    expect(bg('mistakes-grade-good')).toBe(PALETTE_FILLS.brand.b);
    expect(bg('mistakes-grade-again')).toBe(PALETTE_FILLS.brand.a);
  });
});
