import { EASY_BEFORE_HARD, easyBeforeHard, spreadHard } from '@/lib/practice/difficulty';

const answers = (right: number, wrong: number): boolean[] => [...Array(right).fill(true), ...Array(wrong).fill(false)];

describe('easyBeforeHard', () => {
  it('starts with four easy ones, also with few answers', () => {
    expect(easyBeforeHard([])).toBe(EASY_BEFORE_HARD);
    expect(easyBeforeHard(answers(0, 9))).toBe(4);
  });
  it('follows the learner: about 80% right keeps four, more right answers need fewer, more mistakes need more', () => {
    expect(easyBeforeHard(answers(24, 6))).toBe(4);
    expect(easyBeforeHard(answers(30, 0))).toBe(2);
    expect(easyBeforeHard(answers(27, 3))).toBe(3);
    expect(easyBeforeHard(answers(20, 10))).toBe(5);
    expect(easyBeforeHard(answers(10, 20))).toBe(6);
  });
  it('looks at the last answers only', () => {
    expect(easyBeforeHard([...answers(0, 50), ...answers(30, 0)])).toBe(2);
  });
});

describe('spreadHard', () => {
  const spread = (list: string) => spreadHard([...list], (c) => c === 'H').join('');
  it('puts four easy ones before each hard one', () => {
    expect(spread('HHeeeeeeeeee')).toBe('eeeeHeeeeHee');
  });
  it('shares out the easy ones when there are too few of them', () => {
    expect(spread('HHHeeeeee')).toBe('eeHeeHeeH');
    expect(spread('HHHHee')).toBe('eHHeHH');
  });
  it('leaves a list of one kind alone', () => {
    expect(spread('eee')).toBe('eee');
    expect(spread('HH')).toBe('HH');
  });
});
