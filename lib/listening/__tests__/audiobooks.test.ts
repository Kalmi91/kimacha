// The downloads (audiobooks.ts on the real audiobookFiles.ts and the real player) with an in-memory phone: a scripted downloader, a
// disk, and a hand-driven expo-audio player.
const mockDisk = new Map<string, number>();
const mockText = new Map<string, string>();
const mockEvents: string[] = [];
let mockFree = 1e12;
let mockFailUnlink = false;
interface MockTransfer { url: string; file: string; finish: (bytes?: number, status?: number) => void; fail: () => void; progress: (bytes: number) => void }
let mockTransfers: MockTransfer[] = [];
const ROOT = '/data/user/0/app/no_backup/audiobooks';
const mockUnder = (path: string) => [...mockDisk.keys(), ...mockText.keys()].filter((key) => key === path || key.startsWith(`${path}/`));

jest.mock('@dr.pogodin/react-native-fs', () => ({
  DocumentDirectoryPath: '/data/user/0/app/files',
  getFSInfo: async () => ({ freeSpace: mockFree }),
  exists: async (path: string) => mockUnder(path).length > 0,
  mkdir: async () => {},
  readFile: async (path: string) => mockText.get(path),
  writeFile: async (path: string, data: string) => void mockText.set(path, data),
  stat: async (path: string) => ({ size: mockDisk.get(path) }),
  hash: async (path: string) => (mockDisk.get(path) === 1000 ? 'A' : 'B').repeat(64),
  moveFile: async (from: string, to: string) => {
    for (const store of [mockDisk, mockText] as Map<string, unknown>[]) if (store.has(from)) { store.set(to, store.get(from)); store.delete(from); }
  },
  unlink: async (path: string) => {
    if (mockFailUnlink) throw new Error('EBUSY');
    mockEvents.push(`unlink ${path.split('/audiobooks/')[1]}`);
    for (const key of mockUnder(path)) { mockDisk.delete(key); mockText.delete(key); }
  },
  readDir: async (path: string) => {
    const names = new Set(mockUnder(path).map((key) => key.slice(path.length + 1).split('/')[0]));
    return [...names].map((name) => ({ name, path: `${path}/${name}`, size: mockDisk.get(`${path}/${name}`) ?? 0, isDirectory: () => !mockDisk.has(`${path}/${name}`) && !mockText.has(`${path}/${name}`) }));
  },
  stopDownload: (id: number) => mockTransfers[id].fail(),
  downloadFile: (options: { fromUrl: string; toFile: string; progress: (p: object) => void }) => {
    const jobId = mockTransfers.length;
    const promise = new Promise((resolve, reject) => {
      mockTransfers.push({
        url: options.fromUrl,
        file: options.toFile,
        progress: (bytes) => { mockDisk.set(options.toFile, bytes); options.progress({ bytesWritten: bytes }); },
        finish: (bytes = 1000, status = 200) => { mockDisk.set(options.toFile, bytes); resolve({ statusCode: status }); },
        fail: () => reject(new Error('cut')),
      });
    });
    return { jobId, promise };
  },
}), { virtual: true });

let mockAddress = 'https://books.example.com/catalogue.json';
jest.mock('../audiobookConfig', () => ({ get AUDIOBOOK_CATALOGUE_URL() { return mockAddress; } }));
const mockAudio = {
  replace: jest.fn(), play: jest.fn(), pause: jest.fn(() => void mockEvents.push('pause')), seekTo: jest.fn(async () => {}), setPlaybackRate: jest.fn(),
  setActiveForLockScreen: jest.fn(), updateLockScreenMetadata: jest.fn(), addListener: jest.fn(),
};
jest.mock('../audio', () => ({ makePlayer: (source: unknown) => { mockAudio.replace(source); return mockAudio; }, setBackgroundAudio: async () => {} }));
jest.mock('@/lib/database', () => ({ getDb: () => ({ getOnboarding: async () => ({ source: 'hu', target: 'es' }) }) }));
jest.mock('@/lib/resumeStore', () => ({ loadResumeValue: async () => null, saveResumeValue: async () => true }));

type Module = typeof import('../audiobooks');
let A: Module;
let P: typeof import('../player');

const part = (id: string, more: object = {}) => ({ id, title: id, file: `q/${id}.mp3`, bytes: 1000, durationSec: 300, ...more });
const book = (id = 'q', parts: object[] = ['1', '2', '3'].map((n) => part(n))) => ({ id, lang: 'es', level: 'C1', title: id, author: '', reader: '', source: '', parts });
let served: object[] | null;
const flush = async () => {
  for (let i = 0; i < 60; i++) await Promise.resolve();
};
const boot = async () => {
  jest.resetModules();
  jest.replaceProperty(require('react-native').Platform, 'OS', 'android');
  A = require('../audiobooks');
  P = require('../player');
  await A.openAudiobooks();
  await flush();
  await P.openListening([]);
};
const q = (id = 'q') => A.audiobookState().books.find((one) => one.id === id)!;
const last = () => mockTransfers[mockTransfers.length - 1];
const phone = () => [...A.audiobookState().onPhone];
const files = () => [...mockDisk.keys()].map((key) => key.slice(ROOT.length + 1)).sort();

beforeEach(async () => {
  jest.clearAllMocks();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  mockDisk.clear();
  mockText.clear();
  mockEvents.length = 0;
  mockTransfers = [];
  mockFree = 1e12;
  mockFailUnlink = false;
  mockAddress = 'https://books.example.com/catalogue.json';
  served = [book()];
  global.fetch = jest.fn(async () => {
    if (!served) throw new Error('offline');
    return { ok: true, text: async () => JSON.stringify({ version: 1, baseUrl: '', books: served }) };
  }) as never;
  await boot();
});

it('without an address nothing is read, fetched or shown', async () => {
  mockAddress = '';
  jest.mocked(global.fetch).mockClear();
  await boot();
  expect(global.fetch).not.toHaveBeenCalled();
  expect(A.audiobookState()).toMatchObject({ ready: false, books: [], offline: false });
});

it('downloads one part after another; a half one has another name and cannot play', async () => {
  void A.download(q());
  await flush();
  expect(mockTransfers).toHaveLength(1);
  expect(last().url).toBe('https://books.example.com/q/1.mp3');
  last().progress(400);
  expect(files()).toEqual(['q/1.tmp']);
  expect(A.audiobookState()).toMatchObject({ waiting: ['q/1', 'q/2', 'q/3'], arrived: 400, usedBytes: 0 });
  expect(phone()).toEqual([]);
  last().finish();
  await flush();
  expect(files()).toEqual(['q/1.mp3']);
  expect(phone()).toEqual(['q/1']);
  expect(last().url).toContain('/2.mp3');
  last().finish();
  await flush();
  last().finish();
  await flush();
  expect(A.audiobookState()).toMatchObject({ waiting: [], usedBytes: 3000, problem: null });
  expect(mockTransfers).toHaveLength(3);
});

it('the same part is not queued twice, and one that is here is not fetched again', async () => {
  void A.download(q(), [q().parts[0]]);
  void A.download(q(), [q().parts[0]]);
  await flush();
  expect(A.audiobookState().waiting).toEqual(['q/1']);
  last().finish();
  await flush();
  void A.download(q());
  await flush();
  expect(A.audiobookState().waiting).toEqual(['q/2', 'q/3']);
});

it('cancel stops the transfer, leaves nothing half, and the part can be asked for again at once', async () => {
  void A.download(q());
  await flush();
  last().progress(500);
  A.cancelPart('q/1');
  void A.download(q(), [q().parts[0]]);
  await flush();
  expect(A.audiobookState()).toMatchObject({ waiting: ['q/2', 'q/3', 'q/1'], arrived: 0, problem: null });
  expect(last().url).toContain('/2.mp3');
  A.cancelBook('q');
  await flush();
  expect(A.audiobookState().waiting).toEqual([]);
  expect(files()).toEqual([]);
  expect(mockTransfers).toHaveLength(2);
});

it('a cut connection is tried once more, then the queue stops and keeps what has arrived', async () => {
  void A.download(q());
  await flush();
  last().finish();
  await flush();
  last().fail();
  await flush();
  expect(mockTransfers).toHaveLength(3);
  expect(A.audiobookState().problem).toBeNull();
  last().fail();
  await flush();
  expect(A.audiobookState()).toMatchObject({ waiting: [], problem: { kind: 'network', bookId: 'q' } });
  expect(files()).toEqual(['q/1.mp3']);
  void A.download(q());
  await flush();
  expect(A.audiobookState()).toMatchObject({ waiting: ['q/2', 'q/3'], problem: null });
});

it.each([['a missing file', 9, 404], ['another size', 999, 200], ['more than it should be', 1001, 200]])('%s is never taken, and the rest goes on', async (_, bytes, status) => {
  void A.download(q());
  await flush();
  last().finish(bytes, status);
  await flush();
  expect(phone()).toEqual([]);
  expect(files()).toEqual([]);
  expect(A.audiobookState()).toMatchObject({ waiting: ['q/2', 'q/3'], problem: { kind: 'file', bookId: 'q' } });
});

it('checks the content when the catalogue has a checksum', async () => {
  served = [book('q', [part('1', { sha256: 'a'.repeat(64) }), part('2', { sha256: 'c'.repeat(64) })])];
  await A.refreshCatalogue();
  void A.download(q());
  await flush();
  last().finish();
  await flush();
  last().finish();
  await flush();
  expect(phone()).toEqual(['q/1']);
  expect(A.audiobookState().problem?.kind).toBe('file');
});

it('starts nothing without enough space, and stops when it runs out on the way', async () => {
  mockFree = A.SPARE_BYTES + 2999;
  await A.download(q());
  expect(mockTransfers).toHaveLength(0);
  expect(A.audiobookState()).toMatchObject({ waiting: [], problem: { kind: 'space', bookId: 'q', bytes: A.SPARE_BYTES + 3000 } });
  mockFree = 1e12;
  void A.download(q());
  await flush();
  mockFree = 5;
  last().finish();
  await flush();
  expect(mockTransfers).toHaveLength(1);
  expect(A.audiobookState()).toMatchObject({ waiting: [], problem: { kind: 'space' } });
  expect(phone()).toEqual(['q/1']);
});

it('after a kill: the half file goes, the whole ones are there, also without internet', async () => {
  void A.download(q());
  await flush();
  last().finish();
  await flush();
  last().progress(700);
  expect(files()).toEqual(['q/1.mp3', 'q/2.tmp']);
  served = null;
  await boot();
  expect(files()).toEqual(['q/1.mp3']);
  expect(phone()).toEqual(['q/1']);
  expect(A.audiobookState()).toMatchObject({ waiting: [], usedBytes: 1000, offline: true });
  expect(q().parts).toHaveLength(3);
});

it('keeps the last good catalogue when the new one is broken', async () => {
  jest.mocked(global.fetch).mockResolvedValue({ ok: true, text: async () => '<html>login</html>' } as never);
  await A.refreshCatalogue();
  expect(q()).toBeTruthy();
  jest.mocked(global.fetch).mockResolvedValue({ ok: false, status: 500 } as never);
  await A.refreshCatalogue();
  expect(q()).toBeTruthy();
});

it('a book that left the catalogue stays while it is on the phone; files of a book that was cut again go', async () => {
  void A.download(q(), [q().parts[0], q().parts[1]]);
  await flush();
  last().finish();
  await flush();
  last().finish();
  await flush();
  served = [book('new')];
  await A.refreshCatalogue();
  expect(A.audiobookState().books.map((one) => one.id)).toEqual(['new', 'q']);
  served = [book('q', [part('1'), part('2', { bytes: 1234 })])];
  await A.refreshCatalogue();
  expect(phone()).toEqual(['q/1']);
  expect(files()).toEqual(['q/1.mp3']);
  expect(A.audiobookState().usedBytes).toBe(1000);
});

describe('deleting', () => {
  const fetchAll = async () => {
    void A.download(q());
    for (let i = 0; i < 3; i++) {
      await flush();
      last().finish();
    }
    await flush();
    mockEvents.length = 0;
  };

  it('one part: only that file', async () => {
    await fetchAll();
    await A.deletePart('q', '2');
    expect(files()).toEqual(['q/1.mp3', 'q/3.mp3']);
    expect(A.audiobookState().usedBytes).toBe(2000);
  });

  it('the part that plays: the sound stops first, then the file goes', async () => {
    await fetchAll();
    P.playPart('q', 'q/2');
    expect(mockAudio.replace).toHaveBeenLastCalledWith({ uri: `file://${ROOT}/q/2.mp3` });
    await A.deletePart('q', '2');
    expect(mockEvents).toEqual(['pause', 'unlink q/2.mp3']);
    expect(P.listeningState()).toMatchObject({ playing: false, bookId: 'q', index: 1, position: 0 });
    expect(P.listeningState().tracks.map((one) => one.id)).toEqual(['q/1', 'q/3']);
    expect(mockAudio.setActiveForLockScreen).toHaveBeenLastCalledWith(false);
  });

  it('another part does not disturb the one that plays', async () => {
    await fetchAll();
    P.playPart('q', 'q/2');
    await A.deletePart('q', '1');
    expect(mockEvents).toEqual(['unlink q/1.mp3']);
    expect(P.listeningState()).toMatchObject({ playing: true, index: 0 });
  });

  it('a whole book while it downloads and plays: everything stops, nothing is left', async () => {
    void A.download(q());
    await flush();
    last().finish();
    await flush();
    P.playBook('q');
    last().progress(300);
    await A.deleteBook('q');
    await flush();
    expect(files()).toEqual([]);
    expect(A.audiobookState()).toMatchObject({ waiting: [], usedBytes: 0, problem: null });
    expect(P.listeningState()).toMatchObject({ playing: false, bookId: null, tracks: [] });
    expect(mockTransfers).toHaveLength(2);
  });

  it('a download asked for right after the delete survives it', async () => {
    await fetchAll();
    void A.deleteBook('q');
    void A.download(q(), [q().parts[0]]);
    await flush();
    last().finish();
    await flush();
    expect(files()).toEqual(['q/1.mp3']);
    expect(phone()).toEqual(['q/1']);
  });

  it('says so when the files stay', async () => {
    await fetchAll();
    mockFailUnlink = true;
    await A.deleteBook('q');
    expect(A.audiobookState()).toMatchObject({ problem: { kind: 'delete', bookId: 'q' }, usedBytes: 3000 });
    expect(phone()).toHaveLength(3);
  });
});

it('a part that arrives joins the book that plays, and the player stops before a part that is missing', async () => {
  void A.download(q(), [q().parts[0]]);
  await flush();
  last().finish();
  await flush();
  P.playBook('q');
  expect(P.listeningState().tracks[0].stopAfter).toBe(true);
  void A.download(q(), [q().parts[1]]);
  await flush();
  last().finish();
  await flush();
  expect(P.listeningState()).toMatchObject({ playing: true, index: 0 });
  expect(P.listeningState().tracks.map((one) => [one.id, one.stopAfter])).toEqual([['q/1', undefined], ['q/2', true]]);
});
