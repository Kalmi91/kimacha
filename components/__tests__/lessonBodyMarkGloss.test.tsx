// Marked text (example `mark`, table `marks`) keeps the changed-letter styling AND stays tap-to-translate.
import { fireEvent, render, screen } from '@testing-library/react-native';

import LessonBody from '../grammar/LessonBody';
import { LessonGlossProvider } from '../grammar/LessonGloss';
import type { LessonBlock } from '@/lib/grammar/lessonTypes';
import { makeFlush } from '@/test-utils/flush';

jest.mock('@/lib/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

const flush = makeFlush(6);
const tr = { en: 'x', es: 'x', hu: 'x', de: 'x' };
const HEADER = [
  { en: 'Person', es: 'Persona', hu: 'Személy', de: 'Person' },
  { en: 'v', es: 'v', hu: 'v', de: 'v' },
];

const listBlock = (): LessonBlock =>
  ({ kind: 'list', items: [{ text: tr, examples: [{ es: 'Mi cuarto está en el segundo piso.', mark: 'Mi cuarto está en el s[e]gundo piso.', tr }] }] }) as LessonBlock;
const gridBlock = (): LessonBlock =>
  ({ kind: 'table', id: 'tt', title: tr, header: HEADER, rows: [['yo', 'vecino']], marks: [['', 'v[e]cino']] }) as LessonBlock;

const show = (block: LessonBlock) =>
  render(
    <LessonGlossProvider lesson={{ level: 'A2' }} learnedLang="es" contentLang="en">
      <LessonBody blocks={[block]} contentLang="en" learnedLang="es" />
    </LessonGlossProvider>,
  );

describe('marked text is tappable', () => {
  it('a marked example: the A2 word is tappable, keeps its marked letter, the bubble shows the meaning', async () => {
    show(listBlock());
    expect(screen.getAllByTestId('gloss-word').map((n) => n.props.children.map((c: { props: { children: string } }) => c.props.children).join(''))).toEqual(
      expect.arrayContaining(['segundo', 'cuarto', 'piso.']),
    );
    expect(screen.getAllByTestId('mark-hl').map((n) => n.props.children)).toEqual(['e']);
    fireEvent.press(screen.getAllByTestId('gloss-word').find((n) => n.props.children.some((c: { props: { children: string } }) => c.props.children === 's')) as never);
    await flush();
    expect(screen.getByText('second (in order)')).toBeTruthy();
  });

  it('a marked grid cell is tappable too', async () => {
    show(gridBlock());
    const hl = screen.getAllByTestId('mark-hl');
    expect(hl.map((n) => n.props.children)).toEqual(['e']);
    const word = screen.getAllByTestId('gloss-word')[0];
    fireEvent.press(word);
    await flush();
    expect(screen.getByText('neighbor')).toBeTruthy();
  });

  it('outside a lesson provider a marked text is unchanged (no tap target)', () => {
    render(<LessonBody blocks={[listBlock()]} contentLang="en" learnedLang="es" />);
    expect(screen.queryAllByTestId('gloss-word')).toEqual([]);
    expect(screen.getAllByTestId('mark-hl').map((n) => n.props.children)).toEqual(['e']);
  });
});
