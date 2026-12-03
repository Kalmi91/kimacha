import { rejectedAnswerLog } from '../rejectedAnswerLog.web';

const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
let saved: Map<string, string>;
const entry = (at: number, typed = 'hablo') => ({ at, where: 'deck', itemId: `t:${at}`, typed, expected: 'hablé', lang: 'es', strictAccents: true });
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
it('stores a rejected answer under its key and exports the typed text', () => {
  expect(rejectedAnswerLog.exportText()).toBe('');
  rejectedAnswerLog.append(entry(0, 'ha blo'));
  expect(saved.has('kimacha-rejected-answers')).toBe(true);
  expect(rejectedAnswerLog.exportText()).toContain('1970-01-01T00:00:00.000Z deck t:0 lang=es accents=1 typed="ha blo" expected="hablé"');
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
  expect(rejectedAnswerLog.exportText()).toBe('');
});
it.each(['bad', '{}', '[null]'])('recovers from corrupt storage %s', value => {
  saved.set('kimacha-rejected-answers', value);
  expect(rejectedAnswerLog.exportText()).toBe('');
  rejectedAnswerLog.append(entry(0));
  expect(rejectedAnswerLog.exportText()).toContain(' deck t:0 ');
});
it.each(['absent', 'get', 'set', 'property'])('swallows storage failures: %s', mode => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, ...(mode === 'property' ? { get: () => { throw new Error('blocked'); } } : { value: mode === 'absent' ? undefined : {
    getItem: () => { if (mode === 'get') throw new Error('blocked'); return null; },
    setItem: () => { throw new Error('full'); },
  } }) });
  expect(() => rejectedAnswerLog.append(entry(0))).not.toThrow();
  expect(rejectedAnswerLog.exportText()).toBe('');
});
