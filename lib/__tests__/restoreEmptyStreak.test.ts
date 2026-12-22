// A backup can carry empty singleton tables (streak, user_meta). After the restore the app keeps running without a
// restart, so the native store must still have those rows: a missing streak row made every grade throw.
// The real SqliteStore runs on sql.js here (lib/testing/sqljsDriver.ts).
jest.unmock('../database');
jest.mock('expo-sqlite', () => ({ openDatabaseAsync: () => require('@/lib/testing/sqljsDriver').openSqlJsDb() }));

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
