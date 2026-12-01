// The "Didn't know" / "Knew it" override row on the sentence cards: with the brand palette "Knew it" is
// the b (blue) fill and "Didn't know" the a (pink) fill.
import { StyleSheet } from 'react-native';
import { render } from '@testing-library/react-native';

import SentenceGradeRow from '../SentenceGradeRow';
import Colors from '@/constants/Colors';
import { PALETTE_FILLS } from '@/constants/GrammarPalettes';
import { getDb } from '@/lib/database';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);

describe('SentenceGradeRow', () => {
  it('brand palette: "Knew it" is filled with the b colour, "Didn\'t know" with the a colour', async () => {
    await getDb().setGrammarPalette('brand');
    const view = render(
      <ThemeProvider>
        <SentenceGradeRow colors={Colors.light} result="correct" onOverride={() => {}} />
      </ThemeProvider>,
    );
    await makeFlush(6)();
    const bg = (id: string) => StyleSheet.flatten(view.getByTestId(id).props.style).backgroundColor;
    expect(bg('sentence-grade-good')).toBe(PALETTE_FILLS.brand.b);
    expect(bg('sentence-grade-again')).toBe(PALETTE_FILLS.brand.a);
    view.unmount();
  });
});
