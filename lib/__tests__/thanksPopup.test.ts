import { markThanksSeen, thanksDue, thanksFor } from '../thanksPopup';

const mockFlags = new Set<string>();
jest.mock('@/lib/onceFlag', () => ({
  isFlagSet: (key: string) => mockFlags.has(key),
  setFlag: (key: string) => void mockFlags.add(key),
}));
jest.mock('@/data/thanks.json', () => ({
  __esModule: true,
  default: {
    '4.2.34': { update: ['old'], earlier: [] },
    '4.2.36': { update: ['Zsike'], earlier: ['old'] },
    '4.2.40': { update: ['Pablo'], earlier: ['Zsike', 'old'] },
  },
}));

describe('thanksPopup: an entry stays in the later versions until it is closed', () => {
  beforeEach(() => mockFlags.clear());

  it('shows the 4.2.36 names in a later version that has no entry', () => {
    expect(thanksFor('4.2.37')?.update).toEqual(['Zsike']);
    expect(thanksDue('4.2.37')).toBe(true);
  });

  it('closed in 4.2.36: not due in 4.2.37', () => {
    markThanksSeen('4.2.36');
    expect(thanksDue('4.2.36')).toBe(false);
    expect(thanksDue('4.2.37')).toBe(false);
  });

  it('closed in 4.2.37: not due in 4.2.38, and due again with the next entry', () => {
    markThanksSeen('4.2.37');
    expect(thanksDue('4.2.38')).toBe(false);
    expect(thanksDue('4.2.40')).toBe(true);
  });

  it('a newer entry takes the place of the older one, and versions compare by number', () => {
    expect(thanksFor('4.2.41')?.update).toEqual(['Pablo']);
    expect(thanksFor('4.2.100')?.update).toEqual(['Pablo']);
    expect(thanksFor('4.10.0')?.update).toEqual(['Pablo']);
  });

  it('an entry before 4.2.36 belongs to its own version only', () => {
    expect(thanksFor('4.2.34')?.update).toEqual(['old']);
    expect(thanksFor('4.2.35')).toBeNull();
    expect(thanksDue('4.2.35')).toBe(false);
  });

  it('never shows an entry of a version that is not out yet', () => {
    expect(thanksFor('4.2.33')).toBeNull();
    expect(thanksFor('4.2.39')?.update).toEqual(['Zsike']);
  });
});
