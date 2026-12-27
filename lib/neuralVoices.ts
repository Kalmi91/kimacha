// Voices, models and the word-pack key of the neural speech layer (no native imports: the web build
// and the jest tests use it as it is). The engine itself is lib/neuralTts.ts, the downloads are
// lib/neuralModels.ts. scripts/tts-pack.py (the word pack) follows the same contract: the same key, the
// same hash, the same voice order.
//
// Contract (PLAN-tts-1101): the word pack file of a card word is picked by
//   key  = text.trim().normalize('NFC')        (case and article stay: "el perro")
//   hash = FNV-1a 32 bit over the UTF-8 bytes of the key, 8 lowercase hex digits
//   voice = hash is even → voice 0, odd → voice 1 (of the language's pair below)
// The sentence engines (Piper / Kokoro) pick their voice with the same rule, so a word sounds the
// same whichever of the three levels (pack, engine, phone) happens to speak it.

export type NeuralLang = 'es' | 'en' | 'hu' | 'de';
export type NeuralEngine = 'piper' | 'kokoro';
export type VoiceGender = 'f' | 'm' | 'n';

// Languages that have a Piper voice only (no Kokoro voice): their engine is always Piper, no choice.
export const PIPER_ONLY_LANGS: readonly NeuralLang[] = ['hu', 'de'];
export const isPiperOnly = (lang: NeuralLang): boolean => PIPER_ONLY_LANGS.includes(lang);

export interface NeuralVoice {
  id: string;
  engine: NeuralEngine;
  /** Key of the model that holds the voice (NEURAL_MODELS). */
  model: string;
  /** Speaker id inside the model (Piper models have one speaker: 0). */
  sid: number;
  gender: 'f' | 'm';
}

// Kokoro speaker ids come from the model's own ONNX metadata (`speaker2id` of
// kokoro-int8-multi-lang-v1_0/model.int8.onnx, 54 voices, 24 kHz):
//   af_heart=3  am_michael=16  ef_dora=28  em_alex=29
export const KOKORO_VOICES: Record<'es' | 'en', [NeuralVoice, NeuralVoice]> = {
  es: [
    { id: 'ef_dora', engine: 'kokoro', model: 'kokoro', sid: 28, gender: 'f' },
    { id: 'em_alex', engine: 'kokoro', model: 'kokoro', sid: 29, gender: 'm' },
  ],
  en: [
    { id: 'af_heart', engine: 'kokoro', model: 'kokoro', sid: 3, gender: 'f' },
    { id: 'am_michael', engine: 'kokoro', model: 'kokoro', sid: 16, gender: 'm' },
  ],
};

// Piper (VITS) models have one speaker each, so a pair is two models. en kristin and john are public
// domain, hu berta and imre are CC0, de thorsten is CC0 and de kerstin is
// public domain (the MODEL_CARD of each archive). The gender of the two es_MX voices is not documented anywhere the
// model ships; it was measured on the emulator (fundamental frequency of the generated speech), see
// the PLAN-tts-1101 log.
export const PIPER_VOICES: Record<NeuralLang, [NeuralVoice, NeuralVoice]> = {
  es: [
    { id: 'es_MX-claude-high', engine: 'piper', model: 'es_MX-claude-high', sid: 0, gender: 'f' },
    { id: 'es_MX-ald-medium', engine: 'piper', model: 'es_MX-ald-medium', sid: 0, gender: 'm' },
  ],
  en: [
    { id: 'en_US-kristin-medium', engine: 'piper', model: 'en_US-kristin-medium', sid: 0, gender: 'f' },
    { id: 'en_US-john-medium', engine: 'piper', model: 'en_US-john-medium', sid: 0, gender: 'm' },
  ],
  hu: [
    { id: 'hu_HU-berta-medium', engine: 'piper', model: 'hu_HU-berta-medium', sid: 0, gender: 'f' },
    { id: 'hu_HU-imre-medium', engine: 'piper', model: 'hu_HU-imre-medium', sid: 0, gender: 'm' },
  ],
  de: [
    { id: 'de_DE-kerstin-low', engine: 'piper', model: 'de_DE-kerstin-low', sid: 0, gender: 'f' },
    { id: 'de_DE-thorsten-medium', engine: 'piper', model: 'de_DE-thorsten-medium', sid: 0, gender: 'm' },
  ],
};

export interface NeuralModel {
  key: string;
  engine: NeuralEngine;
  /** Folder the archive extracts into, under <files>/tts. */
  dir: string;
  archive: string;
  bytes: number;
}

const RELEASE = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models';
const piper = (key: string, bytes: number): NeuralModel => ({
  key,
  engine: 'piper',
  dir: `vits-piper-${key}-int8`,
  archive: `${RELEASE}/vits-piper-${key}-int8.tar.bz2`,
  bytes,
});

export const NEURAL_MODELS: Record<string, NeuralModel> = {
  kokoro: {
    key: 'kokoro',
    engine: 'kokoro',
    dir: 'kokoro-int8-multi-lang-v1_0',
    archive: `${RELEASE}/kokoro-int8-multi-lang-v1_0.tar.bz2`,
    bytes: 132353410,
  },
  'es_MX-claude-high': piper('es_MX-claude-high', 21216685),
  'es_MX-ald-medium': piper('es_MX-ald-medium', 21283187),
  'en_US-kristin-medium': piper('en_US-kristin-medium', 20882061),
  'en_US-john-medium': piper('en_US-john-medium', 20800096),
  'hu_HU-berta-medium': piper('hu_HU-berta-medium', 21072384),
  'hu_HU-imre-medium': piper('hu_HU-imre-medium', 21202370),
  'de_DE-kerstin-low': piper('de_DE-kerstin-low', 21174728),
  'de_DE-thorsten-medium': piper('de_DE-thorsten-medium', 20949833),
};

export const PIPER_MODEL_KEYS: string[] = Object.values(NEURAL_MODELS)
  .filter(m => m.engine === 'piper')
  .map(m => m.key);

// The word pack (scripts/tts-pack.py): a GitHub release asset of the app's own repo. v2 (EJSZAKA E101) holds every
// card word in both voices of the pair, keyed "<g>|key" like the sentence pack; v1 (tts-pack-v1, 119 608 678 bytes) had
// only each word's own hash voice under the plain key and stays readable (LEGACY_PACK_DIR). PACK_BYTES is the size
// as uploaded (packed 2026-11-05). The Settings label and the progress count it
// with the models.
export const PACK_KEY = 'pack';
export const PACK_BYTES = 269171160;
export const PACK_URL = 'https://github.com/Kalmi91/kimacha/releases/download/tts-pack-v2/kimacha-tts-pack-v2.tar.bz2';
export const PACK_DIR = 'kimacha-tts-pack-v2';
export const LEGACY_PACK_DIR = 'kimacha-tts-pack-v1';
// The word pack's fix download (scripts/tts-pack.py patch, 2026-12-08): the 585 Spanish clips whose first consonant was
// boosted (#307), in the pack's own layout plus the marker file below. It extracts INTO the installed PACK_DIR, over the
// old clips, and is installed when the marker is there. Not part of requiredItems/packItems: downloadNeural adds it after
// the word pack job, and only when the word pack is installed or fetched in the same call.
export const PACK_FIX_KEY = 'pack-fix';
export const PACK_FIX_BYTES = 3343523;
export const PACK_FIX_URL = 'https://github.com/Kalmi91/kimacha/releases/download/tts-pack-v2-patch1/kimacha-tts-pack-v2-patch1.tar.bz2';
export const PACK_FIX_MARKER = 'kimacha-tts-pack-v2-patch1.ok';
// state.installed keys of the legacy packs (not downloadable items: they only tell Settings that older recordings are in use)
export const LEGACY_PACK_KEY = 'legacy-pack';
export const LEGACY_SENTENCES_KEY = 'legacy-sentences';

// The sentence pack (scripts/tts-pack.py --set sentences, PLAN-fb1102 "Audio round B"): a second release asset with a
// Kokoro recording of the fixed sentences the screens speak, one per (speaker sex, sentence). Its index.json
// is { version, engine, files: { es: { "<g>|<key>": "es/<g>/<hash>.mp3" }, en: { ... } } }, g = f | m, key = packKey(text).
// An empty URL keeps today's behavior: the item is not required and nothing is downloaded.
// v3 (2026-11-17) re-records v2 with the deck sentences changed since v2; v2 and v1 stay readable
// (LEGACY_SENTENCE_PACK_DIRS). The size is the v6 archive's (v5 with the sentences corrected in the word check re-recorded), packed 2026-12-27.
export const SENTENCES_KEY = 'sentences';
export const SENTENCE_PACK_BYTES = 543413727;
export const SENTENCE_PACK_URL = 'https://github.com/Kalmi91/kimacha/releases/download/tts-sentences-v6/kimacha-tts-sentences-v6.tar.bz2';
export const SENTENCE_PACK_DIR = 'kimacha-tts-sentences-v3';
export const LEGACY_SENTENCE_PACK_DIRS = ['kimacha-tts-sentences-v2', 'kimacha-tts-sentences-v1'] as const;

// espeak-ng voice the Kokoro engine speaks each language with. es-419 is Latin-American Spanish and is
// in the espeak-ng data of the Kokoro archive (espeak-ng-data/lang/roa/es-419, checked 2026-11-02).
export const KOKORO_LANG_TAG: Record<'es' | 'en', string> = { es: 'es-419', en: 'en-us' };

export type EngineChoice = Record<NeuralLang, NeuralEngine>;
// Piper is the default (fast); Hungarian and German have no Kokoro voice, so they are always Piper.
export const DEFAULT_ENGINES: EngineChoice = { es: 'piper', en: 'piper', hu: 'piper', de: 'piper' };

export function normalizeEngines(raw: Partial<Record<NeuralLang, NeuralEngine>> | null | undefined): EngineChoice {
  return {
    es: raw?.es === 'kokoro' ? 'kokoro' : 'piper',
    en: raw?.en === 'kokoro' ? 'kokoro' : 'piper',
    hu: 'piper',
    de: 'piper',
  };
}

// Settings -> Voice: whose voice the learner wants per language. One voice per language (Kálmán 2026-11-17): 'f' / 'm' =
// that person of the chosen engine speaks everything that has no explicit gender (lib/voicePreference.ts).
// Hungarian and German have Piper voices only, so they take part too.
export type SpeakerChoice = 'f' | 'm';
export type SpeakerChoices = Record<NeuralLang, SpeakerChoice>;
export const DEFAULT_SPEAKERS: SpeakerChoices = { es: 'f', en: 'f', hu: 'f', de: 'f' };

const speakerOf = (raw: unknown): SpeakerChoice => (raw === 'm' ? 'm' : 'f');

export function normalizeSpeakers(raw: Partial<Record<NeuralLang, unknown>> | null | undefined): SpeakerChoices {
  return { es: speakerOf(raw?.es), en: speakerOf(raw?.en), hu: speakerOf(raw?.hu), de: speakerOf(raw?.de) };
}

// A voice whose model name should not reach the screen gets its own display name.
const DISPLAY_NAMES: Record<string, string> = { 'es_MX-claude-high': 'Clara' };

// The person's first name, for Settings: "ef_dora" -> "Dora", "es_MX-ald-medium" -> "Ald", "es_MX-claude-high" -> "Clara".
export function voiceName(voice: NeuralVoice): string {
  const shown = DISPLAY_NAMES[voice.id];
  if (shown) return shown;
  const raw = (voice.engine === 'kokoro' ? voice.id.split('_').pop() : voice.id.split('-')[1]) ?? voice.id;
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function packKey(text: string): string {
  const trimmed = text.trim();
  return typeof trimmed.normalize === 'function' ? trimmed.normalize('NFC') : trimmed;
}

function utf8Bytes(text: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    let code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
        i += 1;
      }
    }
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code < 0x10000) {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    } else {
      bytes.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 0x3f), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return bytes;
}

// FNV-1a, 32 bit: offset 0x811c9dc5, prime 0x01000193.
export function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (const byte of utf8Bytes(text)) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export function packHash(text: string): string {
  return fnv1a(packKey(text)).toString(16).padStart(8, '0');
}

// 0 or 1: which voice of the language's pair speaks the text. `gender` (the practice exam's speakers:
// f / m) overrides the hash; 'n' or nothing keeps the hash.
export function voiceIndexFor(lang: NeuralLang, engine: NeuralEngine, text: string, gender?: VoiceGender): 0 | 1 {
  const pair = voicePair(lang, engine);
  if (gender === 'f' || gender === 'm') return pair[0].gender === gender ? 0 : 1;
  return fnv1a(packKey(text)) % 2 === 0 ? 0 : 1;
}

export function voicePair(lang: NeuralLang, engine: NeuralEngine): [NeuralVoice, NeuralVoice] {
  if (engine === 'kokoro' && !isPiperOnly(lang)) return KOKORO_VOICES[lang as 'es' | 'en'];
  return PIPER_VOICES[lang];
}

export function voiceFor(lang: NeuralLang, engine: NeuralEngine, text: string, gender?: VoiceGender): NeuralVoice {
  return voicePair(lang, engine)[voiceIndexFor(lang, engine, text, gender)];
}

// The models a language needs when it speaks with `engine`.
export function modelKeysFor(lang: NeuralLang, engine: NeuralEngine): string[] {
  return [...new Set(voicePair(lang, engine).map(v => v.model))];
}

// requiredItems is the full set (models and both recordings packs). The Settings download of the better voice
// itself fetches modelItems only; the recordings come from their own row (Kálmán: only his own tap installs them).
// What the better voice needs on the phone: the word pack, the eight Piper models (the default engine, and
// the only one of Hungarian and German), and the Kokoro model when a language chose Kokoro.
// The sentence pack comes last (a late or failed download of it never delays the voice) and only with a URL.
export function requiredItems(engines: EngineChoice, sentencePackUrl: string = SENTENCE_PACK_URL): string[] {
  const kokoro = engines.es === 'kokoro' || engines.en === 'kokoro';
  return [PACK_KEY, ...PIPER_MODEL_KEYS, ...(kokoro ? ['kokoro'] : []), ...(sentencePackUrl ? [SENTENCES_KEY] : [])];
}

// The voice models alone (no recordings): what picking an engine fetches, and what the "voice" part of Settings needs.
export function modelItems(engines: EngineChoice): string[] {
  return requiredItems(engines, '').filter(key => key !== PACK_KEY);
}

// The two recordings packs alone: only the Settings "Recordings" row fetches them on a phone that already has the voices.
export function packItems(sentencePackUrl: string = SENTENCE_PACK_URL): string[] {
  return [PACK_KEY, ...(sentencePackUrl ? [SENTENCES_KEY] : [])];
}

// Free space a recordings download needs: the archive being fetched plus everything unpacked (the mp3 files barely
// compress: measured 1.22-1.30 x the archive for the two v2 packs), counted as the largest archive plus all unpacked
// parts, since each archive is deleted once it is unpacked.
export const UNPACK_FACTOR = 1.3;
export function packSpaceNeeded(keys: string[]): number {
  const sizes = keys.filter(key => key === PACK_KEY || key === SENTENCES_KEY || key === PACK_FIX_KEY).map(itemBytes);
  if (sizes.length === 0) return 0;
  return Math.ceil(sizes.reduce((sum, bytes) => sum + bytes * UNPACK_FACTOR, 0) + Math.max(...sizes));
}

// The size built in for an item key (the two packs and the models).
export function itemBytes(key: string): number {
  return key === PACK_KEY ? PACK_BYTES : key === PACK_FIX_KEY ? PACK_FIX_BYTES : key === SENTENCES_KEY ? SENTENCE_PACK_BYTES : NEURAL_MODELS[key]?.bytes ?? 0;
}

// Bytes still to fetch for the items that are not installed yet (the packs included).
export function missingBytes(items: string[], installed: Record<string, boolean>): number {
  return items.filter(key => !installed[key]).reduce((sum, key) => sum + itemBytes(key), 0);
}

// The shape of the pack's index.json.
export interface PackIndex {
  version: number;
  engine: string;
  files: Partial<Record<'es' | 'en', Record<string, string>>>;
}

// Relative path of the pack's audio file for the text, or null (the pack covers es and en card words).
// The v2 key is "<g>|key" (g = the speaker's sex: `gender` f / m, else the text's own hash gender, the sex of the
// word's own voice); a v1 index has the plain key, which is the recording of the own hash voice only, so it answers
// only when the speaker is that one (a v1 pack never gives the other person's sex).
// There is no German in the pack (kimacha-tts-pack-v1 was rendered before German existed) and none for
// Hungarian: those languages always return null here, so a German word is never looked up in the pack
// (and never gets a Spanish or English recording by a key clash); the Piper voice speaks it.
export function packFileFor(index: PackIndex | null, lang: NeuralLang, text: string, gender?: VoiceGender): string | null {
  if (!index || isPiperOnly(lang)) return null;
  const files = index.files[lang as 'es' | 'en'];
  const key = packKey(text);
  const own = voiceFor(lang, 'kokoro', text).gender;
  const g = gender === 'f' || gender === 'm' ? gender : own;
  return files?.[`${g}|${key}`] ?? (g === own ? files?.[key] : undefined) ?? null;
}

// Relative path of the sentence pack's audio file for the text, or null. `gender` (f / m) is the speaker the
// speech call carries (explicit, or the one the speakSequence shared-speaker rule gave it); without one, the
// text's own hash gender (the sex of the voice voiceFor picks). hu is never in the pack.
export function sentencePackFileFor(index: PackIndex | null, lang: NeuralLang, text: string, gender?: VoiceGender): string | null {
  if (!index || isPiperOnly(lang)) return null;
  const g = gender === 'f' || gender === 'm' ? gender : voiceFor(lang, 'kokoro', text).gender;
  return index.files[lang as 'es' | 'en']?.[`${g}|${packKey(text)}`] ?? null;
}

export function formatMegabytes(bytes: number): string {
  return `${Math.round(bytes / 1048576)} MB`;
}

// How long a sentence engine may take to deliver its FIRST audio before lib/speech.ts hands the text to the
// next level (Kálmán 2026-11-05, FB608/609: a slow Kokoro left the learner with silence). One sentence is one
// chunk for both engines, so this is about the whole generation: measured on the loaded x86_64 emulator
// Kokoro needs ~2 s for a 27 character sentence, and on a phone it runs at 1.3-2.4 x real time. The limit grows
// with the text and is capped, so a long sentence is not given up too early and nobody waits half a minute.
export function neuralTimeLimitMs(engine: NeuralEngine, text: string): number {
  const length = text.trim().length;
  const [base, perChar, min, max] = engine === 'kokoro' ? [2500, 70, 4000, 9000] : [2000, 40, 3000, 7000];
  return Math.min(max, Math.max(min, base + length * perChar));
}
