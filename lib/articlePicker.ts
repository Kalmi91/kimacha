// User feedback (word:beef): "I would like it so that for a word like this
// I do not have to type the el la but pick it, here let there be 3 options el
// la or none, I mean a circle crossed out. […] the point is that I often
// change it while in the middle of a word and I want to change it easily".
//
// Three buttons were asked for, but the corpus also has plural articles (los zapatos, las gafas),
// and if the button row appeared ONLY on cards with an article, its mere appearance
// would give away that an article is needed. Hence five buttons (el / la / los / las / ⊘), present on every
// Spanish NOUN card, with and without an article. The ⊘ is the default, so
// whoever does not touch it can type as before.

export const ARTICLE_OPTIONS = ['el', 'la', 'los', 'las'] as const;
// German: the definite article of the nominative singular (der Hund, die Katze, das Auto); a plural-only
// noun (die Leute) takes die.
export const ARTICLE_OPTIONS_DE = ['der', 'die', 'das'] as const;

export type ArticlePick = '' | (typeof ARTICLE_OPTIONS)[number] | (typeof ARTICLE_OPTIONS_DE)[number];

// Issue #3: which languages have an article button row at all, and with which forms.
// Swedish (en/ett) or German (der/die/das) is thus one entry, not another
// `||` branch in this function.
const ARTICLES_BY_LANG: Record<string, readonly ArticlePick[]> = {
  es: ARTICLE_OPTIONS,
  de: ARTICLE_OPTIONS_DE,
};

/** The buttons of the article row for the language being typed (none = no row for that language). */
export function articleOptionsFor(lang: string): readonly ArticlePick[] {
  return ARTICLES_BY_LANG[lang] ?? [];
}

/**
 * Whether the button row is shown. It is, if the language being typed has an article set and
 * the card asks for a WORD (a sentence card has nothing to put an article on).
 *
 * User feedback (word:contrary / opposite): "the el la los las none
 * part should be there too where verbs or adjectives have to be written, because for example I just
 * put the el in and here it is not needed". Until now the button row appeared only on noun cards,
 * so for verbs and adjectives the learner typed the article in by hand and
 * failed with it. From now on every word card has the row, and the ⊘ is the CORRECT
 * answer for a non-noun: "no article needed here" is something to learn too, it is not the
 * absence of the row that tells it.
 */
export function articlePickerApplies(backLang: string, isWordCard: boolean, answer?: string): boolean {
  if (!ARTICLES_BY_LANG[backLang] || !isWordCard) return false;
  return answer === undefined || answer.split('/').some((alt) => articleCanApply(alt, backLang));
}

/**
 * User feedback (word:I am going to travel / you are going to eat):
 * "the el la los las part is not needed here because there are several words. It can't
 * be used here". A multi-word form without an article (voy a viajar, van a llegar) cannot
 * take an article, there the row is just noise. A single word (perro), or a multi-word
 * form with an article (el fin de semana) still gets the row.
 */
/**
 * User feedback (word:The cat is on the table.): "the el la los las row
 * is not needed for sentences". A form ending in sentence-final punctuation or starting with the Spanish opening
 * mark (¿/¡) is a sentence, not a word, and the row stays noise there even if it
 * starts with an article (El gato está en la mesa.).
 */
function articleCanApply(answer: string, lang: string): boolean {
  const trimmed = answer.trim();
  if (!trimmed) return true;
  if (/[.?!…]$/.test(trimmed) || /^[¿¡]/.test(trimmed)) return false;
  if (articleOf(trimmed, lang)) return true;
  return !/\s/.test(trimmed);
}

/**
 * The article typed by hand at the start of the field ("la champ"), with the text on its two sides. A space has to
 * stand after it: "la" alone can still become "lado", "el" can become "elefante".
 */
function typedArticle(typed: string, lang: string): { before: string; word: string; after: string } | null {
  const m = /^(\s*)(\S+)(\s[\s\S]*)$/.exec(typed);
  return m && articleOf(m[2], lang) ? { before: m[1], word: m[2], after: m[3] } : null;
}

/** The button that is lit: the article typed in the field if there is one (that is what gets graded), else the picked one. */
export function shownArticle(pick: ArticlePick, typed: string, lang: string): ArticlePick {
  const own = typedArticle(typed, lang);
  return own ? articleOf(own.word, lang) : pick;
}

/**
 * A press on an article button, always seen in the field. User feedback: "if I write la champ and realise it is el, a
 * press on el should delete the la there and write el", and "if there is no article there, write it in". So an article
 * typed at the start of the field is swapped (⊘ takes it out), otherwise the pressed one goes in front (into an empty
 * field too); every other character stays. Only a bare "la" waits, with its button lit (maybeArticle).
 */
export function pressArticle(opt: ArticlePick, pick: ArticlePick, typed: string, lang: string): { pick: ArticlePick; typed: string } {
  if (maybeArticle(typed, lang)) return { pick: pick === opt ? '' : opt, typed };
  const own = typedArticle(typed, lang);
  if (!own) return { pick: '', typed: opt ? `${opt} ${typed.trimStart()}` : typed };
  if (articleOf(own.word, lang) === opt) return { pick: '', typed };
  if (!opt) return { pick: '', typed: own.before + own.after.trimStart() };
  const capital = own.word[0] !== own.word[0].toLowerCase();
  return { pick: '', typed: own.before + (capital ? opt[0].toUpperCase() + opt.slice(1) : opt) + own.after };
}

/**
 * True while the field holds nothing but an article without a space: "la" may be the article or the start of "lado". The
 * next character tells: after a space it is swapped, after a letter the pressed article goes in front (AnswerPrompt.tsx).
 */
export function maybeArticle(typed: string, lang: string): boolean {
  const word = typed.trimStart();
  return !/\s/.test(word) && articleOf(word, lang) !== '';
}

/** What the grader sees: the chosen article and the typed word in one string; an article typed in the field wins over the button. */
export function composeAnswer(pick: ArticlePick, typed: string, lang = 'es'): string {
  const body = typed.trim();
  if (!pick || typedArticle(typed, lang)) return body;
  if (!body) return pick;
  return `${pick} ${body}`;
}

/**
 * The article of the correct form, so that on reveal the button row shows the RIGHT answer
 * (the learner sees what they should have pressed).
 */
export function articleOf(text: string, lang = 'es'): ArticlePick {
  const first = text.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  return articleOptionsFor(lang).includes(first as ArticlePick) ? (first as ArticlePick) : '';
}

/** The correct form without an article, the expected content of the typing field. */
export function bodyOf(text: string, lang = 'es'): string {
  const trimmed = text.trim();
  return articleOf(trimmed, lang) ? trimmed.split(/\s+/).slice(1).join(' ') : trimmed;
}

/**
 * Addendum (fix round, 2026-09-23): on the PCIC card the part-of-speech chip
 * (lib/pcicPos.ts posOf()) already says when the item is not a noun, so asking about
 * an article there would be superfluous (and confusing) for a non-noun. The row
 * only applies when the part of speech is unknown (`null`, then the
 * ⊘ answer is still a lesson) or explicitly `noun`.
 */
export function articleRowAppliesForPos(pos: { pos: string; gender?: string } | null): boolean {
  return !pos || pos.pos === 'noun';
}
