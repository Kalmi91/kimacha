import type { TalkState } from './session';
import type { TalkReply } from './types';

// The check in code behind rule 7: a "repeat" that shares no word with what was asked gets no praise. Pure.

// words that never count as a match (accents folded); anything shorter than 3 letters never counts either
const FUNCTION_WORDS = new Set([
  'los', 'las', 'una', 'unos', 'unas', 'del', 'ante', 'bajo', 'con', 'contra', 'desde', 'durante', 'entre', 'hacia', 'hasta', 'para', 'por',
  'segun', 'sin', 'sobre', 'tras', 'pero', 'sino', 'que', 'porque', 'aunque', 'como', 'cuando', 'mientras', 'pues', 'ella', 'nosotros',
  'nosotras', 'ellos', 'ellas', 'usted', 'ustedes', 'nos', 'les', 'sus', 'mis', 'tus', 'este', 'esta', 'estos', 'estas', 'ese', 'esa',
  'esos', 'esas', 'eso', 'esto', 'aquel', 'aquella', 'quien', 'cual', 'donde', 'algo', 'alguien', 'nada', 'nadie',
]);
const ARTICLE = /^(el|la|los|las|un|una|unos|unas)\s+/i;

const words = (text: string): string[] =>
  text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
const isContent = (w: string) => w.length >= 3 && !FUNCTION_WORDS.has(w);

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

const near = (heard: string, wanted: string): boolean =>
  heard === wanted || (wanted.length >= 4 && distance(heard, wanted) <= (wanted.length >= 7 ? 2 : 1));

export function guardRepeat(state: TalkState, reply: TalkReply): TalkReply {
  const task = state.pending;
  if (reply.verdict !== 'ok' || !task?.item || task.phase !== 'item' || task.step !== 2) return reply;
  if (task.kind !== 'sure' && task.kind !== 'due' && task.kind !== 'hard') return reply;
  const last = state.turns[state.turns.length - 1];
  // a digit: the recognizer may write "5" for "cinco"
  if (last?.who !== 'me' || /\d/.test(last.text)) return reply;
  const item = words(task.item.text.trim().replace(ARTICLE, ''));
  const itemContent = item.filter(isContent);
  const said = [...state.turns].reverse().find((t) => t.who === 'ai')?.text ?? '';
  const wanted = [...(itemContent.length ? itemContent : item), ...words(said).filter(isContent)];
  const heard = words(last.text).filter((w) => !itemContent.length || isContent(w));
  if (heard.some((h) => wanted.some((w) => near(h, w)))) return reply;
  if (task.lastTurn) {
    // the item ends anyway: only the praise goes
    return { ...reply, verdict: 'unclear', say: reply.say.replace(/^Bien[.!]\s*/i, '') || reply.say };
  }
  return { say: `No te entendí bien. Repite: ${task.item.text}.`, verdict: 'unclear', done: false, newWords: [] };
}
