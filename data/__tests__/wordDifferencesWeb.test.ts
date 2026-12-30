// On the web the texts are fetched (data/wordDifferences/index.web.ts).
type Web = typeof import('../wordDifferences/index.web');
const fresh = (): Web => {
  let mod!: Web;
  jest.isolateModules(() => { mod = require('../wordDifferences/index.web'); });
  return mod;
};
const mockFetch = jest.fn();
const realFetch = globalThis.fetch;
beforeEach(() => { mockFetch.mockReset(); (globalThis as { fetch?: unknown }).fetch = mockFetch; });
afterAll(() => { globalThis.fetch = realFetch; });

it('fetches a direction once and then gives its texts', async () => {
  mockFetch.mockResolvedValue({ ok: true, json: async () => ({ o1: ['a', { x: 'b' }] }) });
  const { wordDifferences, loadWordDifferences } = fresh();
  expect(wordDifferences('es-en')).toBeNull();
  await Promise.all([loadWordDifferences('es-en'), loadWordDifferences('es-en')]);
  expect(mockFetch.mock.calls.map((c) => c[0])).toEqual(['/content/word-diff-es-en.json']);
  expect(wordDifferences('es-en')).toEqual({ o1: ['a', { x: 'b' }] });
});

it('stays without texts offline, tries again later, and asks for no direction that has none', async () => {
  const { wordDifferences, loadWordDifferences } = fresh();
  mockFetch.mockRejectedValueOnce(new Error('offline'));
  await loadWordDifferences('es-en');
  expect(wordDifferences('es-en')).toBeNull();
  mockFetch.mockResolvedValue({ ok: true, json: async () => ({}) });
  await loadWordDifferences('es-en');
  expect(wordDifferences('es-en')).toEqual({});
  await loadWordDifferences('xx-yy');
  expect(mockFetch).toHaveBeenCalledTimes(2);
});
