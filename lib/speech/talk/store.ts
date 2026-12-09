import type { DB } from '@/lib/database';
import { loadResumeValue, saveResumeValue } from '@/lib/resumeStore';

import { TALK_DEFAULT_MODEL } from './config';
import { restore, serialize, type TalkLog, type TalkMemory, type TalkPrefs, type TalkState } from './session';
import type { SentCursor } from './transcript';
import type { TalkFocus } from './types';

// The AI conversation's saved values live only in the resume store (game_progress / web localStorage): no other database writer is called.
const KEY_STATE = 'speech-talk-state';
const KEY_PREFS = 'speech-talk-prefs';
const KEY_MEMORY = 'speech-talk-memory';
const KEY_LOG = 'speech-talk-log';
const KEY_CONSENT = 'speech-talk-consent';
const KEY_SENT = 'speech-talk-sent';
const MAX_LOGS = 30;
const MAX_LOG_ERRORS = 40;

const FOCI: TalkFocus[] = ['words', 'mistakes', 'grammar', 'mixed'];
const DEFAULT_PREFS: TalkPrefs = { focus: 'mixed', model: TALK_DEFAULT_MODEL, voice: 'better', blind: false };

// The state is saved as its serialized string, so `restore` applies its own checks (version, 12 hours).
export async function loadTalkState(db: DB, now: number): Promise<TalkState | null> {
  const v = await loadResumeValue(db, KEY_STATE);
  return typeof v === 'string' ? restore(v, now) : null;
}

export async function saveTalkState(db: DB, state: TalkState | null): Promise<boolean> {
  return saveResumeValue(db, KEY_STATE, state ? serialize(state) : null);
}

export async function loadTalkPrefs(db: DB): Promise<TalkPrefs> {
  const v = await loadResumeValue(db, KEY_PREFS);
  const p = (v && typeof v === 'object' ? v : {}) as Partial<TalkPrefs>;
  return {
    focus: FOCI.includes(p.focus as TalkFocus) ? (p.focus as TalkFocus) : DEFAULT_PREFS.focus,
    model: p.model === 'fast' || p.model === 'strong' ? p.model : DEFAULT_PREFS.model,
    voice: p.voice === 'better' || p.voice === 'phone' ? p.voice : DEFAULT_PREFS.voice,
    blind: typeof p.blind === 'boolean' ? p.blind : DEFAULT_PREFS.blind,
  };
}

export const saveTalkPrefs = (db: DB, prefs: TalkPrefs): Promise<boolean> => saveResumeValue(db, KEY_PREFS, prefs);

export async function loadTalkMemory(db: DB): Promise<TalkMemory | null> {
  const v = await loadResumeValue(db, KEY_MEMORY);
  if (!v || typeof v !== 'object') return null;
  const m = v as Partial<TalkMemory>;
  if (typeof m.day !== 'string' || typeof m.memo !== 'string' || !Array.isArray(m.open)) return null;
  return {
    day: m.day,
    memo: m.memo,
    open: m.open.filter((o) => o && typeof o.why === 'string' && typeof o.correct === 'string'),
    minutesToday: typeof m.minutesToday === 'number' ? m.minutesToday : 0,
    talksToday: typeof m.talksToday === 'number' ? m.talksToday : 0,
  };
}

// The record is overwritten, not collected.
export const saveTalkMemory = (db: DB, memory: TalkMemory): Promise<boolean> => saveResumeValue(db, KEY_MEMORY, memory);

export async function loadTalkLogs(db: DB): Promise<TalkLog[]> {
  const v = await loadResumeValue(db, KEY_LOG);
  return Array.isArray(v) ? (v as TalkLog[]).filter((l) => l && typeof l === 'object' && typeof l.at === 'number') : [];
}

// At most 30 conversations, each with at most 40 mistake rows; the oldest falls out.
export async function appendTalkLog(db: DB, log: TalkLog): Promise<boolean> {
  const all = await loadTalkLogs(db);
  const row: TalkLog = { ...log, errors: log.errors.slice(-MAX_LOG_ERRORS) };
  return saveResumeValue(db, KEY_LOG, [...all, row].slice(-MAX_LOGS));
}

export async function loadConsent(db: DB): Promise<boolean> {
  return (await loadResumeValue(db, KEY_CONSENT)) === true;
}

export const saveConsent = (db: DB): Promise<boolean> => saveResumeValue(db, KEY_CONSENT, true);

// Where the transcript upload stands for one talk (transcript.ts): a resumed talk continues the numbering and sends nothing twice.
export async function loadSentCursor(db: DB, talkId: string): Promise<SentCursor> {
  const v = await loadResumeValue(db, KEY_SENT);
  const c = (v && typeof v === 'object' ? v : {}) as Partial<SentCursor>;
  if (c.talkId === talkId && typeof c.part === 'number' && typeof c.sentAt === 'number') return { talkId, part: c.part, sentAt: c.sentAt };
  return { talkId, part: 0, sentAt: 0 };
}

export const saveSentCursor = (db: DB, cursor: SentCursor): Promise<boolean> => saveResumeValue(db, KEY_SENT, cursor);
