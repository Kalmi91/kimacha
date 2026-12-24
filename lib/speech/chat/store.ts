import type { DB } from '@/lib/database';
import { loadResumeValue, saveResumeValue } from '@/lib/resumeStore';

import { newChat } from './session';
import type { ChatState } from './types';

// The chat lives only in the resume store, like the spoken talk: nothing else in the database is written.
const KEY_CHAT = 'speech-maria-chat';
const KEY_FACTS = 'speech-maria-facts';
const KEY_ALERT = 'speech-maria-alert';
const KEY_CONSENT = 'speech-maria-consent';

export interface ChatAlert { on: boolean; asked: boolean }

export async function loadChat(db: DB): Promise<ChatState> {
  const v = (await loadResumeValue(db, KEY_CHAT)) as Partial<ChatState> | null;
  if (!v || v.v !== 1 || !Array.isArray(v.turns) || !Array.isArray(v.ahead)) return newChat();
  return { ...newChat(), ...v };
}

export const saveChat = (db: DB, state: ChatState): Promise<boolean> => saveResumeValue(db, KEY_CHAT, state);

export async function loadFacts(db: DB): Promise<string[]> {
  const v = await loadResumeValue(db, KEY_FACTS);
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

export const saveFacts = (db: DB, facts: string[]): Promise<boolean> => saveResumeValue(db, KEY_FACTS, facts);

export async function loadAlert(db: DB): Promise<ChatAlert> {
  const v = (await loadResumeValue(db, KEY_ALERT)) as Partial<ChatAlert> | null;
  return { on: v?.on !== false, asked: v?.asked === true };
}

export const saveAlert = (db: DB, alert: ChatAlert): Promise<boolean> => saveResumeValue(db, KEY_ALERT, alert);

export async function loadChatConsent(db: DB): Promise<boolean> {
  return (await loadResumeValue(db, KEY_CONSENT)) === true;
}

export const saveChatConsent = (db: DB): Promise<boolean> => saveResumeValue(db, KEY_CONSENT, true);

/** What the spoken María is told about the chat: extra lines of its prompt. */
export async function sharedChatLines(db: DB): Promise<string[]> {
  const facts = await loadFacts(db);
  const { memo } = await loadChat(db);
  return [...(facts.length ? [`Facts about the learner: ${facts.map((f) => f.replace(/\.$/, '')).join('; ')}.`] : []), ...(memo ? [`Memo of the written chat: ${memo}`] : [])];
}
