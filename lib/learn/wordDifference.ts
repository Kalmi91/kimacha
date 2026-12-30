// "The difference": what the card's word means next to another right word the learner typed for the same prompt.
import { useEffect, useState } from 'react';

import type { PcicItem, PcicTarget } from '@/data/pcic';
import { loadWordDifferences, wordDifferences } from '@/data/wordDifferences';
import type { Lang } from '@/lib/languagePair';
import { gradeWordAnswer } from '@/lib/learn/wordAnswer';
import { suggestedGrade } from '@/lib/pcicMatch';
import { wordIn } from '@/lib/pcicItemText';

export interface WordNote { word: string; note: string }

/** The words typed on a card, each once, in the order they were typed. */
export const addWord = (words: readonly string[], word: string): string[] => (words.includes(word) ? [...words] : [...words, word]);

/**
 * The card's word first, then every other word the learner typed that has a note; empty when there is nothing to explain.
 * `others`: words the card named as right too. `typed`: the accepted answer, which can be a listed synonym of the card's word.
 */
export function wordDifferenceNotes(item: PcicItem, target: PcicTarget, source: Lang, others: readonly string[], typed: string): WordNote[] {
  const entry = item.kind === 'sentence' ? undefined : wordDifferences(`${target}-${source}`)?.[item.id];
  const own = wordIn(item, target);
  if (!entry || !own) return [];
  const [ownNote, notes] = entry;
  const same = (answer: string, word: string) => suggestedGrade(gradeWordAnswer(answer, word, false, target, item.pos)) === 'good';
  const words = others.filter((w) => notes[w] !== undefined);
  if (typed.trim() !== '' && !same(typed, own)) {
    const synonym = Object.keys(notes).find((w) => same(typed, w));
    if (synonym && !words.includes(synonym)) words.push(synonym);
  }
  return words.length === 0 ? [] : [...ownNotes(own, ownNote), ...words.map((word) => ({ word, note: notes[word] }))];
}

/** A card with several words ("job / work") has a note for each: "job: one post / work: work in general". One line a word. */
function ownNotes(word: string, note: string): WordNote[] {
  const heads = word.split(' / ');
  const lines = note.split(' / ').map((part) => {
    const head = heads.find((h) => part.startsWith(`${h}: `));
    return head === undefined ? undefined : { word: head, note: part.slice(head.length + 2) };
  });
  return heads.length > 1 && lines.every((l) => l !== undefined) ? lines : [{ word, note }];
}

/** Loads the texts of the direction while a card screen is open, so they are there by the first answer. */
export function useWordDifferences(target: PcicTarget, source: Lang): void {
  const [, setReady] = useState('');
  useEffect(() => {
    let here = true;
    const direction = `${target}-${source}`;
    void loadWordDifferences(direction).then(() => { if (here) setReady(direction); });
    return () => { here = false; };
  }, [target, source]);
}
