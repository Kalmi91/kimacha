// Which letters of an inflected form are the dictionary word's own stem (drawn muted) and which
// are new: the changed letters and the ending (drawn in the column colour). Pure, no React.
//   tener  -> t|uve        hacer -> h|i|c|e        seguir -> segu|í, s|i|gu|ió
//   hablar -> habl|é       fully new forms (fui, soy, iba) -> all new

export interface FormSegment {
  text: string;
  /** Same letters as in the word's stem. */
  stem: boolean;
  /** A hand-marked changed letter (the table's `marks`); never true on a stem letter. */
  marked: boolean;
}

// Words that stay the same in every cell and are not a form of the verb.
const CONSTANT_WORDS: Record<string, string[]> = {
  es: ['no'],
  de: ['nicht', 'gern'],
  en: ['not'],
  hu: ['nem', 'ne'],
};

// Words that are never the verb of a cell (pronouns, the Hungarian auxiliary "volna").
const PRONOUNS: Record<string, string[]> = {
  es: ['me', 'te', 'se', 'nos', 'os', 'le', 'les', 'lo', 'la', 'los', 'las'],
  de: ['mich', 'dich', 'sich', 'uns', 'euch', 'mir', 'dir', 'sie'],
  hu: ['volna'],
};

// A prefix in front of the stem (German participle, Hungarian preverb): not part of the stem.
const PREFIXES: Record<string, string[]> = {
  de: ['ge'],
  hu: ['vissza', 'össze', 'haza', 'meg', 'fel', 'föl', 'szét', 'oda', 'ide', 'el', 'ki', 'be', 'le', 'át', 'rá'],
};

// Forms that share a letter with the stem only by chance: shown as fully new.
const SUPPLETIVE: Record<string, Record<string, RegExp>> = {
  es: { ser: /^(soy|eres|es|somos|sois|son|sé|fu(i|iste|e|imos|isteis|eron)|er(a|as|an|ais)|éramos|fu[eé](ra|se)(s|mos|is|n)?)$/ },
  de: { sein: /^(bin|bist|ist|sind|gewesen|war(st|t|en)?|wär(e|st|est|t|et|en)?)$/ },
  en: { be: /^(am|are|is|was|were)$/ },
  hu: { lenni: /^(van|vagy|volt|nincs)/ },
};

// Future and conditional endings that go on the WHOLE Spanish infinitive (hablar + é).
const ES_FUTURE_ENDINGS = ['é', 'ás', 'á', 'emos', 'éis', 'án', 'ía', 'ías', 'íamos', 'íais', 'ían'];

/** The word of a lemma phrase that is inflected ("darse cuenta" -> darse, "sich waschen" -> waschen, "to be" -> be). */
function mainLemma(words: string[], lang: string): string {
  if (lang === 'es') return words.find((w) => /(ar|er|ir|ír)(se)?$/.test(w)) ?? words[0] ?? '';
  if (lang === 'de') return words[words.length - 1] ?? '';
  if (lang === 'en') return words.find((w) => w !== 'to') ?? words[0] ?? '';
  return words.find((w) => w !== 'nem') ?? words[0] ?? '';
}

/** The stem of a dictionary form in the learned language. */
export function stemOf(lemma: string, lang: string): string {
  if (lang === 'es') return lemma.replace(/se$/, '').replace(/(ar|er|ir|ír)$/, '');
  if (lang === 'de') return /en$/.test(lemma) ? lemma.slice(0, -2) : lemma.replace(/n$/, '');
  // segíteni: the vowel in front of -ni belongs to the ending, not to the stem
  if (lang === 'hu') return /[ae]ni$/.test(lemma) ? lemma.slice(0, -3) : /(ni|ik)$/.test(lemma) ? lemma.slice(0, -2) : lemma;
  return lemma;
}

/**
 * The positions of `word` that carry the letters of `stem`: the longest in-order match that starts with the
 * stem's first letter (or, when only that letter changed, with the second one in place: isst of "ess") and never
 * jumps by more than one letter against the stem, so a letter of an ending is not taken for a stem letter
 * (tuve is not t..e of "ten").
 */
function alignStem(word: string, stem: string): number[] {
  const memo = new Map<string, number[]>();
  const from = (i: number, j: number): number[] => {
    const key = `${i}:${j}`;
    const known = memo.get(key);
    if (known) return known;
    let best: number[] = [];
    for (let i2 = i + 1; i2 < word.length; i2++) {
      for (let j2 = j + 1; j2 < stem.length; j2++) {
        if (word[i2] !== stem[j2] || Math.abs(i2 - i - (j2 - j)) > 1) continue;
        const next = from(i2, j2);
        if (next.length > best.length) best = next;
      }
    }
    const out = [i, ...best];
    memo.set(key, out);
    return out;
  };
  // a word that begins like the stem is aligned from its first letter, never from a later one (tu|viste)
  if (stem.length && word[0] === stem[0]) return from(0, 0);
  let best: number[] = [];
  for (let i = 1; i < word.length; i++) {
    if (!stem.length || word[i] !== stem[0]) continue;
    const path = from(i, 0);
    if (path.length > best.length) best = path;
  }
  if (best.length === 0 && stem.length > 2 && word[1] === stem[1]) return from(1, 1);
  return best;
}

/** Stem positions of one word of a form. */
function stemPositions(word: string, lemma: string, stem: string, lang: string): number[] {
  if (SUPPLETIVE[lang]?.[lemma]?.test(word)) return [];
  // an English short form (I've, he's) has no letter of the verb left in it
  if (lang === 'en' && word.includes("'")) return [];
  if (lang === 'es') {
    const infinitive = lemma.replace(/se$/, '');
    if (word.startsWith(infinitive) && ES_FUTURE_ENDINGS.includes(word.slice(infinitive.length))) {
      return [...infinitive].map((_, i) => i);
    }
  }
  // the stem may begin like the prefix (gehen): then it is a prefix only when the stem starts again behind it
  const prefix = PREFIXES[lang]?.find((p) => word.startsWith(p) && (!stem.startsWith(p) || (lang === 'de' && word[p.length] === stem[0])));
  const behind = prefix ? alignStem(word.slice(prefix.length), stem) : [];
  const found = prefix && behind.length > 0 ? behind.map((i) => i + prefix.length) : alignStem(word, stem);
  // German ei -> ie (schreiben, schrieb): the two letters changed places, so both are new
  const swapped = lang === 'de' && stem.includes('ei') ? word.indexOf('ie') : -1;
  if (swapped >= 0 && swapped - (found[0] ?? 0) === stem.indexOf('ei')) return found.filter((i) => i !== swapped && i !== swapped + 1);
  return found;
}

/** Positions (in the bare form) of the letters inside the brackets of a hand mark ("s[i]guió"). */
function markedPositions(mark: string): Set<number> {
  const out = new Set<number>();
  let at = 0;
  let inside = false;
  for (const ch of mark) {
    if (ch === '[') inside = true;
    else if (ch === ']') inside = false;
    else {
      if (inside) out.add(at);
      at++;
    }
  }
  return out;
}

/**
 * A form of several words on two lines, the same way in every cell: it breaks beside the word that carries the
 * stem ("ha / visto", "mennem / kellett volna"), else before the last word ("ha / ido").
 */
export function breakCompound(parts: FormSegment[]): FormSegment[] {
  const form = parts.map((p) => p.text).join('');
  if (!form.includes(' ')) return parts;
  const first = parts.findIndex((p) => p.stem);
  const stemAt = first < 0 ? -1 : parts.slice(0, first).reduce((sum, p) => sum + p.text.length, 0);
  const wordStart = stemAt < 0 ? -1 : form.lastIndexOf(' ', stemAt) + 1;
  const at = wordStart < 0 ? form.lastIndexOf(' ') : wordStart === 0 ? form.indexOf(' ') : wordStart - 1;
  let start = 0;
  return parts.map((p) => {
    const local = at - start;
    start += p.text.length;
    return local >= 0 && local < p.text.length ? { ...p, text: `${p.text.slice(0, local)}\n${p.text.slice(local + 1)}` } : p;
  });
}

export interface ColorOptions {
  /** The stem, where it cannot be derived from the dictionary form. */
  stem?: string;
  /** Words of the column that every cell repeats ("haben" + gemacht). */
  constant?: string;
  /** The table's hand mark of this cell. */
  mark?: string;
}

/** `form` of the dictionary word `verb`, cut into stem and new letters. */
export function colorForm(form: string, verb: string, lang: string, options: ColorOptions = {}): FormSegment[] {
  const lemmaWords = verb.toLowerCase().split(/\s+/).filter(Boolean);
  const lemma = mainLemma(lemmaWords, lang);
  let stem = (options.stem ?? stemOf(lemma, lang)).toLowerCase();

  // the words of the form with their start positions (spaces, "/" and "-" separate them)
  const words: { text: string; at: number }[] = [];
  for (const m of form.matchAll(/[^\s/-]+/g)) words.push({ text: m[0].toLowerCase(), at: m.index });

  const constants = new Set([
    ...lemmaWords.filter((w) => w !== lemma),
    ...(CONSTANT_WORDS[lang] ?? []),
    ...(options.constant?.toLowerCase().split(/\s+/).filter(Boolean) ?? []),
  ]);
  // a German separable prefix standing alone ("stehe auf"): it belongs to the word, and the stem starts after it
  if (lang === 'de' && words.length > 1) {
    const prefix = words.find((w) => w.text.length > 1 && w.text !== lemma && lemma.startsWith(w.text) && lemma.length > w.text.length + 2);
    if (prefix && words.some((w) => w !== prefix && !w.text.startsWith(prefix.text))) {
      constants.add(prefix.text);
      stem = stem.slice(prefix.text.length);
    }
  }

  const grey = new Array<boolean>(form.length).fill(false);
  for (const w of words) {
    if (constants.has(w.text)) for (let i = 0; i < w.text.length; i++) grey[w.at + i] = true;
  }
  const open = words.filter((w) => !constants.has(w.text));
  const notPronoun = open.filter((w) => !PRONOUNS[lang]?.includes(w.text));
  let verbWord: { at: number; positions: number[] } | undefined;
  for (const w of notPronoun.length > 0 ? notPronoun : open) {
    const positions = stemPositions(w.text, lemma, stem, lang);
    if (positions.length > 0 && positions.length >= (verbWord?.positions.length ?? 0)) verbWord = { at: w.at, positions };
  }
  for (const i of verbWord?.positions ?? []) grey[(verbWord?.at ?? 0) + i] = true;

  const marked = options.mark ? markedPositions(options.mark) : new Set<number>();
  const parts: FormSegment[] = [];
  for (let i = 0; i < form.length; i++) {
    const last = parts[parts.length - 1];
    // a space keeps the style of what stands before it
    if (form[i] === ' ' && last) {
      last.text += ' ';
      continue;
    }
    const isStem = grey[i];
    const isMarked = !isStem && marked.has(i);
    if (last && last.stem === isStem && last.marked === isMarked) last.text += form[i];
    else parts.push({ text: form[i], stem: isStem, marked: isMarked });
  }
  return parts;
}
