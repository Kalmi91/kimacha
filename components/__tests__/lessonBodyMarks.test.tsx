// Changed letters of a verb form are highlighted (BRIEF-valtozo-resz): tables with `marks`
// and list examples with `mark`; everything without them renders as before.
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import LessonBody from '../grammar/LessonBody';
import lessonJson from '@/data/games/grammar/es/indefinido-cambios-raiz.json';
import type { LessonBlock, LessonV2 } from '@/lib/grammar/lessonTypes';
import { columnColor } from '../grammar/FormTable';
import Colors from '@/constants/Colors';

jest.mock('@/lib/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light' }),
}));

const HEADER = [
  { en: 'Person', es: 'Persona', hu: 'Személy', de: 'Person' },
  { en: 'seguir', es: 'seguir', hu: 'seguir', de: 'seguir' },
  { en: 'pedir', es: 'pedir', hu: 'pedir', de: 'pedir' },
];
const ROWS = [
  ['yo', 'seguí', 'pedí'],
  ['él/ella/usted', 'siguió', 'pidió'],
];
const tr = { en: 'x', es: 'x', hu: 'x', de: 'x' };
const title = { en: 'T', es: 'T', hu: 'T', de: 'T' };

function tableBlock(marks?: string[][]): LessonBlock {
  return { kind: 'table', id: 'tt', title, header: HEADER, rows: ROWS, ...(marks ? { marks } : {}) } as LessonBlock;
}

function listBlock(mark?: string): LessonBlock {
  return {
    kind: 'list',
    items: [{ text: tr, examples: [{ es: 'Siguió el camino.', tr, ...(mark ? { mark } : {}) }, { es: 'Otro.', tr }] }],
  } as LessonBlock;
}

describe('LessonBody changed-letter marks', () => {
  it('table with marks: the changed letter is its own highlighted node, the rest is grey', () => {
    const marks = [
      ['', '', ''],
      ['', 's[i]guió', 'p[i]dió'],
    ];
    render(<LessonBody blocks={[tableBlock(marks)]} contentLang="en" learnedLang="es" />);
    const hl = screen.getAllByTestId('mark-hl');
    expect(hl.map((n) => n.props.children)).toEqual(['i', 'i']);
    const style = StyleSheet.flatten(hl[0].props.style);
    // D2 look (owner's yes, 2026-12-08): no highlighter background, the changed letter and the
    // ending take the column colour in bold
    expect(style.backgroundColor).toBeUndefined();
    expect(style.color).toBe(columnColor(0, false, Colors.light.card));
    expect(style.fontWeight).toBe('700');
    expect(screen.getAllByTestId('form-new').map((n) => n.props.children)).toEqual(['í', 'í', 'ió', 'ió']);
    // the unchanged letters are separate grey nodes; the ending is no longer grey
    const plain = screen.getAllByTestId('mark-plain').map((n) => n.props.children);
    expect(plain).toEqual(expect.arrayContaining(['segu', 'ped', 's', 'gu', 'p', 'd']));
    expect(StyleSheet.flatten(screen.getAllByTestId('mark-plain')[0].props.style).backgroundColor).toBeUndefined();
  });

  it('table without marks renders as before (no mark nodes, whole form in one node)', () => {
    render(<LessonBody blocks={[tableBlock()]} contentLang="en" learnedLang="es" />);
    expect(screen.queryAllByTestId('mark-hl')).toHaveLength(0);
    expect(screen.queryAllByTestId('mark-plain')).toHaveLength(0);
    expect(screen.queryByText('siguió')).toBeTruthy();
  });

  it('example with mark highlights the marked letters; without mark it is the plain sentence', () => {
    render(<LessonBody blocks={[listBlock('S[i]guió el camino.')]} contentLang="en" learnedLang="es" />);
    expect(screen.getAllByTestId('mark-hl').map((n) => n.props.children)).toEqual(['i']);
    expect(screen.queryByText('Otro.')).toBeTruthy();
  });

  it('example without mark renders as before', () => {
    render(<LessonBody blocks={[listBlock()]} contentLang="en" learnedLang="es" />);
    expect(screen.queryAllByTestId('mark-hl')).toHaveLength(0);
    expect(screen.queryByText('Siguió el camino.')).toBeTruthy();
  });

  it('the real lesson shows highlighted letters in its tables and examples', () => {
    const lesson = lessonJson as unknown as LessonV2;
    render(<LessonBody blocks={lesson.body} contentLang="en" learnedLang="es" />);
    expect(screen.getAllByTestId('mark-hl').length).toBeGreaterThan(30);
  });
});
