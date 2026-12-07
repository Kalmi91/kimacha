// clearMistakes() on the native (expo-sqlite) store: only the two mistake tables are deleted from.

const mockSql: string[] = [];
const mockFakeDb = {
  runAsync: jest.fn(async (sql: string) => {
    mockSql.push(sql);
    return {};
  }),
  execAsync: jest.fn(async (sql: string) => {
    mockSql.push(sql);
  }),
  getFirstAsync: jest.fn(async () => null),
  getAllAsync: jest.fn(async () => []),
  withTransactionAsync: jest.fn(async (fn: () => Promise<void>) => fn()),
};

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: async () => mockFakeDb }));
// jest.setup.js maps the database to the sql.js one; this test is about the native layer.
jest.unmock('../database');
jest.mock('../db/migrations', () => ({ runMigrations: async () => 'en→es' }));

import { getDb } from '../database';

describe('clearMistakes (native db)', () => {
  it('deletes from mistake_batches and mistake_cards, and from no other table', async () => {
    mockSql.length = 0;
    await getDb().clearMistakes();
    const statements = mockSql.map((s) => s.replace(/\s+/g, ' ').trim().toUpperCase());
    const deletes = statements.filter((s) => s.startsWith('DELETE'));
    expect(deletes.sort()).toEqual(['DELETE FROM MISTAKE_BATCHES', 'DELETE FROM MISTAKE_CARDS']);
    expect(statements.filter((s) => !s.startsWith('DELETE'))).toEqual([]);
  });
});

describe('clearMistakes (native db) transaction', () => {
  it('both deletes run inside one transaction', async () => {
    mockFakeDb.withTransactionAsync.mockClear();
    mockSql.length = 0;
    await getDb().clearMistakes();
    expect(mockFakeDb.withTransactionAsync).toHaveBeenCalledTimes(1);
  });
});
