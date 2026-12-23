import type * as SQLite from 'expo-sqlite';

// The singleton rows (streak, user_meta) the app reads without a null check.
export async function ensureSingletonRows(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.runAsync('INSERT OR IGNORE INTO streak (id, current_count, longest_count) VALUES (1, 0, 0)');
  const meta = await db.getFirstAsync<any>('SELECT id FROM user_meta WHERE id = 1');
  if (!meta) {
    // user_id is NOT NULL but nothing reads it (the analytics that sent it are gone),
    // so a new install gets an empty value, not a persistent random identifier.
    await db.runAsync('INSERT INTO user_meta (id, user_id, first_use_date) VALUES (1, ?, ?)', ['', new Date().toISOString()]);
  }
}
