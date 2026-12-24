// The web form: no downloads, every part plays from its address.
jest.mock('../audiobookFiles', () => jest.requireActual('../audiobookFiles.web'));
jest.mock('../audiobookConfig', () => ({ AUDIOBOOK_CATALOGUE_URL: 'https://books.example.com/k/catalogue.json' }));
jest.mock('../player', () => ({ setBookQueues: jest.fn() }));

import * as web from '../audiobookFiles.web';
import { audiobookState, openAudiobooks, refreshCatalogue } from '../audiobooks';
import { setBookQueues } from '../player';

const kept = new Map<string, string>();
beforeAll(() => {
  Object.defineProperty(global, 'localStorage', { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) } });
  global.fetch = jest.fn(async () => ({
    ok: true,
    text: async () => JSON.stringify({ version: 1, books: [{ id: 'q', lang: 'es', level: 'C1', title: 'Q', parts: [{ id: '1', title: '1', file: 'q/1.mp3', bytes: 5, durationSec: 3 }] }] }),
  })) as never;
});

it('queues every part with its address and keeps the catalogue', async () => {
  await openAudiobooks();
  await refreshCatalogue();
  const queues = jest.mocked(setBookQueues).mock.calls.at(-1)![0];
  expect(queues.get('q')!.map((track) => track.source)).toEqual([{ kind: 'file', uri: 'https://books.example.com/k/q/1.mp3' }]);
  expect(audiobookState()).toMatchObject({ usedBytes: 0, offline: false });
  expect(await web.readCatalogue()).toContain('"id":"q"');
});

it('has no file layer', async () => {
  expect(web.canDownload).toBe(false);
  await expect(web.fetchPart('q/1', '', {} as never, () => {}).done).rejects.toBeInstanceOf(web.PartError);
  expect((await web.listParts()).size).toBe(0);
});
