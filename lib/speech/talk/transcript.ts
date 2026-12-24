import { feedbackBuildTag } from '@/lib/appBuild';

import type { TalkErrRow } from './session';

// The talk transcript goes to the learner's own Google Drive (Apps Script, contract v1). The URL is inlined by Metro at bundle
// time (EXPO_PUBLIC_*), like config.ts reads the talk key. Empty (web, Play, CI, tests) = every function is a no-op.
function logUrl(): string {
  return process.env.EXPO_PUBLIC_KIMACHA_TALK_LOG_URL ?? '';
}

export const talkLogOn = (): boolean => logUrl() !== '';

const SEND_TIMEOUT_MS = 10000;

export interface SentTurn { who: 'ai' | 'me'; text: string; at: number }
export interface TalkLogEnd { minutes: number; summary: string; errors: TalkErrRow[]; words: string[] }
export interface SentCursor { talkId: string; part: number; sentAt: number }
export interface SendResult { ok: boolean; sentAt: number; posted: boolean }

/** What a part is made of: the spoken talk's state, or the written chat's turns. */
export interface TranscriptTalk { startedAt: number; model: string; focus: string; turns: SentTurn[] }

export function unsentTurns(turns: SentTurn[], sentAt: number): SentTurn[] {
  return turns.filter((t) => t.at > sentAt).sort((a, b) => a.at - b.at).map((t) => ({ who: t.who, text: t.text, at: t.at }));
}

export async function sendTranscriptPart(state: TranscriptTalk, part: number, sentAt: number, end?: TalkLogEnd): Promise<SendResult> {
  const url = logUrl();
  if (!url) return { ok: false, sentAt, posted: false };
  const turns = unsentTurns(state.turns, sentAt);
  if (turns.length === 0 && !end) return { ok: true, sentAt, posted: false };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), SEND_TIMEOUT_MS);
  try {
    const body = {
      v: 1,
      talkId: String(state.startedAt),
      part,
      app: feedbackBuildTag(),
      model: state.model,
      focus: state.focus,
      turns,
      ...(end ? { end } : {}),
    };
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
    if (!res.ok) return { ok: false, sentAt, posted: false };
    const json = (await res.json()) as { ok?: boolean };
    if (json?.ok !== true) return { ok: false, sentAt, posted: false };
    return { ok: true, sentAt: turns.length ? turns[turns.length - 1].at : sentAt, posted: true };
  } catch {
    return { ok: false, sentAt, posted: false };
  } finally {
    clearTimeout(timer);
  }
}
