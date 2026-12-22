// An Android crash seen across two app starts (lib/appDiagnostics + lib/crashReport): the fatal is only written down,
// the next start adds the system's "process ended" row and sends one report for the two.
const mockRows: { id: number; entry: any }[] = [];
let mockSent = 0;
const mockExit = jest.fn();

jest.mock('../appLog', () => ({
  appLog: {
    append: (entry: any) => mockRows.push({ id: mockRows.length + 1, entry }),
    unsent: () => mockRows.filter((r) => r.id > mockSent),
    markSent: (id: number) => { mockSent = id; },
    lastExitTimestamp: () => 0,
    recordExits: (exits: any[]) => {
      const { exitEntry } = jest.requireActual('../appLogFormat');
      for (const e of exits) mockRows.push({ id: mockRows.length + 1, entry: exitEntry(e) });
    },
  },
}));
jest.mock('../buildFlavor', () => ({ IS_PLAY_BUILD: false }));
jest.mock('../../modules/app-diagnostics', () => ({ getProcessExitReasons: () => mockExit() }));

import { Platform } from 'react-native';

const fetchMock = jest.fn();
const realFetch = global.fetch;

function start() {
  let diag!: typeof import('../appDiagnostics');
  let report!: typeof import('../crashReport');
  jest.isolateModules(() => {
    diag = require('../appDiagnostics');
    report = require('../crashReport');
  });
  return { ...diag, ...report };
}

beforeEach(() => {
  mockRows.length = 0;
  mockSent = 0;
  fetchMock.mockReset().mockResolvedValue({ ok: true, status: 200 });
  global.fetch = fetchMock as unknown as typeof fetch;
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.replaceProperty(globalThis as typeof globalThis & { __DEV__: boolean }, '__DEV__', false);
});
afterEach(() => {
  jest.restoreAllMocks();
  global.fetch = realFetch;
});

it('one fatal crash and its process-exit row on the next start give one report', async () => {
  const first = start();
  first.logError('js-fatal', new Error('boom'));
  expect(fetchMock).not.toHaveBeenCalled();

  mockExit.mockResolvedValue([{ timestamp: Date.now() + 1000, reason: 4, description: 'crash', pssKb: 1, rssKb: 1 }]);
  const second = start();
  await second.collectProcessExits();
  await second.sendCrashReports();

  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).event).toBe('js-fatal');
  expect(mockSent).toBe(2);
});
