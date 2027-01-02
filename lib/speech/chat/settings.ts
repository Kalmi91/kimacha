import type { DB } from '@/lib/database';

import { askNotify, cancelMaria, notifyAllowed, scheduleMaria } from './notify';
import { openerGroup } from './openers';
import { replan } from './session';
import { loadAlert, loadChat, saveAlert, saveChat, saveFacts } from './store';
import type { ChatState } from './types';

// The two settings of the written chat, in the app's Settings (components/settings/MariaRows.tsx): her daily message, and
// forgetting her notes. They work on the saved chat, because its own screen is not open then.

/** On in the app and allowed by the phone. */
export async function loadBell(db: DB): Promise<boolean> {
  return (await loadAlert(db)).on && (await notifyAllowed());
}

// What the phone has planned follows the saved thread.
async function plan(db: DB, state: ChatState, texts?: string[]): Promise<void> {
  const next = replan(state, openerGroup(await db.getPcicLevel()), Date.now(), texts);
  await saveChat(db, next);
  await scheduleMaria(next.ahead);
}

/** Switches her daily message; returns what it is now (the phone may refuse the permission). */
export async function switchBell(db: DB, want: boolean): Promise<boolean> {
  const on = want && (await askNotify());
  await saveAlert(db, { asked: true, on });
  const chat = await loadChat(db);
  if (on) await plan(db, chat);
  else {
    await saveChat(db, { ...chat, ahead: [] });
    await cancelMaria();
  }
  return on;
}

// Arnold forgets the learner, and his life begins again: what happened in it came from their advice.
async function forgetArnold(db: DB): Promise<void> {
  await saveFacts(db, [], 'arnold');
  const { story: _gone, ...chat } = await loadChat(db, 'arnold');
  await saveChat(db, { ...chat, memo: '', ahead: [] }, 'arnold');
}

/** Her notes about the learner go, and the waiting messages that were written from them. */
export async function forgetNotes(db: DB): Promise<void> {
  await saveFacts(db, []);
  await forgetArnold(db);
  const chat = { ...(await loadChat(db)), memo: '' };
  if ((await loadAlert(db)).on) await plan(db, chat, []);
  else await saveChat(db, chat);
}
