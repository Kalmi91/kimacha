// Which answers count as right when a whole sentence is translated (the growing sentence and the conversation of the Sentences
// tab, lib/sentenceGrow.ts and lib/sentenceTalk.ts). A sentence has several good translations: the data lists them (' / '
// between them, the first one is the one shown), and the rules here add what never needs to be written out: English
// contractions, "I'm eating" for "I eat", mom / mother; Spanish left-out or added pronoun, "Hoy no trabajo" / "No trabajo hoy",
// the regional word (carro / coche) and the learner's own gender (cansado / cansada); Hungarian left-out or added pronoun, kis /
// kicsi, anya / anyu. Pure.

import { gradeSentenceAnswer, suggestedGrade } from '@/lib/pcicMatch';
import { stripSentencePunct } from '@/lib/sentenceCards';

export type AnswerSide = 'en' | 'es' | 'hu';

export interface SentenceCheck {
  ok: boolean;
  /** The accepted answer closest to the typed one: what is shown as the right sentence. */
  best: string;
  /** Hungarian: wrong, but the same words in another order (the card says so: the order may be fine too). */
  sameWords?: boolean;
}

/** The accepted translations of the data, the shown one first. */
export const acceptedAnswers = (text: string): string[] => text.split(' / ').map((s) => s.trim()).filter(Boolean);

// ---- English ----

// Contractions typed without the apostrophe. Only the ones that are no other word ("were", "its", "ill" stay out).
const BARE: Record<string, string> = {
  im: 'i am', dont: 'do not', doesnt: 'does not', isnt: 'is not', arent: 'are not', cant: 'can not', wont: 'will not', didnt: 'did not',
  youre: 'you are', theyre: 'they are', whats: 'what is', thats: 'that is', theres: 'there is', ive: 'i have',
};
const EN_SAME: Record<string, string> = {
  mom: 'mother', mum: 'mother', mama: 'mother', dad: 'father', papa: 'father', grandma: 'grandmother', grandpa: 'grandfather',
  hi: 'hello', hey: 'hello', thanks: 'thank you', bye: 'goodbye', ok: 'okay', grey: 'gray', colour: 'color', neighbour: 'neighbor',
  neighbourhood: 'neighborhood', film: 'movie', tv: 'television', shop: 'store', big: 'large', little: 'small', pretty: 'beautiful',
  smart: 'intelligent', hard: 'difficult', sick: 'ill', phone: 'telephone', bike: 'bicycle', speak: 'talk', speaks: 'talks', cafe: 'coffee shop',
  quickly: 'fast', begin: 'start', begins: 'starts', everybody: 'everyone', somebody: 'someone', nobody: 'no one', anybody: 'anyone',
  sofa: 'couch', maybe: 'perhaps', kilometre: 'kilometer', kilometres: 'kilometers', travelling: 'traveling',
};
// Dropped on both sides: they do not change what the sentence says at this level.
const EN_FILLER = new Set(['any', 'some']);

export function canonicalEnglish(sentence: string): string {
  const flat = stripSentencePunct(sentence.normalize('NFC').replace(/[’‘ʼ´`′]/g, "'").replace(/-/g, ' ')).toLowerCase();
  return flat
    .replace(/\bcannot\b|\bcan't\b/g, 'can not')
    .replace(/\bwon't\b/g, 'will not')
    .replace(/n't\b/g, ' not')
    .replace(/\blet's\b/g, 'let us')
    .replace(/'m\b/g, ' am')
    .replace(/'re\b/g, ' are')
    .replace(/'ll\b/g, ' will')
    .replace(/'d (like|love)\b/g, ' would $1')
    .replace(/'ve\b/g, ' have')
    .replace(/\b(it|he|she|that|this|what|where|who|how|there|here|everything|when)'s\b/g, '$1 is')
    .split(/\s+/)
    .map((w) => BARE[w] ?? w)
    .join(' ')
    .split(' ')
    .map((w) => EN_SAME[w] ?? w)
    .filter((w) => w !== '' && !EN_FILLER.has(w))
    .join(' ');
}

/** What a word in -ing may be without it: working -> work, living -> live, running -> run. */
function ingBases(word: string): string[] {
  const stem = word.slice(0, -3);
  const out = [stem, `${stem}e`];
  if (/([b-df-hj-np-tv-z])\1$/.test(stem)) out.push(stem.slice(0, -1));
  return out;
}

const thirdPerson = (verb: string): string =>
  /[^aeiou]y$/.test(verb) ? `${verb.slice(0, -1)}ies` : /(s|x|z|ch|sh|o)$/.test(verb) ? `${verb}es` : `${verb}s`;

// When something happens may open or close the sentence: "Today I'm working" = "I'm working today".
const DAYS_EN = 'mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?|weekends?|the weekend';
const EN_WHEN = `(?:today|tonight|now|right now|tomorrow|yesterday|sometimes|usually|soon|every (?:day|morning|evening|night|week|month|year|summer|winter|weekend|\\w+day)|in the (?:morning|afternoon|evening|summer|winter|spring|fall|autumn)|in (?:january|february|march|april|may|june|july|august|september|october|november|december|summer|winter|spring|fall|autumn)|at (?:night|noon|home|work|school)|on (?:${DAYS_EN})|(?:next|last|this) (?:week|month|year|summer|winter|weekend|\\w+day|morning|evening|afternoon))`;
const EN_WHEN_FIRST = new RegExp(`^(${EN_WHEN}) (.+ .+)$`);

/** The sentence and, when it is progressive, its simple form(s): Spanish "como" is both "I eat" and "I'm eating". */
function englishForms(sentence: string): Set<string> {
  const base = canonicalEnglish(sentence);
  const forms = new Set([base]);
  const add = (text: string) => forms.add(text.replace(/\s+/g, ' ').trim());
  const when = EN_WHEN_FIRST.exec(base);
  if (when) return new Set([base, ...englishForms(`${when[2]} ${when[1]}`)]);
  // "i like eating" = "i like to eat"
  const liking = /^(.*\b(?:like|likes|love|loves|hate|hates)) (\w{2,}ing)\b(.*)$/.exec(base);
  if (liking && !/^(?:thing|nothing|something|everything|morning|evening|building|king)$/.test(liking[2])) for (const v of ingBases(liking[2])) add(`${liking[1]} to ${v}${liking[3]}`);
  const ing = /^(.*?)\b(am|is|are) (.*?)\b(\w{2,}ing)\b(.*)$/.exec(base);
  if (!ing) return forms;
  const [, before, be, middle, verb, after] = ing;
  const not = /^not\b/.test(middle.trim());
  const rest = middle.trim().replace(/^not\b\s*/, '');
  const question = before.trim() === '' || /^(?:what|where|when|who|how|why|which|at what time|what time)\b[^,]*$/.test(before.trim());
  const helper = be === 'is' ? 'does' : 'do';
  for (const v of ingBases(verb)) {
    if (question && rest !== '') add(`${before}${helper} ${rest} ${not ? 'not ' : ''}${v}${after}`);
    else if (not) add(`${before}${helper} not ${rest} ${v}${after}`);
    else add(`${before}${rest} ${be === 'is' ? thirdPerson(v) : v}${after}`);
  }
  return forms;
}

function englishRight(typed: string, accepted: readonly string[]): string | undefined {
  const own = englishForms(typed);
  return accepted.find((answer) => [...englishForms(answer)].some((form) => own.has(form)));
}

// ---- Spanish ----

// The same thing said with another word (the grammar around it does not change).
const ES_SAME: readonly (readonly string[])[] = [
  ['carro', 'coche', 'auto'], ['teléfono', 'celular'], ['amigo', 'cuate'], ['autobús', 'camión'], ['pequeño', 'chico'], ['pequeña', 'chica'], ['bonito', 'lindo'], ['bonita', 'linda'],
  ['feliz', 'contento', 'contenta'], ['bebo', 'tomo'], ['bebe', 'toma'], ['beber', 'tomar'], ['profesor', 'maestro'], ['profesora', 'maestra'], ['médico', 'doctor'],
  ['televisión', 'tele'], ['supermercado', 'súper'], ['manejar', 'conducir'], ['mamá', 'madre'], ['papá', 'padre'], ['nunca', 'jamás'], ['habitación', 'recámara'], ['rápido', 'rápidamente'],
  ['estudio', 'aprendo'], ['quiero', 'deseo'], ['allí', 'allá', 'ahí'], ['aquí', 'acá'], ['responde', 'contesta'], ['esposa', 'mujer'], ['esposo', 'marido'], ['ducho', 'baño'],
  ['hermoso', 'bonito', 'lindo'], ['hermosa', 'bonita', 'linda'], ['rico', 'delicioso', 'sabroso', 'bueno'], ['rica', 'deliciosa', 'sabrosa', 'buena'], ['cuarto', 'dormitorio'], ['lentes', 'anteojos'], ['boleto', 'billete'],
  ['jugo', 'zumo'], ['papa', 'patata'], ['papas', 'patatas'], ['refrigerador', 'refri', 'frigorífico'], ['alberca', 'piscina'], ['departamento', 'apartamento', 'piso'], ['playera', 'camiseta'], ['chamarra', 'chaqueta'],
  ['pluma', 'lapicera'], ['tina', 'bañera'], ['durazno', 'melocotón'], ['enojado', 'enfadado'], ['enojada', 'enfadada'], ['suéter', 'jersey'], ['tenis', 'zapatillas'], ['mesero', 'camarero'], ['mesera', 'camarera'], ['pantalón', 'pantalones'],
];
const ES_GENDER: readonly (readonly [string, string])[] = [
  ['amigo', 'amiga'], ['primo', 'prima'], ['vecino', 'vecina'], ['maestro', 'maestra'], ['profesor', 'profesora'], ['gato', 'gata'], ['perro', 'perra'], ['un', 'una'], ['novio', 'novia'], ['jefe', 'jefa'],
];
// The person of the English sentence and the Spanish pronouns that may stand in front of the verb.
const PRONOUNS: Record<string, readonly string[]> = {
  i: ['yo'], "i'm": ['yo'], we: ['nosotros', 'nosotras'], "we're": ['nosotros', 'nosotras'], you: ['tú'], "you're": ['tú'],
  he: ['él'], "he's": ['él'], she: ['ella'], "she's": ['ella'], they: ['ellos', 'ellas'], "they're": ['ellos', 'ellas'],
};
const ES_WHEN = /^((?:hoy|mañana|ayer|ahora|esta (?:noche|mañana|tarde|semana)|este (?:año|mes|fin de semana)|a veces|todos los (?:días|años|meses|domingos)|todas las (?:mañanas|noches|semanas)|(?:en|por) la (?:mañana|tarde|noche)|en (?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|verano|invierno|primavera|otoño|casa)|los? (?:lunes|martes|miércoles|jueves|viernes|sábados?|domingos?|fines? de semana)|la (?:semana|noche) (?:pasada|que viene|próxima)|el (?:año|mes) (?:pasado|que viene|próximo)|al mediodía|pronto)) (.+ .+|\S+)$/;
const MOVABLE = ['hoy', 'ahora', 'mañana', 'ahorita', 'aquí', 'también', 'siempre'];
// Words that may stand before a verb with no subject of its own ("Hoy no estoy cansado").
const NO_SUBJECT = new Set(['no', 'hoy', 'ya', 'sí', 'hola', 'gracias', 'ahora', 'ahorita', 'pero', 'también', 'yo', 'tú']);

const plainWords = (sentence: string): string[] => stripSentencePunct(sentence).toLowerCase().split(' ').filter(Boolean);

function spanishForms(sentence: string, prompt: string): string[] {
  const start = plainWords(sentence);
  const forms = new Map<string, string[]>([[start.join(' '), start]]);
  const add = (words: string[]) => forms.set(words.join(' '), words);
  const grow = (step: (words: string[]) => void) => [...forms.values()].forEach(step);
  const english = prompt.toLowerCase();
  const male = /\b(he|he's|father|brother|son|husband|uncle|grandfather|boyfriend)\b/.test(english);
  const female = /\b(she|she's|mother|sister|daughter|wife|aunt|grandmother|girlfriend)\b/.test(english);

  // estoy / soy / es + adjective with nobody named: the learner, or "it", can be either gender
  if (!male && !female) {
    grow((words) => {
      const at = words.findIndex((w) => /^(estoy|soy|eres|estás|es|está)$/.test(w));
      if (at < 0 || !words.slice(0, at).every((w) => NO_SUBJECT.has(w))) return;
      const adj = words[at + 1] === 'muy' ? at + 2 : at + 1;
      const word = words[adj];
      if (!word || word.length < 4 || (at === adj - 1 && adj < words.length - 1 && /^(mi|un|una|la|el)$/.test(word))) return;
      const other = /o$/.test(word) ? word.replace(/o$/, 'a') : /a$/.test(word) ? word.replace(/a$/, 'o') : /(or|és)$/.test(word) ? `${word.replace(/és$/, 'es')}a` : null;
      if (other) add(words.map((w, i) => (i === adj ? other : w)));
    });
    // "my friend" is amigo or amiga: the noun, its article and an adjective after es / está change together
    grow((words) => {
      for (const [m, f] of ES_GENDER) {
        if (m === 'un') continue;
        const at = words.findIndex((w) => w === m || w === f);
        if (at < 0) continue;
        const toF = words[at] === m;
        add(
          words.map((w, i) => {
            if (i === at) return toF ? f : m;
            if (i === at - 1 && (w === 'un' || w === 'una')) return toF ? 'una' : 'un';
            if (i === at - 1 && (w === 'el' || w === 'la')) return toF ? 'la' : 'el';
            const agrees = i > at && /^(es|está|muy)$/.test(words[i - 1]);
            const next = i === at + 1 && /(nuevo|nueva|negro|negra|blanco|blanca)$/.test(w);
            return agrees || next ? (toF ? w.replace(/o$/, 'a') : w.replace(/a$/, 'o')) : w;
          }),
        );
      }
    });
  }
  // "Hoy no trabajo" = "No trabajo hoy"
  if (!sentence.includes('?')) {
    grow((words) => {
      for (const word of MOVABLE) {
        const at = words.indexOf(word);
        if (at < 0 || words.length < 3) continue;
        const rest = words.filter((_, i) => i !== at);
        add([word, ...rest]);
        add([...rest, word]);
      }
    });
  }
  // "Por la mañana trabajo" = "Trabajo por la mañana"
  if (!sentence.includes('?')) {
    grow((words) => {
      const text = words.join(' ');
      const first = ES_WHEN.exec(text);
      if (first) add(`${first[2]} ${first[1]}`.split(' '));
      for (let at = 1; at < words.length; at++) {
        const last = ES_WHEN.exec([...words.slice(at), ...words.slice(0, at)].join(' '));
        if (last && last[1] === words.slice(at).join(' ')) add([...words.slice(at), ...words.slice(0, at)]);
      }
    });
  }
  grow((words) => {
    for (const same of ES_SAME) {
      words.forEach((w, at) => {
        if (same.includes(w)) for (const other of same) if (other !== w) add(words.map((x, i) => (i === at ? other : x)));
      });
    }
  });
  // the pronoun of the person the prompt speaks about
  const own = english.split(/[\s,.!?]+/).find((w) => PRONOUNS[w]);
  if (own) {
    grow((words) => {
      if (PRONOUNS[own].some((p) => words.includes(p))) return;
      const at = words.findIndex((w) => !/^(sí|no|hoy|hola|gracias|ahora|mañana)$/.test(w));
      const verb = at > 0 && words[at - 1] === 'no' ? at - 1 : Math.max(0, at);
      for (const p of PRONOUNS[own]) add([...words.slice(0, verb), p, ...words.slice(verb)]);
    });
  }
  return [...forms.keys()];
}

// ---- Hungarian ----

// Hungarian word order is free between the parts of a sentence, not inside them. The data puts PART between the parts that may
// change places ("A kulcs ~ az asztalon ~ van."): every order of them is right.
const PART = ' ~ ';
const FIRST_VERB = /^(?:van|vannak|volt|voltak|lesz|lesznek)$/i;

/** The sentence as it is shown. */
export const shownHungarian = (text: string): string => text.split(PART).join(' ');

/** The same sentence with "egy" where its translation has an article: "Levelet ~ írok" = "Egy levelet ~ írok", "Ez jó hír" = "Ez egy jó hír". */
export function withArticle(text: string, translation: string): string[] {
  if (!/(?:^|[^\p{L}])(?:an?|una?)(?= )/iu.test(translation) || /(?:^| )egy(?: |$)/i.test(text)) return [text];
  const lower = (part: string) => (/^(?:Péter|Anna|Budapest|Mexikó|Magyar)/.test(part) ? part : part.charAt(0).toLowerCase() + part.slice(1));
  const end = /[.!?]+$/.exec(text)?.[0] ?? '';
  const parts = text.slice(0, text.length - end.length).split(PART);
  const out = [text];
  if (/^Ez [^ ]+ [^ ]+$/.test(parts.join(' ')) && !/^Ez (?:az?|nem|is|csak|itt|már) /.test(text)) out.push(text.replace(/^Ez (?:~ )?/, 'Ez egy '));
  else if (parts.length === 1 && /^[¿¡]?(?:An?|Una?) /.test(translation) && !/^az? /i.test(text)) out.push(`Egy ${lower(text)}`);
  parts.forEach((part, i) => {
    // the object: "levelet", "piros cipőt"
    if (parts.length > 1 && /[aáeéoöőuűiíú]t$/.test(part) && !/^(?:az?|ezt|azt|sok|kevés|néhány|két|három|négy|öt|hat|hét|tíz|húsz|minden|mit|fél|(?:szeret|fizet|vezet|siet|nevet|mutat|ugat|hallgat|beszélget|simogat|látogat|ültet)$|.*(?:ott|ett|ött)$) ?/i.test(part)) {
      out.push(parts.map((other, k) => (k === i ? `${i === 0 ? 'Egy' : 'egy'} ${i === 0 ? lower(part) : part}` : other)).join(PART) + end);
    }
  });
  return out;
}

/** Every right order of a sentence of the data, the shown one first. */
export function hungarianOrders(text: string): string[] {
  const end = /[.!?]+$/.exec(text)?.[0] ?? '';
  const parts = text.slice(0, text.length - end.length).split(PART);
  if (parts.length === 1) return [text];
  const orders = (left: string[]): string[][] => (left.length < 2 ? [left] : left.flatMap((part, i) => orders(left.filter((_, k) => k !== i)).map((rest) => [part, ...rest])));
  // "Van egy kulcs az asztalon" is right, "Van a kulcs az asztalon" is not.
  const verbMayOpen = FIRST_VERB.test(parts[0]) || parts.some((part) => /^(?:egy|két|sok|kevés|néhány) /i.test(part));
  const right = orders(parts).filter((order) => verbMayOpen || !FIRST_VERB.test(order[0]));
  return right.map((order) => `${order.join(' ')}${end}`);
}

const HU_SAME: readonly (readonly string[])[] = [
  ['anya', 'anyu', 'anyuka'], ['apa', 'apu', 'apuka'], ['szia', 'helló'], ['köszönöm', 'köszi'], ['otthon', 'itthon'], ['bicikli', 'kerékpár'], ['biciklivel', 'kerékpárral'],
  ['megint', 'újra', 'ismét'], ['iszom', 'iszok'], ['eszem', 'eszek'], ['alszom', 'alszok'], ['dolgozom', 'dolgozok'],
  ['nagymama', 'nagyi', 'nagymamám', 'nagyanyám'], ['nagyapám', 'nagypapám', 'nagypapa'], ['gyerek', 'gyermek'], ['gyerekek', 'gyermekek'], ['tévé', 'televízió'], ['tévét', 'televíziót'],
  ['hűtő', 'hűtőszekrény'], ['hűtőben', 'hűtőszekrényben'], ['hűtőbe', 'hűtőszekrénybe'], ['bolt', 'üzlet'], ['boltban', 'üzletben'], ['boltba', 'üzletbe'], ['krumpli', 'burgonya'], ['krumplit', 'burgonyát'],
  ...['', 't', 'm', 'd', 'nk', 'ja', 'mat', 'ban', 'ba', 'ból', 'val', 'hoz', 'k'].map((end) => [`autó${end}`, `kocsi${end}`]),
];
// English and Spanish do not tell the elder from the younger one unless they say so ("My sister" is "a nővérem" and "a húgom").
const HU_SIBLINGS: readonly (readonly [RegExp, readonly (readonly string[])[]])[] = [
  [/\bsisters?\b/, [['nővérem', 'húgom'], ['nővéred', 'húgod'], ['nővére', 'húga'], ['nővéremmel', 'húgommal'], ['nővéremnek', 'húgomnak'], ['nővéremet', 'húgomat']]],
  [/\bbrothers?\b/, [['bátyám', 'öcsém', 'fivérem'], ['bátyád', 'öcséd', 'fivéred'], ['bátyja', 'öccse', 'fivére'], ['bátyámmal', 'öcsémmel', 'fivéremmel'], ['bátyámnak', 'öcsémnek', 'fivéremnek'], ['bátyámat', 'öcsémet', 'fivéremet']]],
];
const HU_WISH: readonly (readonly string[])[] = [['kérek', 'szeretnék'], ['kérünk', 'szeretnénk'], ['kérsz', 'szeretnél']];
// The person of the English sentence and the Hungarian pronoun that may stand in front ("Kávét kérek." = "Én kávét kérek.").
const HU_PRONOUNS: Record<string, string> = { i: 'én', you: 'te', we: 'mi', they: 'ők', he: 'ő', she: 'ő' };

function hungarianForms(sentence: string, english: string): string[] {
  const start = plainWords(sentence);
  const forms = new Map<string, string[]>([[start.join(' '), start]]);
  const add = (words: string[]) => forms.set(words.join(' '), words);
  const grow = (step: (words: string[]) => void) => [...forms.values()].forEach(step);
  const [, person = ''] = /^(?:(?:do|are|can|where do|where are|what do|what are) )?(i|you|we|they|he|she)\b/.exec(english.toLowerCase()) ?? [];
  const pronoun = HU_PRONOUNS[person];
  const prompt = english.toLowerCase();
  const same = [...HU_SAME];
  if (!/\b(?:older|elder|big|younger|little|baby)\b/.test(prompt)) for (const [word, siblings] of HU_SIBLINGS) if (word.test(prompt)) same.push(...siblings);
  // "I'd like a coffee" is asked for with both verbs; "I'd like to sleep" only with szeretnék
  if (/\b(?:i'd like|we'd like|would you like|do you want)\b/.test(prompt) && !start.some((w) => /ni$/.test(w))) same.push(...HU_WISH);
  // The verb's ending says who it is: én, te, mi and ti may stay out ("Ő orvos." without its pronoun is no sentence).
  if (/^(én|te|mi|ti)$/.test(start[0]) && start.length > 2 && start[1] !== 'is') add(start.slice(1));
  else if (pronoun && !start.includes(pronoun)) add([pronoun, ...start]);
  grow((words) => {
    const at = words.indexOf('kicsi');
    // "kis" stands only in front of its noun
    if (at >= 0 && words[at + 1] && !/^(az?|ez|de|és)$/.test(words[at + 1])) add(words.map((w, i) => (i === at ? 'kis' : w)));
    // "Írok egy levelet" = "Írok levelet"
    if (/\ban? /.test(prompt)) words.forEach((w, i) => w === 'egy' && words.length > 2 && add(words.filter((_, j) => j !== i)));
  });
  grow((words) => {
    for (const group of same) {
      words.forEach((w, i) => {
        if (group.includes(w)) for (const other of group) if (other !== w) add(words.map((x, j) => (j === i ? other : x)));
      });
    }
  });
  return [...forms.keys()];
}

// ---- all ----

/**
 * Checks a typed translation. `accepted` = the text of the data, its alternatives between ' / '; `prompt` = the sentence that was
 * to be translated (its English when that is another language). An answer that is right by one of the rules is right; else the closest accepted one is shown.
 */
export function checkTranslation(typed: string, accepted: string, side: AnswerSide, prompt: string, strictAccents = false): SentenceCheck {
  const answers = acceptedAnswers(accepted);
  if (typed.trim() === '') return { ok: false, best: answers[0] };
  if (side === 'en') {
    const hit = englishRight(typed, answers);
    if (hit) return { ok: true, best: hit };
    const own = new Set(canonicalEnglish(typed).split(' '));
    const shared = (answer: string) => {
      const words = canonicalEnglish(answer).split(' ');
      return words.filter((w) => own.has(w)).length / Math.max(words.length, own.size);
    };
    const best = answers.reduce((a, b) => (shared(b) > shared(a) ? b : a));
    return { ok: false, best };
  }
  const plainTyped = stripSentencePunct(typed);
  const forms = side === 'hu' ? hungarianForms : spanishForms;
  let sameWords = false;
  const right = answers.find((answer) =>
    [answer, ...forms(answer, prompt)].some((form) => {
      const grade = gradeSentenceAnswer(plainTyped, stripSentencePunct(form), strictAccents, side, { altOrders: side === 'hu' });
      sameWords ||= !!grade.sameWords;
      return suggestedGrade(grade) === 'good';
    }),
  );
  if (right) return { ok: true, best: side === 'hu' ? answers[0] : right };
  return { ok: false, best: answers[0], sameWords };
}
