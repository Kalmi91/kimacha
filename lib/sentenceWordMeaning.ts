// What a word of a sentence means, from the word cards: for the short reason under a wrong answer (lib/sentenceWhy.ts). The words are
// looked up only after a mistake. A verb is found by its forms ("vive" = vivir); what no card has is told without a meaning.

import { PCIC_LEVELS, pcicItemsForLevel, type PcicItem, type PcicLevel } from '@/data/pcic';
import { isKnownWord, knownTokens, sentenceTokens, type KnownLang } from '@/lib/knownSentence';
import type { Lang } from '@/lib/languagePair';
import { firstForm, wordIn } from '@/lib/pcicItemText';
import { posOf } from '@/lib/pcicPos';
import { glossForms } from '@/lib/sentenceHint';
import type { ModeLang } from '@/lib/sentenceGrow';
import type { WhyDeps } from '@/lib/sentenceWhy';

const ARTICLE = /^(?:el|la|los|las|der|die|das|the|az?|to)\s+/i;
const plain = (text: string, lang: Lang): string => firstForm(text, lang).toLowerCase().replace(ARTICLE, '');
/** One short meaning: "to have / to own" -> "to have". */
const short = (meaning: string): string => meaning.split(/\s*[/;,(]\s*/)[0].trim();

interface Where {
  /** The language of the answer, and the two of the sentence. */
  side: Lang;
  target: ModeLang;
  source: Lang;
  /** The sentence in the learned language. */
  text: string;
  items: readonly PcicItem[];
  level: PcicLevel;
}

export function meaningsFor({ side, target, source, text, items, level }: Where): Pick<WhyDeps, 'means' | 'isVerb'> {
  const all = [...PCIC_LEVELS.slice(0, PCIC_LEVELS.indexOf(level)).flatMap((l) => pcicItemsForLevel(l)), ...items].filter((item) => item.kind !== 'sentence');
  const verb = (item: PcicItem) => (item.pos ?? posOf(item)?.pos) === 'verb';
  const found = new Map<string, PcicItem | undefined>();
  const ofTarget = (word: string): PcicItem | undefined => {
    if (!found.has(word)) {
      const exact = all.find((item) => plain(wordIn(item, target) ?? '', target) === word);
      const byForm = () =>
        all.filter((item) => verb(item) && plain(wordIn(item, target) ?? '', target)[0] === word[0]).find((item) => {
          const own = wordIn(item, target) ?? '';
          const forms = knownTokens(target as KnownLang, { learned: [{ text: own, pos: 'verb' }], tenses: new Set(['presente']) });
          return !baseWords(target).has(word) && isKnownWord(word, target as KnownLang, forms);
        });
      found.set(word, exact ?? byForm());
    }
    return found.get(word);
  };
  if (side === target) {
    return {
      means: (word) => {
        const item = ofTarget(word);
        return item && short(wordIn(item, source) ?? '') || undefined;
      },
      isVerb: (word) => {
        const item = ofTarget(word);
        return !!item && verb(item);
      },
    };
  }
  // the learner writes in their own language: the word of the sentence that means it
  const words = sentenceTokens(text, target as KnownLang);
  return {
    means: (word) => words.find((one) => {
      const item = ofTarget(one);
      return item && glossForms(wordIn(item, source) ?? '').some((form) => form.length === 1 && form[0] === word);
    }),
  };
}

// The words that count as known without any card: they say nothing about the verb.
const bases = new Map<string, ReadonlySet<string>>();
function baseWords(lang: ModeLang): ReadonlySet<string> {
  let words = bases.get(lang);
  if (!words) bases.set(lang, (words = knownTokens(lang as KnownLang, { learned: [], tenses: new Set(['presente']) })));
  return words;
}
