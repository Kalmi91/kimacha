// Meaning-resolution for ANY token a game shows, the other
// half of the user's set-in-stone criterion: "either I have already
// learned it, or if it is new, its meaning is shown, or I can tap
// it and it shows". components/games/GlossText.tsx renders what this module
// resolves, it never looks anything up itself.

import { findDeSplitVerb } from '@/data/deWords';
import { getOpenWords } from '@/data/openWords';
import { findWordByText, normalizeWordToken, type WordEntry } from '@/data/words';
import { detachedPrefixes } from '@/lib/knownSentence';
import { huCardGloss, openCardGloss } from '@/data/openGloss';

export interface GlossInfo {
  wordId?: number; // absent for an authored-content override (proper nouns etc.)
  learned: string;
  native: string;
  // TRUE = not yet in the caller's "known" set (dotted underline in the UI).
  // A token resolved purely from an override is always treated as new: it is
  // by definition outside the learner's practiced vocabulary.
  isNew: boolean;
}

interface ResolveGlossOptions {
  learnedLang: string;
  nativeLang: string;
  // word ids the player already knows (e.g. a PoolEntry list's non-new ids).
  // Omit to treat every corpus match as "new" (safe default: over-gloss, never
  // under-gloss).
  knownWordIds?: ReadonlySet<number>;
  // Authored per-item glosses for words outside the shared corpus (story
  // "newWords", myth "gloss", ...), keyed by normalizeWordToken(word) ->
  // { <nativeLang>: '...' }.
  overrides?: Record<string, Record<string, string>>;
  // A language's own card lookup (an inflected form -> the card of its lemma); default: the exact text lookup.
  findWord?: (token: string) => WordEntry | undefined;
}

export function resolveGloss(token: string, opts: ResolveGlossOptions): GlossInfo | undefined {
  const norm = normalizeWordToken(token);
  if (!norm) return undefined;

  const override = opts.overrides?.[norm];
  if (override) {
    const native = override[opts.nativeLang] ?? Object.values(override)[0] ?? '';
    return { learned: token, native, isNew: true };
  }

  const word = opts.findWord ? opts.findWord(token) : findWordByText(token, opts.learnedLang, opts.learnedLang);
  return word ? glossOf(word, token, opts) : undefined;
}

function glossOf(word: WordEntry, token: string, opts: ResolveGlossOptions): GlossInfo {
  const learned = word[opts.learnedLang];
  const native = word[opts.nativeLang];
  return {
    wordId: word.id,
    learned: typeof learned === 'string' ? learned : token,
    // a Hungarian / German learner of Spanish: the words-open cards carry only `en`, their hu / de meaning is an overlay
    native:
      typeof native === 'string'
        ? native
        : (opts.learnedLang === 'es' ? openCardGloss(word.id, opts.nativeLang) : opts.learnedLang === 'hu' ? huCardGloss(word.id, opts.nativeLang) : undefined) ?? '',
    isNew: !(opts.knownWordIds?.has(word.id) ?? false),
  };
}

// Builds the Map<token, GlossInfo> GlossText.tsx takes as input, one lookup
// per unique word in `text` (whitespace-split, punctuation forgiven by
// normalizeWordToken like the rest of the tap-to-spell machinery).
export function buildGlossMap(text: string, opts: ResolveGlossOptions): Map<string, GlossInfo> {
  const map = new Map<string, GlossInfo>();
  for (const raw of text.split(/\s+/)) {
    const norm = normalizeWordToken(raw);
    if (!norm || map.has(norm)) continue;
    const info = resolveGloss(raw, opts);
    if (info) map.set(norm, info);
  }
  if (opts.learnedLang === 'de') glossSeparableVerbs(text, map, opts);
  if (opts.learnedLang === 'es') glossPhrases(text, map, opts);
  return map;
}

let phraseCards: WordEntry[] | null = null;

// A set phrase that stands in the text ("al rato"): a word of it that has no card of its own shows the phrase's card.
// A word with its own card keeps it ("rato"). The map is by word form, so the word shows the phrase only when every
// occurrence of it in the text stands in that one phrase.
export function glossPhrases(text: string, map: Map<string, GlossInfo>, opts: ResolveGlossOptions, cards?: WordEntry[]): void {
  const phrases = cards ?? (phraseCards ??= getOpenWords().filter((w) => w.openPos === 'phrase'));
  const tokens = text.split(/\s+/).map((raw) => normalizeWordToken(raw));
  // the phrase cards that cover each place of the text
  const covering = tokens.map(() => new Set<WordEntry>());
  for (const card of phrases) {
    const words = String(card.es).split(' ');
    for (let start = 0; start + words.length <= tokens.length; start++) {
      if (words.every((w, k) => tokens[start + k] === w)) words.forEach((_, k) => covering[start + k].add(card));
    }
  }
  for (const w of new Set(tokens.filter((_, i) => covering[i].size > 0))) {
    const places = tokens.flatMap((t, i) => (t === w ? [covering[i]] : []));
    const wanted = new Set(places.flatMap((set) => [...set]));
    if (wanted.size !== 1 || places.some((set) => set.size === 0)) continue;
    const [card] = wanted;
    const own = findWordByText(w, 'es', 'es');
    // the phrase's last word keeps a card only when that card is headed by it ("rato"), not by another form of it ("alto" for "alta")
    const headed = own?.es.split(' / ').some((s) => s.replace(/^(?:el|la|los|las) /, '') === w);
    if (!opts.overrides?.[w] && (!own || (!headed && String(card.es).endsWith(` ${w}`)))) map.set(w, glossOf(card, w, opts));
  }
}

// "Ich stehe um sieben Uhr auf": a German verb splits, and neither half means anything alone. When a finite form and the prefix
// that closes the clause make a separable verb of the deck, both words show that verb ("aufstehen"), not "stehen" and "auf".
// The lesson's own glossary still wins (an override stays as it is).
function glossSeparableVerbs(text: string, map: Map<string, GlossInfo>, opts: ResolveGlossOptions): void {
  const prefixes = detachedPrefixes(text);
  if (prefixes.size === 0) return;
  const tokens = [...new Set(text.split(/\s+/).map((raw) => normalizeWordToken(raw)).filter(Boolean))];
  for (const form of tokens) {
    for (const prefix of prefixes) {
      if (prefix === form || opts.overrides?.[form] || opts.overrides?.[prefix]) continue;
      const verb = findDeSplitVerb(form, prefix);
      if (!verb) continue;
      map.set(form, glossOf(verb, form, opts));
      map.set(prefix, glossOf(verb, prefix, opts));
    }
  }
}
