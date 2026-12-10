// row 831 (owner's yes, D12 4a, 2026-12-09): in the preterite stem-change lesson a marked example's changed letter
// takes the table colour of its own verb, with no background, and the leer/creer/oír/caer table gets the same
// "each colour is one verb" caption as the other two.
import { StyleSheet } from 'react-native';
import { render, screen, within } from '@testing-library/react-native';

import LessonBody from '../grammar/LessonBody';
import lessonJson from '@/data/games/grammar/es/indefinido-cambios-raiz.json';
import type { LessonV2 } from '@/lib/grammar/lessonTypes';
import { columnColor } from '../grammar/FormTable';
import Colors from '@/constants/Colors';

jest.mock('@/lib/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light' }),
}));

const lesson = lessonJson as unknown as LessonV2;
const colourOf = (column: number) => columnColor(column, false, Colors.light.card);

describe('indefinido-cambios-raiz: marked examples in their verb colour', () => {
  it.each([
    ['Ella pidió la cuenta.', 0], // pedir, 1st column of the e→i, o→u table
    ['El niño durmió en el sofá.', 1], // dormir
    ['Siguió el camino.', 3], // seguir
    ['Ella leyó la carta.', 0], // leer, 1st column of the i→y table
    ['Ellos oyeron un ruido.', 2], // oír
    ['El vaso se cayó.', 3], // caer
    ['Leí tu mensaje.', 0], // leer
    ['¿Oíste la canción?', 2], // oír
    ['Creímos la historia.', 1], // creer
  ])('"%s" shows its changed letter in column %i\'s colour, no background', (sentence, column) => {
    render(<LessonBody blocks={lesson.body} contentLang="en" learnedLang="es" />);
    // a sentence may also stand unmarked elsewhere in the lesson; the marked one is the one with a mark node
    const marked = screen.getAllByText(sentence).filter((node) => within(node).queryAllByTestId('mark-hl').length > 0);
    expect(marked).toHaveLength(1);
    const hl = within(marked[0]).getAllByTestId('mark-hl');
    expect(hl).toHaveLength(1);
    const style = StyleSheet.flatten(hl[0].props.style);
    expect(style.color).toBe(colourOf(column));
    expect(style.backgroundColor).toBeUndefined();
    expect(style.fontWeight).toBe('700');
  });
});

describe('indefinido-cambios-raiz: the caption under every table', () => {
  it.each(['ind-cr-e-i', 'ind-cr-e-i-2','ind-cr-i-y'])('table %s has the "each colour is one verb" line', (id) => {
    render(<LessonBody blocks={lesson.body} contentLang="en" learnedLang="es" />);
    expect(within(screen.getByTestId(`table-${id}`)).getByText('Each row is one person; each colour is one verb.')).toBeTruthy();
  });
});
