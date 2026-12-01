/**
 * Strict word-level answer check for typing cards.
 *
 * "she speak" must NOT pass for "She speaks" — a single letter can be the
 * whole grammar point (verb ending, plural -s). So every word must match
 * exactly; only case, punctuation and missing accents are forgiven
 * (beginner phone keyboards rarely produce á/é/ñ → "como estas" still
 * passes for "¿Cómo estás?"). A stray space typed inside a word ("ofi cina"
 * for "oficina") is forgiven too via a whitespace-free fallback.
 */
export interface MatchOptions {
  strictAccents?: boolean;
  /** Language the answer is written in, so its own spelling variants count. */
  lang?: string;
  /**
   * For a common-gender noun (gender 'mf', el guardia) the card shows one article,
   * but typing the other article is correct too (la guardia).
   */
  eitherArticle?: boolean;
  /**
   * German only: the umlaut and the ß are the thing being graded (a grammar form drill: Vater / Väter, schon / schön),
   * so dropping the dots is never forgiven, whatever the accent switch says. While accents are forgiven the typewriter
   * digraphs still count (Vaeter, Strasse); with strict accents on only the real letters do.
   */
  keepUmlauts?: boolean;
}

const ARTICLE_SWAP: Record<string, string> = { el: 'la', la: 'el', los: 'las', las: 'los' };

function withSwappedArticle(text: string): string | null {
  const [first, ...rest] = text.trim().split(/\s+/);
  const swapped = first ? ARTICLE_SWAP[first.toLowerCase()] : undefined;
  return swapped && rest.length > 0 ? [swapped, ...rest].join(' ') : null;
}

// phone keyboards type a curly or look-alike apostrophe; it is the same as the straight one
function straightApostrophes(text: string): string {
  return text.replace(/[’‘ʼ´`′]/g, "'");
}

function normalizeWords(text: string, strictAccents = false): string[] {
  if (strictAccents) return normalizeKeepingAccents(text);
  return straightApostrophes(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[.,!?;:¡¿…"'()]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

// the accent forgiveness above is a beginner crutch (phone keyboards
// rarely produce á/é/ñ), so it is switchable in Settings -> Difficulty. With
// strict accents on, "como estas" no longer passes for "Cómo estás"; case and
// punctuation stay forgiven either way.
function normalizeKeepingAccents(text: string): string[] {
  return straightApostrophes(text)
    .toLowerCase()
    .normalize('NFC')
    .replace(/[.,!?;:¡¿…"'()]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

// German writes some letters two legal ways: ß = ss, and an umlaut = its vowel
// plus e (schön = schoen), the form a keyboard without umlauts produces. The
// accent stripping above only ever yields the third, bare form ("schon"), so on
// its own it fails "schoen" and "Strasse", both of which a learner has spelled
// right. So a German string carries BOTH readings and one agreement is enough.
// Collapsing "ue" to "u" outright was not an option: it makes "neue" and "neu"
// the same word, and an adjective ending is exactly what this card grades.
const DE_DIGRAPH: Record<string, string> = { 'ä': 'ae', 'ö': 'oe', 'ü': 'ue' };

export function germanReadings(text: string): string[] {
  const bare = text.normalize('NFC').replace(/ß/g, 'ss');
  const digraph = bare.replace(/[äöü]/gi, (ch) => {
    const mapped = DE_DIGRAPH[ch.toLowerCase()];
    return ch === ch.toLowerCase() ? mapped : mapped.charAt(0).toUpperCase() + mapped.slice(1);
  });
  return digraph === bare ? [bare] : [bare, digraph];
}

/**
 * Austrian and Swiss German words that are true equivalents of a standard (Germany) headword. The deck keeps the
 * standard word as the headword and on the reveal; a learner who types the regional word (der Paradeiser for die
 * Tomate) is right too. Key: the standard word lower-case, without article, gloss or plural note. Value: the
 * regional answers, each with its own article (a noun keeps ITS gender: der Paradeiser, not die). Only pairs that
 * mean the same thing in that region; AT = Austria, CH = Switzerland (also southern Germany where noted).
 */
export const deRegionalVariants: Record<string, string[]> = {
  januar: ['der Jänner'], // AT
  februar: ['der Feber'], // AT
  tomate: ['der Paradeiser'], // AT
  kartoffel: ['der Erdapfel'], // AT
  blumenkohl: ['der Karfiol'], // AT
  aprikose: ['die Marille'], // AT
  quark: ['der Topfen'], // AT
  sahne: ['das Obers', 'das Schlagobers', 'der Rahm'], // AT, CH (Rahm)
  brötchen: ['die Semmel'], // AT, Bavaria
  tüte: ['das Sackerl'], // AT
  plastiktüte: ['das Plastiksackerl'], // AT
  meerrettich: ['der Kren'], // AT
  aubergine: ['die Melanzani'], // AT
  'grüne bohne': ['die Fisole'], // AT
  'grüne bohnen': ['die Fisolen'], // AT
  fahrrad: ['das Velo'], // CH
  bürgersteig: ['das Trottoir'], // CH
  gehweg: ['das Trottoir'], // CH
  handy: ['das Natel'], // CH
  eis: ['die Glace'], // CH, ice cream
  hähnchen: ['das Poulet'], // CH
  hallo: ['grüezi', 'servus', 'grüß Gott'], // CH, AT, southern Germany
  'dieses jahr': ['heuer'], // AT, southern Germany
  krankenhaus: ['das Spital'], // AT, CH
  stuhl: ['der Sessel'], // AT
  schrank: ['der Kasten'], // AT
  treppe: ['die Stiege'], // AT
  bonbon: ['das Zuckerl'], // AT
  parken: ['parkieren'], // CH
};

const DE_ARTICLE = /^(?:der|die|das)\s+/i;

/** The regional (Austrian/Swiss) answers that stand for the standard German `answer`; empty for most words. */
export function germanRegionalVariants(answer: string): string[] {
  const key = withoutGloss(answer).toLowerCase().replace(DE_ARTICLE, '').trim();
  return deRegionalVariants[key] ?? [];
}

/**
 * Every word list `text` may legitimately normalise to. One entry for most
 * languages; German adds its digraph reading, and only while accents are
 * forgiven — with strict accents on, ß and ä are the spelling being graded.
 */
// Issue #3: it comes from a per-language spelling-tolerance table. A language with no
// entry returns its single form; a new language registers its own reading
// function instead of rewriting this one.
const ALTERNATE_READINGS: Record<string, (text: string) => string[]> = {
  de: germanReadings,
};

// Hungarian follows the Settings switch: with it on accents are graded (phonemic: kor/kór, öt/őt), with it off
// they are folded. Case and punctuation stay forgiven; ¿ and ¡ are Spanish marks and are not stripped.
function normalizeHungarian(text: string, strictAccents?: boolean): string[] {
  const base = straightApostrophes(text).toLowerCase().normalize('NFC');
  return (strictAccents ? base : base.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC'))
    .replace(/[.,!?;:…"'()]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

// English contractions are forgiven both ways ("don't" = "do not"), grammar is not. 's and 'd are
// ambiguous (is/has, would/had), so each combination is its own reading; the original stays one
// too (possessive "John's", "let's"). Spanish text never has these patterns, so it passes unchanged.
export function englishContractionReadings(text: string): string[] {
  const base = straightApostrophes(text);
  const expanded = base
    .replace(/\bcan't\b/gi, 'can not')
    .replace(/\bcannot\b/gi, 'can not')
    .replace(/\bwon't\b/gi, 'will not')
    .replace(/\bshan't\b/gi, 'shall not')
    .replace(/\b([a-z]+)n't\b/gi, '$1 not')
    .replace(/\b([a-z]+)'re\b/gi, '$1 are')
    .replace(/\b([a-z]+)'ve\b/gi, '$1 have')
    .replace(/\b([a-z]+)'ll\b/gi, '$1 will')
    .replace(/\b([a-z]+)'m\b/gi, '$1 am');
  const out = [base];
  const add = (r: string) => {
    if (!out.includes(r)) out.push(r);
  };
  add(expanded);
  const hasS = /\b[a-z]+'s\b/i.test(expanded);
  const hasD = /\b[a-z]+'d\b/i.test(expanded);
  for (const s of hasS ? ['is', 'has'] : [null]) {
    for (const d of hasD ? ['would', 'had'] : [null]) {
      let r = expanded;
      if (s) r = r.replace(/\b([a-z]+)'s\b/gi, `$1 ${s}`);
      if (d) r = r.replace(/\b([a-z]+)'d\b/gi, `$1 ${d}`);
      add(r);
    }
  }
  return out;
}

function normalizedForms(text: string, opts: MatchOptions): string[][] {
  if (opts.lang === 'hu') return [normalizeHungarian(text, opts.strictAccents)];
  if (opts.lang === 'de' && opts.keepUmlauts) {
    return (opts.strictAccents ? [text] : germanReadings(text)).map(normalizeKeepingAccents);
  }
  const readings = opts.lang ? ALTERNATE_READINGS[opts.lang] : undefined;
  if (readings && !opts.strictAccents) {
    return readings(text).map((reading) => normalizeWords(reading, false));
  }
  if (opts.lang !== 'hu' && opts.lang !== 'de') {
    const seen = new Set<string>();
    return englishContractionReadings(text)
      .map((reading) => normalizeWords(reading, opts.strictAccents))
      .filter((words) => {
        const key = words.join(' ');
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }
  return [normalizeWords(text, opts.strictAccents)];
}

// User feedback (easy:"The engine makes a lot of noise."): "shouldn't it have been
// hace?? I think I put the wrong one in here and it accepted it". The tap-to-order
// card used the typing cards' 2-character Levenshtein tolerance, but a tile is
// tapped, not typed: there is no typo to forgive, so the tolerance only ever hid
// a genuinely wrong pick ("hacen" for "hace" is a single character away). Tiles
// must match the target one for one; case and edge punctuation stay forgiven,
// because the bank carries the sentence's own capitalisation and full stop.
const stripEdges = (word: string) =>
  word.toLowerCase().replace(/^[¡¿"'(]+/, '').replace(/[.,!?;:"')]+$/, '');

export function sentenceBuildMatch(built: string[], target: string[]): boolean {
  if (built.length !== target.length) return false;
  return built.every((w, i) => stripEdges(w) === stripEdges(target[i]));
}

// Per placed tile: true if it is NOT part of the longest common subsequence of the placed and the
// target words (same stripEdges comparison as sentenceBuildMatch). A trap word or a tile put in the
// wrong place is flagged; a dropped or an inserted word does not shift the blame onto the tiles after
// it, and of two swapped words only one is flagged.
export function sentenceBuildMisplaced(built: string[], target: string[]): boolean[] {
  const a = built.map(stripEdges);
  const b = target.map(stripEdges);
  // dp[i][j] = LCS length of a[i:] and b[j:].
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out = a.map(() => true);
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { out[i] = false; i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return out;
}

// BUG-001: a parenthetical in the solution is a disambiguating gloss, not part
// of the answer ("van (ő)", "óra (idő)", "ver (veremos)"). The normalisation
// above turns "(" and ")" into spaces, so the gloss used to become a REQUIRED
// word: "van" failed against "van (ő)". Both forms are accepted now, the full
// one first (the same gloss-stripping the tile bank does).
const withoutGloss = (text: string) => text.replace(/\([^)]*\)/g, ' ').trim();

// User feedback (word:la fuerza): "in A2 there are many words that have
// several meanings, why is that, they are very confusing". A word really
// can have two meanings (el piso = padló / emelet), and the card prints both,
// but typing used to accept ONLY the first (the caller passed
// `back.split(' / ')[0]`), so the correct "emelet" was marked wrong. So " / " is an
// either-or: any branch is a correct answer. The card still shows both.
const ALTERNATIVE_SEPARATOR = / \/ /;

function answerCandidates(correct: string): string[] {
  // The full typed form stays correct too ("padló / emelet" typed in full).
  const out: string[] = [correct.trim()];
  for (const part of correct.split(ALTERNATIVE_SEPARATOR)) {
    const full = part.trim();
    if (!full) continue;
    out.push(full);
    const bare = withoutGloss(full);
    if (bare && bare !== full) out.push(bare);
  }
  return out;
}

export function strictAnswerMatch(answer: string, correct: string, opts: MatchOptions = {}): boolean {
  const answerForms = normalizedForms(answer, opts);
  const candidates = answerCandidates(correct);
  // The Spanish article swap (el/la) is for Spanish answers only (German articles are part of the word: der/die/das never swap).
  if (opts.eitherArticle && opts.lang !== 'hu' && opts.lang !== 'de') {
    for (const c of [...candidates]) {
      const swapped = withSwappedArticle(c);
      if (swapped) candidates.push(swapped);
    }
  }
  // German: the Austrian/Swiss word counts for the standard headword (the reveal still shows the standard one).
  if (opts.lang === 'de') {
    for (const c of [...candidates]) candidates.push(...germanRegionalVariants(c));
  }
  return candidates.some((candidate) =>
    normalizedForms(candidate, opts).some((c) => {
      if (c.length === 0) return false;
      return answerForms.some((a) => {
        if (a.length === c.length && a.every((w, i) => w === c[i])) return true;
        // a stray space typed inside a word ("ofi cina" for "oficina") must
        // not fail the answer, compare the whitespace-free concatenation instead.
        return a.join('') === c.join('');
      });
    })
  );
}
