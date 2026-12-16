// The conditional lesson's chips card: first verb shown, one selection across both tables, the stem / ending colours from
// colorForm, the English column only for English readers, the card is built from consecutive `verbChips` tables only.
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';

import VerbChipsTable from '../grammar/VerbChipsTable';
import LessonBody from '../grammar/LessonBody';
import { columnColor } from '../grammar/FormTable';
import Colors from '@/constants/Colors';
import { lessonFor } from '@/lib/grammar/syllabus';
import { chipRunAt, isChipFollower } from '@/lib/grammar/chipGroups';
import { groupTableRuns } from '@/lib/grammar/tableGroups';
import type { LessonBlock } from '@/lib/grammar/lessonTypes';

let mockTheme = 'light';
jest.mock('@/lib/ThemeContext', () => ({
  useTheme: () => ({ theme: mockTheme }),
}));

type Table = Extract<LessonBlock, { kind: 'table' }>;
const body = lessonFor('es', 'condicional-simple')!.body;
const tables = body.filter((b): b is Table => b.kind === 'table');
const muted = Colors.light.tabIconDefault;
const stemColor = columnColor(3, false, Colors.light.card);
const endColor = columnColor(2, false, Colors.light.card);

const rowText = (ri: number) => within(screen.getByTestId(`verbchips-row-${ri}`));
const formOf = (ri: number) => {
  const parts = rowText(ri).queryAllByTestId(/^chip-form-/);
  return parts.map((p) => [p.props.children, p.props.testID, StyleSheet.flatten(p.props.style).color] as const);
};

describe('VerbChipsTable', () => {
  it('shows hablar first with all six persons, the forms and the English prompts', () => {
    render(<VerbChipsTable tables={tables} contentLang="en" learnedLang="es" />);
    expect(screen.getByTestId('verbchip-hablar').props.accessibilityState.selected).toBe(true);
    expect(screen.getAllByTestId(/^verbchip-/)).toHaveLength(15);
    for (let ri = 0; ri < 6; ri++) expect(screen.getByTestId(`verbchips-row-${ri}`)).toBeTruthy();
    expect(formOf(0).map((p) => p[0]).join('')).toBe('hablaría');
    expect(screen.getByTestId('verbchips-en-0').props.children).toBe('I would speak');
    expect(screen.getByText('Regular')).toBeTruthy();
    expect(screen.getByText('Stem changes')).toBeTruthy();
    expect(screen.getByText('Orange')).toBeTruthy();
    expect(screen.getByText('purple')).toBeTruthy();
  });

  it('tapping haber shows habría, and only one chip is selected across both groups', () => {
    render(<VerbChipsTable tables={tables} contentLang="en" learnedLang="es" />);
    fireEvent.press(screen.getByTestId('verbchip-haber'));
    expect(formOf(0).map((p) => p[0]).join('')).toBe('habría');
    expect(formOf(3).map((p) => p[0]).join('')).toBe('habríamos');
    expect(screen.getByTestId('verbchips-en-0').props.children).toBe('I would have (done)');
    const selected = screen.getAllByTestId(/^verbchip-/).filter((c) => c.props.accessibilityState.selected);
    expect(selected.map((c) => c.props.testID)).toEqual(['verbchip-haber']);
    fireEvent.press(screen.getByTestId('verbchip-ir'));
    expect(screen.getAllByTestId(/^verbchip-/).filter((c) => c.props.accessibilityState.selected).map((c) => c.props.testID)).toEqual(['verbchip-ir']);
    expect(formOf(0).map((p) => p[0]).join('')).toBe('iría');
  });

  it('splits tendría into ten | dr | ía with the stem muted, dr in the stem colour, ía in the ending colour', () => {
    render(<VerbChipsTable tables={tables} contentLang="en" learnedLang="es" />);
    fireEvent.press(screen.getByTestId('verbchip-tener'));
    expect(formOf(0)).toEqual([
      ['ten', 'chip-form-stem', muted],
      ['dr', 'chip-form-marked', stemColor],
      ['ía', 'chip-form-ending', endColor],
    ]);
  });

  it('a regular form is the whole infinitive (muted) + the ending', () => {
    render(<VerbChipsTable tables={tables} contentLang="en" learnedLang="es" />);
    expect(formOf(0)).toEqual([
      ['hablar', 'chip-form-stem', muted],
      ['ía', 'chip-form-ending', endColor],
    ]);
  });

  it('has no English column for a Hungarian reader and keeps the persons and forms', () => {
    render(<VerbChipsTable tables={tables} contentLang="hu" learnedLang="es" />);
    expect(screen.queryByTestId('verbchips-en-0')).toBeNull();
    expect(screen.getByText('Koppints egy igére. ', { exact: false })).toBeTruthy();
    expect(formOf(1).map((p) => p[0]).join('')).toBe('hablarías');
  });

  it('renders the footer directly under the card', () => {
    const { Text } = require('react-native');
    render(<VerbChipsTable tables={tables} contentLang="en" learnedLang="es" footer={<Text testID="chips-footer">x</Text>} />);
    expect(screen.getByTestId('chips-footer')).toBeTruthy();
  });
});

describe('VerbChipsTable colours on Night', () => {
  afterEach(() => { mockTheme = 'light'; });
  it('uses the Night stem and ending colours', () => {
    mockTheme = 'night-dark';
    render(<VerbChipsTable tables={tables} contentLang="en" learnedLang="es" />);
    fireEvent.press(screen.getByTestId('verbchip-tener'));
    expect(formOf(0).map((p) => p[2]).slice(1)).toEqual(['#F2C99A', '#C4B5F4']);
  });
});

describe('legend colours', () => {
  afterEach(() => { mockTheme = 'light'; });
  const legendColors = () => [
    StyleSheet.flatten(screen.getByText('Orange').props.style).color,
    StyleSheet.flatten(screen.getByText('purple').props.style).color,
  ];
  it.each([
    ['classic', 'light', false],
    ['classic dark', 'dark', true],
    ['brutal', 'brand-light', false],
  ])('%s: the two words use the verb palette (amber and purple), the same as the form letters', (_n, theme, dark) => {
    mockTheme = theme;
    render(<VerbChipsTable tables={tables} contentLang="en" learnedLang="es" />);
    const card = Colors[dark ? 'dark' : 'light'].card;
    const [stem, ending] = legendColors();
    expect(stem).toBe(columnColor(3, dark, card));
    expect(ending).toBe(columnColor(2, dark, card));
    expect(stem).not.toBe(ending);
    fireEvent.press(screen.getByTestId('verbchip-tener'));
    expect(formOf(0).map((p) => p[2]).slice(1)).toEqual([stem, ending]);
  });
  it('night: the calm Night colours', () => {
    mockTheme = 'night-dark';
    render(<VerbChipsTable tables={tables} contentLang="en" learnedLang="es" />);
    expect(legendColors()).toEqual(['#F2C99A', '#C4B5F4']);
  });
});

describe('LessonBody with verbChips tables', () => {
  it('draws ONE card for the two tables, then the tap blocks, the footer once', () => {
    const { Text } = require('react-native');
    render(<LessonBody blocks={body} contentLang="en" learnedLang="es" afterChips={<Text testID="chips-footer">x</Text>} />);
    expect(screen.getAllByTestId(/^verbchips-condicional/)).toHaveLength(1);
    expect(screen.queryByTestId('table-condicional-regular')).toBeNull();
    expect(screen.getAllByTestId('chips-footer')).toHaveLength(1);
    expect(screen.getAllByTestId('tap-usage-view')).toHaveLength(4);
    expect(screen.getAllByTestId('tap-contrast-view')).toHaveLength(1);
  });

  it('chipRunAt gives the run once, at its first table', () => {
    const entries = groupTableRuns(body);
    const at = entries.map((_, k) => chipRunAt(entries, k).length);
    expect(at.filter((n) => n > 0)).toEqual([2]);
    expect(entries.filter((_, k) => isChipFollower(entries, k))).toHaveLength(1);
    const plain = groupTableRuns([{ ...tables[0], verbChips: undefined }]);
    expect(chipRunAt(plain, 0)).toEqual([]);
  });
});
