// The written-out subject as the learner plays it: "yo como" in the open cloze is right with the lesson's verb tables
// (the person comes from them), and stays wrong where the lesson hands over nothing or the gap has no room for a subject.

import { fireEvent, render, screen } from '@testing-library/react-native';

import { ClozeDrillItem } from '../grammar/TypedKinds';
import type { ClozeItem, LessonBlock } from '@/lib/grammar/lessonTypes';

jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('@/lib/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }));

const L = (en: string) => ({ en, es: en });
const BODY: LessonBlock[] = [
  {
    kind: 'table',
    id: 'presente-regular',
    title: L('Presente'),
    header: [L('Persona'), L('comer')],
    rows: [['yo', 'como'], ['tú', 'comes'], ['él/ella/usted', 'come'], ['nosotros', 'comemos'], ['vosotros', 'coméis'], ['ellos/ellas/ustedes', 'comen']],
  } as never,
];
const item = (text: string): ClozeItem => ({ kind: 'opencloze', id: 'c1', text, answers: ['como'], tr: L('x'), why: L('x') });
const onDone = jest.fn();

function play(text: string, typed: string, lessonBody?: LessonBlock[]) {
  render(<ClozeDrillItem item={item(text)} learnedLang="es" contentLang="en" strictAccents={false} lessonBody={lessonBody} onDone={onDone} />);
  fireEvent.changeText(screen.getByTestId('cloze-input-0'), typed);
  fireEvent.press(screen.getByTestId('cloze-check'));
}

describe('written-out subject in the open cloze', () => {
  beforeEach(() => onDone.mockClear());

  it('"yo como" is right with the lesson tables', () => {
    play('Hola. ___ pan.', 'yo como', BODY);
    expect(screen.queryByTestId('cloze-wrong')).toBeNull();
  });

  it('"tú como" is wrong for the yo form', () => {
    play('Hola. ___ pan.', 'tú como', BODY);
    expect(screen.getByTestId('cloze-wrong')).toBeTruthy();
  });

  it('without the lesson tables the pronoun answer stays wrong', () => {
    play('Hola. ___ pan.', 'yo como');
    expect(screen.getByTestId('cloze-wrong')).toBeTruthy();
  });

  it('no room for a subject: "No yo como" style stays wrong', () => {
    play('No ___ pan.', 'yo como', BODY);
    expect(screen.getByTestId('cloze-wrong')).toBeTruthy();
  });
});
