import type { DB } from '@/lib/database';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';

import { buildSystem } from '../prompt';
import { addHeard, applyReply, endTalk, memoryAfter, newTalk, nextTask, type TalkLog, type TalkMemory, type TalkPrefs } from '../session';
import { appendTalkLog, loadTalkLogs, loadTalkMemory, loadTalkPrefs, loadTalkState, saveTalkMemory, saveTalkPrefs, saveTalkState } from '../store';
import type { TalkItem, TalkItemKind, TalkMaterial } from '../types';

const it_ = (kind: TalkItemKind, id: string): TalkItem => ({ kind, id, text: `${kind}-${id}`, gloss: `g-${id}` });
const list = (kind: TalkItemKind, n: number): TalkItem[] => Array.from({ length: n }, (_, i) => it_(kind, `${i}`));
const m: TalkMaterial = { sure: list('sure', 20), due: list('due', 20), hard: list('hard', 20), mistakes: list('mistake', 20), grammar: list('grammar', 20), tenses: [], level: 'A1' };
const prefs: TalkPrefs = { focus: 'mixed', model: 'fast', voice: 'better', blind: false };
const T0 = new Date(2026, 11, 8, 10, 0, 0).getTime();
const DAY = 24 * 3600 * 1000;

type Row = { itemId: string; state: string; data: unknown };
// A fake db: every method that is not the resume store's reader or writer is a spy that must stay untouched.
function fakeDb() {
  const rows: Row[] = [];
  const called: string[] = [];
  const base = {
    getOnboarding: async () => null,
    getGameProgress: async (g: string) => {
      called.push('getGameProgress');
      expect(g).toBe(RESUME_GAME_ID);
      return rows;
    },
    setGameProgress: async (g: string, itemId: string, state: string, data?: unknown) => {
      called.push('setGameProgress');
      expect(g).toBe(RESUME_GAME_ID);
      const at = rows.findIndex((r) => r.itemId === itemId);
      const row = { itemId, state, data: data ?? null };
      if (at >= 0) rows[at] = row;
      else rows.push(row);
    },
  };
  const db = new Proxy(base, {
    get(t, k: string) {
      if (k in t) return (t as Record<string, unknown>)[k];
      return (...a: unknown[]) => {
        called.push(`OTHER:${k}:${a.length}`);
        return Promise.resolve(null);
      };
    },
  }) as unknown as DB;
  return { db, rows, called };
}

function finished(open = 2) {
  let s = applyReply(nextTask(newTalk('mixed', m, null, prefs, T0), m).state, { verdict: 'info', done: false, say: 'Hola', newWords: [] }, T0);
  for (let i = 1; i <= open; i++) {
    s = addHeard(s, `frase ${i}`, T0 + i * 1000);
    s = applyReply(nextTask(s, m).state, { verdict: 'fix', done: true, say: 'No. Repítelo.', newWords: [], err: { wrong: 'a', meant: 'b', correct: `c${i}`, why: `d${i}` } }, T0 + i * 1000);
  }
  return endTalk(s, { verdict: 'info', done: true, say: 'Resumen.', newWords: [], memo: 'hablamos de comida' }, T0 + 100000);
}

describe('the conversation remembers (R13, R15)', () => {
  it('memoryAfter + saveTalkMemory keep the record, which loads back', async () => {
    const { state, log } = finished();
    const rec = memoryAfter(null, state, log, T0 + 100000);
    expect(rec.memo).toBe('hablamos de comida');
    expect(rec.day).toBe('2026-12-08');
    expect(rec.open.map((o) => o.correct)).toEqual(['c2', 'c1']);
    expect(rec.talksToday).toBe(1);
    const { db } = fakeDb();
    await saveTalkMemory(db, rec);
    expect(await loadTalkMemory(db)).toEqual(rec);
  });
  it('today adds up, another day starts again', () => {
    const { state, log } = finished();
    const prev: TalkMemory = { day: '2026-12-08', memo: 'x', open: [], minutesToday: 7, talksToday: 2 };
    const same = memoryAfter(prev, state, log, T0 + 100000);
    expect(same.talksToday).toBe(3);
    expect(same.minutesToday).toBe(7 + log.minutes);
    const other = memoryAfter({ ...prev, day: '2026-12-07' }, state, log, T0 + 100000);
    expect(other.talksToday).toBe(1);
    expect(other.minutesToday).toBe(log.minutes);
  });
  it('the next conversation gets the memo in its system block and the open mistakes as retries from turn 12', () => {
    const { state, log } = finished(3);
    const rec = memoryAfter(null, state, log, T0 + 100000);
    const next = newTalk('mixed', m, rec, prefs, T0 + DAY);
    const text = buildSystem(m, rec, 'en').map((b) => b.text).join('\n');
    expect(text).toContain('hablamos de comida');
    expect(next.retry).toHaveLength(3);
    expect(next.retry.map((r) => r.dueTurn)).toEqual([12, 15, 18]);
    expect(next.retry.every((r) => r.tries === 1)).toBe(true);
    expect(next.memo).toBe('hablamos de comida');
  });
  it('the record stays within 2000 characters even for extreme input', () => {
    const { state, log } = finished(1);
    const big = 'ñ"\\'.repeat(60);
    const errors = Array.from({ length: 40 }, (_, i) => ({ wrong: big, meant: big, correct: big, why: big, turn: i }));
    const rec = memoryAfter(null, { ...state, memo: big.repeat(5), errors }, log, T0);
    expect(JSON.stringify(rec).length).toBeLessThanOrEqual(2000);
    expect(rec.open.length).toBeLessThanOrEqual(8);
    const tiny = memoryAfter(null, { ...state, memo: '"'.repeat(1000) }, log, T0);
    expect(JSON.stringify(tiny).length).toBeLessThanOrEqual(2000);
  });
  it('appendTalkLog keeps 30 conversations (the oldest falls out) and 40 mistake rows each', async () => {
    const { db } = fakeDb();
    const row = { wrong: 'a', meant: 'b', correct: 'c', why: 'd', turn: 0 };
    for (let i = 0; i < 31; i++) {
      const log: TalkLog = { at: i, focus: 'mixed', minutes: 1, summary: 's', errors: Array.from({ length: 60 }, () => row), words: [] };
      await appendTalkLog(db, log);
    }
    const logs = await loadTalkLogs(db);
    expect(logs).toHaveLength(30);
    expect(logs[0].at).toBe(1);
    expect(logs[29].at).toBe(30);
    expect(logs.every((l) => l.errors.length <= 40)).toBe(true);
  });
  it('the store calls only the resume store (game_progress) and defaults bad prefs', async () => {
    const { db, called, rows } = fakeDb();
    const { state, log } = finished();
    await saveTalkMemory(db, memoryAfter(null, state, log, T0));
    await appendTalkLog(db, log);
    await saveTalkPrefs(db, { ...prefs, blind: true });
    await saveTalkState(db, newTalk('mixed', m, null, prefs, T0));
    expect(await loadTalkState(db, T0 + 1000)).not.toBeNull();
    await saveTalkState(db, null);
    expect(await loadTalkState(db, T0 + 1000)).toBeNull();
    expect(called.filter((c) => c.startsWith('OTHER'))).toEqual([]);
    expect(called).toContain('setGameProgress');
    expect(rows.every((r) => r.itemId.startsWith('speech-talk-'))).toBe(true);
    const bad = fakeDb();
    bad.rows.push({ itemId: 'speech-talk-prefs', state: 'saved', data: { focus: 'zzz', model: 7, voice: null, blind: 'yes' } });
    expect(await loadTalkPrefs(bad.db)).toEqual({ focus: 'mixed', model: 'fast', voice: 'better', blind: false });
  });
});
