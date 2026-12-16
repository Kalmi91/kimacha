// The CEFR level of a Hungarian word of a grammar lesson (tap-to-translate, lib/grammar/glossLevel.ts): the level of its card in
// the Hungarian deck (data/words/hu), or, for an inflected form, the level of the card of its lemma. The inflection walk is the
// one the "learned words only" gate uses (lib/huForms.ts huRecognises); this module only turns its yes/no into "which card".
import { findWordByText, normalizeWordToken, type Level, type WordEntry } from '@/data/words';
import { getHuWords } from '@/data/huWords';
import { HU_CLOSED_CLASS, huRecognises, huStemKeys } from '@/lib/huForms';
import { formGlosses } from '@/lib/grammar/formGlosses';

// Small function words count as A1 whatever a deck says (articles, conjunctions, pronouns, the closed word classes of
// lib/huFormTables.ts: demonstratives, postpositions, preverbs, quantity words).
const HU_FUNCTION_WORDS: ReadonlySet<string> = new Set([
  ...('a az egy és is de vagy hogy nem meg el ki be mert ha hanem pedig mint amikor ahol ahogy miközben mielőtt miután bár habár ' +
    'tehát ezért akkor már még csak sem se sem nincs ne ' +
    'én te ő mi ti ők ön önök engem téged őt minket titeket őket önt önöket magam magad magát magunk magatok magukat ' +
    'nekem neked neki nekünk nektek nekik velem veled vele velünk veletek velük tőlem tőled tőle tőlünk tőletek tőlük ' +
    'rólam rólad róla rólunk rólatok róluk belőlem belőled belőle belőlünk belőlük hozzám hozzád hozzá hozzánk hozzátok hozzájuk ' +
    'nálam nálad nála nálunk nálatok náluk értem érted érte értünk értetek értük rám rád ránk rátok rájuk ' +
    'mellettem melletted mellette mellettünk mellettetek mellettük mögöttem mögötted mögötte mögöttünk mögöttetek mögöttük ' +
    'előttem előtted előtte előttünk előttetek előttük ' +
    'ki mi mit kit kinek mikor hol hová hova honnan hogyan miért melyik milyen mennyi mennyit hány hányadik kié ' +
    'itt ott ide oda innen onnan')
    .split(' '),
  ...HU_CLOSED_CLASS,
]);

// Pieces of words the lessons TEACH (case endings, letter names, doubled digraphs, "ban/ben"): not words, never tappable.
const HU_FRAGMENTS: ReadonlySet<string> = new Set(
  ('ban ben ba ból ből ra re nál nél tól től hoz hez höz unk ünk tok tek tök nak nek lek lak atok otok etek ötök juk jük val vel ul ül ' +
    'kor ként szor szer ször va ve vá vé on en ön ás ság ség talan telen andó endő ható hető gat get ssz ccs ggy nny tty lly zzs dzs ' +
    'csé dzé dzsé gyé lyé nyé szé tyé zsé eff err enn ell emm eszsz iksz ipszilon elipszilon ká há tizen huszon eny com')
    .split(' '),
);

/** A piece of a word (an ending, a letter name), a blank in a gap sentence, an address or a number: not a word to tap. */
export const isHuFragment = (norm: string): boolean => {
  if (HU_FRAGMENTS.has(norm) || /[\/_@\d]/.test(norm)) return true;
  // one or two letters: a piece of a word, unless it is a small word itself (a, én, ki, ha, ló)
  return [...norm.replace(/[^\p{L}]/gu, '')].length <= 2 && !HU_FUNCTION_WORDS.has(norm) && !findWordByText(norm, 'hu', 'hu');
};

// Names of places and people the lessons use; an inflected or adjectival form of one ("szegeden", "debreceni") is a name too.
const HU_NAME_STEMS = ['budapest', 'szeged', 'debrecen', 'mexikóváros', 'magyarország', 'győr', 'pécs', 'miskolc', 'balaton', 'dunántúl', 'zsófia', 'kovács', 'kovacs'];

// names too short to be a stem (anna would catch annak)
const HU_NAME_EXACT: ReadonlySet<string> = new Set(['anna', 'gmail']);

/** An inflected or adjectival form of a place or person name (szegeden, budapesti): plain, like the names the text capitalises. */
export const isHuNameForm = (norm: string): boolean => HU_NAME_EXACT.has(norm) || HU_NAME_STEMS.some((n) => norm.startsWith(n));

const clampOpen = (l: Level): Level => (l === 'A0' ? 'A1' : l === 'C2' ? 'C1' : l);

const huTokens = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9áéíóöőúüűñ\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

// The words the lessons use that the deck lacks (data/games/grammar-forms/hu.json, the entries that carry a `level`): cards of their own,
// so that their inflected forms find them through the same word-form rules.
let allCards: WordEntry[] | null = null;
function cards(): WordEntry[] {
  if (!allCards) {
    const authored: WordEntry[] = [];
    let id = 900000;
    for (const [hu, g] of Object.entries(formGlosses('hu'))) {
      if (g.level) authored.push({ id: id++, level: g.level as Level, hu, en: g.en, es: g.es, de: g.de, sentence_es: '', sentence_en: '' } as WordEntry);
    }
    allCards = [...getHuWords(), ...authored];
  }
  return allCards;
}

const keysOfWord = (word: string): string[] => [word, ...huStemKeys(word), ...huStemKeys(word, 'adj'), ...huStemKeys(word, 'num')];
const keysCache = new Map<number, Set<string>>();
const LEADING_HEAD = /^(?:a|az|egy|én|te|ő|mi|ti|ők|ön|önök)$/;
/**
 * The keys a card is found under. Of each alternative of "x / y" only a single word counts (an article or a pronoun in front is
 * dropped: "a ház", "én vagyok"): a word inside a phrase card ("fiatal és erős") is not that card's meaning.
 * The deck's pos is not reliable ("fekszik / fekvő" is an adj; a pronoun or adverb inflects too): every card is read both ways.
 */
const keysOf = (card: WordEntry): Set<string> => {
  let keys = keysCache.get(card.id);
  if (!keys) {
    keys = new Set<string>();
    for (const alt of String(card.hu ?? '').replace(/\([^)]*\)/g, ' ').split('/')) {
      const words = huTokens(alt);
      while (words.length > 1 && LEADING_HEAD.test(words[0])) words.shift();
      if (words.length !== 1) continue;
      for (const k of keysOfWord(words[0])) keys.add(k);
    }
    keysCache.set(card.id, keys);
  }
  return keys;
};

interface Index {
  /** every key of every card: one inflection walk tells whether ANY card owns a token. */
  all: Set<string>;
  /** the stem a key names -> the cards that have it (deck order: lowest level first). */
  byStem: Map<string, WordEntry[]>;
  /** a form the tables list as it is (kisebb, órakor, angolul) -> the cards. */
  byForm: Map<string, WordEntry[]>;
  /** the first three letters of a stem or form -> the cards (for the derived forms, whose stem is not a piece of the token). */
  byPrefix: Map<string, WordEntry[]>;
  /** the cards that carry an irregular verb family. */
  families: WordEntry[];
}

let index: Index | null = null;

function indexOf(): Index {
  if (index) return index;
  const all = new Set<string>();
  const byStem = new Map<string, WordEntry[]>();
  const byForm = new Map<string, WordEntry[]>();
  const byPrefix = new Map<string, WordEntry[]>();
  const families: WordEntry[] = [];
  const put = (map: Map<string, WordEntry[]>, key: string, card: WordEntry) => {
    const bucket = map.get(key);
    if (!bucket) map.set(key, [card]);
    else if (bucket[bucket.length - 1] !== card) bucket.push(card);
  };
  for (const card of cards()) {
    for (const key of keysOf(card)) {
      all.add(key);
      if (key.startsWith('#F:')) {
        if (families[families.length - 1] !== card) families.push(card);
        continue;
      }
      put(byPrefix, (key.startsWith('#') ? key.slice(key.indexOf(':') + 1) : key).slice(0, 3), card);
      if (!key.startsWith('#')) {
        const forms = byForm.get(key);
        if (forms) forms.push(card);
        else byForm.set(key, [card]);
        continue;
      }
      if (key.startsWith('#F:')) continue;
      const stem = key.slice(key.indexOf(':') + 1);
      const bucket = byStem.get(stem);
      if (bucket) bucket.push(card);
      else byStem.set(stem, [card]);
    }
  }
  index = { all, byStem, byForm, byPrefix, families };
  return index;
}

// A card of a compound verb ("kihoz", "visszacsinál") is not the meaning of a form that has no such preverb (hozatunk, megcsináltatta).
const PREVERBS = ['meg', 'el', 'ki', 'be', 'fel', 'föl', 'le', 'át', 'rá', 'vissza', 'össze', 'haza', 'oda', 'ide', 'szét', 'hozzá', 'bele', 'neki', 'tovább', 'körül'];
function preverbFits(card: WordEntry, norm: string): boolean {
  for (const alt of String(card.hu ?? '').replace(/\([^)]*\)/g, ' ').split('/')) {
    const words = huTokens(alt).filter((w) => !LEADING_HEAD.test(w));
    if (words.length !== 1) continue;
    const [word] = words;
    if (PREVERBS.some((pv) => word.startsWith(pv) && word.length >= pv.length + 3 && !norm.startsWith(pv))) continue;
    if (huRecognises(norm, new Set(keysOfWord(word)))) return true;
  }
  return false;
}

const rankOf = (card: WordEntry): number => ['A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'].indexOf(card.level);
const lowest = (cards: WordEntry[]): WordEntry | undefined => cards.reduce<WordEntry | undefined>((a, c) => (!a || rankOf(c) < rankOf(a) ? c : a), undefined);

const cardCache = new Map<string, WordEntry | null>();

/** The deck card a Hungarian token is, or the card of the lemma it is an inflected form of (the lowest level wins). */
export function huCardOf(raw: string): WordEntry | undefined {
  const norm = normalizeWordToken(raw).replace(/[„“”]/g, '');
  if (!norm || isHuFragment(norm) || isHuNameForm(norm)) return undefined;
  const hit = cardCache.get(norm);
  if (hit !== undefined) return hit ?? undefined;
  const found = findWord(raw, norm);
  cardCache.set(norm, found ?? null);
  return found;
}

function findWord(raw: string, norm: string): WordEntry | undefined {
  const direct = findWordByText(raw, 'hu', 'hu');
  if (direct) return direct;
  const { all, byStem, byForm, byPrefix, families } = indexOf();
  if (byForm.has(norm)) return lowest(byForm.get(norm)!);
  if (!huRecognises(norm, all)) return undefined;
  // the cards whose stem is a piece of the token, confirmed one by one with the same walk
  const candidates = new Set<WordEntry>();
  for (let from = 0; from < norm.length - 1; from++) {
    for (let to = norm.length; to > from + 1; to--) for (const card of byStem.get(norm.slice(from, to)) ?? []) candidates.add(card);
  }
  for (const card of families) candidates.add(card);
  const confirmed = [...candidates].filter((card) => preverbFits(card, norm) && huRecognises(norm, keysOf(card)));
  if (confirmed.length > 0) return lowest(confirmed);
  // a derived form (potential, participle, pronoun case ...) or an irregular family: cards that start like some piece of the token
  const wider = new Set<WordEntry>(families);
  for (let from = 0; from + 3 <= Math.min(norm.length, 9); from++) for (const card of byPrefix.get(norm.slice(from, from + 3)) ?? []) wider.add(card);
  return [...wider].sort((a, b) => rankOf(a) - rankOf(b)).find((card) => preverbFits(card, norm) && huRecognises(norm, keysOf(card)));
}

/** The level a Hungarian token is tappable at (A0 counts as A1, C2 as C1), undefined when no deck card owns it. */
export function huLevelOf(raw: string, norm: string): Level | undefined {
  norm = norm.replace(/[„“”]/g, '');
  if (isHuFragment(norm) || isHuNameForm(norm)) return undefined;
  if (HU_FUNCTION_WORDS.has(norm)) return 'A1';
  const card = huCardOf(raw);
  return card ? clampOpen(card.level) : undefined;
}
