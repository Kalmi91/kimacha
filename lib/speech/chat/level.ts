import type { PcicLevel } from '@/data/pcic';

// Is her turn too hard for the level? Only what can be counted: messages, sentences, words in a sentence, questions.
export const MAX_MESSAGES = 3;
export const MAX_SENTENCES = 3;
export const MAX_WORDS: Record<PcicLevel, number> = { A1: 8, A2: 12, B1: 16, B2: 22, C1: 22 };

// Her turn is one message per line; each is its own bubble.
export const sayLines = (say: string): string[] => say.split('\n').map((l) => l.trim()).filter(Boolean);

export function tooHard(say: string, level: PcicLevel): string[] {
  const reasons: string[] = [];
  const messages = sayLines(say).map((l) => l.split(/[.!?…]+/).map((s) => s.match(/[0-9A-Za-zÀ-ɏ]+/g)?.length ?? 0).filter((n) => n > 0));
  if (messages.length > MAX_MESSAGES) reasons.push(`more than ${MAX_MESSAGES} messages`);
  if (messages.some((m) => m.length > MAX_SENTENCES)) reasons.push(`a message has more than ${MAX_SENTENCES} sentences`);
  if (messages.some((m) => m.some((n) => n > MAX_WORDS[level]))) reasons.push(`a sentence has more than ${MAX_WORDS[level]} words`);
  if (say.split('?').length - 1 > 1) reasons.push('there must be at most one question');
  return reasons;
}

/** A whole answer longer than this does not read like a chat any more. */
export const CHATTY_WORDS = 18;

/** When she tells something the learner asked about, the answer may be this long. */
export const TELL_WORDS = 45;

export function tooChatty(say: string, limit: number = CHATTY_WORDS): string[] {
  const n = say.match(/[0-9A-Za-zÀ-ɏ]+/g)?.length ?? 0;
  return n > limit ? [`at most ${limit === CHATTY_WORDS ? 12 : limit - 10} words in the whole answer`] : [];
}
