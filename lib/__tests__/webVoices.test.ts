// Recorded web voices: hashes, index format, clip lookup, loading and playback (fake fetch / Audio).
import { fnv1a } from '../neuralVoices';
import {
  findWebClip,
  parseWebAudioIndex,
  playWebClip,
  resetWebVoicesForTest,
  stopWebClip,
  webCheckHash,
  webClipRef,
  webPackSize,
  webPackUrl,
} from '../webVoices';

interface Spec {
  hash: number;
  check: number;
  length: number;
}

// Writes the binary index of the contract: KWA1, packCount, entryCount, packs (nameHash, count), entries.
function buildIndex(packs: Spec[][]): ArrayBuffer {
  const entryCount = packs.reduce((sum, p) => sum + p.length, 0);
  const buf = new ArrayBuffer(12 + packs.length * 8 + entryCount * 12);
  const view = new DataView(buf);
  'KWA1'.split('').forEach((c, i) => view.setUint8(i, c.charCodeAt(0)));
  view.setUint32(4, packs.length, true);
  view.setUint32(8, entryCount, true);
  packs.forEach((p, i) => {
    view.setUint32(12 + i * 8, 0xabcdef00 + i, true);
    view.setUint32(16 + i * 8, p.length, true);
  });
  let at = 12 + packs.length * 8;
  for (const e of packs.flat()) {
    view.setUint32(at, e.hash, true);
    view.setUint32(at + 4, e.check, true);
    view.setUint32(at + 8, e.length, true);
    at += 12;
  }
  return buf;
}

const spec = (text: string, length: number): Spec => ({ hash: fnv1a(text), check: webCheckHash(text), length });
const hex = (n: number) => n.toString(16).padStart(8, '0');
const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0));

describe('hashes', () => {
  const vectors: [string, string, string][] = [
    ['Mañana voy al médico.', '8de73d02', 'fc73e295'],
    ['a gyógyszer', '83a00b44', 'a1f95dc8'],
    ['Straße', '1dc32e38', '943a3bd6'],
    ['\u{1F600} ok', '299fd47a', '4c1b59b9'],
    ['a', 'e40c292c', '00000061'],
  ];
  it.each(vectors)('test vector %s', (key, hash, check) => {
    expect(hex(fnv1a(key))).toBe(hash);
    expect(hex(webCheckHash(key))).toBe(check);
  });
});

describe('index', () => {
  it('round trips and finds clips with their offsets', () => {
    const index = parseWebAudioIndex(buildIndex([[spec('uno', 3), spec('dos', 4)], [spec('tres', 5)]]));
    expect(index).not.toBeNull();
    expect(findWebClip(index!, 'dos')).toEqual({ pack: 0, offset: 3, length: 4 });
    expect(findWebClip(index!, ' tres ')).toEqual({ pack: 1, offset: 0, length: 5 });
    expect(findWebClip(index!, 'cuatro')).toBeNull();
    expect(webPackSize(index!, 0)).toBe(7);
    expect(webPackUrl('es-f', index!, 1)).toBe('/audio/es-f/0001-abcdef01.mp3');
  });

  it('rejects wrong magic, wrong size and wrong counts', () => {
    const good = buildIndex([[spec('uno', 3)]]);
    const badMagic = good.slice(0);
    new DataView(badMagic).setUint8(0, 0x58);
    expect(parseWebAudioIndex(badMagic)).toBeNull();
    expect(parseWebAudioIndex(good.slice(0, good.byteLength - 1))).toBeNull();
    const badCounts = good.slice(0);
    new DataView(badCounts).setUint32(16, 2, true);
    expect(parseWebAudioIndex(badCounts)).toBeNull();
  });

  it('tells entries sharing a hash apart by check, and misses an unrecorded text with the same hash', () => {
    const shared = fnv1a('uno');
    const index = parseWebAudioIndex(
      buildIndex([[{ hash: shared, check: 111, length: 2 }, { hash: shared, check: webCheckHash('uno'), length: 6 }]]),
    )!;
    expect(findWebClip(index, 'uno')).toEqual({ pack: 0, offset: 2, length: 6 });
    const only = parseWebAudioIndex(buildIndex([[{ hash: shared, check: 111, length: 2 }]]))!;
    expect(findWebClip(only, 'uno')).toBeNull();
  });
});

describe('loading and playback', () => {
  const store = new Map<string, ArrayBuffer | object>();
  let fetchMock: jest.Mock;

  class FakeAudio {
    static last: FakeAudio | null = null;
    src = '';
    muted = false;
    playbackRate = 1;
    onended: (() => void) | null = null;
    onerror: (() => void) | null = null;
    plays = 0;
    pauses = 0;
    constructor() {
      FakeAudio.last = this;
    }
    play() {
      this.plays += 1;
      return Promise.resolve();
    }
    pause() {
      this.pauses += 1;
    }
  }

  const setPack = (size: number) => store.set('/audio/es-f/0000-abcdef00.mp3', new ArrayBuffer(size));

  async function loadedRef(): Promise<string> {
    expect(webClipRef('es', 'dos')).toContain('"w"');
    await flush();
    await flush();
    const ref = webClipRef('es', 'dos');
    expect(ref).toContain('"u"');
    return ref as string;
  }

  beforeEach(() => {
    resetWebVoicesForTest();
    store.clear();
    FakeAudio.last = null;
    store.set('/audio/manifest.json', { v: 1, voices: { es: { f: 'es-f.11111111.idx', m: 'es-m.22222222.idx' } } });
    store.set('/audio/es-f.11111111.idx', buildIndex([[spec('uno', 3), spec('dos', 4)]]));
    store.set('/audio/es-m.22222222.idx', buildIndex([[spec('uno', 3)]]));
    setPack(7);
    fetchMock = jest.fn(async (url: string) => {
      const body = store.get(url);
      if (!body) return { ok: false, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0) };
      return {
        ok: true,
        json: async () => body,
        arrayBuffer: async () => body as ArrayBuffer,
      };
    });
    const g = globalThis as unknown as Record<string, unknown>;
    g.fetch = fetchMock;
    g.Audio = FakeAudio;
    (URL as unknown as { createObjectURL: unknown }).createObjectURL = jest.fn(() => 'blob:fake');
    (URL as unknown as { revokeObjectURL: unknown }).revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    resetWebVoicesForTest();
    delete (globalThis as unknown as Record<string, unknown>).Audio;
  });

  it('gives a waiting ref while the index loads and a clip ref after; the other gender uses its own index', async () => {
    await loadedRef();
    expect(webClipRef('es', 'dos', 'm')).toBeNull();
    expect(webClipRef('es', 'uno', 'm')).not.toBeNull();
    expect(webClipRef('es', 'nunca')).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith('/audio/manifest.json', expect.objectContaining({ cache: 'no-cache' }));
  });

  it('retries an index after a server error instead of giving the voice up for the visit', async () => {
    const good = store.get('/audio/es-f.11111111.idx') as ArrayBuffer;
    store.delete('/audio/es-f.11111111.idx');
    const now = jest.spyOn(Date, 'now');
    now.mockReturnValue(1_000_000);
    webClipRef('es', 'dos');
    await flush();
    await flush();
    expect(webClipRef('es', 'dos')).toBeNull();
    store.set('/audio/es-f.11111111.idx', good);
    now.mockReturnValue(1_031_000);
    expect(webClipRef('es', 'dos')).toBeNull();
    await flush();
    await flush();
    expect(webClipRef('es', 'dos')).toContain('"u"');
    now.mockRestore();
  });

  it('a text asked for before the index is loaded still plays its recording', async () => {
    const early = webClipRef('es', 'dos') as string;
    const cb = { onDone: jest.fn(), onStopped: jest.fn(), onFail: jest.fn() };
    playWebClip(early, cb);
    await flush();
    await flush();
    await flush();
    expect(FakeAudio.last?.plays).toBe(1);
    FakeAudio.last!.onended?.();
    expect(cb.onDone).toHaveBeenCalledTimes(1);
    expect(cb.onFail).not.toHaveBeenCalled();
  });

  it('a text without a recording asked for before the index is loaded fails over once', async () => {
    const early = webClipRef('es', 'nunca') as string;
    const cb = { onDone: jest.fn(), onStopped: jest.fn(), onFail: jest.fn() };
    playWebClip(early, cb);
    await flush();
    await flush();
    await flush();
    expect(cb.onFail).toHaveBeenCalledTimes(1);
    expect(cb.onDone).not.toHaveBeenCalled();
    expect(FakeAudio.last?.plays ?? 0).toBe(0);
  });

  it('gives null at once when the site has no recordings or the load is slow', async () => {
    store.delete('/audio/manifest.json');
    webClipRef('es', 'dos');
    await flush();
    await flush();
    expect(webClipRef('es', 'dos')).toBeNull();
    resetWebVoicesForTest();
    store.set('/audio/manifest.json', { v: 1, voices: { es: { f: 'es-f.11111111.idx', m: 'es-m.22222222.idx' } } });
    const now = jest.spyOn(Date, 'now');
    now.mockReturnValue(1_000_000);
    expect(webClipRef('es', 'dos')).toContain('"w"');
    now.mockReturnValue(1_003_000);
    expect(webClipRef('es', 'dos')).toBeNull();
    now.mockRestore();
  });

  it('stopping while waiting for the index gives onStopped and never plays', async () => {
    const early = webClipRef('es', 'dos') as string;
    const cb = { onDone: jest.fn(), onStopped: jest.fn(), onFail: jest.fn() };
    playWebClip(early, cb);
    stopWebClip();
    await flush();
    await flush();
    await flush();
    expect(cb.onStopped).toHaveBeenCalledTimes(1);
    expect(cb.onFail).not.toHaveBeenCalled();
    expect(FakeAudio.last?.plays ?? 0).toBe(0);
  });

  it('plays a hit and reports onDone once', async () => {
    const ref = await loadedRef();
    const onDone = jest.fn();
    const onFail = jest.fn();
    playWebClip(ref, { rate: 0.8, onDone, onFail });
    await flush();
    const el = FakeAudio.last!;
    expect(el.plays).toBe(1);
    expect(el.playbackRate).toBe(0.8);
    el.onended?.();
    el.onended?.();
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onFail).not.toHaveBeenCalled();
  });

  it('fails when the pack has the wrong size', async () => {
    const ref = await loadedRef();
    setPack(9);
    const onDone = jest.fn();
    const onFail = jest.fn();
    playWebClip(ref, { onDone, onFail });
    await flush();
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();
    expect(FakeAudio.last?.plays ?? 0).toBe(0);
  });

  it('stopWebClip during play gives onStopped and nothing else', async () => {
    const ref = await loadedRef();
    const cb = { onDone: jest.fn(), onStopped: jest.fn(), onFail: jest.fn() };
    playWebClip(ref, cb);
    await flush();
    stopWebClip();
    FakeAudio.last!.onended?.();
    await flush();
    expect(cb.onStopped).toHaveBeenCalledTimes(1);
    expect(cb.onDone).not.toHaveBeenCalled();
    expect(cb.onFail).not.toHaveBeenCalled();
  });

  it('a second play stops the first', async () => {
    const ref = await loadedRef();
    const first = { onDone: jest.fn(), onStopped: jest.fn(), onFail: jest.fn() };
    const second = { onDone: jest.fn(), onStopped: jest.fn(), onFail: jest.fn() };
    playWebClip(ref, first);
    await flush();
    playWebClip(ref, second);
    expect(first.onStopped).toHaveBeenCalledTimes(1);
    await flush();
    FakeAudio.last!.onended?.();
    expect(second.onDone).toHaveBeenCalledTimes(1);
    expect(first.onDone).not.toHaveBeenCalled();
    expect(first.onFail).not.toHaveBeenCalled();
    expect(second.onStopped).not.toHaveBeenCalled();
  });
});
