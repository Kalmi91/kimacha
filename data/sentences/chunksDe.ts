// The German deck's steps (keyed by the deck item id "d<id>"): the German sentence and its prompt in each of the three languages a
// German learner can come from. One file per level written in its own pass (A1, then A2, B1, B2 + C1); the keys never overlap.
// Web twin: chunksDe.web.ts (a content pack, so they stay out of the entry bundle).
import a1 from './chunks-de.json';
import a2 from './chunks-de-a2.json';
import b1 from './chunks-de-b1.json';
import b2c1 from './chunks-de-b2c1.json';

export type DeSteps = Record<string, { de: string; en: string; es: string; hu: string }[] | undefined>;

const ALL: DeSteps = { ...(a1 as DeSteps), ...(a2 as DeSteps), ...(b1 as DeSteps), ...(b2c1 as DeSteps) };

export const chunksDe = (): DeSteps => ALL;
