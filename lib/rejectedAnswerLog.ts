import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';
import { MAX_REJECTED_ROWS, MAX_REJECTED_TEXT, formatRejectedAnswers, isRejectedAnswerEntry, type RejectedAnswerEntry } from './rejectedAnswerFormat';

export { MAX_REJECTED_ROWS, type RejectedAnswerEntry } from './rejectedAnswerFormat';
let database: SQLiteDatabase | null = null;

function getLogDb(): SQLiteDatabase {
  if (database) return database;
  const db = openDatabaseSync('kimacha-diagnostics.db');
  try {
    db.execSync(`CREATE TABLE IF NOT EXISTS rejected_answer (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      at INTEGER NOT NULL, place TEXT NOT NULL, itemId TEXT NOT NULL,
      typed TEXT NOT NULL, expected TEXT NOT NULL, lang TEXT NOT NULL, strictAccents INTEGER NOT NULL
    );`);
    database = db;
    return db;
  } catch (error) {
    db.closeSync();
    throw error;
  }
}

type Row = Omit<RejectedAnswerEntry, 'where' | 'strictAccents'> & { place: string; strictAccents: number };

// Diagnostics must never interrupt grading, even when storage is unavailable.
export const rejectedAnswerLog = {
  append(entry: RejectedAnswerEntry): void {
    try {
      if (!isRejectedAnswerEntry(entry)) return;
      const db = getLogDb();
      db.withTransactionSync(() => {
        db.runSync('INSERT INTO rejected_answer (at, place, itemId, typed, expected, lang, strictAccents) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [entry.at, entry.where, entry.itemId, entry.typed.slice(0, MAX_REJECTED_TEXT), entry.expected.slice(0, MAX_REJECTED_TEXT), entry.lang, entry.strictAccents ? 1 : 0]);
        db.runSync(`DELETE FROM rejected_answer WHERE seq NOT IN (SELECT seq FROM rejected_answer ORDER BY seq DESC LIMIT ${MAX_REJECTED_ROWS})`);
      });
    } catch { /* Diagnostic storage is best effort. */ }
  },
  exportText(): string {
    try {
      const rows = getLogDb().getAllSync<Row>('SELECT at, place, itemId, typed, expected, lang, strictAccents FROM rejected_answer ORDER BY at, seq');
      return formatRejectedAnswers(rows.map((r) => ({ at: r.at, where: r.place, itemId: r.itemId, typed: r.typed, expected: r.expected, lang: r.lang, strictAccents: r.strictAccents === 1 })));
    } catch { return ''; }
  },
};
