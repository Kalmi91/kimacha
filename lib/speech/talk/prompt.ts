import type { TalkItem, TalkItemKind, TalkMaterial, TalkTurn } from './types';
import { TALK_RULES } from './rules';

export interface TalkMemoryLite { memo: string }
export interface TalkTask {
  phase: 'open' | 'item' | 'close';
  kind?: TalkItemKind;
  item?: TalkItem;
  level: 1 | 2 | 3;
  step: number;
  retryWhy?: string;
  retryCorrect?: string;
  next?: { kind: TalkItemKind; item?: TalkItem; retryWhy?: string; retryCorrect?: string };
  lastTurn?: boolean;
}
export interface TalkSystemBlock { type: 'text'; text: string; cache_control: { type: 'ephemeral' } }
export interface TalkMessage { role: 'user' | 'assistant'; content: string }

export const TALK_HISTORY_TURNS = 16;
const SURE_IN_PROMPT = 15;
const cache = { type: 'ephemeral' } as const;

// Two cached blocks: the fixed rules, and the per-conversation block (level, UI language, tenses, sure words, memo).
export function buildSystem(material: TalkMaterial, memory: TalkMemoryLite | null, uiLang: string, extra: string[] = []): TalkSystemBlock[] {
  const lines = [
    `Learner level (CEFR): ${material.level}.`,
    `Language of the app (write gloss and why in this language): ${uiLang}.`,
    `Unlocked tenses: ${material.tenses.length ? material.tenses.join(', ') : 'present only'}.`,
  ];
  const sure = material.sure.slice(0, SURE_IN_PROMPT).map((w) => (w.gloss ? `${w.text} = ${w.gloss}` : w.text));
  if (sure.length) lines.push(`Words the learner surely knows: ${sure.join('; ')}.`);
  if (memory?.memo) lines.push(`Memo of the last talk (background only, never open with it and never go on with its story; use it when the learner brings it up): ${memory.memo}`);
  lines.push(...extra);
  return [
    { type: 'text', text: TALK_RULES, cache_control: cache },
    { type: 'text', text: lines.join('\n'), cache_control: cache },
  ];
}

const LEVEL_LINES: Record<1 | 2 | 3, string> = {
  1: 'Level 1: sentences of at most 6 words, present tense; ask for a repeat, then a very short sentence of their own.',
  2: 'Level 2: sentences of at most 10 words; ask for a sentence of their own with the word.',
  3: 'Level 3: ask an open question that needs the word; the unlocked tenses may be used; sentence building from English is allowed too.',
};

interface Step { kind: TalkItemKind; item?: TalkItem; retryWhy?: string; retryCorrect?: string }

// One item's instruction for the given step (what María does now).
function itemStep(s: Step, step: number): string {
  const it = s.item;
  const text = it?.text ?? '';
  const gloss = it?.gloss ?? '';
  switch (s.kind) {
    case 'sure':
    case 'due':
    case 'hard':
      if (step <= 1) return `Say the word "${text}" (meaning "${gloss}") yourself in ONE short sentence, then ask the learner to repeat it.`;
      if (step === 2) return `Judge the repeat of "${text}", then ask the learner for a sentence of their own with the word.`;
      return `Judge the learner's own sentence with "${text}". If it is right, set done=true.`;
    case 'mistake':
      return `Give the meaning "${gloss}" and ask for it in Spanish. The right form is "${text}"; the old mistake and its rule: ${it?.note ?? 'none'}. When you correct, take the why from the rule.`;
    case 'grammar':
      if (step <= 1) return `Topic "${text}": state the rule in one sentence with one example.`;
      return `Topic "${text}": alternate between sentence building (a short English sentence to say in Spanish), a question that needs the structure, and a quiz with 3 options.`;
    case 'retry':
      return `Retry of an old mistake. The reason of the old mistake: ${s.retryWhy ?? ''}. The right form: ${s.retryCorrect ?? ''}. Ask for a NEW sentence that needs the same structure, not the same sentence.`;
    default:
      return 'Free talk: follow the topic of the learner.';
  }
}

// The TAREA line that goes at the end of the last user message.
export function buildDirective(task: TalkTask): string {
  const parts: string[] = ['TAREA:'];
  if (task.phase === 'close') {
    parts.push('CIERRE: give a 2-3 sentence Spanish summary of what you practised, fill memo (at most 300 characters, Spanish), set verdict "info" and done=true.');
    return parts.join(' ');
  }
  if (task.step >= 2) {
    parts.push(
      `Judge the learner's last message as the answer to your previous request (step ${task.step - 1}). If ok: do step ${task.step}. If fix: reason + Repítelo, stay on step ${task.step - 1}. If unclear: ask for a full sentence.`,
    );
  }
  if (task.phase === 'open') {
    parts.push('Opening: one very short, casual line about something new (never the last talk, never the memo), then do step 1 of the first item.');
  }
  if (task.kind) {
    parts.push(`Item kind: ${task.kind}. Step ${task.step}.`);
    parts.push(itemStep({ kind: task.kind, item: task.item, retryWhy: task.retryWhy, retryCorrect: task.retryCorrect }, task.step));
  } else if (task.item) {
    parts.push(`First item: "${task.item.text}"${task.item.gloss ? ` (meaning "${task.item.gloss}")` : ''}. Step ${task.step}.`);
  }
  parts.push(LEVEL_LINES[task.level]);
  if (task.lastTurn) parts.push('This is the last turn on this item: judge it, set done=true and move to the next item.');
  if (task.next) {
    parts.push(
      `If this item is finished (done=true), continue in the same say with the next item: ${itemStep(task.next, 1)}; still at most 2 sentences.`,
    );
  }
  return parts.join(' ');
}

// The last 16 turns as API messages; the first is a user message and the directive ends the last user message.
export function buildMessages(turns: TalkTurn[], directive: string): TalkMessage[] {
  const msgs: TalkMessage[] = turns
    .slice(-TALK_HISTORY_TURNS)
    .map((t) => ({ role: t.who === 'ai' ? 'assistant' : 'user', content: t.text }));
  while (msgs.length && msgs[0].role === 'assistant') msgs.shift();
  const last = msgs[msgs.length - 1];
  if (last && last.role === 'user') {
    last.content = `${last.content}\n\n${directive}`;
  } else {
    msgs.push({ role: 'user', content: directive });
  }
  return msgs;
}
