// The downloads and the state of the better voice (lib/neuralModels.ts) with an in-memory file system, a
// scripted downloader and a stub extractor: what installs, what a failed item leaves behind, what the
// switch and the engine choice do. The word pack's URL may not exist yet, so a 404 on it must not stop the
// models.

import { NEURAL_MODELS, PACK_BYTES, PACK_FIX_BYTES, PACK_FIX_KEY, PACK_FIX_URL, PACK_KEY, PIPER_MODEL_KEYS, SENTENCE_PACK_BYTES, SENTENCES_KEY, packSpaceNeeded, voiceFor } from '../neuralVoices';

const FILES = '/data/files';
const TTS = `${FILES}/tts`;
const mockFs = new Map<string, string>();
const mockDownloads: { url: string; status: number }[] = [];
const mockStatusFor: Record<string, number> = {};
const mockExtracted: { id: string; target: string }[] = [];
const mockFailExtract = new Set<string>();
const mockPauseExtract = new Set<string>();
const mockFailLoad = new Set<string>();
const mockLoaded: string[] = [];
const mockReady = new Set<string>();
const mockVoiceReleased: string[] = [];
let mockReleased = 0;

// the sentence pack's index: the same sentence by the two speakers
const SENTENCE = 'El perro duerme en el sofá.';
const SENTENCE_INDEX = { version: 1, engine: 'kokoro-v1.0', files: { es: { 'f|El perro duerme en el sofá.': 'es/f/aaaaaaaa.mp3', 'm|El perro duerme en el sofá.': 'es/m/bbbbbbbb.mp3' } } };
const HASH_GENDER = voiceFor('es', 'kokoro', SENTENCE).gender;

// the full set (both recordings packs and the voices): only an explicit list fetches the packs
const ALL = [PACK_KEY, ...PIPER_MODEL_KEYS, SENTENCES_KEY];
let mockFree = 1e13;

const under = (path: string) => [...mockFs.keys()].filter(key => key === path || key.startsWith(`${path}/`));

jest.mock('@dr.pogodin/react-native-fs', () => ({
  DocumentDirectoryPath: '/data/files',
  getFSInfo: async () => ({ freeSpace: mockFree, totalSpace: 1e13 }),
  exists: async (path: string) => under(path).length > 0,
  mkdir: async (path: string) => {
    mockFs.set(`${path}/.dir`, '');
  },
  readFile: async (path: string) => {
    if (!mockFs.has(path)) throw new Error(`ENOENT ${path}`);
    return mockFs.get(path);
  },
  writeFile: async (path: string, data: string) => {
    mockFs.set(path, data);
  },
  unlink: async (path: string) => {
    for (const key of under(path)) mockFs.delete(key);
  },
  downloadFile: (options: any) => {
    const status = mockStatusFor[options.fromUrl] ?? 200;
    mockDownloads.push({ url: options.fromUrl, status });
    options.begin?.({ statusCode: status, contentLength: 5000 });
    options.progress?.({ bytesWritten: 2500, contentLength: 5000 });
    mockFs.set(options.toFile, 'archive');
    return { jobId: 1, promise: Promise.resolve({ jobId: 1, statusCode: status, bytesWritten: 5000 }) };
  },
}), { virtual: true });

jest.mock('react-native-sherpa-onnx/extraction', () => ({
  extractArchive: async (archive: { modelId: string }, target: string) => {
    mockExtracted.push({ id: archive.modelId, target });
    if (mockFailExtract.has(archive.modelId)) throw new Error('extract failed');
    if (mockPauseExtract.has(archive.modelId)) {
      mockFs.set(`${target}/${archive.modelId === 'pack' || archive.modelId === 'sentences' ? 'half' : (require('../neuralVoices').NEURAL_MODELS as typeof NEURAL_MODELS)[archive.modelId].dir}/part`, 'x');
      return { success: false, paused: true, reason: 'paused' };
    }
    if (archive.modelId === 'pack') mockFs.set(`${target}/index.json`, JSON.stringify({ version: 1, engine: 'kokoro-v1.0', files: { es: { 'el perro': 'es/27956ac4.mp3' } } }));
    else if (archive.modelId === 'pack-fix') {
      mockFs.set(`${target}/es/f/00a79fa8.mp3`, 'boosted');
      mockFs.set(`${target}/kimacha-tts-pack-v2-patch1.ok`, '{}');
    } else if (archive.modelId === 'sentences') mockFs.set(`${target}/index.json`, JSON.stringify(SENTENCE_INDEX));
    else mockFs.set(`${target}/${(require('../neuralVoices').NEURAL_MODELS as typeof NEURAL_MODELS)[archive.modelId].dir}/tokens.txt`, 't');
    return { success: true };
  },
}), { virtual: true });

jest.mock('../neuralTts', () => ({
  loadNeuralVoice: async (voice: { id: string; engine: string; model: string }, lang: string, dir: string) => {
    mockLoaded.push(`${lang}:${voice.id}@${dir}`);
    if (mockFailLoad.has(voice.id)) throw new Error('bad model');
    mockReady.add(`${lang}:${voice.engine}:${voice.id}`);
    return 1;
  },
  // the two Kokoro voices of a language are one engine
  isVoiceLoaded: (voice: { id: string; engine: string }, lang: string) =>
    [...mockReady].some(key => (voice.engine === 'kokoro' ? key.startsWith(`${lang}:kokoro:`) : key === `${lang}:piper:${voice.id}`)),
  releaseNeural: async () => {
    mockReleased += 1;
    mockReady.clear();
  },
  releaseVoice: async (voice: { id: string; engine: string }, lang: string) => {
    mockVoiceReleased.push(`${lang}:${voice.engine}`);
    for (const key of [...mockReady]) if (key.startsWith(`${lang}:${voice.engine}:`)) mockReady.delete(key);
  },
  stopNeural: jest.fn(),
}));
jest.mock('../packAudio', () => ({ stopPack: jest.fn() }));

type Models = typeof import('../neuralModels');
const load = (): Models => {
  let mod!: Models;
  jest.isolateModules(() => {
    // the isolated registry has its own react-native: the platform is set on that one
    jest.replaceProperty(require('react-native').Platform, 'OS', 'android');
    mod = require('../neuralModels');
  });
  return mod;
};
const flush = async () => {
  for (let i = 0; i < 20; i += 1) await new Promise(resolve => setTimeout(resolve, 0));
};
const installSentences = () => {
  mockFs.set(`${TTS}/kimacha-tts-sentences-v3/index.json`, JSON.stringify(SENTENCE_INDEX));
  mockFs.set(`${TTS}/kimacha-tts-sentences-v3.ok`, '1');
};
const installModel = (key: string) => {
  mockFs.set(`${TTS}/${NEURAL_MODELS[key].dir}/tokens.txt`, 't');
  mockFs.set(`${TTS}/${NEURAL_MODELS[key].dir}.ok`, '1');
};

beforeAll(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {}); // the layer logs its installs and failures
});

beforeEach(() => {
  mockFs.clear();
  mockDownloads.length = 0;
  mockExtracted.length = 0;
  mockFailExtract.clear();
  mockPauseExtract.clear();
  mockFailLoad.clear();
  mockVoiceReleased.length = 0;
  mockLoaded.length = 0;
  mockReady.clear();
  mockReleased = 0;
  for (const key of Object.keys(mockStatusFor)) delete mockStatusFor[key];
});

describe('better voice: state at start', () => {
  it('nothing downloaded: not usable, switch on by default, Piper everywhere', async () => {
    const m = load();
    await m.startNeural();
    const s = m.getNeuralState();
    expect(s.supported).toBe(true);
    expect(s.ready).toBe(true);
    expect(s.enabled).toBe(true);
    expect(s.engines).toEqual({ es: 'piper', en: 'piper', hu: 'piper', de: 'piper' });
    expect(Object.values(s.installed).every(v => !v)).toBe(true);
    expect(m.neuralEngineFor('es')).toBeNull();
    expect(m.neuralPackFile('es', 'el perro')).toBeNull();
  });

  it('a model without its marker (a download or extraction that was cut off) is not installed', async () => {
    mockFs.set(`${TTS}/${NEURAL_MODELS['hu_HU-berta-medium'].dir}/tokens.txt`, 't');
    const m = load();
    await m.startNeural();
    expect(m.getNeuralState().installed['hu_HU-berta-medium']).toBe(false);
  });

  it('installed models load lazily: nothing at start, a language at its first use', async () => {
    for (const key of PIPER_MODEL_KEYS) installModel(key);
    const m = load();
    await m.startNeural();
    await flush();
    expect(mockLoaded).toEqual([]);
    expect(m.neuralEngineFor('es')).toBeNull(); // asking starts its load
    await flush();
    expect(mockLoaded.map(x => x.split('@')[0]).sort()).toEqual(['es:es_MX-claude-high']) // the person who speaks, not the pair;
    expect(m.neuralEngineFor('es')).toBe('piper');
    expect(m.neuralEngineFor('hu')).toBeNull();
    await flush();
    expect(m.neuralEngineFor('hu')).toBe('piper');
    expect(mockLoaded.some(x => x.startsWith('en:'))).toBe(false); // English was never asked for
  });

  it('German loads Kerstin (Piper) on first use and is Piper only', async () => {
    for (const key of PIPER_MODEL_KEYS) installModel(key);
    const m = load();
    await m.startNeural();
    await flush();
    expect(m.neuralEngineFor('de')).toBeNull(); // asking starts its load
    await flush();
    expect(mockLoaded.map(x => x.split('@')[0]).sort()).toEqual(['de:de_DE-kerstin-low']);
    expect(m.neuralEngineFor('de')).toBe('piper');
    expect(m.neuralPackFile('de', 'der Hund')).toBeNull();
    await m.setNeuralEngine('de', 'kokoro');
    expect(m.getNeuralState().engines.de).toBe('piper');
  });

  it('German stays on the phone while its voices are not installed', async () => {
    const m = load();
    await m.startNeural();
    await flush();
    expect(m.neuralEngineFor('de')).toBeNull();
    await flush();
    expect(mockLoaded.some(x => x.startsWith('de:'))).toBe(false);
  });

  it('a model that fails to load is not tried again on every speech', async () => {
    for (const key of PIPER_MODEL_KEYS) installModel(key);
    mockFailLoad.add('es_MX-claude-high');
    const m = load();
    await m.startNeural();
    for (let i = 0; i < 4; i += 1) {
      expect(m.neuralEngineFor('es')).toBeNull();
      await flush();
    }
    expect(mockLoaded).toHaveLength(1); // one attempt
  });

  it('a failed load is tried again after the retry wait, and the Settings state says so meanwhile', async () => {
    jest.useFakeTimers({ doNotFake: ['setTimeout', 'setImmediate', 'nextTick'] });
    try {
      for (const key of PIPER_MODEL_KEYS) installModel(key);
      mockFailLoad.add('es_MX-claude-high');
      const m = load();
      await m.startNeural();
      m.neuralEngineFor('es');
      await flush();
      expect(m.getNeuralState().issues.es).toMatchObject({ engine: 'piper', kind: 'load-failed' });
      expect(mockLoaded).toHaveLength(1);
      jest.setSystemTime(Date.now() + 31000);
      mockFailLoad.clear();
      m.neuralEngineFor('es'); // the wait is over: a new attempt
      await flush();
      expect(m.neuralEngineFor('es')).toBe('piper');
      expect(m.getNeuralState().issues.es).toBeUndefined();
    } finally {
      jest.useRealTimers();
    }
  });

  it('a chosen engine that was too slow is skipped while the other one is loaded, for ten minutes, and the state says so', async () => {
    jest.useFakeTimers({ doNotFake: ['setTimeout', 'setImmediate', 'nextTick'] });
    try {
      for (const key of [...PIPER_MODEL_KEYS, 'kokoro']) installModel(key);
      const m = load();
      await m.startNeural();
      await m.setNeuralEngine('es', 'kokoro');
      m.neuralEngineFor('es');
      await flush();
      expect(m.neuralEngineFor('es')).toBe('kokoro');
      mockReady.add('es:piper:es_MX-claude-high'); // Piper is freed while Kokoro is chosen; here it is loaded again
      mockReady.add('es:piper:es_MX-ald-medium');
      m.noteNeuralTrouble('es', 'kokoro', 'slow');
      expect(m.getNeuralState().issues.es).toMatchObject({ engine: 'kokoro', kind: 'slow' });
      expect(m.neuralEngineFor('es')).toBe('piper'); // no ten-second wait on every speech
      jest.setSystemTime(Date.now() + 11 * 60 * 1000);
      expect(m.neuralEngineFor('es')).toBe('kokoro'); // tried again later
      await m.setNeuralEngine('es', 'piper');
      expect(m.getNeuralState().issues.es).toBeUndefined();
    } finally {
      jest.useRealTimers();
    }
  });

  it('Kokoro chosen but its download was cut off: Piper is loaded in its place at the first use, and the phone is not needed', async () => {
    for (const key of PIPER_MODEL_KEYS) installModel(key);
    mockFs.set(`${TTS}/${NEURAL_MODELS.kokoro.dir}/half`, 'x'); // a folder without its .ok marker
    mockFs.set(`${TTS}/settings.json`, JSON.stringify({ enabled: true, engines: { es: 'kokoro', en: 'kokoro', hu: 'piper', de: 'piper' } }));
    const m = load();
    await m.startNeural();
    expect(m.neuralEngineFor('es')).toBeNull(); // the first use starts the load
    await flush();
    expect(m.neuralEngineFor('es')).toBe('piper');
    expect(mockLoaded.every(entry => entry.includes('es_MX'))).toBe(true);
  });

  it('an error counts only when it happens twice in a row, a slow engine at once, and an engine that spoke clears it', async () => {
    for (const key of [...PIPER_MODEL_KEYS, 'kokoro']) installModel(key);
    mockFs.set(`${TTS}/settings.json`, JSON.stringify({ enabled: true, engines: { es: 'kokoro', en: 'piper', hu: 'piper', de: 'piper' } }));
    const m = load();
    await m.startNeural();
    m.noteNeuralTrouble('es', 'kokoro', 'failed');
    expect(m.getNeuralState().issues.es).toBeUndefined(); // one-off
    m.noteNeuralOk('es', 'kokoro');
    m.noteNeuralTrouble('es', 'kokoro', 'failed');
    expect(m.getNeuralState().issues.es).toBeUndefined(); // the counter was reset by the success
    m.noteNeuralTrouble('es', 'kokoro', 'failed');
    expect(m.getNeuralState().issues.es).toMatchObject({ kind: 'failed' });
    m.noteNeuralOk('es', 'kokoro');
    expect(m.getNeuralState().issues.es).toBeUndefined(); // recovered: no stale warning
    m.noteNeuralTrouble('es', 'kokoro', 'slow');
    expect(m.getNeuralState().issues.es).toMatchObject({ kind: 'slow' });
  });

  it('the other engine is a fallback only when it is already loaded, and asking never starts a load', async () => {
    for (const key of [...PIPER_MODEL_KEYS, 'kokoro']) installModel(key);
    mockFs.set(`${TTS}/settings.json`, JSON.stringify({ enabled: true, engines: { es: 'kokoro', en: 'kokoro', hu: 'piper', de: 'piper' } }));
    const m = load();
    await m.startNeural();
    m.neuralEngineFor('es');
    await flush();
    const loadedBefore = mockLoaded.length;
    expect(m.neuralFallbackEngine('es', 'kokoro')).toBeNull(); // Piper is installed but not loaded: the phone speaks
    await flush();
    expect(mockLoaded).toHaveLength(loadedBefore);
    mockReady.add('es:piper:es_MX-claude-high');
    mockReady.add('es:piper:es_MX-ald-medium');
    expect(m.neuralFallbackEngine('es', 'kokoro')).toBe('piper'); // loaded already: the hand-over is immediate
    expect(mockLoaded).toHaveLength(loadedBefore);
  });

  it('the two languages of the learner stay loaded side by side: 30 word cards load two voices, once', async () => {
    for (const key of PIPER_MODEL_KEYS) installModel(key);
    const m = load();
    await m.startNeural();
    for (let card = 0; card < 30; card += 1) {
      m.neuralEngineFor('en');
      await flush();
      m.neuralEngineFor('es');
      await flush();
    }
    expect(mockLoaded.map(x => x.split('@')[0])).toEqual(['en:en_US-kristin-medium', 'es:es_MX-claude-high']);
    expect(mockVoiceReleased).toEqual([]);
    expect(m.neuralEngineFor('en')).toBe('piper');
    expect(m.neuralEngineFor('es')).toBe('piper');
  });

  it('a fourth voice takes the place of the longest unused one, at its second ask in a row while that one is in use', async () => {
    for (const key of PIPER_MODEL_KEYS) installModel(key);
    const m = load();
    await m.startNeural();
    m.neuralEngineFor('en');
    await flush();
    m.neuralEngineFor('es');
    await flush();
    m.neuralEngineFor('de');
    await flush();
    m.neuralEngineFor('hu');
    await flush();
    expect(mockVoiceReleased).toEqual([]);
    m.neuralEngineFor('hu');
    await flush();
    expect(mockVoiceReleased).toEqual(['en:piper']);
    expect(m.neuralEngineFor('hu')).toBe('piper');
    expect(m.neuralEngineFor('es')).toBe('piper');
  });

  it('two Kokoro languages by turns: the first keeps the only place, they do not push each other out at every speech', async () => {
    for (const key of [...PIPER_MODEL_KEYS, 'kokoro']) installModel(key);
    mockFs.set(`${TTS}/settings.json`, JSON.stringify({ enabled: true, engines: { es: 'kokoro', en: 'kokoro', hu: 'piper', de: 'piper' } }));
    const m = load();
    await m.startNeural();
    for (let card = 0; card < 10; card += 1) {
      m.neuralEngineFor('es');
      await flush();
      m.neuralEngineFor('en');
      await flush();
    }
    expect(mockLoaded).toHaveLength(1);
    expect(m.neuralEngineFor('es')).toBe('kokoro');
  });

  it('the other person of a language (the practice exam) loads when a text needs them', async () => {
    for (const key of PIPER_MODEL_KEYS) installModel(key);
    const m = load();
    await m.startNeural();
    m.neuralEngineFor('es');
    await flush();
    expect(m.neuralEngineFor('es', 'm')).toBeNull();
    await flush();
    expect(m.neuralEngineFor('es', 'm')).toBe('piper');
    expect(m.neuralEngineFor('es', 'f')).toBe('piper');
  });

  it('trouble of the stand-in engine is not reported as the chosen voice, and Hungarian has no fallback', async () => {
    for (const key of PIPER_MODEL_KEYS) installModel(key);
    const m = load();
    await m.startNeural();
    m.noteNeuralTrouble('es', 'kokoro', 'failed'); // Piper is chosen
    expect(m.getNeuralState().issues.es).toBeUndefined();
    expect(m.neuralFallbackEngine('hu', 'piper')).toBeNull();
  });

  it('a download that ran lets the failed language try again at its next use', async () => {
    for (const key of PIPER_MODEL_KEYS) installModel(key);
    mockFailLoad.add('es_MX-claude-high');
    const m = load();
    await m.startNeural();
    m.neuralEngineFor('es');
    await flush();
    mockFailLoad.clear();
    mockFs.delete(`${TTS}/kimacha-tts-pack-v2.ok`);
    await m.downloadNeural(ALL); // the pack is missing, so something is fetched
    m.neuralEngineFor('es');
    await flush();
    expect(m.neuralEngineFor('es')).toBe('piper');
  });

  it('the saved switch and choices come back after a restart', async () => {
    mockFs.set(`${TTS}/settings.json`, JSON.stringify({ enabled: false, engines: { es: 'kokoro', en: 'piper', hu: 'kokoro', de: 'kokoro' } }));
    const m = load();
    await m.startNeural();
    expect(m.getNeuralState().enabled).toBe(false);
    expect(m.getNeuralState().engines).toEqual({ es: 'kokoro', en: 'piper', hu: 'piper', de: 'piper' });
  });
});

// Settings -> Voice: the chosen person per language is kept in settings.json next to the switch and the engines.
describe('better voice: the chosen speaker', () => {
  type Prefs = typeof import('../voicePreference');
  const loadBoth = (): { m: Models; prefs: Prefs } => {
    let both!: { m: Models; prefs: Prefs };
    jest.isolateModules(() => {
      jest.replaceProperty(require('react-native').Platform, 'OS', 'android');
      both = { m: require('../neuralModels'), prefs: require('../voicePreference') };
    });
    return both;
  };
  const saved = () => JSON.parse(mockFs.get(`${TTS}/settings.json`) as string);

  it('starts on the female voice everywhere, also from a settings file written before the choice existed', async () => {
    mockFs.set(`${TTS}/settings.json`, JSON.stringify({ enabled: true, engines: { es: 'piper', en: 'piper', hu: 'piper' } }));
    const { m, prefs } = loadBoth();
    await m.startNeural();
    expect(prefs.getSpeakerChoices()).toEqual({ es: 'f', en: 'f', hu: 'f', de: 'f' });
    expect(prefs.preferredGender('es')).toBe('f');
  });

  it('a choice is saved with the switch and the engines, and comes back after a restart', async () => {
    const first = loadBoth();
    await first.m.startNeural();
    first.m.setNeuralSpeaker('es', 'm');
    first.m.setNeuralSpeaker('hu', 'f');
    await flush();
    expect(first.prefs.preferredGender('es')).toBe('m');
    expect(saved()).toEqual({ enabled: true, engines: { es: 'piper', en: 'piper', hu: 'piper', de: 'piper' }, speakers: { es: 'm', en: 'f', hu: 'f', de: 'f' } });

    const second = loadBoth(); // the app restarted: a fresh module registry reads the file
    await second.m.startNeural();
    expect(second.prefs.getSpeakerChoices()).toEqual({ es: 'm', en: 'f', hu: 'f', de: 'f' });
    expect(second.prefs.preferredGender('hu')).toBe('f');
  });

  it('the female voice again is saved, an unchanged choice writes nothing, and the other settings are kept', async () => {
    mockFs.set(`${TTS}/settings.json`, JSON.stringify({ enabled: false, engines: { es: 'kokoro', en: 'piper', hu: 'piper' }, speakers: { es: 'm', en: 'f', hu: 'f' } }));
    const { m, prefs } = loadBoth();
    await m.startNeural();
    m.setNeuralSpeaker('es', 'f');
    await flush();
    expect(saved()).toEqual({ enabled: false, engines: { es: 'kokoro', en: 'piper', hu: 'piper', de: 'piper' }, speakers: { es: 'f', en: 'f', hu: 'f', de: 'f' } });
    mockFs.set(`${TTS}/settings.json`, 'untouched');
    m.setNeuralSpeaker('es', 'f');
    await flush();
    expect(mockFs.get(`${TTS}/settings.json`)).toBe('untouched');
    expect(prefs.preferredGender('en')).toBe('f');
  });

  it('a damaged value in the file is the female voice, not a crash', async () => {
    mockFs.set(`${TTS}/settings.json`, JSON.stringify({ enabled: true, engines: {}, speakers: { es: 'x', en: 3, hu: 'm' } }));
    const { m, prefs } = loadBoth();
    await m.startNeural();
    expect(prefs.getSpeakerChoices()).toEqual({ es: 'f', en: 'f', hu: 'm', de: 'f' });
  });

  it("an old settings file with speakers 'auto' and fastFallback loads as the female voice; the field is not written back", async () => {
    mockFs.set(`${TTS}/settings.json`, JSON.stringify({ enabled: true, engines: { es: 'piper', en: 'piper', hu: 'piper' }, speakers: { es: 'auto' }, fastFallback: true }));
    const { m, prefs } = loadBoth();
    await m.startNeural();
    expect(prefs.getSpeakerChoices().es).toBe('f');
    m.setNeuralSpeaker('es', 'm');
    await flush();
    expect(saved()).not.toHaveProperty('fastFallback');
    expect(saved().speakers.es).toBe('m');
  });

  it('chosenNeuralEngine follows the engine of the language', async () => {
    mockFs.set(`${TTS}/settings.json`, JSON.stringify({ enabled: true, engines: { es: 'kokoro', en: 'piper', hu: 'piper' } }));
    const { m } = loadBoth();
    await m.startNeural();
    expect(m.chosenNeuralEngine('es')).toBe('kokoro');
    expect(m.chosenNeuralEngine('en')).toBe('piper');
    expect(m.chosenNeuralEngine('hu')).toBe('piper');
  });
});

describe('better voice: download', () => {
  it('fetches the word pack first, then the six Piper models and the sentence pack last, extracts each into the right folder and marks it installed', async () => {
    const m = load();
    await m.startNeural();
    await m.downloadNeural(ALL);
    expect(mockDownloads.map(d => d.url)[0]).toContain('kimacha-tts-pack-v2.tar.bz2');
    expect(mockDownloads).toHaveLength(2 + PIPER_MODEL_KEYS.length);
    expect(mockDownloads[mockDownloads.length - 1].url).toContain('kimacha-tts-sentences-v7.tar.bz2');
    expect(mockDownloads.some(d => d.url.includes('kokoro'))).toBe(false);
    expect(mockExtracted.find(e => e.id === PACK_KEY)?.target).toBe(`${TTS}/kimacha-tts-pack-v2`);
    expect(mockExtracted.find(e => e.id === SENTENCES_KEY)?.target).toBe(`${TTS}/kimacha-tts-sentences-v3`);
    expect(mockExtracted.find(e => e.id === 'es_MX-claude-high')?.target).toBe(TTS);
    const s = m.getNeuralState();
    expect(s.download).toEqual({ running: false, percent: 100, phase: 'download', failed: [] });
    expect([PACK_KEY, SENTENCES_KEY, ...PIPER_MODEL_KEYS].every(key => s.installed[key])).toBe(true);
    expect([...mockFs.keys()].some(k => k.includes('/dl/') && !k.endsWith('.dir'))).toBe(false); // no archive left behind
    expect(m.neuralPackFile('es', 'el perro')).toBe(`${TTS}/kimacha-tts-pack-v2/es/27956ac4.mp3`);
    expect(m.neuralPackFile('es', 'la casa')).toBeNull();
    expect(m.neuralSentenceFile('es', SENTENCE, 'f')).toBe(`${TTS}/kimacha-tts-sentences-v3/es/f/aaaaaaaa.mp3`);
    expect(m.neuralEngineFor('en')).toBeNull(); // the first ask loads the language
    await flush();
    expect(m.neuralEngineFor('en')).toBe('piper');
  });

  it('the pack answering 404 is a failure of the pack only: the models still install', async () => {
    mockStatusFor['https://github.com/Kalmi91/kimacha/releases/download/tts-pack-v2/kimacha-tts-pack-v2.tar.bz2'] = 404;
    const m = load();
    await m.startNeural();
    await m.downloadNeural(ALL);
    const s = m.getNeuralState();
    expect(s.download.failed).toEqual([PACK_KEY]);
    expect(s.download.running).toBe(false);
    expect(s.installed[PACK_KEY]).toBe(false);
    expect(PIPER_MODEL_KEYS.every(key => s.installed[key])).toBe(true);
    expect(m.neuralPackFile('es', 'el perro')).toBeNull();
    expect([...mockFs.keys()].some(k => k.includes('/dl/') && !k.endsWith('.dir'))).toBe(false);
  });

  it('an extraction that fails leaves no marker and no half folder, and the next run fetches only that model', async () => {
    mockFailExtract.add('hu_HU-imre-medium');
    const m = load();
    await m.startNeural();
    await m.downloadNeural(ALL);
    expect(m.getNeuralState().download.failed).toEqual(['hu_HU-imre-medium']);
    expect(m.getNeuralState().installed['hu_HU-imre-medium']).toBe(false);
    expect(under(`${TTS}/${NEURAL_MODELS['hu_HU-imre-medium'].dir}`)).toEqual([]);
    mockFailExtract.clear();
    mockDownloads.length = 0;
    await m.downloadNeural(ALL);
    expect(mockDownloads).toHaveLength(1);
    expect(mockDownloads[0].url).toContain('hu_HU-imre-medium');
    expect(m.getNeuralState().download.failed).toEqual([]);
  });

  it('an extraction that came back paused (success false, no throw) leaves no marker and no half folder', async () => {
    mockPauseExtract.add('en_US-john-medium');
    const m = load();
    await m.startNeural();
    await m.downloadNeural(ALL);
    expect(m.getNeuralState().download.failed).toEqual(['en_US-john-medium']);
    expect(m.getNeuralState().installed['en_US-john-medium']).toBe(false);
    expect(mockFs.has(`${TTS}/${NEURAL_MODELS['en_US-john-medium'].dir}.ok`)).toBe(false);
    expect(under(`${TTS}/${NEURAL_MODELS['en_US-john-medium'].dir}`)).toEqual([]);
    expect(m.getNeuralState().installed['en_US-kristin-medium']).toBe(true); // the others went on
  });

  it('nothing missing means nothing to download', async () => {
    for (const key of PIPER_MODEL_KEYS) installModel(key);
    mockFs.set(`${TTS}/kimacha-tts-pack-v2.ok`, '1');
    installSentences();
    const m = load();
    await m.startNeural();
    await m.downloadNeural(ALL);
    expect(mockDownloads).toHaveLength(0);
  });

  it('the sentence pack answering 404 fails only itself: the word pack, the models and the engines are fine', async () => {
    mockStatusFor['https://github.com/Kalmi91/kimacha/releases/download/tts-sentences-v7/kimacha-tts-sentences-v7.tar.bz2'] = 404;
    const m = load();
    await m.startNeural();
    await m.downloadNeural(ALL);
    const s = m.getNeuralState();
    expect(s.download.failed).toEqual([SENTENCES_KEY]);
    expect(s.installed[SENTENCES_KEY]).toBe(false);
    expect([PACK_KEY, ...PIPER_MODEL_KEYS].every(key => s.installed[key])).toBe(true);
    expect(m.neuralSentenceFile('es', SENTENCE, 'f')).toBeNull();
    expect(m.neuralPackFile('es', 'el perro')).toBe(`${TTS}/kimacha-tts-pack-v2/es/27956ac4.mp3`);
    expect(m.neuralEngineFor('es')).toBeNull(); // the first ask loads the language
    await flush();
    expect(m.neuralEngineFor('es')).toBe('piper');
    expect([...mockFs.keys()].some(k => k.includes('/dl/') && !k.endsWith('.dir'))).toBe(false);
  });

  it('a sentence pack whose extraction fails leaves no marker and no folder, and the next run fetches only it', async () => {
    mockFailExtract.add(SENTENCES_KEY);
    const m = load();
    await m.startNeural();
    await m.downloadNeural(ALL);
    expect(m.getNeuralState().download.failed).toEqual([SENTENCES_KEY]);
    expect(under(`${TTS}/kimacha-tts-sentences-v3`)).toEqual([]);
    mockFailExtract.clear();
    mockDownloads.length = 0;
    await m.downloadNeural(ALL);
    expect(mockDownloads.map(d => d.url)).toEqual([expect.stringContaining('kimacha-tts-sentences-v7')]);
    expect(m.neuralSentenceFile('es', SENTENCE, 'm')).toBe(`${TTS}/kimacha-tts-sentences-v3/es/m/bbbbbbbb.mp3`);
  });

  it('an installed sentence pack is found at the next start: the speaker decides, no gender means the hash gender', async () => {
    installSentences();
    const m = load();
    await m.startNeural();
    expect(m.neuralSentenceFile('es', SENTENCE, 'f')).toBe(`${TTS}/kimacha-tts-sentences-v3/es/f/aaaaaaaa.mp3`);
    expect(m.neuralSentenceFile('es', SENTENCE, 'm')).toBe(`${TTS}/kimacha-tts-sentences-v3/es/m/bbbbbbbb.mp3`);
    expect(m.neuralSentenceFile('es', SENTENCE)).toBe(`${TTS}/kimacha-tts-sentences-v3/es/${HASH_GENDER}/${HASH_GENDER === 'f' ? 'aaaaaaaa' : 'bbbbbbbb'}.mp3`);
    expect(m.neuralSentenceFile('es', 'Otra oración.', 'f')).toBeNull();
    expect(m.neuralSentenceFile('hu', SENTENCE, 'f')).toBeNull();
  });

  it('a sentence pack with an unreadable index is just absent: the word pack still works', async () => {
    mockFs.set(`${TTS}/kimacha-tts-pack-v2/index.json`, JSON.stringify({ version: 1, engine: 'x', files: { es: { 'el perro': 'es/a.mp3' } } }));
    mockFs.set(`${TTS}/kimacha-tts-pack-v2.ok`, '1');
    mockFs.set(`${TTS}/kimacha-tts-sentences-v3/index.json`, '{not json');
    mockFs.set(`${TTS}/kimacha-tts-sentences-v3.ok`, '1');
    const m = load();
    await m.startNeural();
    expect(m.neuralSentenceFile('es', SENTENCE, 'f')).toBeNull();
    expect(m.neuralPackFile('es', 'el perro')).toBe(`${TTS}/kimacha-tts-pack-v2/es/a.mp3`);
  });

  it('a phone that has only the v1 packs keeps speaking from them (old keys) until the current packs are installed', async () => {
    mockFs.set(`${TTS}/kimacha-tts-pack-v1/index.json`, JSON.stringify({ version: 1, engine: 'x', files: { es: { 'el perro': 'es/27956ac4.mp3' } } }));
    mockFs.set(`${TTS}/kimacha-tts-pack-v1.ok`, '1');
    mockFs.set(`${TTS}/kimacha-tts-sentences-v1/index.json`, JSON.stringify(SENTENCE_INDEX));
    mockFs.set(`${TTS}/kimacha-tts-sentences-v1.ok`, '1');
    const m = load();
    await m.startNeural();
    expect(m.neuralPackFile('es', 'el perro')).toBe(`${TTS}/kimacha-tts-pack-v1/es/27956ac4.mp3`);
    expect(m.neuralSentenceFile('es', SENTENCE, 'f')).toBe(`${TTS}/kimacha-tts-sentences-v1/es/f/aaaaaaaa.mp3`);
    // the current items are still missing, so they are fetched
    expect(m.getNeuralState().installed[PACK_KEY]).toBe(false);
  });

  it('a phone with only sentence v2 installed keeps reading it until v3 is installed', async () => {
    mockFs.set(`${TTS}/kimacha-tts-sentences-v2/index.json`, JSON.stringify(SENTENCE_INDEX));
    mockFs.set(`${TTS}/kimacha-tts-sentences-v2.ok`, '1');
    mockFs.set(`${TTS}/kimacha-tts-sentences-v3/index.json`, '{}'); // unfinished download, no marker
    const m = load();
    await m.startNeural();
    expect(m.getNeuralState().installed[SENTENCES_KEY]).toBe(false);
    expect(m.neuralSentenceFile('es', SENTENCE, 'f')).toBe(`${TTS}/kimacha-tts-sentences-v2/es/f/aaaaaaaa.mp3`);
    expect(m.neuralSentenceFile('es', SENTENCE, 'm')).toBe(`${TTS}/kimacha-tts-sentences-v2/es/m/bbbbbbbb.mp3`);
    expect(mockFs.has(`${TTS}/kimacha-tts-sentences-v2.ok`)).toBe(true);
    expect(mockDownloads).toEqual([]);
  });

  it('sentence v2 is read before v1 when both legacy markers exist', async () => {
    for (const dir of ['kimacha-tts-sentences-v1', 'kimacha-tts-sentences-v2']) {
      mockFs.set(`${TTS}/${dir}/index.json`, JSON.stringify(SENTENCE_INDEX));
      mockFs.set(`${TTS}/${dir}.ok`, '1');
    }
    const m = load();
    await m.startNeural();
    expect(m.neuralSentenceFile('es', SENTENCE, 'f')).toBe(`${TTS}/kimacha-tts-sentences-v2/es/f/aaaaaaaa.mp3`);
    expect(mockFs.has(`${TTS}/kimacha-tts-sentences-v1.ok`)).toBe(true);
    expect(mockFs.has(`${TTS}/kimacha-tts-sentences-v2.ok`)).toBe(true);
  });

  it('legacy-sentences is true when only the sentence v2 marker exists', async () => {
    mockFs.set(`${TTS}/kimacha-tts-sentences-v2.ok`, '1');
    const m = load();
    await m.startNeural();
    expect(m.getNeuralState().installed['legacy-sentences']).toBe(true);
    expect(m.getNeuralState().installed[SENTENCES_KEY]).toBe(false);
  });

  it('the v2 pack is read once it is installed, even when the v1 folder is still there', async () => {
    mockFs.set(`${TTS}/kimacha-tts-pack-v1/index.json`, JSON.stringify({ version: 1, engine: 'x', files: { es: { 'el perro': 'es/old.mp3' } } }));
    mockFs.set(`${TTS}/kimacha-tts-pack-v1.ok`, '1');
    mockFs.set(`${TTS}/kimacha-tts-pack-v2/index.json`, JSON.stringify({ version: 2, engine: 'x', files: { es: { 'f|el perro': 'es/f/new.mp3', 'm|el perro': 'es/m/new.mp3' } } }));
    mockFs.set(`${TTS}/kimacha-tts-pack-v2.ok`, '1');
    const m = load();
    await m.startNeural();
    expect(m.neuralPackFile('es', 'el perro', 'm')).toBe(`${TTS}/kimacha-tts-pack-v2/es/m/new.mp3`);
    expect(m.neuralPackFile('es', 'el perro', 'f')).toBe(`${TTS}/kimacha-tts-pack-v2/es/f/new.mp3`);
  });

  it('the switch off silences the sentence pack too', async () => {
    installSentences();
    const m = load();
    await m.startNeural();
    expect(m.neuralSentenceFile('es', SENTENCE, 'f')).not.toBeNull();
    await m.setNeuralEnabled(false);
    expect(m.neuralSentenceFile('es', SENTENCE, 'f')).toBeNull();
  });
});

describe('better voice: recordings housekeeping (EJSZAKA E101 review)', () => {
  it.each(['startup', 'download'])('sentence v3 removes both legacy folders and markers after %s', async mode => {
    for (const dir of ['kimacha-tts-sentences-v2', 'kimacha-tts-sentences-v1']) {
      mockFs.set(`${TTS}/${dir}/index.json`, JSON.stringify(SENTENCE_INDEX));
      mockFs.set(`${TTS}/${dir}/es/f/aaaaaaaa.mp3`, 'audio');
      mockFs.set(`${TTS}/${dir}.ok`, '1');
    }
    if (mode === 'startup') installSentences();
    const m = load();
    await m.startNeural();
    if (mode === 'download') {
      expect(m.neuralSentenceFile('es', SENTENCE, 'f')).toBe(`${TTS}/kimacha-tts-sentences-v2/es/f/aaaaaaaa.mp3`);
      await m.downloadNeural([SENTENCES_KEY]);
    }
    for (const dir of ['kimacha-tts-sentences-v2', 'kimacha-tts-sentences-v1']) {
      expect(under(`${TTS}/${dir}`)).toEqual([]);
      expect(mockFs.has(`${TTS}/${dir}.ok`)).toBe(false);
    }
    expect(m.getNeuralState().installed['legacy-sentences']).toBe(false);
    expect(m.getNeuralState().installed[SENTENCES_KEY]).toBe(true);
    expect(m.neuralSentenceFile('es', SENTENCE, 'f')).toBe(`${TTS}/kimacha-tts-sentences-v3/es/f/aaaaaaaa.mp3`);
  });

  it('the first download of the better voice fetches the voice models only, never a pack', async () => {
    const m = load();
    await m.startNeural();
    await m.downloadNeural();
    expect(mockDownloads).toHaveLength(PIPER_MODEL_KEYS.length);
    expect(mockDownloads.some(d => d.url.includes('tts-pack') || d.url.includes('tts-sentences'))).toBe(false);
    expect(m.getNeuralState().installed[PACK_KEY]).toBe(false);
  });

  it('a verified v2 pack deletes its v1 folder and marker, the sentence v1 pack stays until v3 is in', async () => {
    for (const key of PIPER_MODEL_KEYS) installModel(key);
    mockFs.set(`${TTS}/kimacha-tts-pack-v1/index.json`, '{}');
    mockFs.set(`${TTS}/kimacha-tts-pack-v1.ok`, '1');
    mockFs.set(`${TTS}/kimacha-tts-sentences-v1/index.json`, JSON.stringify(SENTENCE_INDEX));
    mockFs.set(`${TTS}/kimacha-tts-sentences-v1.ok`, '1');
    mockFs.set(`${TTS}/kimacha-tts-pack-v2/index.json`, JSON.stringify({ version: 2, engine: 'x', files: { es: { 'f|el perro': 'es/f/a.mp3' } } }));
    mockFs.set(`${TTS}/kimacha-tts-pack-v2.ok`, '1');
    const m = load();
    await m.startNeural();
    expect(under(`${TTS}/kimacha-tts-pack-v1`)).toEqual([]);
    expect(mockFs.has(`${TTS}/kimacha-tts-pack-v1.ok`)).toBe(false);
    expect(mockFs.has(`${TTS}/kimacha-tts-sentences-v1.ok`)).toBe(true);
    expect(m.getNeuralState().installed['legacy-pack']).toBe(false);
    expect(m.getNeuralState().installed['legacy-sentences']).toBe(true);
    expect(m.neuralPackFile('es', 'el perro', 'f')).toBe(`${TTS}/kimacha-tts-pack-v2/es/f/a.mp3`);
  });

  it('a recordings download that finishes removes the v1 folders; one that fails leaves them', async () => {
    for (const key of PIPER_MODEL_KEYS) installModel(key);
    for (const dir of ['kimacha-tts-pack-v1', 'kimacha-tts-sentences-v1']) {
      mockFs.set(`${TTS}/${dir}/index.json`, JSON.stringify(SENTENCE_INDEX));
      mockFs.set(`${TTS}/${dir}.ok`, '1');
    }
    mockStatusFor['https://github.com/Kalmi91/kimacha/releases/download/tts-sentences-v7/kimacha-tts-sentences-v7.tar.bz2'] = 404;
    const m = load();
    await m.startNeural();
    await m.downloadNeural([PACK_KEY, SENTENCES_KEY]);
    expect(mockFs.has(`${TTS}/kimacha-tts-pack-v1.ok`)).toBe(false); // its v2 is in
    expect(mockFs.has(`${TTS}/kimacha-tts-sentences-v1.ok`)).toBe(true); // its v3 failed: v1 keeps playing
    expect(m.neuralSentenceFile('es', SENTENCE, 'f')).toBe(`${TTS}/kimacha-tts-sentences-v1/es/f/aaaaaaaa.mp3`);
  });

  it('with too little free space no recordings download starts and the state says how much is needed', async () => {
    for (const key of PIPER_MODEL_KEYS) installModel(key);
    mockFree = 500e6;
    try {
      const m = load();
      await m.startNeural();
      await m.downloadNeural([PACK_KEY, SENTENCES_KEY]);
      expect(mockDownloads).toHaveLength(0);
      const need = packSpaceNeeded([PACK_KEY, SENTENCES_KEY]);
      expect(m.getNeuralState().download).toEqual({ running: false, percent: 0, phase: 'download', failed: [], lowSpace: need });
      expect(need).toBeGreaterThan(PACK_BYTES + SENTENCE_PACK_BYTES);
      mockFree = 1e13;
      await m.downloadNeural([PACK_KEY, SENTENCES_KEY]);
      expect(mockDownloads).toHaveLength(2);
      expect(m.getNeuralState().download.lowSpace).toBeUndefined();
    } finally {
      mockFree = 1e13;
    }
  });

  it('the voice models do not need the recordings space', async () => {
    mockFree = 100e6;
    try {
      const m = load();
      await m.startNeural();
      await m.downloadNeural();
      expect(mockDownloads).toHaveLength(PIPER_MODEL_KEYS.length);
    } finally {
      mockFree = 1e13;
    }
  });
});

describe('better voice: nothing downloads by itself (EJSZAKA E101, Kálmán: "nekem kelljen feltenni")', () => {
  const installV1 = () => {
    for (const key of PIPER_MODEL_KEYS) installModel(key);
    mockFs.set(`${TTS}/kimacha-tts-pack-v1/index.json`, JSON.stringify({ version: 1, engine: 'x', files: { es: { 'el perro': 'es/27956ac4.mp3' } } }));
    mockFs.set(`${TTS}/kimacha-tts-pack-v1.ok`, '1');
    mockFs.set(`${TTS}/kimacha-tts-sentences-v1/index.json`, JSON.stringify(SENTENCE_INDEX));
    mockFs.set(`${TTS}/kimacha-tts-sentences-v1.ok`, '1');
  };

  it('launching (and using) the app with the v1 packs starts no download and keeps playing v1', async () => {
    installV1();
    const m = load();
    await m.startNeural();
    m.neuralEngineFor('es');
    await flush();
    expect(mockDownloads).toEqual([]);
    expect(m.getNeuralState().download.running).toBe(false);
    expect(m.getNeuralState().installed.pack).toBe(false);
    expect(m.getNeuralState().installed['legacy-pack']).toBe(true);
    expect(m.neuralPackFile('es', 'el perro')).toBe(`${TTS}/kimacha-tts-pack-v1/es/27956ac4.mp3`);
  });

  it('choosing Kokoro with only the v1 packs fetches the Kokoro model and no pack', async () => {
    installV1();
    const m = load();
    await m.startNeural();
    await m.setNeuralEngine('es', 'kokoro');
    expect(mockDownloads.map(d => d.url)).toEqual([NEURAL_MODELS.kokoro.archive]);
    expect(m.getNeuralState().installed.pack).toBe(false);
  });

  it('a failed recordings download (the recordings row) leaves the v1 packs playing', async () => {
    installV1();
    mockStatusFor['https://github.com/Kalmi91/kimacha/releases/download/tts-pack-v2/kimacha-tts-pack-v2.tar.bz2'] = 404;
    mockStatusFor['https://github.com/Kalmi91/kimacha/releases/download/tts-sentences-v7/kimacha-tts-sentences-v7.tar.bz2'] = 404;
    const m = load();
    await m.startNeural();
    await m.downloadNeural([PACK_KEY, SENTENCES_KEY]);
    expect(m.getNeuralState().download.failed).toEqual([PACK_KEY, SENTENCES_KEY]);
    expect(m.neuralPackFile('es', 'el perro')).toBe(`${TTS}/kimacha-tts-pack-v1/es/27956ac4.mp3`);
    expect(m.neuralSentenceFile('es', SENTENCE, 'f')).toBe(`${TTS}/kimacha-tts-sentences-v1/es/f/aaaaaaaa.mp3`);
  });
});

describe('better voice: switch and engine choice', () => {
  it('choosing Kokoro for a language downloads the Kokoro model once, saves the choice, and Piper speaks until it is loaded', async () => {
    for (const key of PIPER_MODEL_KEYS) installModel(key);
    mockFs.set(`${TTS}/kimacha-tts-pack-v2.ok`, '1');
    installSentences();
    const m = load();
    await m.startNeural();
    m.neuralEngineFor('es');
    m.neuralEngineFor('en');
    await flush();
    await m.setNeuralEngine('es', 'kokoro');
    expect(mockDownloads.map(d => d.url)).toEqual([NEURAL_MODELS.kokoro.archive]);
    expect(m.getNeuralState().engines.es).toBe('kokoro');
    expect(JSON.parse(mockFs.get(`${TTS}/settings.json`) as string).engines.es).toBe('kokoro');
    await flush();
    expect(mockLoaded.some(x => x.startsWith('es:ef_dora@'))).toBe(true);
    expect(m.neuralEngineFor('es')).toBe('kokoro');
    expect(m.neuralEngineFor('en')).toBe('piper');
  });

  it('when the new engine is loaded the old one of that language is freed, and only of that language', async () => {
    for (const key of PIPER_MODEL_KEYS) installModel(key);
    installModel('kokoro');
    mockFs.set(`${TTS}/kimacha-tts-pack-v2.ok`, '1');
    installSentences();
    const m = load();
    await m.startNeural();
    m.neuralEngineFor('es');
    await flush();
    expect(mockVoiceReleased).toEqual([]);
    await m.setNeuralEngine('es', 'kokoro');
    await flush();
    expect(mockVoiceReleased).toEqual(['es:piper']);
    expect(m.neuralEngineFor('es')).toBe('kokoro');
    mockVoiceReleased.length = 0;
    await m.setNeuralEngine('es', 'piper');
    await flush();
    expect(mockVoiceReleased).toEqual(['es:kokoro']);
    expect(m.neuralEngineFor('es')).toBe('piper');
  });

  it('Hungarian cannot be switched to Kokoro, and an unchanged choice does nothing', async () => {
    const m = load();
    await m.startNeural();
    await m.setNeuralEngine('hu', 'kokoro');
    expect(m.getNeuralState().engines.hu).toBe('piper');
    await m.setNeuralEngine('es', 'piper');
    expect(mockDownloads).toHaveLength(0);
  });

  it('switching it off frees the engines and puts the phone back; on loads them again', async () => {
    for (const key of PIPER_MODEL_KEYS) installModel(key);
    mockFs.set(`${TTS}/kimacha-tts-pack-v2/index.json`, JSON.stringify({ version: 1, engine: 'x', files: { es: { 'el perro': 'es/a.mp3' } } }));
    mockFs.set(`${TTS}/kimacha-tts-pack-v2.ok`, '1');
    const m = load();
    await m.startNeural();
    m.neuralEngineFor('es');
    await flush();
    expect(m.neuralPackFile('es', 'el perro')).not.toBeNull();
    await m.setNeuralEnabled(false);
    expect(mockReleased).toBe(1);
    expect(m.neuralEngineFor('es')).toBeNull();
    expect(m.neuralPackFile('es', 'el perro')).toBeNull();
    expect(JSON.parse(mockFs.get(`${TTS}/settings.json`) as string).enabled).toBe(false);
    await m.setNeuralEnabled(true);
    expect(m.neuralEngineFor('es')).toBeNull(); // loads at its next use
    await flush();
    expect(m.neuralEngineFor('es')).toBe('piper');
    expect(m.neuralPackFile('es', 'el perro')).not.toBeNull();
  });

  it('Kokoro chosen but not loaded yet: the other engine speaks, and when none is ready the phone does', async () => {
    for (const key of PIPER_MODEL_KEYS) installModel(key);
    mockFs.set(`${TTS}/settings.json`, JSON.stringify({ enabled: true, engines: { es: 'kokoro', en: 'piper', hu: 'piper', de: 'piper' } }));
    const m = load();
    await m.startNeural();
    await flush();
    mockReady.clear(); // pretend the engines are not up
    expect(m.neuralEngineFor('es')).toBeNull();
    mockReady.add('es:piper:es_MX-claude-high');
    mockReady.add('es:piper:es_MX-ald-medium');
    expect(m.neuralEngineFor('es')).toBe('piper');
  });
});

describe('better voice: the word pack fix download', () => {
  const FIX_MARKER = `${TTS}/kimacha-tts-pack-v2/kimacha-tts-pack-v2-patch1.ok`;
  const installPack = () => {
    mockFs.set(`${TTS}/kimacha-tts-pack-v2/index.json`, JSON.stringify({ version: 1, engine: 'kokoro-v1.0', files: { es: { 'f|el perro': 'es/f/00a79fa8.mp3' } } }));
    mockFs.set(`${TTS}/kimacha-tts-pack-v2/es/f/00a79fa8.mp3`, 'old');
    mockFs.set(`${TTS}/kimacha-tts-pack-v2.ok`, '1');
  };

  it('the URL and size constants', () => {
    expect(PACK_FIX_URL).toBe('https://github.com/Kalmi91/kimacha/releases/download/tts-pack-v2-patch1/kimacha-tts-pack-v2-patch1.tar.bz2');
    expect(PACK_FIX_BYTES).toBeGreaterThan(0);
    expect(packSpaceNeeded([PACK_FIX_KEY])).toBeGreaterThan(PACK_FIX_BYTES);
  });

  it('installed means its marker is inside the installed word pack folder', async () => {
    installPack();
    let m = load();
    await m.startNeural();
    expect(m.getNeuralState().installed[PACK_KEY]).toBe(true);
    expect(m.getNeuralState().installed[PACK_FIX_KEY]).toBe(false);
    mockFs.set(FIX_MARKER, '{}');
    m = load();
    await m.startNeural();
    expect(m.getNeuralState().installed[PACK_FIX_KEY]).toBe(true);
    expect(mockDownloads).toHaveLength(0); // nothing at start
  });

  it('on a phone with the v2 pack the fix alone is fetched, extracted over the pack folder, and the pack stays', async () => {
    installPack();
    const m = load();
    await m.startNeural();
    await m.downloadNeural([PACK_KEY]);
    expect(mockDownloads).toHaveLength(0);
    await m.downloadNeural([PACK_FIX_KEY]);
    expect(mockDownloads.map(d => d.url)).toEqual([PACK_FIX_URL]);
    expect(mockExtracted).toEqual([{ id: PACK_FIX_KEY, target: `${TTS}/kimacha-tts-pack-v2` }]);
    expect(mockFs.get(`${TTS}/kimacha-tts-pack-v2/es/f/00a79fa8.mp3`)).toBe('boosted');
    expect(mockFs.has(`${TTS}/kimacha-tts-pack-v2/index.json`)).toBe(true);
    expect(m.getNeuralState().installed[PACK_KEY]).toBe(true);
    expect(m.getNeuralState().installed[PACK_FIX_KEY]).toBe(true);
    await m.downloadNeural([PACK_FIX_KEY]);
    expect(mockDownloads).toHaveLength(1);
  });

  it('in one call it comes after the word pack job', async () => {
    const m = load();
    await m.startNeural();
    await m.downloadNeural([PACK_KEY, PACK_FIX_KEY]);
    expect(mockDownloads.map(d => d.url)).toEqual([expect.stringContaining('kimacha-tts-pack-v2.tar.bz2'), PACK_FIX_URL]);
    expect(m.getNeuralState().installed[PACK_FIX_KEY]).toBe(true);
  });

  it('never without the word pack: not installed, or its own download failed', async () => {
    let m = load();
    await m.startNeural();
    await m.downloadNeural([PACK_FIX_KEY]);
    expect(mockDownloads).toHaveLength(0);
    mockStatusFor['https://github.com/Kalmi91/kimacha/releases/download/tts-pack-v2/kimacha-tts-pack-v2.tar.bz2'] = 404;
    m = load();
    await m.startNeural();
    await m.downloadNeural([PACK_KEY, PACK_FIX_KEY]);
    expect(mockDownloads.map(d => d.url)).toHaveLength(1);
    expect(m.getNeuralState().download.failed).toEqual([PACK_KEY]);
  });

  it('the voices download and the full set never fetch it', async () => {
    installPack();
    const m = load();
    await m.startNeural();
    await m.downloadNeural();
    expect(mockDownloads.some(d => d.url === PACK_FIX_URL)).toBe(false);
  });
});
