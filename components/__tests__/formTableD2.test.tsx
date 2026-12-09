// The D2 look of a word-form table: no highlighter, the stem's own letters muted, changed letters and ending in
// the column colour, the word's meaning in the header, persons without a translation.
import { Children, type ReactElement } from 'react';
import { Dimensions, StyleSheet, type TextStyle } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import LessonBody from '../grammar/LessonBody';
import FormTable, { columnColor } from '../grammar/FormTable';
import lessonJson from '@/data/games/grammar/es/indefinido-irregular.json';
import perfectoJson from '@/data/games/grammar/es/perfecto.json';
import postpJson from '@/data/games/grammar/hu/nevutok.json';
import lakLekJson from '@/data/games/grammar/hu/lak-lek.json';
import basicVerbsJson from '@/data/games/grammar/en/basic-verbs.json';
import prefixJson from '@/data/games/grammar/hu/igekoto-elvalas.json';
import Colors from '@/constants/Colors';
import { MARK_BG } from '@/lib/grammarColors';
import { formDetail } from '@/lib/grammar/resultDetail';
import type { FormItem, LessonBlock, LessonV2 } from '@/lib/grammar/lessonTypes';

jest.mock('@/lib/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light' }),
}));

const lesson = lessonJson as unknown as LessonV2;
const strong = lesson.body.find((b) => b.kind === 'table' && b.id === 'indefinido-fuerte-1') as Extract<LessonBlock, { kind: 'table' }>;
const muted = Colors.light.tabIconDefault;
const colorOf = (column: number) => columnColor(column, false, Colors.light.card);

type Part = ReactElement<{ children: string; style: TextStyle }>;

/** The letters of a drawn form, each run with its colour and weight. */
function parts(form: string) {
  const node = screen.getByText(form);
  return Children.toArray(node.props.children as Part[]).map((child) => {
    const { children, style } = (child as Part).props;
    const flat = StyleSheet.flatten(style);
    return [children, flat.color, flat.fontWeight];
  });
}

const grey = (text: string) => [text, muted, '400'];
const colored = (text: string, column: number) => [text, colorOf(column), '700'];

describe('word-form table, D2 look', () => {
  it('mutes the letters of the stem and colours the changed letters and the ending', () => {
    render(<LessonBody blocks={[strong]} contentLang="en" learnedLang="es" />);
    expect(parts('tuve')).toEqual([grey('t'), colored('uve', 0)]);
    expect(parts('estuve')).toEqual([grey('est'), colored('uve', 1)]);
    expect(parts('hice')).toEqual([grey('h'), colored('i', 3), grey('c'), colored('e', 3)]);
    expect(new Set([0, 1, 2, 3].map(colorOf)).size).toBe(4);
  });

  it('has no highlighter background anywhere', () => {
    render(<LessonBody blocks={lesson.body} contentLang="en" learnedLang="es" />);
    const yellow = screen.UNSAFE_root.findAll((n) => StyleSheet.flatten(n.props?.style)?.backgroundColor === MARK_BG);
    expect(yellow).toHaveLength(0);
  });

  it.each([
    ['en', 'to have', 'to do, make'],
    ['hu', 'birtokolni (van neki)', 'csinálni'],
    ['de', 'haben', 'machen, tun'],
  ] as const)('shows the meaning under each verb (%s)', (contentLang, first, last) => {
    render(<LessonBody blocks={[strong]} contentLang={contentLang} learnedLang="es" />);
    expect(screen.getByText('tener')).toBeTruthy();
    expect(screen.getByText(first)).toBeTruthy();
    expect(screen.getByText(last)).toBeTruthy();
  });

  it('names the persons in the learned language only', () => {
    render(<LessonBody blocks={[strong]} contentLang="en" learnedLang="es" />);
    expect(screen.getByText('yo')).toBeTruthy();
    expect(screen.getByText('nosotros')).toBeTruthy();
    for (const gloss of ['I', 'you', 'he / she', 'we', 'they']) expect(screen.queryByText(gloss)).toBeNull();
  });

  it('draws the result card of a form item with the same table, the asked cell marked', () => {
    const item = { type: 'form', id: 'x', tableId: 'indefinido-fuerte-1', person: 'yo', verb: 'hacer' } as unknown as FormItem;
    const pick = (text: Record<string, string>) => text.en;
    const detail = formDetail(item, strong, lesson.body, pick, 'es', 'en');
    const cut = detail.table!.form!;
    expect(cut.model.columns.map((c) => [c.title, c.meaning])).toEqual([['hacer', 'to do, make']]);
    expect(cut.model.persons[cut.hl.row]).toBe('yo');
    expect(cut.model.persons).not.toContain('vosotros');
    render(<FormTable model={cut.model} learnedLang={cut.lang} highlight={{ ...cut.hl, testID: 'asked' }} />);
    expect(screen.getByTestId('asked')).toBeTruthy();
    expect(screen.getByText('to do, make')).toBeTruthy();
  });
});

const tableOf = (json: unknown, id: string) => (json as LessonV2).body.find((b) => b.kind === 'table' && b.id === id) as Extract<LessonBlock, { kind: 'table' }>;

describe('the one-line caption "each colour is one verb"', () => {
  const caption = /each colour is one verb/i;

  it('stays under a conjugation table of different verbs', () => {
    render(<LessonBody blocks={[strong]} contentLang="en" learnedLang="es" />);
    expect(screen.getByText(caption)).toBeTruthy();
  });

  it.each([
    ['postpositions', postpJson, 'postp-pron-a', 'hu'],
    ['English verbs', basicVerbsJson, 'bv-forms', 'en'],
  ])('is not shown under a table that is not a conjugation (%s)', (_name, json, id, learned) => {
    render(<LessonBody blocks={[tableOf(json, id)]} contentLang="en" learnedLang={learned} />);
    expect(screen.getByTestId('form-table')).toBeTruthy();
    expect(screen.queryByText(caption)).toBeNull();
  });
});

describe('the corner of the table', () => {
  it('shows a first header that says more than Person or Pronoun', () => {
    render(<LessonBody blocks={[tableOf(lakLekJson, 'lak-lek-overview')]} contentLang="en" learnedLang="hu" />);
    expect(screen.getByTestId('form-corner').props.children).toBe('Who → whom');
  });

  it('keeps the header of the imperative table with its legend', () => {
    render(<LessonBody blocks={[tableOf(prefixJson, 'prefix-imperative')]} contentLang="en" learnedLang="hu" />);
    expect(screen.getByTestId('form-corner').props.children).toBe('Form (! = imperative)');
  });

  it('leaves the corner empty on a person table', () => {
    render(<LessonBody blocks={[strong]} contentLang="en" learnedLang="es" />);
    expect(screen.queryByTestId('form-corner')).toBeNull();
  });
});

describe('forms of several words on a narrow phone', () => {
  afterEach(() => jest.restoreAllMocks());

  /** What the cell really draws, with its line break. */
  const drawn = (form: string) => (Children.toArray(screen.getByText(form).props.children as Part[]) as Part[]).map((c) => c.props.children).join('');
  const FORMS = ['he hablado', 'has hablado', 'ha hablado', 'hemos hablado', 'habéis hablado', 'han hablado', 'ha comido', 'ha vivido', 'ha hecho'];

  it('all break the same way when one of them would not fit its column', () => {
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 390, height: 844, scale: 1, fontScale: 1 });
    render(<LessonBody blocks={[tableOf(perfectoJson, 'perfecto')]} contentLang="en" learnedLang="es" />);
    for (const form of FORMS) expect(drawn(form)).toBe(form.replace(' ', '\n'));
  });

  it('stay on one line where there is room', () => {
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1200, height: 900, scale: 1, fontScale: 1 });
    render(<LessonBody blocks={[tableOf(perfectoJson, 'perfecto')]} contentLang="en" learnedLang="es" />);
    for (const form of FORMS) expect(drawn(form)).toBe(form);
  });
});