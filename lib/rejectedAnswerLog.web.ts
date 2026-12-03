import { MAX_REJECTED_ROWS, MAX_REJECTED_TEXT, formatRejectedAnswers, isRejectedAnswerEntry, type RejectedAnswerEntry } from './rejectedAnswerFormat';

export { MAX_REJECTED_ROWS, type RejectedAnswerEntry } from './rejectedAnswerFormat';
const STORAGE_KEY = 'kimacha-rejected-answers';

function readEntries(): RejectedAnswerEntry[] {
  const saved = globalThis.localStorage?.getItem(STORAGE_KEY);
  if (!saved) return [];
  try {
    const value: unknown = JSON.parse(saved);
    return Array.isArray(value) ? value.filter(isRejectedAnswerEntry).slice(-MAX_REJECTED_ROWS) : [];
  } catch { return []; }
}

// Diagnostics must never interrupt grading, even when storage is unavailable.
export const rejectedAnswerLog = {
  append(entry: RejectedAnswerEntry): void {
    try {
      if (!isRejectedAnswerEntry(entry)) return;
      const cut = { ...entry, typed: entry.typed.slice(0, MAX_REJECTED_TEXT), expected: entry.expected.slice(0, MAX_REJECTED_TEXT) };
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify([...readEntries(), cut].slice(-MAX_REJECTED_ROWS)));
    } catch { /* Diagnostic storage is best effort. */ }
  },
  exportText(): string {
    try { return formatRejectedAnswers(readEntries().sort((a, b) => a.at - b.at)); }
    catch { return ''; }
  },
};
