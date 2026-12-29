// Recorded voices of the web build (file formats: the docstring of scripts/web-audio.py). The site serves mp3 packs under /audio/
// with one small binary index per voice; speech.ts asks for a clip first and speaks with the browser voice when
// there is none. No react-native imports and no side effect at import: every browser global is reached through
// a guard, so the module loads under jest / node. The callbacks of playWebClip follow lib/packAudio.ts: at most
// one of onDone / onStopped / onFail per call.

import { fnv1a, packKey, type NeuralLang, type VoiceGender } from './neuralVoices';

export interface WebAudioIndex {
  packs: { nameHash: number; count: number; size: number }[];
  entries: { hash: number; check: number; length: number; pack: number; offset: number }[];
  byHash: Map<number, number[]>;
}

export interface WebClipOptions {
  rate?: number;
  onDone?: () => void;
  onStopped?: () => void;
  onFail?: () => void;
}

interface AudioLike {
  src: string;
  muted: boolean;
  playbackRate: number;
  onended: (() => void) | null;
  onerror: (() => void) | null;
  play(): Promise<void> | void;
  pause(): void;
}

interface ResponseLike {
  ok: boolean;
  json(): Promise<unknown>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

interface DocumentLike {
  addEventListener(type: string, fn: () => void, options: { capture: boolean; once: boolean }): void;
  removeEventListener(type: string, fn: () => void, options: { capture: boolean }): void;
}

interface Globals {
  fetch?: (url: string, init?: { cache?: string; signal?: unknown }) => Promise<ResponseLike>;
  AbortController?: new () => { signal: unknown; abort(): void };
  Audio?: new () => AudioLike;
  Blob?: new (parts: ArrayBuffer[], options: { type: string }) => unknown;
  URL?: { createObjectURL(blob: unknown): string; revokeObjectURL(url: string): void };
  document?: DocumentLike;
  localStorage?: { getItem(key: string): string | null; setItem(key: string, value: string): void };
}

const glob = (): Globals => globalThis as unknown as Globals;

const MANIFEST_URL = '/audio/manifest.json';
const LANGS_KEY = 'kimacha.webVoices.langs';
const RETRY_MS = 30000;
const PACK_WAIT_MS = 4000;
const INDEX_WAIT_MS = 2500;
const MIN_PACK_WAIT_MS = 1000;
const FETCH_TIMEOUT_MS = 30000;
const MAX_PACKS = 12;
const INDEX_MAGIC = [0x4b, 0x57, 0x41, 0x31]; // "KWA1"
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

export function parseWebAudioIndex(buf: ArrayBuffer): WebAudioIndex | null {
  if (buf.byteLength < 12) return null;
  const view = new DataView(buf);
  for (let i = 0; i < 4; i += 1) if (view.getUint8(i) !== INDEX_MAGIC[i]) return null;
  const packCount = view.getUint32(4, true);
  const entryCount = view.getUint32(8, true);
  if (buf.byteLength !== 12 + packCount * 8 + entryCount * 12) return null;
  const packs: WebAudioIndex['packs'] = [];
  let counted = 0;
  for (let p = 0; p < packCount; p += 1) {
    const at = 12 + p * 8;
    const count = view.getUint32(at + 4, true);
    packs.push({ nameHash: view.getUint32(at, true), count, size: 0 });
    counted += count;
  }
  if (counted !== entryCount) return null;
  const entries: WebAudioIndex['entries'] = [];
  const byHash = new Map<number, number[]>();
  const base = 12 + packCount * 8;
  let n = 0;
  for (let p = 0; p < packCount; p += 1) {
    let offset = 0;
    for (let k = 0; k < packs[p].count; k += 1) {
      const at = base + n * 12;
      const hash = view.getUint32(at, true);
      const length = view.getUint32(at + 8, true);
      entries.push({ hash, check: view.getUint32(at + 4, true), length, pack: p, offset });
      const list = byHash.get(hash);
      if (list) list.push(n);
      else byHash.set(hash, [n]);
      offset += length;
      n += 1;
    }
    packs[p].size = offset;
  }
  return { packs, entries, byHash };
}

export function webCheckHash(key: string): number {
  let h = 0;
  for (let i = 0; i < key.length; i += 1) h = (Math.imul(h, 31) + key.charCodeAt(i)) >>> 0;
  return h;
}

export function findWebClip(index: WebAudioIndex, text: string): { pack: number; offset: number; length: number } | null {
  const key = packKey(text);
  const list = index.byHash.get(fnv1a(key));
  if (!list) return null;
  const check = webCheckHash(key);
  for (const n of list) {
    const e = index.entries[n];
    if (e.check === check) return { pack: e.pack, offset: e.offset, length: e.length };
  }
  return null;
}

const hex = (n: number, digits: number): string => n.toString(16).padStart(digits, '0');

export function webPackUrl(dir: string, index: WebAudioIndex, pack: number): string {
  return `/audio/${dir}/${String(pack).padStart(4, '0')}-${hex(index.packs[pack].nameHash, 8)}.mp3`;
}

export function webPackSize(index: WebAudioIndex, pack: number): number {
  return index.packs[pack].size;
}

// ---- loading ----

type Manifest = Record<string, { f?: string; m?: string }>;

let manifest: Manifest | null = null;
let manifestPending: Promise<Manifest | null> | null = null;
let manifestFailedAt = 0;
const indexes = new Map<string, WebAudioIndex | null>();
const indexPending = new Map<string, Promise<WebAudioIndex | null>>();
const indexFailedAt = new Map<string, number>();
const packCache = new Map<string, Promise<ArrayBuffer | null>>();
const rememberedLangs = new Set<string>();
const langAskedAt = new Map<string, number>();

const validName = (name: unknown): name is string => typeof name === 'string' && /^[\w.-]+\.idx$/.test(name);

// Runs one download (request and body) and cuts it off after FETCH_TIMEOUT_MS, so a hung request cannot hold its
// place in the caches for the whole visit.
async function timed<T>(work: (signal: unknown) => Promise<T>): Promise<T> {
  const Ctl = glob().AbortController;
  const ctl = typeof Ctl === 'function' ? new Ctl() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), FETCH_TIMEOUT_MS) : null;
  try {
    return await work(ctl?.signal);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function loadManifest(): Promise<Manifest | null> {
  if (manifest) return Promise.resolve(manifest);
  if (manifestPending) return manifestPending;
  const doFetch = glob().fetch;
  if (typeof doFetch !== 'function') return Promise.resolve(null);
  if (manifestFailedAt && Date.now() - manifestFailedAt < RETRY_MS) return Promise.resolve(null);
  const run = (async (): Promise<Manifest | null> => {
    try {
      const json = await timed(async signal => {
        const res = await doFetch(MANIFEST_URL, { cache: 'no-cache', signal });
        if (!res.ok) throw new Error('manifest');
        return (await res.json()) as { v?: unknown; voices?: unknown } | null;
      });
      if (!json || json.v !== 1 || typeof json.voices !== 'object' || json.voices === null) throw new Error('manifest');
      manifest = json.voices as Manifest;
      return manifest;
    } catch {
      manifestFailedAt = Date.now();
      return null;
    } finally {
      manifestPending = null;
    }
  })();
  manifestPending = run;
  return run;
}

function voiceNames(lang: string): string[] {
  const voices = manifest?.[lang];
  if (!voices || typeof voices !== 'object') return [];
  return [voices.f, voices.m].filter(validName);
}

function loadIndex(name: string): void {
  if (indexes.has(name) || indexPending.has(name)) return;
  const doFetch = glob().fetch;
  if (typeof doFetch !== 'function') return;
  const failed = indexFailedAt.get(name);
  if (failed && Date.now() - failed < RETRY_MS) return;
  const run = (async (): Promise<WebAudioIndex | null> => {
    try {
      const bytes = await timed(async signal => {
        const res = await doFetch(`/audio/${name}`, { signal });
        if (!res.ok) throw new Error('index'); // a server error is retried later, like a dead network
        return res.arrayBuffer();
      });
      const parsed = parseWebAudioIndex(bytes);
      indexes.set(name, parsed);
      return parsed;
    } catch {
      indexFailedAt.set(name, Date.now());
      return null;
    } finally {
      indexPending.delete(name);
    }
  })();
  indexPending.set(name, run);
}

function startLang(lang: string): void {
  if (!langAskedAt.has(lang)) langAskedAt.set(lang, Date.now());
  if (manifest) {
    for (const name of voiceNames(lang)) loadIndex(name);
    return;
  }
  void loadManifest().then(m => {
    if (!m) return;
    for (const name of voiceNames(lang)) loadIndex(name);
  });
}

const voiceName = (lang: string, gender?: VoiceGender): unknown => {
  const voices = manifest?.[lang];
  return voices && (gender === 'm' ? voices.m : voices.f);
};

// True while the first load of this voice's index is on its way. Only in the first INDEX_WAIT_MS after the language was
// first asked for, so a dead network cannot keep delaying speech.
function voiceLoading(lang: string, gender?: VoiceGender): boolean {
  if (Date.now() - (langAskedAt.get(lang) ?? 0) >= INDEX_WAIT_MS) return false;
  if (!manifest) return manifestPending !== null;
  const name = voiceName(lang, gender);
  return validName(name) && indexPending.has(name);
}

async function voiceSettled(lang: string, gender?: VoiceGender): Promise<void> {
  if (!manifest) await loadManifest();
  const name = voiceName(lang, gender);
  if (!validName(name)) return;
  loadIndex(name);
  await indexPending.get(name);
}

function langReady(lang: string): boolean {
  return !!manifest && voiceNames(lang).every(name => indexes.has(name));
}

function remember(lang: string): void {
  if (rememberedLangs.has(lang)) return;
  rememberedLangs.add(lang);
  try {
    glob().localStorage?.setItem(LANGS_KEY, JSON.stringify([...rememberedLangs]));
  } catch {
    // storage blocked: the language is loaded again on the next ask
  }
}

interface ClipRef {
  u: string;
  s: number;
  o: number;
  l: number;
}

// A text asked for while its index is still loading: playWebClip waits for the index, then plays the clip or fails over.
interface WaitRef {
  w: string;
  t: string;
  g?: VoiceGender;
}

function lookup(lang: string, text: string, gender?: VoiceGender): ClipRef | null {
  const name = voiceName(lang, gender);
  if (!validName(name)) return null;
  const index = indexes.get(name);
  if (!index) return null;
  const clip = findWebClip(index, text);
  if (!clip) return null;
  return {
    u: webPackUrl(name.split('.')[0], index, clip.pack),
    s: webPackSize(index, clip.pack),
    o: clip.offset,
    l: clip.length,
  };
}

/** Whether the site has a recording of the text; answers when the language's index is loaded, false when it cannot be. */
export async function hasWebClip(lang: string, text: string): Promise<boolean> {
  await voiceSettled(lang);
  return lookup(lang, text) !== null;
}

export function webClipRef(lang: NeuralLang, text: string, gender?: VoiceGender): string | null {
  remember(lang);
  if (!langReady(lang)) startLang(lang);
  const clip = lookup(lang, text, gender);
  if (clip) return JSON.stringify(clip);
  if (!voiceLoading(lang, gender)) return null;
  const wait: WaitRef = { w: lang, t: text, g: gender };
  return JSON.stringify(wait);
}

function loadPack(url: string, size: number): Promise<ArrayBuffer | null> {
  const cached = packCache.get(url);
  if (cached) return cached;
  const doFetch = glob().fetch;
  if (typeof doFetch !== 'function') return Promise.resolve(null);
  const run = (async (): Promise<ArrayBuffer | null> => {
    try {
      const bytes = await timed(async signal => {
        const res = await doFetch(url, { signal });
        return res.ok ? res.arrayBuffer() : null;
      });
      return bytes && bytes.byteLength === size ? bytes : null;
    } catch {
      return null;
    }
  })();
  packCache.set(url, run);
  void run.then(bytes => {
    if (!bytes && packCache.get(url) === run) packCache.delete(url);
  });
  while (packCache.size > MAX_PACKS) {
    const oldest = packCache.keys().next().value as string;
    packCache.delete(oldest);
  }
  return run;
}

// ---- playback ----

interface Run {
  finished: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  cleanup: (() => void) | null;
  onStopped?: () => void;
}

let current: Run | null = null;
let audio: AudioLike | null = null;

function sharedAudio(): AudioLike | null {
  const Ctor = glob().Audio;
  if (typeof Ctor !== 'function') return null;
  if (!audio) audio = new Ctor();
  return audio;
}

function release(run: Run): void {
  if (run.timer) clearTimeout(run.timer);
  run.timer = null;
  const cleanup = run.cleanup;
  run.cleanup = null;
  cleanup?.();
}

export function stopWebClip(): void {
  const run = current;
  if (!run) return;
  current = null;
  const wasInFlight = !run.finished;
  run.finished = true;
  release(run);
  if (wasInFlight) run.onStopped?.();
}

export function playWebClip(ref: string, options: WebClipOptions = {}): void {
  stopWebClip();
  let parsed: ClipRef;
  let wait: WaitRef | null = null;
  try {
    const json = JSON.parse(ref) as Partial<ClipRef & WaitRef>;
    if (typeof json.w === 'string' && typeof json.t === 'string') wait = { w: json.w, t: json.t, g: json.g };
    parsed = json as ClipRef;
    if (!wait && (typeof parsed.u !== 'string' || !(parsed.s >= 0) || !(parsed.o >= 0) || !(parsed.l >= 0))) throw new Error('ref');
  } catch {
    options.onFail?.();
    return;
  }
  const run: Run = { finished: false, timer: null, cleanup: null, onStopped: options.onStopped };
  current = run;
  const finish = (cb?: () => void) => {
    if (run.finished) return;
    run.finished = true;
    if (current === run) current = null;
    release(run);
    cb?.();
  };
  const fail = () => finish(options.onFail);
  if (wait) {
    const { w, t, g } = wait;
    const askedAt = Date.now();
    run.timer = setTimeout(fail, INDEX_WAIT_MS);
    void voiceSettled(w, g).then(() => {
      if (run.finished) return;
      const clip = lookup(w, t, g);
      if (!clip) {
        fail();
        return;
      }
      if (run.timer) clearTimeout(run.timer);
      // the wait for the index counts into the pack's time, so the browser voice is never later than PACK_WAIT_MS
      startClip(clip, Math.max(PACK_WAIT_MS - (Date.now() - askedAt), MIN_PACK_WAIT_MS));
    }, fail);
    return;
  }
  startClip(parsed, PACK_WAIT_MS);

  function startClip(clip: ClipRef, waitMs: number): void {
    run.timer = setTimeout(fail, waitMs);
    void loadPack(clip.u, clip.s).then(bytes => playBytes(clip, bytes));
  }

  function playBytes(clip: ClipRef, bytes: ArrayBuffer | null): void {
    if (run.finished) return;
    if (!bytes) {
      fail();
      return;
    }
    try {
      const { Blob: BlobCtor, URL: UrlApi } = glob();
      const el = sharedAudio();
      if (!el || !BlobCtor || !UrlApi) throw new Error('no audio');
      if (run.timer) clearTimeout(run.timer);
      run.timer = null;
      const objectUrl = UrlApi.createObjectURL(new BlobCtor([bytes.slice(clip.o, clip.o + clip.l)], { type: 'audio/mpeg' }));
      run.cleanup = () => {
        el.onended = null;
        el.onerror = null;
        try {
          el.pause();
        } catch {
          // nothing playing
        }
        UrlApi.revokeObjectURL(objectUrl);
      };
      el.onended = () => finish(options.onDone);
      el.onerror = fail;
      el.muted = false;
      el.src = objectUrl;
      el.playbackRate = options.rate ?? 1;
      const pitch = el as unknown as Record<string, boolean>;
      pitch.preservesPitch = true;
      pitch.mozPreservesPitch = true;
      pitch.webkitPreservesPitch = true;
      const started = el.play();
      if (started && typeof started.catch === 'function') started.catch(fail);
    } catch {
      fail();
    }
  }
}

// ---- warm-up and unlock ----

let unlockHandler: (() => void) | null = null;
const UNLOCK_EVENTS = ['pointerdown', 'keydown', 'touchend'];

function installUnlock(): void {
  const doc = glob().document;
  if (unlockHandler || !doc || typeof doc.addEventListener !== 'function') return;
  const handler = () => {
    for (const type of UNLOCK_EVENTS) doc.removeEventListener(type, handler, { capture: true });
    unlockHandler = null;
    if (current) return;
    const el = sharedAudio();
    if (!el) return;
    try {
      el.muted = true;
      el.src = SILENT_WAV;
      const restore = () => {
        el.muted = false;
      };
      const started = el.play();
      if (started && typeof started.then === 'function') started.then(restore, restore);
      else restore();
    } catch {
      try {
        el.muted = false;
      } catch {
        // ignored
      }
    }
  };
  unlockHandler = handler;
  for (const type of UNLOCK_EVENTS) doc.addEventListener(type, handler, { capture: true, once: true });
}

export function warmWebVoices(): void {
  try {
    const stored = glob().localStorage?.getItem(LANGS_KEY);
    const list: unknown = stored ? JSON.parse(stored) : [];
    if (Array.isArray(list)) {
      for (const lang of list) {
        if (typeof lang === 'string') {
          rememberedLangs.add(lang);
          startLang(lang);
        }
      }
    }
  } catch {
    // unreadable storage: nothing remembered
  }
  void loadManifest();
  installUnlock();
}

export function resetWebVoicesForTest(): void {
  const doc = glob().document;
  if (unlockHandler && doc) for (const type of UNLOCK_EVENTS) doc.removeEventListener(type, unlockHandler, { capture: true });
  unlockHandler = null;
  if (current?.timer) clearTimeout(current.timer);
  current = null;
  audio = null;
  manifest = null;
  manifestPending = null;
  manifestFailedAt = 0;
  indexes.clear();
  indexPending.clear();
  indexFailedAt.clear();
  packCache.clear();
  rememberedLangs.clear();
  langAskedAt.clear();
}
