import { sayLines } from './level';
import { firstOpener, planAhead, type OpenerSet } from './openers';
import { NEW_CHAT_GAP_MS } from './prompt';
import type { ChatAhead, ChatFix, ChatReply, ChatState, ChatTurn, OpenerGroup } from './types';

// The thread of the chat: pure logic (the caller passes the time in ms). Every function returns a new value.
export const CHAT_LIMITS = { turns: 80, facts: 40, factChars: 120, mistakes: 10, memo: 300 } as const;

export const newChat = (): ChatState => ({ v: 1, turns: [], mistakes: [], memo: '', ahead: [], used: [], seenAt: 0, sent: { talkId: '', part: 0, sentAt: 0 } });

const keep = (turns: ChatTurn[]) => turns.slice(-CHAT_LIMITS.turns);
const addUsed = (used: string[], opener?: string) => (opener && !used.includes(opener) ? [...used, opener] : used);

// The messages whose time has passed become her turns, with exactly the text the phone showed.
export function materialize(state: ChatState, now: number): ChatState {
  const due = state.ahead.filter((a) => a.at <= now);
  if (!due.length) return state;
  return {
    ...state,
    turns: keep([...state.turns, ...due.map((a): ChatTurn => ({ who: 'ai', text: a.text, at: a.at }))]),
    used: due.reduce((u, a) => addUsed(u, a.opener), state.used),
    ahead: state.ahead.filter((a) => a.at > now),
  };
}

// The very first opening: a handwritten message, no call.
export function firstMessage(state: ChatState, opener: ChatAhead, now: number): ChatState {
  if (state.turns.length) return state;
  return { ...state, turns: [{ who: 'ai', text: opener.text, at: now }], used: addUsed(state.used, opener.opener) };
}

// Back after a pause, and none of her messages came since: she opens a new topic, so an old chat never goes on by itself.
export function freshTopic(state: ChatState, group: OpenerGroup, now: number, set?: OpenerSet): ChatState {
  const n = state.turns.length;
  const last = state.turns[n - 1];
  if (!last || last.who !== 'ai' || now - last.at <= NEW_CHAT_GAP_MS) return state;
  const before = state.turns[n - 2];
  if (!before || (before.who === 'ai' && last.at - before.at > NEW_CHAT_GAP_MS)) return state; // her own message still waits for an answer
  const opener = firstOpener(group, state.used, now, set);
  return { ...state, turns: keep([...state.turns, { who: 'ai', text: opener.text, at: now }]), used: addUsed(state.used, opener.opener) };
}

// Something new happened to the person: they say it themselves, unless the learner's own line still waits for an answer.
export function tellNews(state: ChatState, text: string, now: number): ChatState {
  const last = state.turns[state.turns.length - 1];
  if (last?.who === 'me') return state;
  return { ...state, turns: keep([...state.turns, { who: 'ai', text, at: Math.max(now, (last?.at ?? 0) + 1) }]) };
}

// The next 14 days: the model's messages first (by default the ones still waiting), openers after them.
export function replan(state: ChatState, group: OpenerGroup, now: number, texts?: string[], set?: OpenerSet): ChatState {
  const mine = texts ?? state.ahead.filter((a) => !a.opener && a.at > now).map((a) => a.text);
  const plan = planAhead(mine, group, state.used, now, set);
  return { ...state, ahead: plan.ahead, used: plan.used };
}

export function addMine(state: ChatState, text: string, now: number): ChatState {
  const clean = text.trim().slice(0, CHAT_LIMITS.memo);
  if (!clean) return state;
  const last = state.turns[state.turns.length - 1];
  return { ...state, turns: keep([...state.turns, { who: 'me', text: clean, at: Math.max(now, (last?.at ?? 0) + 1) }]) };
}

export const unanswered = (state: ChatState): boolean => state.turns[state.turns.length - 1]?.who === 'me';

function addMistake(list: ChatFix[], fix?: ChatFix): ChatFix[] {
  if (!fix) return list;
  return [...list.filter((m) => fold(m.right) !== fold(fix.right)), fix].slice(-CHAT_LIMITS.mistakes);
}

export function applyChatReply(state: ChatState, reply: ChatReply, group: OpenerGroup, now: number, set?: OpenerSet): ChatState {
  const last = state.turns[state.turns.length - 1];
  const turn: ChatTurn = {
    who: 'ai',
    text: reply.say,
    at: Math.max(now, (last?.at ?? 0) + 1),
    ...(reply.fix ? { fix: reply.fix } : {}),
    ...(reply.words.length ? { words: reply.words } : {}),
  };
  const next: ChatState = {
    ...state,
    turns: keep([...state.turns, turn]),
    mistakes: addMistake(state.mistakes, reply.fix),
    memo: reply.memo.slice(0, CHAT_LIMITS.memo) || state.memo,
    seenAt: turn.at,
  };
  return replan(next, group, now, reply.ahead, set);
}

function fold(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

// Near-duplicate: the same words, one inside the other, or four words of five shared.
function sameFact(a: string, b: string): boolean {
  const [x, y] = [fold(a), fold(b)];
  if (x === y || ` ${x} `.includes(` ${y} `) || ` ${y} `.includes(` ${x} `)) return true;
  const xs = new Set(x.split(' '));
  const ys = new Set(y.split(' '));
  const shared = [...xs].filter((w) => ys.has(w)).length;
  return shared / (xs.size + ys.size - shared) >= 0.8;
}

export function addFacts(facts: string[], more: string[]): string[] {
  let out = facts;
  for (const f of more) {
    const fact = f.trim().slice(0, CHAT_LIMITS.factChars);
    if (fold(fact) && !out.some((o) => sameFact(o, fact))) out = [...out, fact];
  }
  return out.slice(-CHAT_LIMITS.facts);
}

/** Her last message the learner has not seen yet (a waiting one whose time has passed, or a later turn). */
export function unreadLine(state: ChatState, now: number): string | null {
  const due = state.ahead.filter((a) => a.at <= now);
  const oneLine = (text: string) => sayLines(text).join(' ');
  if (due.length) return oneLine(due[due.length - 1].text);
  const last = state.turns[state.turns.length - 1];
  return last?.who === 'ai' && last.at > state.seenAt ? oneLine(last.text) : null;
}
