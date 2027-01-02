import { useCallback, useEffect, useRef, useState } from 'react';

import { getDb } from '@/lib/database';
import { currentLanguage } from '@/lib/i18n';
import type { Lang } from '@/lib/languagePair';
import { speechLang } from '@/lib/languages';
import { speak, stopSpeaking } from '@/lib/speech';
import { sendJson, type JsonRequest, type TalkFail } from '@/lib/speech/talk/client';
import { loadTalkMaterial } from '@/lib/speech/talk/focus';
import { loadTalkMemory } from '@/lib/speech/talk/store';
import { sendTranscriptPart, talkLogOn } from '@/lib/speech/talk/transcript';

import { CHATTY_WORDS, TELL_WORDS, tooChatty, tooHard } from './level';
import { askNotify, cancelMaria, scheduleMaria } from './notify';
import { firstOpener, openerGroup } from './openers';
import { buildChatMessages, buildChatSystem } from './prompt';
import { CHAT_REPLY_SCHEMA, parseChatReply } from './reply';
import { addFacts, addMine, applyChatReply, firstMessage, freshTopic, materialize, replan } from './session';
import { loadAlert, loadChat, loadFacts, saveAlert, saveChat, saveFacts, type ChatAlert } from './store';
import type { ChatContext, ChatReply, ChatState } from './types';

// The hook of the chat screen: it orders the side effects (call, store, notifications, voice); the decisions are session.ts's.

/** The model of the written chat, its own setting (not the spoken talk's). */
const CHAT_MODEL: JsonRequest<ChatReply>['model'] = 'fast';
const CHAT_MAX_TOKENS = 600;

// a few items, a different start each day
function ofDay<T>(list: T[], n: number, now: number): T[] {
  const day = Math.floor(now / 86400000);
  return Array.from({ length: Math.min(n, list.length) }, (_, i) => list[(day * n + i) % list.length]);
}

export function useMariaChat(source: Lang) {
  const [state, setState] = useState<ChatState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TalkFail | null>(null);
  const [asking, setAsking] = useState(false);
  // the time of the answer that arrived on this screen: it appears bubble by bubble
  const [fresh, setFresh] = useState(0);

  const st = useRef<ChatState | null>(null);
  const alert = useRef<ChatAlert>({ on: true, asked: false });
  const facts = useRef<string[]>([]);
  const context = useRef<ChatContext | null>(null);
  const alive = useRef(true);
  const ctl = useRef<AbortController | null>(null);
  const sending = useRef(false);

  const commit = useCallback((next: ChatState) => {
    st.current = next;
    setState(next);
    void saveChat(getDb(), next);
  }, []);

  // The transcript upload: one part per day of the chat, sent turns are not sent again.
  const flush = useCallback(async () => {
    const s = st.current;
    if (!s || !talkLogOn() || sending.current) return;
    sending.current = true;
    const d = new Date();
    const day = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const part = s.sent.talkId === String(day) ? s.sent.part : 0;
    const r = await sendTranscriptPart({ startedAt: day, model: CHAT_MODEL, focus: 'chat', turns: s.turns }, part + 1, s.sent.sentAt);
    sending.current = false;
    if (!r.posted) return;
    const sent = { talkId: String(day), part: part + 1, sentAt: r.sentAt };
    if (alive.current && st.current) commit({ ...st.current, sent });
    else await saveChat(getDb(), { ...(await loadChat(getDb())), sent });
  }, [commit]);

  // What the phone has planned follows the thread; with the bell off there is nothing to show.
  const plan = useCallback((next: ChatState) => {
    commit(alert.current.on ? next : { ...next, ahead: [] });
    if (alert.current.on) void scheduleMaria(next.ahead);
    else void cancelMaria();
  }, [commit]);

  const open = useCallback(async () => {
    const db = getDb();
    const level = await db.getPcicLevel();
    const material = await loadTalkMaterial(db, 'es', source, level);
    const spoken = await loadTalkMemory(db);
    alert.current = await loadAlert(db);
    facts.current = await loadFacts(db);
    const now = Date.now();
    const group = openerGroup(level);
    let s = materialize(await loadChat(db), now);
    s = freshTopic(firstMessage(s, firstOpener(group, s.used, now), now), group, now);
    context.current = {
      level,
      uiLang: currentLanguage(),
      tenses: material.tenses,
      sure: material.sure.map((w) => (w.gloss ? `${w.text} = ${w.gloss}` : w.text)),
      words: [...ofDay(material.due, 3, now), ...ofDay(material.hard, 2, now)].map((w) => w.text),
      mistakes: (spoken?.open ?? []).map((o) => ({ wrong: o.why, right: o.correct, why: '' })),
      facts: facts.current,
      memo: '',
      talkMemo: spoken?.memo ?? '',
    };
    if (!alive.current) return;
    plan(replan({ ...s, seenAt: now }, group, now));
    void flush();
  }, [source, plan, flush]);

  const ask = useCallback(async () => {
    const s = st.current;
    const ctx = context.current;
    if (!s || !ctx) return;
    ctl.current?.abort();
    const c = new AbortController();
    ctl.current = c;
    setError(null);
    setBusy(true);
    const req: JsonRequest<ChatReply> = {
      model: CHAT_MODEL,
      system: buildChatSystem({ ...ctx, facts: facts.current, memo: s.memo, mistakes: [...ctx.mistakes, ...s.mistakes].slice(-10) }),
      messages: buildChatMessages(s.turns),
      schema: CHAT_REPLY_SCHEMA,
      maxTokens: CHAT_MAX_TOKENS,
      parse: parseChatReply,
    };
    const first = await sendJson(req, { signal: c.signal });
    if (c.signal.aborted) return;
    if (!first.ok) {
      setBusy(false);
      setError(first.kind);
      return;
    }
    let reply = first.reply;
    // Too hard for the level, or too long for a chat: one more try; a failed one is silent and the first answer stays.
    const limit = reply.tell ? TELL_WORDS : CHATTY_WORDS;
    const check = (say: string) => [...tooHard(say, ctx.level), ...tooChatty(say, limit)];
    const reasons = check(reply.say);
    if (reasons.length) {
      const again = `(Not from the learner.) Say the same, shorter, with easier words, as 1 to 3 separate messages, one per line: ${reasons.join('; ')}. A serious safety message keeps its meaning.`;
      const second = await sendJson({ ...req, messages: [...req.messages, { role: 'assistant', content: reply.say }, { role: 'user', content: again }] }, { signal: c.signal });
      if (c.signal.aborted) return;
      if (second.ok && check(second.reply.say).length <= reasons.length) reply = { ...reply, say: second.reply.say, words: second.reply.words };
    }
    const now = Date.now();
    facts.current = addFacts(facts.current, reply.facts);
    void saveFacts(getDb(), facts.current);
    setBusy(false);
    const next = applyChatReply(st.current ?? s, reply, openerGroup(ctx.level), now);
    setFresh(next.turns[next.turns.length - 1].at);
    plan(next);
    void flush();
  }, [plan, flush]);

  // The system question, once, after the first own message; the screen shows why above it.
  const permission = useCallback(async () => {
    setAsking(true);
    const granted = await askNotify();
    setAsking(false);
    alert.current = { asked: true, on: granted && alert.current.on };
    void saveAlert(getDb(), alert.current);
    if (st.current) plan(st.current);
  }, [plan]);

  const send = useCallback((text: string) => {
    const s = st.current;
    if (!s || busy) return false;
    const next = addMine(s, text, Date.now());
    if (next === s) return false;
    commit(next);
    if (!alert.current.asked) void permission();
    void ask();
    return true;
  }, [ask, busy, commit, permission]);

  const say = useCallback((text: string) => {
    stopSpeaking();
    speak(text, speechLang('es'), { gender: 'f' });
  }, []);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      ctl.current?.abort();
      stopSpeaking();
    };
  }, []);

  return { state, busy, error, asking, fresh, open, send, retry: ask, say };
}
