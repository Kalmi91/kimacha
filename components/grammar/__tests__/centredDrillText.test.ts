import { StyleSheet } from 'react-native';

import { styles as drill } from '@/components/grammar/GrammarDrill.styles';
import { styles as practice } from '@/components/grammar/practice/viewKit';

// Row 922 of the feedback: the translation in a lesson exercise stood on the left under a centred sentence.
describe('the texts of a lesson exercise stand in the middle', () => {
  it.each(['sentence', 'trText', 'line', 'ask', 'acc'] as const)('practice %s', (key) => {
    expect(StyleSheet.flatten(practice[key])).toMatchObject({ textAlign: 'center' });
  });

  it.each(['explainText', 'example', 'transformSentence', 'transformTranslation', 'transformLabel'] as const)('drill %s', (key) => {
    expect(StyleSheet.flatten(drill[key])).toMatchObject({ textAlign: 'center' });
  });

  it('keeps as much room on the left as the F button takes on the right', () => {
    for (const row of [practice.trRow, drill.choiceTrRow, drill.transformCardRow]) {
      const { gap, paddingLeft } = StyleSheet.flatten(row) as { gap: number; paddingLeft: number };
      expect(paddingLeft).toBe(44 + gap);
    }
  });
});
