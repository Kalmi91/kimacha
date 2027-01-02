// The short reason under a wrong answer of the running sentences (Kálmán 2027-01-02: "depending on the mistake, and short"): what kind of
// mistake it was, told with the word itself. The typed answer is laid beside the right one, and the places where they differ are looked at
// one by one; at most MAX_REASONS are told. Pure; the words are in lib/i18n/*/sentenceModes.ts (`why`).

import type { AnswerSide } from '@/lib/sentenceAnswers';
import { distance } from '@/lib/sentenceTypo';

export type Person = 'yo' | 'tu' | 'el' | 'nosotros' | 'ellos';
/** `means`: what the right word means, `typedMeans`: what the typed one does. */
export type Reason =
  | { kind: 'accent' | 'spelling' | 'ending' | 'article'; right: string; typed: string }
  | { kind: 'person'; right: string; typed: string; who: Person; typedWho: Person }
  | { kind: 'missing'; right: string; means?: string }
  | { kind: 'word'; right: string; typed: string; means?: string; typedMeans?: string }
  | { kind: 'extra'; typed: string };

const MAX_REASONS = 2;
const ARTICLES: Record<AnswerSide, ReadonlySet<string>> = {
  es: new Set(['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas']),
  de: new Set(['der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer']),
  hu: new Set(['a', 'az']),
  en: new Set(['a', 'an']),
};
// The subject is often left out or added, and both are right: never told.
const PRONOUNS: Partial<Record<AnswerSide, ReadonlySet<string>>> = { es: new Set(['yo', 'tú', 'él', 'ella', 'nosotros', 'ellos', 'ellas', 'usted', 'ustedes']), hu: new Set(['én', 'te', 'ő', 'mi', 'ti', 'ők']) };

const wordsIn = (text: string): string[] => text.toLowerCase().replace(/’/g, "'").match(/[\p{L}\p{N}']+/gu) ?? [];
const bare = (word: string): string => word.normalize('NFD').replace(/\p{M}/gu, '');

/** The stretches where the two differ, with the right word that stands after each. */
function gaps(own: string[], best: string[]): { own: string[]; best: string[]; after?: string }[] {
  const d = Array.from({ length: own.length + 1 }, () => new Array<number>(best.length + 1).fill(0));
  for (let i = own.length - 1; i >= 0; i--) for (let j = best.length - 1; j >= 0; j--) d[i][j] = own[i] === best[j] ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]);
  const out: { own: string[]; best: string[]; after?: string }[] = [];
  let [i, j] = [0, 0];
  let open: { own: string[]; best: string[]; after?: string } = { own: [], best: [] };
  const close = (after?: string) => {
    if (open.own.length + open.best.length > 0) out.push({ ...open, after });
    open = { own: [], best: [] };
  };
  while (i < own.length || j < best.length) {
    if (i < own.length && j < best.length && own[i] === best[j]) {
      close(best[j]);
      i++;
      j++;
    } else if (j >= best.length || (i < own.length && d[i + 1][j] >= d[i][j + 1])) open.own.push(own[i++]);
    else open.best.push(best[j++]);
  }
  close();
  return out;
}

const near = (a: string, b: string): number => distance(bare(a), bare(b)) / Math.max(a.length, b.length);

// The endings of the present tense; "habla" / "como" alone may be nouns, so both words must be the same verb in two persons.
const PERSONS: readonly (readonly [Person, RegExp])[] = [['nosotros', /[aei]mos$/], ['tu', /[aeáé]s$/], ['ellos', /[aeáé]n$/], ['yo', /oy?$/], ['el', /[aeáé]$/]];
const personOf = (word: string): { who: Person; stem: string } | undefined => {
  const hit = PERSONS.find(([, end]) => end.test(word));
  return hit && { who: hit[0], stem: word.replace(hit[1], '') };
};
// "tengo / tienes", "quiero / queremos": the stem changes too, what stays is its first letter and its last one.
function persons(right: string, typed: string): { who: Person; typedWho: Person } | undefined {
  const [a, b] = [personOf(right), personOf(typed)];
  if (!a || !b || a.who === b.who || a.stem.length < 2 || b.stem.length < 2) return undefined;
  return a.stem === b.stem || (a.stem[0] === b.stem[0] && near(a.stem, b.stem) <= 0.5) ? { who: a.who, typedWho: b.who } : undefined;
}

const LIKE = /^(?:gust|encant|duel|interes|falt|parec)/;
/** "rojo / roja", "libro / libros", not "gracias / gracis". */
const endings = (a: string, b: string): boolean => a.length === b.length || /^(?:e?s|n)$/.test(a.startsWith(b) ? a.slice(b.length) : b.startsWith(a) ? b.slice(a.length) : '');

export interface WhyDeps {
  /** The language of the answer. */
  side: AnswerSide;
  /** What a word of the answer means, when a card has it. */
  means: (word: string) => string | undefined;
  /** Whether a word is a verb, when a card has it. */
  isVerb?: (word: string) => boolean;
}

function between(right: string, typed: string, after: string | undefined, { side, means, isVerb }: WhyDeps): Reason {
  if (bare(right) === bare(typed)) return { kind: 'accent', right, typed };
  if (ARTICLES[side].has(right) && ARTICLES[side].has(typed)) return { kind: 'article', right: after ? `${right} ${after}` : right, typed };
  // "me gustan los gatos": the verb goes with the thing, a person would only confuse
  const verb = side === 'es' && isVerb?.(right) && !LIKE.test(right) ? persons(right, typed) : undefined;
  if (verb) return { kind: 'person', right, typed, ...verb };
  const other = means(typed);
  // the same word up to its last letters: its ending is wrong ("rojo" / "roja"); a word that exists by itself is another word
  const same = [...right].findIndex((ch, i) => ch !== typed[i]);
  const stem = same < 0 ? right.length : same;
  if (stem >= 3 && right.length - stem <= 2 && typed.length - stem <= 2 && /^[aeiouáéíóúns]*$/.test(right.slice(stem) + typed.slice(stem)) && endings(right, typed) && side === 'es') return { kind: 'ending', right, typed };
  if (!other && near(right, typed) <= 0.4) return { kind: 'spelling', right, typed };
  return { kind: 'word', right, typed, means: means(right), typedMeans: other };
}

/** Why the answer is wrong, the clearest reasons first. Nothing typed, or only the order is wrong = no reason. */
export function whyWrong(typed: string, best: string, deps: WhyDeps): Reason[] {
  const [own, right] = [wordsIn(typed), wordsIn(best)];
  if (own.length === 0) return [];
  const sorted = (words: string[]) => [...words].sort().join(' ');
  if (sorted(own) === sorted(right)) return [];
  const silent = PRONOUNS[deps.side];
  const out: Reason[] = [];
  for (const gap of gaps(own, right)) {
    const [mine, others] = [[...gap.own], [...gap.best]];
    // each right word takes the typed one that looks most like it
    const pairs = new Map<string, string>();
    for (const word of others) {
      const at = mine.length === 0 ? -1 : mine.map((one, i) => [near(word, one), i] as const).sort((a, b) => a[0] - b[0])[0][1];
      if (at < 0 || (mine.length < others.length && near(word, mine[at]) > 0.5 && !(ARTICLES[deps.side].has(word) && ARTICLES[deps.side].has(mine[at])))) continue;
      pairs.set(word, mine.splice(at, 1)[0]);
    }
    others.forEach((word, i) => {
      const one = pairs.get(word);
      if (one !== undefined) out.push(between(word, one, others[i + 1] ?? gap.after, deps));
      else if (!silent?.has(word) && !out.some((r) => r.kind === 'missing' && r.right === word)) out.push({ kind: 'missing', right: word, means: deps.means(word) });
    });
    for (const one of mine) if (!silent?.has(one)) out.push({ kind: 'extra', typed: one });
  }
  const order: Reason['kind'][] = ['person', 'article', 'ending', 'word', 'missing', 'spelling', 'accent', 'extra'];
  // an accent alone may be forgiven (Settings), so beside another mistake it is not the reason
  const real = out.filter((r) => r.kind !== 'accent');
  return (real.length > 0 ? real : out).map((reason, at) => ({ reason, at })).sort((a, b) => order.indexOf(a.reason.kind) - order.indexOf(b.reason.kind) || a.at - b.at).slice(0, MAX_REASONS).map(({ reason }) => reason);
}
