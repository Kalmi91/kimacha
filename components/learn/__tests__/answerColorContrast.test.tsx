// The right answer in the result box is written in the accent colour on the box's tinted fill. It was checked against the plain
// card, so on several themes it fell under WCAG AA (UI overlap check, 2026-12-24).
import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { feedbackTint } from '@/components/grammar/AnswerFeedbackBox';
import RevealedAnswerBody from '@/components/learn/RevealedAnswerBody';
import Colors from '@/constants/Colors';
import { SKIN_IDS, SKINS, textContrastMin, type SkinId } from '@/constants/Skins';
import { pcicItemsForLevel } from '@/data/pcic';
import { contrastRatio } from '@/lib/contrast';
import { t } from '@/lib/i18n';

const mockLook: { skin: any; g: any } = { skin: null, g: null };
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/lib/useSkin', () => ({ ...jest.requireActual('@/lib/useSkin'), useSkin: () => ({ skin: mockLook.skin, id: mockLook.skin.id }) }));
jest.mock('@/lib/grammarColors', () => ({ ...jest.requireActual('@/lib/grammarColors'), useGrammarColors: () => mockLook.g }));

const looks = SKIN_IDS.flatMap((id: SkinId) => SKINS[id].modes.map((mode) => ({ id, mode })))
  .filter(({ id, mode }) => !SKINS[id].look && (Colors as any)[`${id}-${mode}`]);

it.each(looks)('$id $mode: the answer reads on the box in both results', ({ id, mode }) => {
  const colors = (Colors as any)[`${id}-${mode}`];
  const c = (SKINS[id].colors as any)[mode];
  mockLook.skin = SKINS[id];
  mockLook.g = { brutal: true, paper: colors.card, ink: colors.text, a: colors.tint, extra: c.extra ?? {} };
  const item = pcicItemsForLevel('A1')[0];
  for (const good of [true, false]) {
    const view = render(
      <RevealedAnswerBody colors={colors} s={t()} typedAnswer="xyz" grade={{ best: 'yo' } as never} nextGrade={good ? 'good' : 'again'} currentItem={item} target="es" noArt />,
    );
    const color = StyleSheet.flatten(view.getByTestId('pcic-correct-answer').props.style).color as string;
    const tone = good ? c.extra?.success ?? colors.success : c.extra?.danger ?? colors.danger;
    expect(contrastRatio(color, feedbackTint(tone, colors.card))).toBeGreaterThanOrEqual(textContrastMin(SKINS[id], 'word', 22, true));
    view.unmount();
  }
});

it('covers the themes', () => expect(looks.length).toBeGreaterThan(20));
