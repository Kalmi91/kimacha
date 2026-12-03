export const MAX_REJECTED_ROWS = 500;
export const MAX_REJECTED_TEXT = 200;

export interface RejectedAnswerEntry {
  at: number;
  where: string;
  itemId: string;
  typed: string;
  expected: string;
  lang: string;
  strictAccents: boolean;
}

export function isRejectedAnswerEntry(value: unknown): value is RejectedAnswerEntry {
  if (typeof value !== 'object' || value === null) return false;
  const e = value as Record<string, unknown>;
  return (
    typeof e.at === 'number' && Number.isFinite(e.at) &&
    typeof e.where === 'string' && typeof e.itemId === 'string' &&
    typeof e.typed === 'string' && typeof e.expected === 'string' &&
    typeof e.lang === 'string' && typeof e.strictAccents === 'boolean'
  );
}

/** 'U+0068 U+0061': every code point of the text, so invisible characters show; '' for ''. */
export function codePoints(text: string): string {
  const out: string[] = [];
  for (const ch of text) out.push(`U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`);
  return out.join(' ');
}

export function formatRejectedAnswers(entries: RejectedAnswerEntry[]): string {
  if (entries.length === 0) return '';
  return `Rejected answers\n${entries
    .map((e) => `${new Date(e.at).toISOString()} ${e.where} ${e.itemId} lang=${e.lang} accents=${e.strictAccents ? 1 : 0} typed=${JSON.stringify(e.typed)} expected=${JSON.stringify(e.expected)} codes=${codePoints(e.typed)}\n`)
    .join('')}`;
}
