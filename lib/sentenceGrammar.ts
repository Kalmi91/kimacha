// The grammar the running sentences practise (lib/sentenceStream.ts, Kálmán 2026-12-30: "soy vagy estoy, por, para"): pairs of forms
// that learners mix up, each side with its own sentences. The Spanish ones are written for this (data/sentences/grammar-es.json), so the
// translation alone decides which side is right; for the other languages they are found among the sentences of the set. Pure.

import type { PcicLevel } from '@/data/pcic';
import type { ModeLang, SentencePair } from '@/lib/sentenceGrow';

export type TopicId =
  | 'ser-estar' | 'hay-estar' | 'tener-estar' | 'muy-mucho' | 'gusta-gustan' | 'por-para' | 'saber-conocer' | 'personal-a' | 'pasado'
  | 'ban-ba' | 'van-nincs' | 'ok-om'
  | 'der-die-das' | 'nicht-kein' | 'dem-den'
  | 'a-an' | 'do-does' | 'in-on-at';

export interface GrammarTopic {
  id: TopicId;
  /** The lowest level that practises it. */
  level: PcicLevel;
  /** What stands above the sentence: the forms to choose from. */
  label: string;
  /** How a sentence of each side is told, in lower case. */
  sides: Record<string, RegExp>;
}

/** One of these words, as a whole word (\b does not know the accented letters). */
const word = (words: string): RegExp => new RegExp(`(?<!\\p{L})(?:${words})(?!\\p{L})`, 'u');
const ESTAR = word('estoy|estás|está|estamos|están');

export const TOPICS: Record<ModeLang, readonly GrammarTopic[]> = {
  es: [
    { id: 'ser-estar', level: 'A1', label: 'soy / estoy', sides: { ser: word('soy|eres|es|somos|son'), estar: ESTAR } },
    { id: 'hay-estar', level: 'A1', label: 'hay / está', sides: { hay: word('hay'), estar: ESTAR } },
    { id: 'tener-estar', level: 'A1', label: 'tengo / estoy', sides: { tener: word('tengo|tienes|tiene|tenemos|tienen'), estar: ESTAR } },
    { id: 'muy-mucho', level: 'A1', label: 'muy / mucho', sides: { muy: word('muy'), mucho: word('much[oa]s?') } },
    { id: 'gusta-gustan', level: 'A1', label: 'gusta / gustan', sides: { gusta: word('gusta'), gustan: word('gustan') } },
    { id: 'por-para', level: 'A2', label: 'por / para', sides: { por: word('por'), para: word('para') } },
    { id: 'saber-conocer', level: 'A2', label: 'sé / conozco', sides: { saber: word('sé|sabes|sabe|sabemos|saben'), conocer: word('conozco|conoces|conoce|conocemos|conocen') } },
    { id: 'personal-a', level: 'A2', label: 'veo / veo a', sides: { a: word('al?'), none: /^(?!.*(?<!\p{L})al?(?!\p{L}))/u } },
    {
      id: 'pasado',
      level: 'B1',
      label: 'comí / comía',
      sides: { indefinido: word('fu(?:i|e|imos)|vi|vio|(?!aquí|allí|ahí|así|café)\\p{L}+(?:é|í|ó|aste|iste|aron|ieron|imos|(?<!í|áb)amos)'), imperfecto: word('eran?|éramos|iban?|íbamos|\\p{L}+(?:aban?|abas|ábamos|ían?|ías|íamos)') },
    },
  ],
  hu: [
    // "Anna iskolába megy": the verb tells the place from "a baba"
    { id: 'ban-ba', level: 'A1', label: '-ban, -ben / -ba, -be', sides: { ban: word('(?!rendben)\\p{L}{2,}(?:ban|ben)'), ba: /(?=.*(?<!\p{L})(?:be|haza)?(?:megy|mész|men|jö|utaz|száll|te[sdt]|rak|érkez))(?<!\p{L})(?!baba)\p{L}{3,}(?:ba|be)(?!\p{L})/u } },
    { id: 'van-nincs', level: 'A1', label: 'van / nincs', sides: { van: word('van|vannak'), nincs: word('nincs|nincsenek') } },
    {
      id: 'ok-om',
      level: 'A2',
      label: '-ok, -ek, -ök / -om, -em, -öm',
      sides: {
        ok: /(?<!\p{L})(?:kér|vesz|iszo|esz|vár|olvas|ír|keres|néz|lát|nyit|hoz|főz|süt|tanul|hív|foglal|viszek|viz)\p{L}*[oeö]k(?!\p{L})/u,
        om: /(?<!\p{L})(?:kér|vesz|isz|esz|vár|olvas|ír|keres|néz|lát|nyit|hoz|főz|süt|tanul|hív|foglal|visz)\p{L}*[oeö]m(?!\p{L})/u,
      },
    },
  ],
  de: [
    { id: 'der-die-das', level: 'A1', label: 'der / die / das', sides: { der: /^der \p{L}+/u, die: /^die \p{L}+ (?:ist|hat|\p{L}+t)(?!\p{L})/u, das: /^das (?!ist|sind|war|hier|geht|macht|kann|wird|mache|weiß)\p{L}+/u } },
    { id: 'nicht-kein', level: 'A1', label: 'nicht / kein', sides: { nicht: word('nicht'), kein: word('kein(?:e[nmr]?)?') } },
    { id: 'dem-den', level: 'A2', label: 'im / ins', sides: { wo: word('(?:in|auf|unter|neben|hinter) (?:dem|der)|im'), wohin: word('(?:in|auf|unter|neben|hinter) (?:den|die|das)|ins') } },
  ],
  en: [
    { id: 'a-an', level: 'A1', label: 'a / an', sides: { a: word('a'), an: word('an') } },
    { id: 'do-does', level: 'A1', label: 'do / does', sides: { do: word("do|don't"), does: word("does|doesn't") } },
    { id: 'in-on-at', level: 'A1', label: 'in / on / at', sides: { in: word('in'), on: word('on'), at: word('at') } },
  ],
};

export const findTopic = (lang: ModeLang, id: string | undefined): GrammarTopic | undefined => TOPICS[lang].find((topic) => topic.id === id);

const lower = (text: string): string => text.toLowerCase().replace(/[’‘]/g, "'").replace(/^[¿¡\s]+/, '');

/** The side of the topic a sentence is on; undefined when it has none or more than one ("Hay leche y está fría."). */
export function sideOf(topic: GrammarTopic, text: string): string | undefined {
  const plain = lower(text);
  const sides = Object.keys(topic.sides).filter((side) => topic.sides[side].test(plain));
  return sides.length === 1 ? sides[0] : undefined;
}

// The forms that are often typed without their accent. "esta", "se" and "si" are words too: `withAccents` leaves what the sentence itself has.
const ACCENTED: Record<string, string> = { estas: 'estás', esta: 'está', estan: 'están', se: 'sé', eramos: 'éramos', ibamos: 'íbamos' };
const NOUN_BEFORE = /^(?:el|la|los|las|una?|mi|tu|su|de|del|en|al?|con|muchas)$/;

/** What was typed with the accents of the forms put back ("La casa esta de mi abuela" is a mistake in soy / estoy, not a missing word). */
function withAccents(typed: string, text: string): string {
  const own = new Set(text.match(/\p{L}+/gu));
  let before = '';
  return typed.replace(/\p{L}+/gu, (one) => {
    const noun = NOUN_BEFORE.test(before);
    before = one;
    if (own.has(one)) return one;
    if (Object.hasOwn(ACCENTED, one)) return noun && one === 'esta' ? one : ACCENTED[one];
    if (noun || /^(?:gracias|hacia|casi)$/.test(one)) return one;
    // comia, vivian, trabajabamos; comio, vivi
    return one.replace(/^(\p{L}{2,})i(a|as|an|amos)$/u, '$1í$2').replace(/abamos$/, 'ábamos').replace(/^(\p{L}{2,})io$/u, '$1ió').replace(/^(\p{L}{3,})i$/u, '$1í');
  });
}

/** The topic whose forms were mixed up: the sentence is on one side, the answer on another. `first` is looked at before the others. */
export function mixedUp(lang: ModeLang, text: string, typed: string, first?: string): GrammarTopic | undefined {
  if (typed.trim() === '') return undefined;
  const answer = lang === 'es' ? withAccents(lower(typed), lower(text)) : typed;
  // "a" or no "a" is told only where the sentence was written for it: "Voy a casa" has one too
  const topics = TOPICS[lang].filter((topic) => topic.id === first || topic.id !== 'personal-a');
  return topics.sort((a, b) => Number(b.id === first) - Number(a.id === first)).find((topic) => {
    const [right, own] = [sideOf(topic, text), sideOf(topic, answer)];
    return right !== undefined && own !== undefined && right !== own;
  });
}

/** The sentences of a topic among `pairs`, by side. */
export function sentencesOf(topic: GrammarTopic, pairs: Iterable<SentencePair>): Record<string, SentencePair[]> {
  const out: Record<string, SentencePair[]> = Object.fromEntries(Object.keys(topic.sides).map((side) => [side, []]));
  for (const pair of pairs) {
    const side = sideOf(topic, pair[0]);
    if (side) out[side].push(pair);
  }
  return out;
}
