/** @jest-environment node */
// The A1 intro card switch: on until the learner turns it off, per language pair, kept by the learner store, the
// Settings row's setter and the backup (native file and web memory store alike).
import { openSqlJsDb, type SqlJsDriver } from '@/lib/testing/sqljsDriver';
import { validateBackupPayload } from '@/lib/backup';
import { MemoryDB } from '@/lib/database.web';
import { LearnerStore } from '@/lib/learner';
import { getDb } from '../database';

let mockDriver: SqlJsDriver;
jest.mock('expo-sqlite', () => ({ openDatabaseAsync: async () => mockDriver }));
jest.unmock('../database');

it('is on by default, the learner store reads and writes it, and a native backup carries it', async () => {
  mockDriver = await openSqlJsDb();
  try {
    const db = getDb();
    await db.setOnboarding('en', 'es');
    expect(await db.getIntroCard()).toBe(true);
    const learner = new LearnerStore();
    expect(learner.getState().introCard).toBe(true);
    await learner.setIntroCard(false);
    expect(learner.getState().introCard).toBe(false);
    expect(await db.getIntroCard()).toBe(false);
    const other = new LearnerStore();
    expect(await other.refresh(['introCard'])).toMatchObject({ introCard: false });
    // and it survives a backup export and import on the native file
    const payload = validateBackupPayload(await db.exportAll());
    await db.setIntroCard(true);
    expect(await db.getIntroCard()).toBe(true);
    await db.importAll(payload);
    expect(await db.getIntroCard()).toBe(false);
  } finally {
    await mockDriver.closeAsync();
  }
});

it('survives a backup export and import on the web memory store, and an old backup leaves it on', async () => {
  const db = new MemoryDB();
  await db.setOnboarding('en', 'es');
  expect(await db.getIntroCard()).toBe(true);
  await db.setIntroCard(false);
  const backup = validateBackupPayload(await db.exportAll());
  const restored = new MemoryDB();
  await restored.setOnboarding('en', 'es');
  await restored.importAll(backup);
  expect(await restored.getIntroCard()).toBe(false);
  const fresh = new MemoryDB();
  await fresh.setOnboarding('en', 'es');
  await fresh.importAll(validateBackupPayload(await new MemoryDB().exportAll()));
  expect(await fresh.getIntroCard()).toBe(true);
});

