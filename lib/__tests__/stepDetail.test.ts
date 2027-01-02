// What goes out about a wrong answer: an option of the task, or only the kind of the mistake.
import { noteTask, typedMistake } from '@/lib/stepDetail';
import { noteAnswer } from '@/lib/steps';

jest.mock('@/lib/steps', () => ({ noteAnswer: jest.fn() }));

it.each([
  ['', ['la casa'], '#empty'],
  ['esta', ['está'], '#accent'],
  ['peror', ['perro'], '#typo'],
  ['café quiero yo', ['yo quiero café'], '#order'],
  ['yo quiero', ['yo quiero café'], '#missing'],
  ['yo no quiero café', ['yo quiero café'], '#extra'],
  ['yo tengo café', ['yo quiero café'], '#word'],
  ['gato', ['la ventana'], '#other'],
  ['esta', ['otra cosa', 'está'], '#accent'],
])('%s for %p is %s', (given, right, kind) => {
  expect(typedMistake(given, right)).toBe(kind);
});

it('never passes on what was typed', () => {
  const wrongOf = (about: object) => {
    noteTask('ser-estar', 'q1', false, { lang: 'es', ...about });
    return jest.mocked(noteAnswer).mock.lastCall![3]!.wrong;
  };
  expect(wrongOf({ given: 'soy', options: ['soy', 'estoy'] })).toBe('soy');
  expect(wrongOf({ given: 'my address', options: ['soy', 'estoy'] })).toBeUndefined();
  expect(wrongOf({ given: 'my address', correct: 'estoy' })).toBe('#other');
  expect(wrongOf({})).toBeUndefined();
});
