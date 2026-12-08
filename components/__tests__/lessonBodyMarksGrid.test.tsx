// The highlighted letters stay inside their own form when the grid table is drawn swapped
// (rows become columns) and in the narrow stack layout. Screen width is forced through
// Dimensions.get, which useWindowDimensions reads.
import { Dimensions } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import LessonBody from '../grammar/LessonBody';
import lessonJson from '@/data/games/grammar/es/indefinido-cambios-raiz.json';
import { planGridTable } from '@/lib/grammar/tableShape';
import type { LessonBlock, LessonV2 } from '@/lib/grammar/lessonTypes';

jest.mock('@/lib/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light' }),
}));

type TableB = Extract<LessonBlock, { kind: 'table' }>;
const lesson = lessonJson as unknown as LessonV2;
const third = lesson.body.find((b) => b.kind === 'table' && b.id === 'ind-cr-i-y') as TableB;
const tr = { en: 'x', es: 'x', hu: 'x', de: 'x' };

// available width at which the plan gives each mode for a table
function widthFor(t: TableB, mode: 'direct' | 'swapped' | 'stack'): number {
  const h = t.header.map((c) => c.es);
  for (let w = 120; w < 1600; w += 4) {
    const p = planGridTable(h, t.rows, w - 32);
    const m = p.mode === 'stack' ? 'stack' : p.transposed ? 'swapped' : 'direct';
    if (m === mode) return w;
  }
  throw new Error('no width for ' + mode);
}

function renderAt(width: number, block: LessonBlock) {
  jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 900, scale: 1, fontScale: 1 });
  return render(<LessonBody blocks={[block]} contentLang="en" learnedLang="es" />);
}

afterEach(() => jest.restoreAllMocks());

// the Text host node whose full text is `form`, i.e. the whole cell
function cellNode(form: string) {
  const hits = screen.getAllByText(form);
  return hits[0];
}

function highlightedIn(form: string): string[] {
  const cell = cellNode(form);
  const kids = (cell.props.children ?? []) as { props?: { testID?: string; children?: string } }[];
  return (Array.isArray(kids) ? kids : [kids]).filter((k) => k?.props?.testID === 'mark-hl').map((k) => k.props!.children as string);
}

const CASES: [string, string][] = [
  ['leyó', 'y'],
  ['leíste', 'í'],
  ['oyeron', 'y'],
  ['caí', 'í'],
  ['creyó', 'y'],
];

describe('real lesson, third table: marks stay in their own cell', () => {
  // For this table the plan never swaps (5 columns, 6 rows: swapped would be wider), so the
  // layouts it really gets are the direct grid and the stack; the swapped mapping is covered
  // by the synthetic table below.

  it.each(['direct', 'stack'] as const)('%s layout: each form has exactly its own highlighted letter', (mode) => {
    renderAt(widthFor(third, mode), third);
    if (mode === 'stack') expect(screen.queryByTestId('grid-table-stack')).toBeTruthy();
    for (const [form, letter] of CASES) {
      expect(highlightedIn(form)).toEqual([letter]);
    }
  });

  it('the person labels are never highlighted', () => {
    renderAt(widthFor(third, 'direct'), third);
    expect(highlightedIn('yo')).toEqual([]);
  });
});

// 5 verbs x 2 persons (rows and columns differ in count; the plan swaps it on a mid-width
// screen), a mark on one cell only
const synth: TableB = {
  kind: 'table',
  id: 'synth',
  title: tr,
  header: [tr, ...['uno', 'dos', 'tres', 'cuatro', 'cinco'].map((n) => ({ ...tr, es: 'Verbo ' + n }))],
  rows: [
    ['yo', 'aaaaaaaaaa', 'bbbbbbbbbb', 'cccccccccc', 'dddddddddd', 'eeeeeeeeee'],
    ['tú', 'ffffffffff', 'gggggggggg', 'hhhhhhhhhh', 'iiiiiiiiii', 'jjjjjjjjjj'],
  ],
  marks: [
    ['', '', '', '', '', ''],
    ['', '', '', 'hh[h]hhhhhhh', '', ''],
  ],
} as TableB;

describe('synthetic table with different row and column counts', () => {
  it.each(['direct', 'swapped', 'stack'] as const)('%s: exactly the marked cell is highlighted', (mode) => {
    renderAt(widthFor(synth, mode), synth);
    expect(screen.getAllByTestId('mark-hl').map((n) => n.props.children)).toEqual(['h']);
    expect(highlightedIn('hhhhhhhhhh')).toEqual(['h']);
    expect(highlightedIn('gggggggggg')).toEqual([]);
    expect(highlightedIn('cccccccccc')).toEqual([]);
  });
});