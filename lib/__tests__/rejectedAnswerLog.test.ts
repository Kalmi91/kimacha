jest.mock('expo-sqlite', () => ({ openDatabaseSync: (...args: unknown[]) => mockOpen(...args) }));
const initSqlJs = require('sql.js/dist/sql-asm.js');
const mockOpen = jest.fn();
let sql: any;
let raw: any;
let driver: any;
let rejectedAnswerLog: typeof import('../rejectedAnswerLog')['rejectedAnswerLog'];
const entry = (at: number, typed = 'hablo') => ({ at, where: 'deck', itemId: `t:${at}`, typed, expected: 'hablé', lang: 'es', strictAccents: true });
beforeAll(async () => { sql = await initSqlJs(); });
beforeEach(() => {
  raw = new sql.Database();
  const query = (source: string, params: unknown[] = []) => {
    const statement = raw.prepare(source); statement.bind(params);
    const result = [];
    try { while (statement.step()) result.push(statement.getAsObject()); return result; }
    finally { statement.free(); }
  };
  driver = {
    execSync: (source: string) => raw.exec(source), closeSync: jest.fn(),
    runSync: (source: string, params: unknown[] = []) => raw.run(source, params),
    getAllSync: query, getFirstSync: (source: string, params: unknown[]) => query(source, params)[0] ?? null,
    withTransactionSync: (task: () => void) => { raw.exec('BEGIN'); try { task(); raw.exec('COMMIT'); } catch (e) { raw.exec('ROLLBACK'); throw e; } },
  };
  mockOpen.mockReset().mockReturnValue(driver);
  jest.isolateModules(() => { rejectedAnswerLog = require('../rejectedAnswerLog').rejectedAnswerLog; });
});
afterEach(() => raw.close());
it('stores a rejected answer and exports the typed text', () => {
  expect(rejectedAnswerLog.exportText()).toBe('');
  rejectedAnswerLog.append(entry(0, 'ha blo'));
  expect(mockOpen).toHaveBeenCalledWith('kimacha-diagnostics.db');
  const text = rejectedAnswerLog.exportText();
  expect(text.startsWith('Rejected answers\n')).toBe(true);
  expect(text).toContain('1970-01-01T00:00:00.000Z deck t:0 lang=es accents=1 typed="ha blo" expected="hablé"');
});
it('keeps the newest 500 rows', () => {
  for (let i = 0; i <= 500; i++) rejectedAnswerLog.append(entry(i));
  const lines = rejectedAnswerLog.exportText().split('\n').filter(Boolean);
  expect(lines).toHaveLength(501);
  expect(lines[1]).toContain(' deck t:1 ');
  expect(lines[500]).toContain(' deck t:500 ');
});
it('cuts the text to 200 characters', () => {
  rejectedAnswerLog.append(entry(0, 'x'.repeat(300)));
  const text = rejectedAnswerLog.exportText();
  expect(text).toContain(`typed="${'x'.repeat(200)}"`);
  expect(text).not.toContain('x'.repeat(201));
});
it('ignores an invalid entry', () => {
  rejectedAnswerLog.append({ ...entry(0), typed: 5 } as never);
  rejectedAnswerLog.append(null as never);
  expect(rejectedAnswerLog.exportText()).toBe('');
});
it.each(['open', 'create', 'write', 'read'])('swallows database failures: %s', mode => {
  const fail = () => { throw new Error('disk error'); };
  if (mode === 'open') mockOpen.mockImplementation(fail);
  if (mode === 'create') driver.execSync = fail;
  if (mode === 'write') driver.runSync = fail;
  if (mode === 'read') { driver.getAllSync = fail; driver.getFirstSync = fail; }
  expect(() => rejectedAnswerLog.append(entry(0))).not.toThrow();
  expect(rejectedAnswerLog.exportText()).toBe('');
});
