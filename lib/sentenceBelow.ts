// What a level takes for known without a card or a lesson of its own (the running sentences and the conversation, lib/sentenceStream.ts
// and lib/sentenceTalk.ts).

import type { ResolvedTense } from '@/lib/knownSentence';
import type { Vocabulary } from '@/lib/sentenceGrow';

const ABOVE_A2 = /^(B1|B2|C1)$/;
const ABOVE_B1 = /^(B2|C1)$/;

/** The past tenses are A2 grammar: the B1 sentences use them, and whoever is at B1 is taken to know them, lesson done or not.
 *  The same goes at B2 for the tenses of B1. */
export const tensesAt = (level: string, lessons: ReadonlySet<ResolvedTense>): ReadonlySet<ResolvedTense> =>
  ABOVE_A2.test(level) ? new Set<ResolvedTense>([...lessons, 'indefinido', 'imperfecto', ...(ABOVE_B1.test(level) ? (['futuro', 'condicional', 'subjuntivo_presente'] as const) : [])]) : lessons;

// The small grammar words of Hungarian that no card teaches: "ha", the pronouns with an ending, the forms of "kell". They are A1 and A2
// grammar, so from B1 on they count as known, like the Spanish past tenses above.
const HU_GRAMMAR_WORDS = `
  ha hogyha nemcsak ahogy amióta amely amennyit mennyibe kié kell kellett kellene többiek
  nálam nálad nála nálunk nálatok náluk hozzám hozzád hozzá hozzánk hozzátok hozzájuk tőlem tőled tőle tőlünk tőletek tőlük
  rólam rólad róla rólunk rólatok róluk rám rád ránk rátok rájuk bennem benned benne bennünk bennetek bennük
  belőlem belőled belőle belém beléd bele belénk rajtam rajtad rajta rajtunk rajtatok rajtuk velem veled vele velünk veletek velük
  köztünk köztük szerintem szerinted szerinte szerintünk miattam miattad miatta miattunk engem téged őt minket titeket őket
  egymást egymásnak egymással egymásra
`.split(/\s+/).filter(Boolean);

/** The vocabulary with the grammar words that the level takes for known. */
export const withGrammarWords = (level: string, vocab: Vocabulary): Vocabulary =>
  ABOVE_A2.test(level) && vocab.lang === 'hu' ? { ...vocab, known: new Set([...vocab.known, ...HU_GRAMMAR_WORDS]), wider: new Set([...vocab.wider, ...HU_GRAMMAR_WORDS]) } : vocab;
