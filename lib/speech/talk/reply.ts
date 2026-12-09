import type { TalkErr, TalkNewWord, TalkReply, TalkVerdict } from './types';

const VERDICTS: TalkVerdict[] = ['ok', 'fix', 'unclear', 'info'];
const str = { type: 'string' } as const;

// The JSON schema the API is forced to answer in (no length limits here: parseReply trims them).
export const TALK_REPLY_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['say', 'verdict', 'done', 'newWords', 'err', 'memo'],
  properties: {
    say: str,
    verdict: { type: 'string', enum: VERDICTS },
    done: { type: 'boolean' },
    newWords: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, required: ['word', 'gloss'], properties: { word: str, gloss: str } },
    },
    err: {
      anyOf: [
        {
          type: 'object',
          additionalProperties: false,
          required: ['wrong', 'meant', 'correct', 'why'],
          properties: { wrong: str, meant: str, correct: str, why: str },
        },
        { type: 'null' },
      ],
    },
    memo: { anyOf: [str, { type: 'null' }] },
  },
} as const;

const SAY_MAX = 400;
const MEMO_MAX = 300;
const NEW_WORDS_MAX = 3;

const filled = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

// Checks the model's answer; null = wrong shape (the caller retries once).
export function parseReply(raw: unknown): TalkReply | null {
  let data: unknown = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (typeof data !== 'object' || data === null) return null;
  const o = data as Record<string, unknown>;
  if (!filled(o.say)) return null;
  if (!VERDICTS.includes(o.verdict as TalkVerdict)) return null;
  const verdict = o.verdict as TalkVerdict;
  const newWords: TalkNewWord[] = [];
  if (Array.isArray(o.newWords)) {
    for (const w of o.newWords) {
      const x = w as Record<string, unknown> | null;
      if (x && filled(x.word) && filled(x.gloss)) newWords.push({ word: x.word, gloss: x.gloss });
    }
  }
  const reply: TalkReply = {
    say: o.say.trim().slice(0, SAY_MAX),
    verdict,
    done: o.done === true,
    newWords: newWords.slice(0, NEW_WORDS_MAX),
  };
  const e = o.err as Record<string, unknown> | null | undefined;
  if (verdict === 'fix' && e && filled(e.wrong) && filled(e.meant) && filled(e.correct) && filled(e.why)) {
    const err: TalkErr = { wrong: e.wrong, meant: e.meant, correct: e.correct, why: e.why };
    reply.err = err;
  }
  if (typeof o.memo === 'string') reply.memo = o.memo.slice(0, MEMO_MAX);
  return reply;
}
