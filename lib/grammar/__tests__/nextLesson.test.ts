import { nextLesson } from '../nextLesson';

const L = (id: string, done = false, started = false) => ({ id, done, started });

it('a started lesson comes before an earlier untouched one', () => {
  expect(nextLesson([L('a', true, true), L('b'), L('c', false, true)])).toEqual({ id: 'c', resume: true });
});

it('with nothing started it is the first lesson that is not done', () => {
  expect(nextLesson([L('a', true), L('b'), L('c')])).toEqual({ id: 'b', resume: false });
});

it('a finished or empty level has no next lesson', () => {
  expect(nextLesson([L('a', true, true)])).toBeNull();
  expect(nextLesson([])).toBeNull();
});
