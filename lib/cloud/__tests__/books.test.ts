/**
 * @jest-environment node
 */
import { handleBooks } from '../../../cloud/books';

const get = jest.fn(async (key: string) => (key === 'mesek/001-01.mp3' || key === 'catalogue.json' ? { body: 'hang', size: 4, httpEtag: '"e"' } : null));
const env = { BOOKS: { get } } as unknown as Parameters<typeof handleBooks>[1];
const kept = new Map<string, Response>();
const cache = {
  match: async (req: Request) => kept.get(req.url)?.clone(),
  put: async (req: Request, res: Response) => void kept.set(req.url, res.clone()),
} as unknown as Parameters<typeof handleBooks>[2];
const ask = (path: string, init?: RequestInit) => handleBooks(new Request(`https://app.kimacha.com${path}`, init), env, cache);

beforeEach(() => {
  kept.clear();
  get.mockClear();
});

test('a part comes from the bucket once, then from the cache, whatever the query says', async () => {
  const first = await ask('/books/mesek/001-01.mp3');
  expect(first?.status).toBe(200);
  expect(first?.headers.get('Content-Type')).toBe('audio/mpeg');
  expect(await first?.text()).toBe('hang');
  await ask('/books/mesek/001-01.mp3?x=1');
  await ask('/books/mesek/001-01.mp3', { headers: { Range: 'bytes=0-1' } });
  expect(get).toHaveBeenCalledTimes(1);
});

test('the catalogue is asked for again after an hour', async () => {
  expect((await ask('/books/catalogue.json'))?.headers.get('Cache-Control')).toBe('public, max-age=3600');
});

test('nothing else in the bucket can be read, and nothing can be written', async () => {
  for (const path of ['/books/', '/books/.work/sent.json', '/books/mesek/x.txt', '/books/mesek/%2e%2e/001-01.mp3']) expect((await ask(path))?.status).toBe(404);
  expect(get).not.toHaveBeenCalled();
  expect((await ask('/books/mesek/009-01.mp3'))?.status).toBe(404);
  expect((await ask('/books/catalogue.json', { method: 'PUT' }))?.status).toBe(405);
  expect(await ask('/api/board')).toBeNull();
});
