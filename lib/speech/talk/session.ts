import type { TalkModelChoice } from './config';
import type { TalkTask } from './prompt';
import type { TalkFocus, TalkItem, TalkItemKind, TalkMaterial, TalkReply, TalkTurn } from './types';

// The engine of the AI conversation: pure logic (no React, no clock, no random, no network, no database).
// Every function returns a new state; the caller passes the time in ms and reloads the material (it is not stored).
export const TALK_LIMITS = {
  warmupTurns: 10, keptTurns: 60, errRows: 40, retryQueue: 10, retryGap: 5, usedIds: 200, maxTurnSeconds: 60,
  resumeHours: 12, stateChars: 60000, learnerChars: 300, errFieldChars: 120,
  itemTurnCap: { word: 4, mistake: 3, grammar: 4, retry: 2, free: 4 },
} as const;

const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s);
const KEPT_WORD_TURNS = 16;
const MAX_LOG_WORDS = 60;
const DUE_STEP = 25;
const DUE_USED_SHARE = 0.8;

export interface TalkPrefs { focus: TalkFocus; model: TalkModelChoice; voice: 'better' | 'phone'; blind: boolean }
export interface TalkErrRow { wrong: string; meant: string; correct: string; why: string; turn: number; itemKey?: string; resolved?: boolean }
export interface TalkCurrent { kind: TalkItemKind; item?: TalkItem; step: number; learnerTurns: number; retryKey?: string }
interface TalkMove { slot: number; nIndex: number; resetSure: boolean; retryKey?: string }
// An old mistake that comes back: errTurn points at its row in errors (none when it came from yesterday's memory).
export interface TalkRetryRow { key: string; why: string; correct: string; wrong: string; errTurn?: number; dueTurn: number; tries: number }
export interface TalkMemory { day: string; memo: string; open: { why: string; correct: string }[]; minutesToday: number; talksToday: number }

export interface TalkState {
  v: 1;
  focus: TalkFocus;
  model: TalkModelChoice;
  voice: 'better' | 'phone';
  blind: boolean;
  startedAt: number;
  updatedAt: number;
  turns: TalkTurn[];
  learnerTurns: number;
  seconds: number;
  level: 1 | 2 | 3;
  slot: number;
  nIndex: number;
  current: TalkCurrent | null;
  pending: TalkTask | null;
  nextMove: TalkMove | null;
  used: string[];
  words: string[];
  errors: TalkErrRow[];
  retry: TalkRetryRow[];
  streak: { ok: number; fix: number };
  memo?: string;
  dueOffset: number;
  ended: boolean;
  summary?: string;
}

export interface TalkLog { at: number; focus: TalkFocus; minutes: number; summary: string; errors: TalkErrRow[]; words: string[] }

type ListKind = 'due' | 'hard' | 'mistake' | 'grammar';
// The N places of the pattern N, N, S, per selector (repeats by nIndex).
const N_ROWS: Record<TalkFocus, ListKind[]> = {
  words: ['due', 'due', 'hard'],
  mistakes: ['mistake', 'mistake', 'hard'],
  grammar: ['grammar', 'grammar', 'due'],
  mixed: ['due', 'hard', 'due', 'mistake', 'grammar'],
};

// The S places of the pattern per level (slot modulo its length): 1: N S S, 2: N N S, 3: N N N S.
const SURE_AT: Record<1 | 2 | 3, boolean[]> = { 1: [false, true, true], 2: [false, false, true], 3: [false, false, false, true] };
const MAX_TRIES = 3;
const MEMORY_CHARS = 2000;
const MEMORY_OPEN = 8;

const isWord = (kind: TalkItemKind) => kind === 'sure' || kind === 'due' || kind === 'hard';

// due and hard are the same word whatever the list: one shared key; sure words have their own (they may come round again).
function keyOf(kind: TalkItemKind, item: TalkItem): string {
  if (kind === 'due' || kind === 'hard') return `w:${item.id}`;
  return `${kind}:${item.id}`;
}

const itemKey = (c: TalkCurrent): string | undefined => (c.item ? keyOf(c.kind, c.item) : undefined);

function capOf(kind: TalkItemKind): number {
  const caps = TALK_LIMITS.itemTurnCap;
  if (isWord(kind)) return caps.word;
  if (kind === 'mistake') return caps.mistake;
  if (kind === 'grammar') return caps.grammar;
  if (kind === 'retry') return caps.retry;
  return caps.free;
}

const listOf = (m: TalkMaterial, kind: ListKind): TalkItem[] =>
  kind === 'due' ? m.due : kind === 'hard' ? m.hard : kind === 'mistake' ? m.mistakes : m.grammar;

interface Pick { kind: TalkItemKind; item?: TalkItem; move: TalkMove; retry?: TalkRetryRow }

function lastAiVerdict(state: TalkState): TalkTurn['verdict'] {
  for (let i = state.turns.length - 1; i >= 0; i--) if (state.turns[i].who === 'ai') return state.turns[i].verdict;
  return undefined;
}

function pickItem(state: TalkState, material: TalkMaterial): Pick {
  const used = new Set(state.used);
  const stay: TalkMove = { slot: state.slot, nIndex: state.nIndex, resetSure: false };
  // A due retry comes first, takes no place in the pattern, and never right after a mistake.
  if (lastAiVerdict(state) !== 'fix') {
    const row = state.retry.find((r) => r.dueTurn <= state.learnerTurns && r.key !== state.current?.retryKey);
    if (row) return { kind: 'retry', move: { ...stay, retryKey: row.key }, retry: row };
  }
  const firstFree = (kind: ListKind): TalkItem | undefined => listOf(material, kind).find((it) => !used.has(keyOf(kind, it)));
  // sure words may repeat: when every one is used, the cycle starts again.
  const sure = (): Pick | null => {
    if (!material.sure.length) return null;
    let it = material.sure.find((s) => !used.has(keyOf('sure', s)));
    const resetSure = !it;
    if (!it) it = material.sure[0];
    return { kind: 'sure', item: it, move: { ...stay, resetSure } };
  };
  const afterSlot = (nIndex: number, resetSure: boolean): TalkMove => ({ slot: state.slot + 1, nIndex, resetSure });
  const sureAtSlot = (): Pick | null => {
    const p = sure();
    return p ? { ...p, move: afterSlot(state.nIndex, p.move.resetSure) } : null;
  };
  const normalPlace = (): Pick | null => {
    const row = N_ROWS[state.focus];
    for (let j = 0; j < row.length; j++) {
      const kind = row[(state.nIndex + j) % row.length];
      const it = firstFree(kind);
      if (it) return { kind, item: it, move: afterSlot((state.nIndex + j + 1) % row.length, false) };
    }
    return null;
  };

  if (state.learnerTurns < TALK_LIMITS.warmupTurns) {
    const s = sure();
    if (s) return s;
    const due = firstFree('due');
    if (due) return { kind: 'due', item: due, move: stay };
  }
  const pattern = SURE_AT[state.level];
  const isSure = pattern[state.slot % pattern.length];
  const found = isSure ? sureAtSlot() ?? normalPlace() : normalPlace() ?? sureAtSlot();
  return found ?? { kind: 'free', move: afterSlot(state.nIndex, false) };
}

function levelOf(state: TalkState): 1 | 2 | 3 {
  return state.learnerTurns < TALK_LIMITS.warmupTurns ? 1 : state.level;
}

// The picked item becomes the current one: the used list, the words of the log and the pattern positions move now.
function startItem(state: TalkState, kind: TalkItemKind, item: TalkItem | undefined, move: TalkMove): TalkState {
  let used = state.used;
  if (move.resetSure) used = used.filter((k) => !k.startsWith('sure:'));
  if (item) used = [...used, keyOf(kind, item)].slice(-TALK_LIMITS.usedIds);
  let words = state.words;
  if (item && isWord(kind) && !words.includes(item.text)) words = [...words, item.text].slice(-MAX_LOG_WORDS);
  return {
    ...state,
    used,
    words,
    slot: move.slot,
    nIndex: move.nIndex,
    current: { kind, ...(item ? { item } : {}), step: 1, learnerTurns: 0, ...(move.retryKey ? { retryKey: move.retryKey } : {}) },
  };
}

export function newTalk(focus: TalkFocus, material: TalkMaterial, memory: { memo?: string; open?: { why: string; correct: string }[] } | null, prefs: TalkPrefs, now: number): TalkState {
  void material;
  return {
    v: 1,
    focus,
    model: prefs.model,
    voice: prefs.voice,
    blind: prefs.blind,
    startedAt: now,
    updatedAt: now,
    turns: [],
    learnerTurns: 0,
    seconds: 0,
    level: 2,
    slot: 0,
    nIndex: 0,
    current: null,
    pending: null,
    nextMove: null,
    used: [],
    words: [],
    errors: [],
    retry: (memory?.open ?? []).slice(0, MEMORY_OPEN).map((o, i): TalkRetryRow => ({
      key: `m${i}`, why: cut(o.why, TALK_LIMITS.errFieldChars), correct: cut(o.correct, TALK_LIMITS.errFieldChars), wrong: '',
      dueTurn: TALK_LIMITS.warmupTurns + 2 + 3 * i, tries: 1,
    })),
    streak: { ok: 0, fix: 0 },
    ...(memory?.memo ? { memo: memory.memo } : {}),
    dueOffset: 0,
    ended: false,
  };
}

export function nextTask(state: TalkState, material: TalkMaterial): { state: TalkState; task: TalkTask } {
  const level = levelOf(state);
  if (!state.current) {
    const p = pickItem(state, material);
    const started = startItem(state, p.kind, p.item, p.move);
    const task: TalkTask = {
      phase: state.turns.length === 0 ? 'open' : 'item',
      kind: p.kind,
      ...(p.item ? { item: p.item } : {}),
      level,
      step: 1,
      ...(p.retry ? { retryWhy: p.retry.why, retryCorrect: p.retry.correct } : {}),
    };
    return { state: { ...started, pending: task, nextMove: null }, task };
  }
  const cur = state.current;
  const n = pickItem(state, material);
  const task: TalkTask = {
    phase: 'item',
    kind: cur.kind,
    ...(cur.item ? { item: cur.item } : {}),
    level,
    step: cur.step + 1,
    next: { kind: n.kind, ...(n.item ? { item: n.item } : {}), ...(n.retry ? { retryWhy: n.retry.why, retryCorrect: n.retry.correct } : {}) },
    ...(cur.learnerTurns >= capOf(cur.kind) ? { lastTurn: true } : {}),
  };
  return { state: { ...state, pending: task, nextMove: n.move }, task };
}

// Keeps the last 60 turns; newWords stay only on the last 16.
function keepTurns(turns: TalkTurn[]): TalkTurn[] {
  const kept = turns.slice(-TALK_LIMITS.keptTurns);
  const oldEnd = kept.length - KEPT_WORD_TURNS;
  return kept.map((t, i) => {
    if (i >= oldEnd || !t.newWords) return t;
    const { newWords, ...rest } = t;
    void newWords;
    return rest;
  });
}

export function applyReply(state: TalkState, reply: TalkReply, now: number): TalkState {
  const cur = state.current;
  const key = cur ? itemKey(cur) : undefined;
  const turn: TalkTurn = {
    who: 'ai',
    text: reply.say,
    at: now,
    verdict: reply.verdict,
    ...(reply.newWords.length ? { newWords: reply.newWords } : {}),
    ...(key ? { itemKey: key } : {}),
  };
  let errors = state.errors;
  let retry = state.retry;
  const learnerTurns = state.learnerTurns;
  if (reply.verdict === 'fix' && reply.err) {
    const f = TALK_LIMITS.errFieldChars;
    const row: TalkErrRow = {
      wrong: cut(reply.err.wrong, f), meant: cut(reply.err.meant, f), correct: cut(reply.err.correct, f), why: cut(reply.err.why, f),
      turn: state.learnerTurns,
      ...(key ? { itemKey: key } : {}),
    };
    errors = [...errors, row].slice(-TALK_LIMITS.errRows);
    // A mistake made in a retry item is the same open mistake (judged below), not a new one.
    if (cur?.kind !== 'retry') {
      retry = [...retry, { key: `e${learnerTurns}`, why: row.why, correct: row.correct, wrong: row.wrong, errTurn: learnerTurns, dueTurn: learnerTurns + TALK_LIMITS.retryGap, tries: 1 }]
        .slice(-TALK_LIMITS.retryQueue);
    }
  }
  const retryRow = cur?.kind === 'retry' ? retry.find((r) => r.key === cur.retryKey) : undefined;
  if (retryRow && reply.verdict === 'ok') {
    retry = retry.filter((r) => r !== retryRow);
    if (retryRow.errTurn !== undefined) errors = errors.map((e) => (e.turn === retryRow.errTurn ? { ...e, resolved: true } : e));
  } else if (retryRow && reply.verdict === 'fix') {
    const tries = retryRow.tries + 1;
    retry = tries >= MAX_TRIES
      ? retry.filter((r) => r !== retryRow)
      : retry.map((r) => (r === retryRow ? { ...r, tries, dueTurn: learnerTurns + TALK_LIMITS.retryGap } : r));
  }
  // The streak and the level count only after the warm-up (which is level 1 whatever happens).
  let streak = state.streak;
  let level = state.level;
  let levelChanged = false;
  if (learnerTurns >= TALK_LIMITS.warmupTurns) {
    if (reply.verdict === 'ok') streak = { ok: streak.ok + 1, fix: 0 };
    else if (reply.verdict === 'fix') streak = { ok: 0, fix: streak.fix + 1 };
    if (streak.ok >= 3 && level < 3) { level = (level + 1) as 2 | 3; levelChanged = true; }
    else if (streak.fix >= 2 && level > 1) { level = (level - 1) as 1 | 2; levelChanged = true; }
    if (levelChanged) streak = { ok: 0, fix: 0 };
  }

  let next: TalkState = {
    ...state,
    turns: keepTurns([...state.turns, turn]),
    errors,
    retry,
    streak,
    level,
    updatedAt: now,
    ...(reply.memo ? { memo: reply.memo } : {}),
  };
  if (cur) {
    const advance = reply.verdict === 'ok' || reply.verdict === 'info';
    const step = advance && state.pending ? Math.max(cur.step, state.pending.step) : cur.step;
    const finished = reply.done || state.pending?.lastTurn === true;
    const upcoming = state.pending?.next;
    if (finished && upcoming && state.nextMove) {
      next = startItem(next, upcoming.kind, upcoming.item, state.nextMove);
    } else if (finished) {
      next = { ...next, current: null };
    } else {
      next = { ...next, current: { ...cur, step } };
    }
  }
  return { ...next, nextMove: null, ...(levelChanged ? { slot: 0 } : {}) };
}

export function addHeard(state: TalkState, text: string, now: number, typed?: boolean): TalkState {
  const clean = cut(text.trim(), TALK_LIMITS.learnerChars);
  if (!clean) return state;
  const prevAt = state.turns.length ? state.turns[state.turns.length - 1].at : state.startedAt;
  const gap = Math.min(TALK_LIMITS.maxTurnSeconds, Math.max(0, (now - prevAt) / 1000));
  const key = state.current ? itemKey(state.current) : undefined;
  const turn: TalkTurn = { who: 'me', text: clean, at: now, ...(typed ? { typed: true } : {}), ...(key ? { itemKey: key } : {}) };
  return {
    ...state,
    turns: keepTurns([...state.turns, turn]),
    learnerTurns: state.learnerTurns + 1,
    seconds: state.seconds + gap,
    updatedAt: now,
    current: state.current ? { ...state.current, learnerTurns: state.current.learnerTurns + 1 } : null,
  };
}

export function closeTask(state: TalkState): TalkTask {
  return { phase: 'close', level: levelOf(state), step: (state.current?.step ?? 0) + 1 };
}

export const talkMinutes = (state: TalkState): number => Math.floor(state.seconds / 60);

export function endTalk(state: TalkState, reply: TalkReply, now: number): { state: TalkState; log: TalkLog } {
  const turn: TalkTurn = { who: 'ai', text: reply.say, at: now, verdict: reply.verdict };
  const memo = reply.memo ? cut(reply.memo, TALK_LIMITS.learnerChars) : state.memo;
  const ended: TalkState = {
    ...state,
    turns: keepTurns([...state.turns, turn]),
    updatedAt: now,
    ended: true,
    summary: reply.say,
    current: null,
    pending: null,
    nextMove: null,
    ...(memo ? { memo } : {}),
  };
  const log: TalkLog = {
    at: now,
    focus: state.focus,
    minutes: talkMinutes(ended),
    summary: reply.say,
    errors: ended.errors,
    words: [...new Set(ended.words)].slice(0, MAX_LOG_WORDS),
  };
  return { state: ended, log };
}

export const serialize = (state: TalkState): string => JSON.stringify(state);

export function restore(json: string, now: number): TalkState | null {
  let s: unknown;
  try {
    s = JSON.parse(json);
  } catch {
    return null;
  }
  if (!s || typeof s !== 'object') return null;
  const st = s as Partial<TalkState>;
  if (st.v !== 1 || st.ended) return null;
  if (typeof st.updatedAt !== 'number' || now - st.updatedAt > TALK_LIMITS.resumeHours * 3600 * 1000) return null;
  if (!Array.isArray(st.turns) || !Array.isArray(st.used) || !Array.isArray(st.errors)) return null;
  return st as TalkState;
}

// The caller reloads the material with dueOffset + 25 when most of the due list is used.
export function needsMoreDue(state: TalkState, material: TalkMaterial): boolean {
  if (!material.due.length) return false;
  const used = new Set(state.used);
  const n = material.due.filter((it) => used.has(keyOf('due', it))).length;
  return n >= material.due.length * DUE_USED_SHARE;
}

export const withDueOffset = (state: TalkState, offset: number): TalkState => ({ ...state, dueOffset: offset });
export const DUE_RELOAD_STEP = DUE_STEP;

const pad = (n: number) => String(n).padStart(2, '0');
const localDay = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// The record kept for the next conversation: what was said, the mistakes still open and today's counters (at most 2000 chars).
export function memoryAfter(prev: TalkMemory | null, state: TalkState, log: TalkLog, now: number): TalkMemory {
  const day = localDay(now);
  const carried = state.retry.filter((r) => r.errTurn === undefined).map((r) => ({ why: r.why, correct: r.correct }));
  const fresh = state.errors.filter((e) => !e.resolved).map((e) => ({ why: e.why, correct: e.correct }));
  const seen = new Set<string>();
  const open: TalkMemory['open'] = [];
  for (const o of [...carried, ...fresh].reverse()) {
    const k = `${o.why}|${o.correct}`;
    if (seen.has(k)) continue;
    seen.add(k);
    open.push(o);
  }
  const same = prev?.day === day;
  const rec: TalkMemory = {
    day,
    memo: cut(state.memo ?? '', TALK_LIMITS.learnerChars),
    open: open.slice(0, MEMORY_OPEN),
    minutesToday: (same ? prev.minutesToday : 0) + log.minutes,
    talksToday: (same ? prev.talksToday : 0) + 1,
  };
  while (JSON.stringify(rec).length > MEMORY_CHARS && rec.open.length) rec.open = rec.open.slice(0, -1);
  while (JSON.stringify(rec).length > MEMORY_CHARS && rec.memo) rec.memo = rec.memo.slice(0, -10);
  return rec;
}
