// Learners of Hungarian cannot type á é í ó ö ő ú ü ű when their keyboard has no such keys:
// the Words card shows a row of accent keys above the answer field (Hungarian only for now).

const ACCENT_KEYS_BY_LANG: Record<string, readonly string[]> = {
  hu: ['á', 'é', 'í', 'ó', 'ö', 'ő', 'ú', 'ü', 'ű'],
};

/** The accent keys for the language being typed (none = no row for that language). */
export function accentKeysFor(lang: string): readonly string[] {
  return ACCENT_KEYS_BY_LANG[lang] ?? [];
}

/** Puts `ch` at the caret (replaces the selected range; `null` selection = append). `caret` is right after `ch`. */
export function insertAtCaret(
  text: string,
  selection: { start: number; end: number } | null,
  ch: string,
): { text: string; caret: number } {
  const clamp = (n: number) => Math.min(Math.max(n, 0), text.length);
  const start = selection ? clamp(Math.min(selection.start, selection.end)) : text.length;
  const end = selection ? clamp(Math.max(selection.start, selection.end)) : text.length;
  return { text: text.slice(0, start) + ch + text.slice(end), caret: start + ch.length };
}
