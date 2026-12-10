// A hand-marked form: the changed letters are in square brackets, "s[i]guió".
// splitMarked cuts it into plain / marked parts for rendering; stripMarks gives
// the bare form back (what the audit compares with the table cell).
export interface MarkPart {
  text: string;
  marked: boolean;
}

export function splitMarked(s: string): MarkPart[] {
  const parts: MarkPart[] = [];
  const re = /\[([^\]]*)\]/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s)) !== null) {
    if (m.index > last) parts.push({ text: s.slice(last, m.index), marked: false });
    if (m[1]) parts.push({ text: m[1], marked: true });
    last = m.index + m[0].length;
  }
  if (last < s.length) parts.push({ text: s.slice(last), marked: false });
  return parts;
}

export function stripMarks(s: string): string {
  return s.replace(/[[\]]/g, '');
}

// The word of a marked sentence that holds the mark, bare and lower-case, without the punctuation around it:
// "¿O[í]ste la canción?" -> "oíste". Undefined when nothing is marked.
export function markedWord(s: string): string | undefined {
  const word = s.split(/\s+/).find((w) => w.includes('['));
  return word === undefined ? undefined : stripMarks(word).toLowerCase().replace(/^[¿¡"'(«]+|[.,;:!?"')»…]+$/g, '');
}
