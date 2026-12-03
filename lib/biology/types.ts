// Kálmán's Biología deck (phone only, behind a Settings switch): types shared by the pure logic and the screen.

import type { Sm2Card } from '../sm2';

/** One entry of data/biologia/ecologia-1-1.json. `es` carries the article for nouns ("el hábitat"). */
export interface BioWord {
  id: string;
  es: string;
  /** Hungarian meaning(s), several separated by ", " (or ";"). */
  hu: string;
  pos: string;
  tipo: 'eco' | 'gen';
  /** A Spanish example sentence from the practice questions. */
  ej: string;
}

/** The three rungs of the ladder: 1 = pick the meaning, 2 = type Hungarian, 3 = type Spanish. */
export type BioStep = 1 | 2 | 3;

/** A word's saved progress. `step` is the rung it is on; `card` exists once the ladder is done (spaced review). */
export interface BioProgress {
  id: string;
  step: BioStep;
  card?: Sm2Card;
}

/** One entry of the round's queue. A review item is always step 3 (hu -> es typing). */
export interface BioQueueItem {
  id: string;
  step: BioStep;
  review: boolean;
  /** Review items only: the first try of this round was wrong (the "again" grade is already saved). */
  missed?: boolean;
}

export interface BioOption {
  text: string;
  correct: boolean;
}
