// A backup can carry empty singleton tables (streak, user_meta). After the restore the app keeps running without a
// restart, so the native store must still have those rows: a missing streak row made every grade throw.
// The real SqliteStore runs on node:sqlite here.
jest.unmock('../database');
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: async () => {
    // jest's resolver does not know the node:sqlite builtin, so it is taken from the process.
    const { DatabaseSync } = (process as any).getBuiltinModule('node:sqlite');
    const sql = new DatabaseSync(':memory:');
    const args = (p: unknown[]) => (Array.isArray(p[0]) ? p[0] : p);
    return {
      execAsync: async (q: string) => { sql.exec(q); },
      runAsync: async (q: string, ...p: unknown[]) => sql.prepare(q).run(...args(p)),
      getFirstAsync: async (q: string, ...p: unknown[]) => sql.prepare(q).get(...args(p)) ?? null,
      getAllAsync: async (q: string, ...p: unknown[]) => sql.prepare(q).all(...args(p)),
      withTransactionAsync: async (task: () => Promise<void>) => {
        sql.exec('BEGIN');
        try {
          await task();
          sql.exec('COMMIT');
        } catch (e) {
          sql.exec('ROLLBACK');
          throw e;
        }
      },
    };
  },
}));

import { validateBackupPayload } from '../backup';
import { getDb } from '../database';

it('a restore with empty singleton tables leaves a streak that the next grade can count', async () => {
  const db = getDb();
  await db.setOnboarding('en', 'es');
  const backup = JSON.parse(JSON.stringify(await db.exportAll()));
  backup.tables.streak = [];
  backup.tables.user_meta = [];
  await db.importAll(validateBackupPayload(backup));
  await db.updateStreak();
  expect((await db.getStreak()).current_count).toBe(1);
});
