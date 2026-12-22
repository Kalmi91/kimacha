import { appLog } from '../appLog.web';
import { errorEntry } from '../appLogFormat';

const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
let saved: Map<string, string>;

beforeEach(() => {
  saved = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
  } });
});

afterEach(() => {
  if (original) Object.defineProperty(globalThis, 'localStorage', original);
  else Reflect.deleteProperty(globalThis, 'localStorage');
});

it('persists only the last 500 web errors across module reloads', () => {
  for (let i = 0; i < 501; i++) appLog.append(errorEntry('js-error', `Failure ${i}`));
  expect(JSON.parse(saved.get('kimacha-diagnostics')!)).toHaveLength(500);
  let reloaded: typeof appLog;
  jest.isolateModules(() => { reloaded = require('../appLog.web').appLog; });
  expect(reloaded!.exportText()).not.toContain('Failure 0\n');
  expect(reloaded!.exportText()).toContain('Failure 500\n');
});

it.each(['invalid json', '{}'])('recovers from corrupt storage: %s', value => {
  saved.set('kimacha-diagnostics', value);
  expect(appLog.exportText()).toBe('Kimacha diagnostics\n');
  appLog.append(errorEntry('render-error', 'Recovered'));
  expect(appLog.exportText()).toContain('Recovered');
});

it('does not collect process exits or require browser storage during server rendering', () => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: undefined });
  expect(appLog.lastExitTimestamp()).toBe(0);
  appLog.recordExits();
  expect(() => appLog.append(errorEntry('js-error', 'SSR'))).not.toThrow();
  expect(appLog.exportText()).toBe('Kimacha diagnostics\n');
});

const messages = (log: typeof appLog) => log.unsent().map(({ entry }) => entry.message);

it('does not offer the entries logged before the sent key existed', () => {
  saved.set('kimacha-diagnostics', JSON.stringify([errorEntry('js-error', 'Old')]));
  expect(appLog.unsent()).toEqual([]);
  appLog.append(errorEntry('js-error', 'New'));
  expect(messages(appLog)).toEqual(['New']);
});

it('does not offer the old entries when the first call after the update is an append', () => {
  saved.set('kimacha-diagnostics', JSON.stringify([errorEntry('js-error', 'Old')]));
  appLog.append(errorEntry('js-error', 'New'));
  expect(messages(appLog)).toEqual(['New']);
});

it('returns the unsent entries oldest first, 50 at a time, and remembers what was marked across a reload', () => {
  for (let i = 0; i < 60; i++) appLog.append(errorEntry('js-error', `Failure ${i}`));
  const first = appLog.unsent();
  expect(first.map(({ entry }) => entry.message)).toEqual(Array.from({ length: 50 }, (_, i) => `Failure ${i}`));
  appLog.markSent(first[49].id);
  let reloaded: typeof appLog;
  jest.isolateModules(() => { reloaded = require('../appLog.web').appLog; });
  expect(messages(reloaded!)).toEqual(Array.from({ length: 10 }, (_, i) => `Failure ${50 + i}`));
});

it('keeps two entries of the same millisecond apart', () => {
  jest.spyOn(Date, 'now').mockReturnValue(1000);
  appLog.append(errorEntry('js-error', 'First'));
  appLog.append(errorEntry('js-error', 'Second'));
  jest.restoreAllMocks();
  const [first, second] = appLog.unsent();
  expect([first.entry.message, second.entry.message]).toEqual(['First', 'Second']);
  appLog.markSent(first.id);
  expect(messages(appLog)).toEqual(['Second']);
});

it('keeps logging with a corrupt sent key', () => {
  saved.set('kimacha-diagnostics-sent', 'garbage');
  expect(() => appLog.append(errorEntry('js-error', 'After'))).not.toThrow();
  expect(messages(appLog)).toEqual(['After']);
});
