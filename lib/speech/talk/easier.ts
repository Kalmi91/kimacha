import type { TalkRequest, TalkResult } from './client';
import type { TalkReply } from './types';

// A line of María that is too hard for the learner is asked for again, once, before it is spoken. Only the length is
// measured: a word list up to the learner's level takes too long to build in the middle of a talk.

export interface HardCtx { level: 1 | 2 | 3 }

const MAX_SENTENCES = 2;
const MAX_WORDS: Record<1 | 2 | 3, number> = { 1: 10, 2: 14, 3: 18 };
const TIMEOUT_MS = 6000;

const wordsOf = (sentence: string) => sentence.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));

export function hardness(say: string, ctx: HardCtx): { hard: boolean; reasons: string[]; score: number } {
  const reasons: string[] = [];
  let score = 0;
  const sentences = say.split(/(?<=[.!?…])\s+/).map(wordsOf).filter((w) => w.length);
  if (sentences.length > MAX_SENTENCES) {
    reasons.push(`${sentences.length} sentences`);
    score += sentences.length - MAX_SENTENCES;
  }
  const limit = MAX_WORDS[ctx.level];
  const over = sentences.reduce((n, w) => n + Math.max(0, w.length - limit), 0);
  if (over) {
    reasons.push(`a sentence longer than ${limit} words`);
    score += over;
  }
  return { hard: reasons.length > 0, reasons, score };
}

type Send = (req: TalkRequest, opts?: { signal?: AbortSignal }) => Promise<TalkResult>;

// The same request with the complaint added to the last user message.
function harderRequest(req: TalkRequest, say: string, reasons: string[], limit: number): TalkRequest {
  const messages = [...req.messages];
  const last = messages[messages.length - 1];
  const ask = `Your sentence was too hard: "${say}" (${reasons.join('; ')}). Say the same thing in at most 2 short sentences, at most ${limit} words each, with easier words. Keep the same task.`;
  messages[messages.length - 1] = { ...last, content: `${last.content}\n\n${ask}` };
  return { ...req, messages };
}

// Never an error and never a longer wait than TIMEOUT_MS: when in doubt, the first reply stays.
export async function makeEasier(req: TalkRequest, reply: TalkReply, ctx: HardCtx, send: Send, signal: AbortSignal): Promise<TalkReply> {
  const ctrl = new AbortController();
  const stop = () => ctrl.abort();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const first = hardness(reply.say, ctx);
    if (!first.hard || signal.aborted) return reply;
    signal.addEventListener('abort', stop);
    const gaveUp = new Promise<null>((resolve) => {
      ctrl.signal.addEventListener('abort', () => resolve(null));
      timer = setTimeout(stop, TIMEOUT_MS);
    });
    const r = await Promise.race([send(harderRequest(req, reply.say, first.reasons, MAX_WORDS[ctx.level]), { signal: ctrl.signal }), gaveUp]);
    if (!r?.ok || hardness(r.reply.say, ctx).score >= first.score) return reply;
    return { ...reply, say: r.reply.say };
  } catch {
    return reply;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', stop);
  }
}
