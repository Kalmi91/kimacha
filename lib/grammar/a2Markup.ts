// The small markup of the texts of the Spanish A2 practice (data/grammar/practice/es/*.json, "format": 2). No React here.
//   `{a text}`  colour a b c d e s     `{t text}` and `<span class="st">text</span>` = the plain verb stem
//   `{:es}` `{:mx}` `{:co}` `{:ar}` = a flag, `{:la}` = the label "Latin America"
//   `*word*` = a mark, `[form]` = the underlined form (pick sentences), a new line is `\n`
// Marks can stand inside words: `tod{e o}`.

export type Letter = 'a' | 'b' | 'c' | 'd' | 'e' | 's';
export type Country = 'es' | 'mx' | 'co' | 'ar' | 'la';

export type MarkupSeg =
  | { text: string; color?: Letter; stem?: boolean; mark?: boolean; under?: boolean }
  | { flag: Country }
  | { br: true };

const LETTERS = 'abcdes';
const COUNTRIES: readonly string[] = ['es', 'mx', 'co', 'ar', 'la'];
const STEM_OPEN = '<span class="st">';
const STEM_CLOSE = '</span>';

/** The text cut into its coloured, marked and flag pieces. */
export function parseMarkup(input: string): MarkupSeg[] {
  const out: MarkupSeg[] = [];
  let buf = '';
  let mark = false;
  let under = false;
  const flush = () => {
    if (buf === '') return;
    out.push({ text: buf, ...(mark ? { mark: true } : null), ...(under ? { under: true } : null) });
    buf = '';
  };
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (ch === '{') {
      const end = input.indexOf('}', i);
      const body = end < 0 ? '' : input.slice(i + 1, end);
      if (body[0] === ':' && COUNTRIES.includes(body.slice(1))) {
        flush();
        out.push({ flag: body.slice(1) as Country });
        i = end + 1;
        continue;
      }
      if (body.length > 1 && body[1] === ' ' && (LETTERS.includes(body[0]) || body[0] === 't')) {
        flush();
        const text = body.slice(2);
        out.push(body[0] === 't' ? { text, stem: true } : { text, color: body[0] as Letter, ...(mark ? { mark: true } : null) });
        i = end + 1;
        continue;
      }
    } else if (input.startsWith(STEM_OPEN, i)) {
      const end = input.indexOf(STEM_CLOSE, i);
      if (end > 0) {
        flush();
        out.push({ text: input.slice(i + STEM_OPEN.length, end), stem: true });
        i = end + STEM_CLOSE.length;
        continue;
      }
    } else if (ch === '*') {
      flush();
      mark = !mark;
      i++;
      continue;
    } else if (ch === '[' || ch === ']') {
      flush();
      under = ch === '[';
      i++;
      continue;
    } else if (ch === '\n' || (ch === '\\' && input[i + 1] === 'n')) {
      flush();
      out.push({ br: true });
      i += ch === '\n' ? 1 : 2;
      continue;
    }
    buf += ch;
    i++;
  }
  flush();
  return out;
}

/** The text without any markup (what is read aloud, compared and shown in the mistakes list). */
export function plainMarkup(input: string): string {
  return parseMarkup(input)
    .map((s) => ('text' in s ? s.text : 'br' in s ? ' ' : ''))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The flags and the label that stand at the end of a text, after the words (`{:es}{:mx}`). */
export const trailingFlags = (segs: readonly MarkupSeg[]): { body: MarkupSeg[]; flags: Country[] } => {
  let n = segs.length;
  while (n > 0 && 'flag' in segs[n - 1]) n--;
  // a space left at the end of the words is not worth a segment of its own
  return { body: segs.slice(0, n), flags: segs.slice(n).map((s) => (s as { flag: Country }).flag) };
};
