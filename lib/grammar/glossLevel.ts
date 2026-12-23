// Which words of a grammar lesson are tappable (tap-to-translate): only the words of the lesson's OWN level, plus any
// word the lesson itself glosses. Everything below the level is "known", everything above it is not the lesson's business.
// The rule is language-agnostic; a language plugs in its word-level lookup (`LEVEL_OF`), so the Hungarian / German tracks
// can reuse it by adding an entry. Without an entry for the learned language nothing is tappable.
import { LEVELS, findWordByText, normalizeWordToken, type Level } from '@/data/words';
import { glossPhrases, resolveGloss, type GlossInfo } from '@/lib/games/gloss';
import { huCardOf, huLevelOf } from '@/lib/grammar/huLevel';

export type Tap = 'tappable' | 'plain';

export interface TokenFacts {
  /** The CEFR level of the word (its lemma's level for an inflected form), if the language's decks know it. */
  level?: Level;
  /** A proper name: never tappable. */
  name?: boolean;
  /** The lesson's own glossary has this word. */
  lessonGloss?: boolean;
  /** A shared per-language form gloss (grammar-forms) has this word. */
  sharedGloss?: boolean;
}

const rank = (l: Level): number => LEVELS.indexOf(l);

/**
 * The rule. A name is plain. A word with a level is tappable at the lesson's level, and above it only if the lesson
 * glosses it; below the level it is plain. A word without a level (no deck card) is tappable only when a gloss exists.
 */
export function classifyToken(lessonLevel: Level, facts: TokenFacts): Tap {
  if (facts.name) return 'plain';
  if (facts.level === undefined) return facts.lessonGloss || facts.sharedGloss ? 'tappable' : 'plain';
  const diff = rank(facts.level) - rank(lessonLevel);
  if (diff === 0) return 'tappable';
  return diff > 0 && facts.lessonGloss ? 'tappable' : 'plain';
}

// Small Spanish function words (articles, prepositions, pronouns, conjunctions, determiners) count as A1 whatever a deck says
// ("para" is also a form of "parar"): the lesson level they are tappable at is A1.
const ES_FUNCTION_WORDS: ReadonlySet<string> = new Set(
  (
    'el la los las lo un una unos unas al del a ante bajo con contra de desde en entre hacia hasta para por según sin sobre tras durante mediante ' +
    'yo tú vos usted él ella ello nosotros nosotras vosotros vosotras ellos ellas ustedes me te se nos os le les mí ti sí conmigo contigo consigo ' +
    'y e o u ni pero sino que si como porque pues aunque cuando donde quien quienes cual cuales cuyo cuya cuyos cuyas ' +
    'mi tu su mis tus sus nuestro nuestra nuestros nuestras vuestro vuestra vuestros vuestras ' +
    'este esta estos estas ese esa esos esas aquel aquella aquellos aquellas esto eso aquello ' +
    'hay no mucho mucha muchos muchas poco poca pocos pocas todo toda todos todas otro otra otros otras algo alguien nada nadie ' +
    'cada algún alguna algunos algunas ningún ninguna ninguno uno'
  ).split(' '),
);

const clampOpen = (l: Level): Level => (l === 'A0' ? 'A1' : l === 'C2' ? 'C1' : l);

/** language -> the level of a (normalized) token in that language's decks. */
const LEVEL_OF: Record<string, (raw: string, norm: string) => Level | undefined> = {
  es: (raw, norm) => {
    if (ES_FUNCTION_WORDS.has(norm)) return 'A1';
    const word = findWordByText(raw, 'es', 'es');
    return word ? clampOpen(word.level) : undefined;
  },
  // Hungarian: the card of the word or of its lemma (an inflected form takes its lemma's level), function words A1.
  hu: (raw, norm) => huLevelOf(raw, norm),
};

/** A lesson level as the word decks of the language know it (the Spanish open deck has no A0 / C2). */
export const lessonLevelFor = (learnedLang: string, level: Level): Level => (learnedLang === 'es' || learnedLang === 'hu' ? clampOpen(level) : level);

export const glossLevelSupported = (learnedLang: string): boolean => learnedLang in LEVEL_OF;

const PROPER_GLOSS = /\((name|country|city|city\/state|district|writer)\)\s*$/;
const SENTENCE_END = /[.!?:;…»→]["”’')]*$/;
const LEADING_PUNCT = /^[¿¡"'“‘«(\-–—]+/;
const isCapitalised = (raw: string): boolean => {
  const first = raw.replace(LEADING_PUNCT, '').charAt(0);
  return first !== '' && first !== first.toLowerCase();
};

export interface LevelGlossOptions {
  lessonLevel: Level;
  learnedLang: string;
  nativeLang: string;
  /** The lesson's glossary: normalized word -> { lang: meaning }. */
  glossary: Record<string, Record<string, string>>;
  /** The shared per-language form glosses (lib/grammar/formGlosses.ts), same shape. */
  shared: Record<string, Record<string, string>>;
  knownWordIds?: ReadonlySet<number>;
}

/** Facts about every distinct token of `text`, keyed by normalized token (a name anywhere in the text makes the token a name). */
export function tokenFactsOf(text: string, opts: Pick<LevelGlossOptions, 'learnedLang' | 'glossary' | 'shared'>): Map<string, TokenFacts> {
  const levelOf = LEVEL_OF[opts.learnedLang];
  const out = new Map<string, TokenFacts>();
  const raws = text.split(/\s+/).filter(Boolean);
  // a word that also appears in lower case somewhere in the text is a common noun, whatever its capital here
  const lowerSeen = new Set<string>();
  for (const raw of raws) if (!isCapitalised(raw)) lowerSeen.add(normalizeWordToken(raw));
  raws.forEach((raw, i) => {
    const norm = normalizeWordToken(raw);
    if (!norm || !/\p{L}/u.test(norm)) return;
    const level = levelOf?.(raw, norm);
    const lessonGloss = norm in opts.glossary;
    const sharedGloss = norm in opts.shared;
    const sentenceStart = i === 0 || SENTENCE_END.test(raws[i - 1]);
    // A capitalised word with no deck level is a name; at a sentence start only if nothing glosses its lower-case form.
    // A shared gloss tagged "(name)", "(country)", "(city)" ... marks a proper name whatever the case.
    const proper = level === undefined && PROPER_GLOSS.test(opts.shared[norm]?.en ?? '');
    // A capitalised word with a deck level (Rosa, Sol, Mar, Paz, Luz ...) is a name too when it is not at a sentence start,
    // unless the text also uses it in lower case.
    const name =
      proper ||
      (isCapitalised(raw) &&
        !lessonGloss &&
        (level === undefined ? !(sentenceStart && sharedGloss) : !sentenceStart && !lowerSeen.has(norm)));
    const prev = out.get(norm);
    out.set(norm, { level, name: name || prev?.name, lessonGloss, sharedGloss });
  });
  return out;
}

/** The glosses GlossText / GlossRuns take: only the tokens the rule makes tappable, the meaning in `nativeLang`. */
export function buildLevelGlossMap(text: string, opts: LevelGlossOptions): Map<string, GlossInfo> {
  const map = new Map<string, GlossInfo>();
  if (!glossLevelSupported(opts.learnedLang)) return map;
  const level = lessonLevelFor(opts.learnedLang, opts.lessonLevel);
  // only an authored gloss that has the learner's language wins over the deck; the rest falls through to the deck
  const overrides: Record<string, Record<string, string>> = {};
  for (const src of [opts.shared, opts.glossary]) {
    for (const [k, v] of Object.entries(src)) if (v[opts.nativeLang]) overrides[k] = v;
  }
  const facts = tokenFactsOf(text, opts);
  const seen = new Set<string>();
  for (const raw of text.split(/\s+/)) {
    const norm = normalizeWordToken(raw);
    const f = facts.get(norm);
    if (!f || seen.has(norm)) continue;
    seen.add(norm);
    if (classifyToken(level, f) !== 'tappable') continue;
    const info = resolveGloss(raw, {
      learnedLang: opts.learnedLang,
      nativeLang: opts.nativeLang,
      knownWordIds: opts.knownWordIds,
      overrides,
      findWord: opts.learnedLang === 'hu' ? huCardOf : undefined,
    });
    if (info && info.native) map.set(norm, info);
  }
  if (opts.learnedLang === 'es') glossPhrases(text, map, { learnedLang: opts.learnedLang, nativeLang: opts.nativeLang, knownWordIds: opts.knownWordIds, overrides });
  // a phrase does not make a word tappable that the level rule keeps plain
  for (const norm of map.keys()) if (classifyToken(level, facts.get(norm)!) !== 'tappable') map.delete(norm);
  return map;
}
