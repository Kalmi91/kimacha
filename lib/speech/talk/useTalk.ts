import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';

import type { PcicTarget } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { currentLanguage } from '@/lib/i18n';
import { sharedChatLines } from '@/lib/speech/chat/store';
import type { Lang } from '@/lib/languagePair';
import { speechLang } from '@/lib/languages';
import { speak, stopSpeaking } from '@/lib/speech';
import { isMicOffError, isNothingHeardError, recognitionAvailable, useRecognizer } from '@/lib/speechRecognition';
import { localDateString } from '@/lib/usageStats';

import { sendTalk, type TalkFail, type TalkRequest } from './client';
import { makeEasier } from './easier';
import { loadTalkMaterial } from './focus';
import { guardRepeat } from './guard';
import { buildDirective, buildMessages, buildSystem } from './prompt';
import {
  DUE_RELOAD_STEP, addHeard, applyReply, closeTask, endTalk, memoryAfter, needsMoreDue, newTalk, nextTask, talkMinutes, withDueOffset,
  type TalkLog, type TalkMemory, type TalkState,
} from './session';
import {
  appendTalkLog, loadSentCursor, loadTalkMemory, loadTalkPrefs, saveSentCursor, saveTalkMemory, saveTalkPrefs, saveTalkState,
} from './store';
import { sendTranscriptPart, talkLogOn, type TalkLogEnd } from './transcript';
import type { TalkFocus, TalkMaterial, TalkReply } from './types';

// The hook of the AI conversation screens: it only orders the side effects (call, voice, microphone, store); every decision is the
// engine's (session.ts). It writes nothing to the learning data: the only writer is the resume store (store.ts).

export type TalkPhase = 'speaking' | 'listening' | 'thinking' | 'idle';
export type TalkEnd = { log: TalkLog; state: TalkState };
export type TalkErrorKind = TalkFail;

const EMPTY_CLOSE = { say: '', verdict: 'info', done: true, newWords: [] } as const;
// two "nothing heard" in a row: the microphone opens again only on a tap (M8)
const MAX_SILENT = 2;
// a learner thinks between two words: the phone's own short default would end the turn there
const TALK_SILENCE_MS = 2500;

export function useTalk({ target, source }: { target: PcicTarget; source: Lang }) {
  const lang = speechLang(target);
  const [state, setState] = useState<TalkState | null>(null);
  const [busy, setBusy] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState<TalkErrorKind | null>(null);
  const [typing, setTyping] = useState(false);
  const [micOk, setMicOk] = useState(true);
  const [ending, setEnding] = useState(false);
  const [result, setResult] = useState<TalkEnd | null>(null);
  const [memory, setMemory] = useState<TalkMemory | null>(null);

  const stRef = useRef<TalkState | null>(null);
  const material = useRef<TalkMaterial | null>(null);
  const memRef = useRef<TalkMemory | null>(null);
  const chatLines = useRef<string[]>([]);
  const alive = useRef(true);
  const ctl = useRef<AbortController | null>(null);
  const silent = useRef(0);
  const again = useRef<(() => Promise<void>) | null>(null);
  const typingRef = useRef(false);
  const micRef = useRef(true);
  const heardRef = useRef<(text: string) => void>(() => {});
  const logSend = useRef<Promise<void> | null>(null);

  const rec = useRecognizer(lang, (text) => heardRef.current(text), { silenceMs: TALK_SILENCE_MS });
  const { abort: abortRec, start: startRec } = rec;

  const commit = useCallback((s: TalkState | null) => {
    stRef.current = s;
    setState(s);
    void saveTalkState(getDb(), s);
  }, []);

  // The transcript upload (transcript.ts): one send in flight; a skipped one is caught up by the next exchange. Never throws, never shown.
  const flushLog = useCallback(async (s: TalkState, end?: TalkLogEnd) => {
    if (!talkLogOn()) return;
    if (logSend.current) {
      if (!end) return;
      await logSend.current;
    }
    const run = (async () => {
      const db = getDb();
      const cur = await loadSentCursor(db, String(s.startedAt));
      const r = await sendTranscriptPart(s, cur.part + 1, cur.sentAt, end);
      if (r.posted) await saveSentCursor(db, { talkId: cur.talkId, part: cur.part + 1, sentAt: r.sentAt });
    })().catch(() => {});
    logSend.current = run;
    await run;
    if (logSend.current === run) logSend.current = null;
  }, []);

  const listen = useCallback(() => {
    if (!alive.current || typingRef.current || !micRef.current || silent.current >= MAX_SILENT) return;
    void startRec();
  }, [startRec]);

  const sayMaria = useCallback((text: string, auto: boolean) => {
    abortRec();
    stopSpeaking();
    setSpeaking(true);
    speak(text, lang, {
      gender: 'f',
      // "phone's voice" in the settings: no better-voice engine is asked at all
      ...(stRef.current?.voice === 'phone' ? { engine: 'system' as const } : {}),
      onDone: () => {
        setSpeaking(false);
        if (auto && alive.current && !stRef.current?.ended) listen();
      },
      onStopped: () => setSpeaking(false),
    });
  }, [abortRec, lang, listen]);

  // One call: the request is kept, so "Try again" sends the very same one. `shape` may change the reply while "thinking" is still on.
  const dispatch = useCallback(async (
    req: TalkRequest,
    onOk: (reply: TalkReply) => Promise<void>,
    shape?: (reply: TalkReply, signal: AbortSignal) => Promise<TalkReply>,
  ) => {
    const run = async () => {
      ctl.current?.abort();
      const c = new AbortController();
      ctl.current = c;
      setError(null);
      setBusy(true);
      const r = await sendTalk(req, { signal: c.signal });
      if (ctl.current !== c) return;
      if (!r.ok) {
        setBusy(false);
        // an aborted call shows no text, only the way to send it again
        setError(r.kind);
        return;
      }
      const reply = shape ? await shape(r.reply, c.signal) : r.reply;
      if (ctl.current !== c) return;
      setBusy(false);
      if (shape && c.signal.aborted) {
        setError('aborted');
        return;
      }
      again.current = null;
      await onOk(reply);
    };
    again.current = run;
    await run();
  }, []);

  const askTurn = useCallback(async (s0: TalkState) => {
    let mat = material.current;
    if (!mat) return;
    const { state: s, task } = nextTask(s0, mat);
    commit(s);
    const req: TalkRequest = {
      model: s.model,
      system: buildSystem(mat, memRef.current, currentLanguage(), chatLines.current),
      messages: buildMessages(s.turns, buildDirective(task)),
    };
    await dispatch(req, async (reply) => {
      let next = applyReply(s, reply, Date.now());
      if (mat && needsMoreDue(next, mat)) {
        const offset = next.dueOffset + DUE_RELOAD_STEP;
        const fresh = await loadTalkMaterial(getDb(), target, source, mat.level, { dueOffset: offset });
        mat = { ...mat, due: fresh.due };
        material.current = mat;
        next = withDueOffset(next, offset);
      }
      commit(next);
      void flushLog(next);
      sayMaria(reply.say, !typingRef.current);
    }, async (reply, signal) => {
      const guarded = guardRepeat(s, reply);
      if (guarded !== reply) return guarded;
      return makeEasier(req, reply, { level: task.level }, sendTalk, signal);
    });
  }, [commit, dispatch, flushLog, sayMaria, source, target]);

  const hear = useCallback((text: string, typed: boolean) => {
    const s = stRef.current;
    if (!s || s.ended || ending) return;
    const heard = addHeard(s, text, Date.now(), typed);
    if (heard === s) return;
    silent.current = 0;
    void askTurn(heard);
  }, [askTurn, ending]);
  useEffect(() => {
    heardRef.current = (text) => hear(text, false);
  }, [hear]);

  const prepare = useCallback(async () => {
    const db = getDb();
    const level = await db.getPcicLevel();
    material.current = await loadTalkMaterial(db, target, source, level);
    const mem = await loadTalkMemory(db);
    memRef.current = mem;
    chatLines.current = await sharedChatLines(db);
    setMemory(mem);
    return mem;
  }, [source, target]);

  // A new conversation with the chosen material (the choice is kept for the next time).
  const begin = useCallback(async (focus: TalkFocus) => {
    const prefs = { ...(await loadTalkPrefs(getDb())), focus };
    void saveTalkPrefs(getDb(), prefs);
    const mem = await prepare();
    if (!material.current) return;
    setResult(null);
    setTyping(!micRef.current);
    typingRef.current = !micRef.current;
    await askTurn(newTalk(focus, material.current, mem, prefs, Date.now()));
  }, [askTurn, prepare]);

  // An open conversation (younger than 12 hours) shows its last line; it does not speak and the microphone opens on a tap.
  const resume = useCallback(async (saved: TalkState) => {
    await prepare();
    stRef.current = saved;
    setState(saved);
    setResult(null);
    typingRef.current = !micRef.current;
    setTyping(!micRef.current);
    const last = saved.turns[saved.turns.length - 1];
    if (last?.who === 'me' && saved.pending) await askTurn(saved);
  }, [askTurn, prepare]);

  const sendTyped = useCallback((text: string) => {
    abortRec();
    stopSpeaking();
    hear(text, true);
  }, [abortRec, hear]);

  const setTypingMode = useCallback((on: boolean) => {
    typingRef.current = on;
    setTyping(on);
    if (on) abortRec();
  }, [abortRec]);

  const micTap = useCallback(() => {
    if (busy) return;
    if (rec.listening) {
      rec.stop();
      return;
    }
    stopSpeaking();
    setSpeaking(false);
    silent.current = 0;
    if (typingRef.current) setTypingMode(false);
    void startRec();
  }, [busy, rec, setTypingMode, startRec]);

  const replay = useCallback((text: string) => sayMaria(text, false), [sayMaria]);

  const retry = useCallback(() => {
    void again.current?.();
  }, []);

  // The closing call; a failing one leaves "Try again", and a second press of End closes in place (no summary, the record stays).
  const finish = useCallback(async () => {
    const s = stRef.current;
    if (!s || busy) return;
    abortRec();
    stopSpeaking();
    setSpeaking(false);
    const db = getDb();
    const conclude = async (reply: Parameters<typeof endTalk>[1], keepMemory: boolean) => {
      const now = Date.now();
      const { state: ended, log } = endTalk(s, reply, now);
      await appendTalkLog(db, log);
      await flushLog(ended, { minutes: log.minutes, summary: log.summary, errors: log.errors, words: log.words });
      if (keepMemory) {
        const mem = memoryAfter(memRef.current, ended, log, now);
        memRef.current = mem;
        await saveTalkMemory(db, mem);
        setMemory(mem);
      }
      stRef.current = null;
      setState(null);
      await saveTalkState(db, null);
      setError(null);
      again.current = null;
      setEnding(false);
      setResult({ log, state: ended });
    };
    if (ending && error) {
      await conclude({ ...EMPTY_CLOSE, newWords: [] }, false);
      return;
    }
    setEnding(true);
    const req: TalkRequest = {
      model: 'strong', // the closing summary always goes to the stronger model, whatever the talk uses
      system: buildSystem(material.current ?? { sure: [], due: [], hard: [], mistakes: [], grammar: [], tenses: [], level: 'A1' }, memRef.current, currentLanguage(), chatLines.current),
      messages: buildMessages(s.turns, buildDirective(closeTask(s))),
    };
    await dispatch(req, (reply) => conclude(reply, true));
  }, [abortRec, busy, dispatch, ending, error, flushLog]);

  // The microphone: two "nothing heard" in a row and it stays shut until a tap; a missing microphone means typing.
  useEffect(() => {
    void recognitionAvailable().then((ok) => {
      micRef.current = ok;
      setMicOk(ok);
      if (!ok) setTypingMode(true);
    });
  }, [setTypingMode]);
  const recError = rec.error;
  useEffect(() => {
    if (!recError) return;
    if (isMicOffError(recError)) {
      micRef.current = false;
      typingRef.current = true;
    } else if (isNothingHeardError(recError)) {
      silent.current += 1;
      if (silent.current < MAX_SILENT) listen();
    }
  }, [recError, listen]);
  const micOff = recError !== null && isMicOffError(recError);

  // M5: leaving the screen (unmount, tab switch, back) stops the voice, the microphone, the running call and the timers.
  useFocusEffect(
    useCallback(() => {
      alive.current = true;
      return () => {
        alive.current = false;
        stopSpeaking();
        abortRec();
        ctl.current?.abort();
      };
    }, [abortRec]),
  );
  useEffect(() => () => {
    alive.current = false;
    stopSpeaking();
    ctl.current?.abort();
  }, []);

  const phase: TalkPhase = busy ? 'thinking' : rec.listening ? 'listening' : speaking ? 'speaking' : 'idle';
  const today = memory && memory.day === localDateString() ? memory.minutesToday : 0;
  const minutes = today + (state ? talkMinutes(state) : 0);
  return { state, phase, error, typing: typing || micOff, micOk: micOk && !micOff, ending, result, minutes, begin, resume, sendTyped, setTypingMode, micTap, replay, retry, finish };
}
