// char-level diff for typed answers, highlights the mistyped letters.
// A letter the user left out used to be skipped silently, so "we hav"
// looked flawless next to "we have". Missing letters are emitted too, flagged
// `missing`, so the UI can show which character was dropped.
//
// The learning cards fold case + accents (those are forgiven by
// strictAnswerMatch), a strict caller (fold=false) does not, because it grades
// byte-for-byte and every visual difference has to show up. Hence the `fold`
// flag; the rendered characters are always the user's own.

interface DiffChar {
  ch: string;
  wrong: boolean;
  missing?: boolean;
}

const foldChar = (ch: string): string =>
  ch.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// the closing punctuation of a sentence is never the mistake. The grader
// already ignores it (strictAnswerMatch strips punctuation), but the diff still
// painted the dropped "." amber, so an otherwise small slip looked like two
// errors. Both tails come off before the diff; the one the learner typed is
// re-appended as a neutral character, the one they left out is simply not shown.
const LEADING_PUNCT = /^[¡¿"'(]+/;
const TRAILING_PUNCT = /[.!?…,;:¡¿"')]+$/;

// with strict accents on (Settings -> Difficulty) a dropped tilde IS the
// mistake, so the diff has to paint it, while case stays forgiven. Case and
// accents therefore fold independently; `true`/`false` keep meaning "both".
interface FoldOptions {
  case?: boolean;
  accents?: boolean;
}

const lowerOnly = (ch: string): string => ch.toLowerCase();
const accentsOnly = (ch: string): string => ch.normalize('NFD').replace(/\p{M}/gu, '');

const pickFolder = (fold: boolean | FoldOptions): ((ch: string) => string) | null => {
  const o = typeof fold === 'boolean'
    ? { case: fold, accents: fold }
    : { case: fold.case ?? true, accents: fold.accents ?? true };
  if (o.case && o.accents) return foldChar;
  if (o.case) return lowerOnly;
  if (o.accents) return accentsOnly;
  return null;
};

// [leading punctuation, letters, trailing punctuation]
const splitEdges = (text: string): [string, string, string] => {
  const lead = text.match(LEADING_PUNCT)?.[0] ?? '';
  const rest = text.slice(lead.length);
  const tail = rest.match(TRAILING_PUNCT)?.[0] ?? '';
  return [lead, tail ? rest.slice(0, -tail.length) : rest, tail];
};

export const stripTrailingPunct = (text: string): string => text.replace(TRAILING_PUNCT, '');

export function charDiff(typed: string, correct: string, fold: boolean | FoldOptions = true): DiffChar[] {
  const [typedLead, typedCore, typedTail] = splitEdges(typed);
  const [, correctCore] = splitEdges(correct);
  const a = [...typedCore];
  const b = [...correctCore];
  const folder = pickFolder(fold);
  const an = folder ? a.map(folder) : a;
  const bn = folder ? b.map(folder) : b;
  const m = an.length, n = bn.length;
  // dp[i][j] = length of the longest common subsequence of a[i:] and b[j:].
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = an[i] === bn[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out: DiffChar[] = [];
  for (const ch of typedLead) out.push({ ch, wrong: false });
  let i = 0, j = 0;
  while (i < m || j < n) {
    if (i < m && j < n && an[i] === bn[j]) {
      out.push({ ch: a[i], wrong: false }); i++; j++;
    } else if (i < m && (j >= n || dp[i + 1][j] >= dp[i][j + 1])) {
      out.push({ ch: a[i], wrong: true }); i++;                // typed char not in correct
    } else {
      out.push({ ch: b[j], wrong: true, missing: true }); j++; // letter left out
    }
  }
  for (const ch of typedTail) out.push({ ch, wrong: false });
  return out;
}

/** How alike two words must be (0 to 1) to have their letters compared; below it they are two different words. */
const SAME_WORD = 0.6;
/** So few differing letters are a slip, whatever the words are ("porfavor"). */
const SLIP = 2;

/**
 * charDiff for a whole sentence. Letters are compared only inside words that are alike ("libru" / "libro"). A wrong word is one
 * mark, not mixed with the letters of the right one: "Quiero gato" for "Quiero agua" used to read "Quiero aguato". The right word
 * in its place is not emitted as `missing` (the correct row shows it); a word that was left out is.
 */
export function wordDiff(typed: string, correct: string, fold: boolean | FoldOptions = true): DiffChar[] {
  const letters = charDiff(typed, correct, fold);
  if (letters.filter((d) => d.wrong).length <= SLIP) return letters;
  const [lead, typedCore, tail] = splitEdges(typed);
  const a = typedCore.split(/\s+/).filter(Boolean);
  const b = splitEdges(correct)[1].split(/\s+/).filter(Boolean);
  if (a.length < 2 && b.length < 2) return letters; // one word (a verb form): its letters are the point
  const pairs = a.map((x) => b.map((y) => {
    const chars = charDiff(x, y, fold);
    const same = chars.filter((d) => !d.wrong).length;
    return { chars, alike: (2 * same) / (chars.length + same) };
  }));
  const swap = (i: number, j: number): number => (pairs[i][j].alike >= SAME_WORD ? 1 - pairs[i][j].alike : 1.5);
  // cost[i][j] = the cheapest way to turn a[i:] into b[j:]
  const cost: number[][] = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length; i >= 0; i--) {
    for (let j = b.length; j >= 0; j--) {
      if (i === a.length || j === b.length) cost[i][j] = a.length - i + b.length - j;
      else cost[i][j] = Math.min(cost[i + 1][j + 1] + swap(i, j), cost[i + 1][j] + 1, cost[i][j + 1] + 1);
    }
  }
  const out: DiffChar[] = [...lead].map((ch) => ({ ch, wrong: false }));
  let started = false; // a word of the typed answer is out already
  const word = (chars: DiffChar[]) => {
    if (started) out.push({ ch: ' ', wrong: false });
    out.push(...chars);
    started = true;
  };
  const mark = (text: string, missing?: true): DiffChar[] => [...text].map((ch) => ({ ch, wrong: true, ...(missing && { missing }) }));
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && cost[i][j] === cost[i + 1][j + 1] + swap(i, j)) {
      word(pairs[i][j].alike >= SAME_WORD ? pairs[i][j].chars : mark(a[i]));
      i++; j++;
    } else if (i < a.length && (j === b.length || cost[i][j] === cost[i + 1][j] + 1)) {
      word(mark(a[i]));
      i++;
    } else {
      out.push(...mark(started ? ` ${b[j]}` : `${b[j]} `, true));
      j++;
    }
  }
  out.push(...[...tail].map((ch) => ({ ch, wrong: false })));
  return out;
}
