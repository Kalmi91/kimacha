// The tap blocks of the conditional lesson: the first chip is shown, a tap changes the sentence, the contrast shows both forms.
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Text } from 'react-native';

import TapUsage from '../grammar/TapUsage';
import { lessonFor } from '@/lib/grammar/syllabus';
import type { ExamplePair, LessonBlock } from '@/lib/grammar/lessonTypes';

jest.mock('@/lib/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light' }),
}));

const body = lessonFor('es', 'condicional-simple')!.body;
const usage = body.find((b) => b.kind === 'usage') as Extract<LessonBlock, { kind: 'usage' }>;
const contrast = body.find((b) => b.kind === 'contrast') as Extract<LessonBlock, { kind: 'contrast' }>;
const renderExample = (ex: ExamplePair) => (
  <>
    <Text testID="ex-es">{ex.mark}</Text>
    <Text testID="ex-tr">{ex.tr.en}</Text>
  </>
);

describe('TapUsage, usage block', () => {
  it('shows the first point (sentence, translation, word = meaning) and the chips', () => {
    render(<TapUsage block={usage} contentLang="en" renderExample={renderExample} />);
    expect(screen.getAllByTestId(/^tap-chip-/)).toHaveLength(usage.points.length);
    expect(screen.getByTestId('tap-chip-0').props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId('ex-es').props.children).toBe('¿Me [podría] decir la hora?');
    expect(screen.getByTestId('ex-tr').props.children).toBe('Could you tell me the time?');
    expect(screen.getByText('¿me podría…? = could you…? (usted)')).toBeTruthy();
    expect(screen.getByText('Asking politely')).toBeTruthy();
  });

  it('a tap on another chip changes the sentence and the selection', () => {
    render(<TapUsage block={usage} contentLang="en" renderExample={renderExample} />);
    fireEvent.press(screen.getByTestId('tap-chip-2'));
    expect(screen.getByTestId('ex-es').props.children).toBe('Me [gustaría] un café, por favor.');
    expect(screen.getByText('me gustaría = I would like')).toBeTruthy();
    expect(screen.getByTestId('tap-chip-2').props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId('tap-chip-0').props.accessibilityState.selected).toBe(false);
  });
});

describe('TapUsage, contrast block', () => {
  it('shows imperfect and conditional side by side for the first pair, a tap switches the pair', () => {
    render(<TapUsage block={contrast} contentLang="en" renderExample={renderExample} />);
    expect(screen.getAllByTestId(/^tap-chip-/).map((c) => c.props.accessibilityLabel)).toEqual(['hacía / haría', 'podía / podría', 'debía / debería']);
    const a = within(screen.getByTestId('tap-contrast-a'));
    const b = within(screen.getByTestId('tap-contrast-b'));
    expect(a.getByText('Imperfect')).toBeTruthy();
    expect(a.getByText('hacía')).toBeTruthy();
    expect(a.getByText('I used to do')).toBeTruthy();
    expect(a.getByTestId('ex-es').props.children).toBe('Antes [hacía] ejercicio cada mañana.');
    expect(b.getByText('Conditional')).toBeTruthy();
    expect(b.getByText('haría')).toBeTruthy();
    expect(b.getByText('I would do')).toBeTruthy();
    expect(b.getByTestId('ex-tr').props.children).toBe('I would do the same.');
    fireEvent.press(screen.getByTestId('tap-chip-2'));
    expect(within(screen.getByTestId('tap-contrast-b')).getByText('debería')).toBeTruthy();
    expect(within(screen.getByTestId('tap-contrast-a')).getByText('I had to')).toBeTruthy();
  });

  it('labels the sides in Hungarian', () => {
    render(<TapUsage block={contrast} contentLang="hu" renderExample={renderExample} />);
    expect(screen.getByText('Feltételes mód')).toBeTruthy();
    expect(screen.getByText('Imperfektum')).toBeTruthy();
  });
});
