import { MAX_LOG_ROWS, MAX_UNSENT_ROWS, formatAppLog, type AppLogEntry, type UnsentEntry } from './appLogFormat';

const STORAGE_KEY = 'kimacha-diagnostics';
const SENT_KEY = 'kimacha-diagnostics-sent';

function readEntries(): AppLogEntry[] {
  const saved = globalThis.localStorage?.getItem(STORAGE_KEY);
  if (!saved) return [];
  try {
    const entries: AppLogEntry[] = JSON.parse(saved);
    return Array.isArray(entries) ? entries.slice(-MAX_LOG_ROWS) : [];
  } catch {
    return [];
  }
}

// The time of the last entry crashReport.ts has dealt with. The entries from before crash reports existed count as sent.
function sentUntil(): number {
  const saved = globalThis.localStorage?.getItem(SENT_KEY);
  if (saved && Number.isFinite(Number(saved))) return Number(saved);
  const last = readEntries().at(-1)?.timestamp ?? 0;
  globalThis.localStorage?.setItem(SENT_KEY, String(last));
  return last;
}

export const appLog = {
  append(entry: AppLogEntry): void {
    const until = sentUntil();
    const before = readEntries();
    // The time is the id of an entry, so two errors of the same millisecond may not share one.
    const timestamp = Math.max(entry.timestamp, until + 1, (before.at(-1)?.timestamp ?? 0) + 1);
    const entries = [...before, { ...entry, timestamp }].slice(-MAX_LOG_ROWS);
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(entries));
  },
  lastExitTimestamp(): number { return 0; },
  recordExits(): void {},
  unsent(): UnsentEntry[] {
    const until = sentUntil();
    return readEntries().filter(entry => entry.timestamp > until).slice(0, MAX_UNSENT_ROWS).map(entry => ({ id: entry.timestamp, entry }));
  },
  markSent(id: number): void {
    globalThis.localStorage?.setItem(SENT_KEY, String(id));
  },
  exportText(): string { return formatAppLog(readEntries()); },
};
