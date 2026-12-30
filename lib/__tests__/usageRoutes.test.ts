import { touchCountsAsLearning } from '../usageRoutes';

describe('touchCountsAsLearning', () => {
  it('is false on the Progress and Settings tabs, true on every learning screen', () => {
    expect(touchCountsAsLearning(['(tabs)', 'stats'])).toBe(false);
    expect(touchCountsAsLearning(['(tabs)', 'settings'])).toBe(false);
    for (const segs of [['(tabs)'], ['(tabs)', 'course'], ['(tabs)', 'sentences'], ['(tabs)', 'practice'], ['(tabs)', 'listening'], ['grammar', 'level-test'], ['exam'], []]) {
      expect(touchCountsAsLearning(segs)).toBe(true);
    }
  });
});
