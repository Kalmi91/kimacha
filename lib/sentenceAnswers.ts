// Which answers count as right when a whole sentence is translated (the growing sentence and the conversation of the Sentences
// tab, lib/sentenceGrow.ts and lib/sentenceTalk.ts). A sentence has several good translations: the data lists them (' / '
// between them, the first one is the one shown), and the rules here add what never needs to be written out: English
// contractions, "I'm eating" for "I eat", mom / mother; Spanish left-out or added pronoun, "Hoy no trabajo" / "No trabajo hoy",
// "Tengo perro" / "Tengo un perro", the regional word (carro / coche) and the learner's own gender (cansado / cansada); Hungarian left-out or added pronoun, kis /
// kicsi, anya / anyu; German in lib/sentenceGerman.ts. What a learner of German or English writes in their own language is taken
// more loosely (lib/sentenceOwn.ts). Pure.

import { gradeSentenceAnswer, suggestedGrade } from '@/lib/pcicMatch';
import { stripSentencePunct } from '@/lib/sentenceCards';
import { germanForms, germanTyped, plainGerman } from '@/lib/sentenceGerman';
import { ownKey } from '@/lib/sentenceOwn';

export type AnswerSide = 'en' | 'es' | 'hu' | 'de';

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
  sofa: 'couch', maybe: 'perhaps', flat: 'apartment', football: 'soccer', trousers: 'pants', autumn: 'fall', kid: 'child', kids: 'children', cinema: 'movies',
  airplane: 'plane', aeroplane: 'plane', refrigerator: 'fridge', gift: 'present', picture: 'photo', photograph: 'photo', coworker: 'colleague', coworkers: 'colleagues', town: 'city',
  favourite: 'favorite', pictures: 'photos', photographs: 'photos', supper: 'dinner', simple: 'easy', medication: 'medicine', medicines: 'medicine', colours: 'colors', neighbours: 'neighbors', films: 'movies', shops: 'stores', gifts: 'presents',
  journey: 'trip', shut: 'close', afraid: 'scared', lovely: 'beautiful', granddad: 'grandfather', granny: 'grandmother', gran: 'grandmother', kilometre: 'kilometer', kilometres: 'kilometers', travelling: 'traveling',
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
    .replace(/\b(have|has) (i|you|we|they|he|she|it) (?:got|(?=an?\b|any\b))/g, (_, h: string, who: string) => `${h === 'has' ? 'does' : 'do'} ${who} have `)
    .replace(/\b(have|has|'ve|'s) got\b/g, (_, have: string) => (have === 'has' || have === "'s" ? ' has' : ' have'))
    .replace(/\b(have|has)(?: not|n't) got\b/g, (_, have: string) => (have === 'has' ? 'does not have' : 'do not have'))
    .replace(/\b(?:cell|mobile) ?phone\b/g, 'phone')
    .replace(/\b(at \w+) o'?clock\b/g, '$1')
    .replace(/\ba (little )?bit( of)?\b/g, 'a little')
    .replace(/\blots\b/g, 'a lot')
    .replace(/\bin the (spring|summer|fall|autumn|winter)\b/g, 'in $1')
    .replace(/\b(?:on (?:my|his|her|our|their|your) own|by (?:myself|himself|herself|ourselves|themselves|yourself))\b/g, 'alone')
    .replace(/\bover there\b/g, 'there').replace(/\b(?:right now|at the moment)\b/g, 'now').replace(/\bfar away\b/g, 'far')
    .replace(/\brailway station\b/g, 'train station').replace(/\be mail/g, 'email').replace(/\bsearching for\b/g, 'looking for')
    .replace(/\bwhat time (is|are|do|does|will)\b/g, 'when $1').replace(/^(thank you|thanks) very much\b|^many thanks\b/, 'thank you')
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

// When something happens may open or close the sentence.
const DAYS_EN = 'mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?|weekends?|the weekend';
const EN_TIME = `(?:today|tomorrow|yesterday|now|tonight|usually|soon|every (?:day|morning|evening|night|week|month|year|summer|winter|weekend|\\w+day)|in (?:the (?:morning|afternoon|evening)|spring|summer|fall|winter|january|february|march|april|may|june|july|august|september|october|november|december)|at (?:night|noon|home|work|school|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)|on (?:${DAYS_EN})|(?:next|last|this) (?:week|month|year|summer|winter|weekend|\\w+day|morning|evening|afternoon))`;
const TIME_FIRST = new RegExp(`^((?:yes |no )?)(${EN_TIME}) (.+)$`);
/** One order for the words that may stand in several places: "Today I work." = "I work today.", "I also sing." = "I sing too." */
function englishOrder(text: string): string {
  text = text.replace(/^it (is|was) (\w+day) (today|tomorrow|yesterday)$/, '$1 $2 $3').replace(/^here (there (?:is|are) .+)$/, '$1 here');
  let out = TIME_FIRST.test(text) ? text.replace(TIME_FIRST, '$1$3 $2') : text;
  for (const [word, last] of [['also', 'too'], ['sometimes', 'sometimes'], ['as well', 'too']]) {
    if (word === 'sometimes' && !/^(?:\w+ )?sometimes |sometimes$/.test(out)) continue;
    if (` ${out} `.includes(` ${word} `)) out = `${` ${out} `.replace(` ${word} `, ' ').trim()} ${last}`;
  }
  // "today too" = "too today"
  return out.replace(new RegExp(`^(.*) (${EN_TIME}) too$`), '$1 too $2');
}

const PLURAL = /(?:^|\b)(?:i|you|we|they|children|people|parents|\w+ and \w+|\w+s)$/;
/** "would like" = "want", "have to" = "must", "has no" = "does not have a": the verb still has to fit the person before it. */
function englishSame(text: string): string[] {
  const out: string[] = [];
  const at = (re: RegExp, make: (before: string, plural: boolean, rest: string[]) => string | null) => {
    const m = re.exec(text);
    if (!m) return;
    const said = make(m[1].trim(), PLURAL.test(m[1].trim()), m.slice(2));
    if (said) out.push(said.replace(/\s+/g, ' ').trim());
  };
  at(/^(.*\b\w+) would like (.*)$/, (who, plural, [what]) => `${who} ${plural ? 'want' : 'wants'} ${what}`);
  at(/^(.*)\bwould (\w+) like (.*)$/, (before, _, [who, what]) => `${before} ${/^(he|she|it)$/.test(who) ? 'does' : 'do'} ${who} want ${what}`);
  at(/^(.*\b\w+) (has|have|needs|need) to (.*)$/, (who, plural, [verb, what]) => (plural === /^(have|need)$/.test(verb) ? `${who} must ${what}` : null));
  at(/^(.*\b\w+) (do|does) not have (?!an? (?:time|money|school|work|paper|milk|fever)\b)(?:an? )?(.*)$/, (who, plural, [helper, what]) => (plural === (helper === 'do') ? `${who} ${plural ? 'have' : 'has'} no ${what}` : null));
  at(/^(.*)\b(there is|there are) not (?:an? )?(.*)$/, (before, _, [there, what]) => `${before} ${there} no ${what}`);
  at(/^(.*\b\w+) (do|does) not (\w+) anything(.*)$/, (who, plural, [helper, verb, more]) => (plural === (helper === 'do') ? `${who} ${plural ? verb : thirdPerson(verb)} nothing${more}` : null));
  at(/^(.*) not (\w+ing) anything(.*)$/, (who, _, [verb, more]) => `${who} ${verb} nothing${more}`);
  at(/^(.*)\breally (?!like|love|want)(.*)$/, (before, _, [what]) => `${before} very ${what}`);
  at(/^(.*)\breally ((?:like|love)s?) (.*)$/, (before, _, [verb, what]) => `${before} ${verb} ${what} a lot`);
  at(/^(.*) very much$/, (before) => `${before} a lot`);
  at(/^(.* not .*) much$/, (before) => `${before} a lot`);
  at(/^((?:.*\b(?!(?:how|too|so|very)\b)\w+)?) ?\bmany (.*)$/, (before, _, [what]) => (/\b(how|too|so|very)$/.test(before) ? null : `${before} a lot of ${what}`));
  return out;
}

/** The sentence and, when it is progressive, its simple form(s): Spanish "como" is both "I eat" and "I'm eating". */
function englishForms(sentence: string): Set<string> {
  const forms = progressiveForms(englishOrder(canonicalEnglish(sentence)));
  // "the food's ready" (or "the teacher's name", which stays as it is above)
  if (/\w['’]s\b/.test(sentence)) for (const form of progressiveForms(englishOrder(canonicalEnglish(sentence.replace(/(\w)['’]s\b/g, '$1 is'))))) forms.add(form);
  for (const form of [...forms]) for (const one of englishSame(form)) forms.add(englishOrder(one)).add(englishOrder(englishSame(one)[0] ?? one));
  return forms;
}

function progressiveForms(base: string): Set<string> {
  const forms = new Set([base]);
  const add = (text: string) => forms.add(text.replace(/\s+/g, ' ').trim());
  // "i like eating" = "i like to eat"
  const liking = /^(.*\b(?:like|likes|love|loves|hate|hates)) (\w{2,}ing)\b(.*)$/.exec(base);
  if (liking && !/^(?:thing|nothing|something|everything|morning|evening|building|king)$/.test(liking[2])) for (const v of ingBases(liking[2])) add(`${liking[1]} to ${v}${liking[3]}`);
  const ing = /^(.*?)\b(am|is|are) (.*?)\b(\w{2,}ing)\b(.*)$/.exec(base);
  if (!ing || /^(?:knowing|needing|liking|loving|wanting|hating|understanding|costing)$/.test(ing[4]) || (ing[4] === 'having' && !/^ (?:an? )?(?:breakfast|lunch|dinner|party|coffee|tea|beer|break|fish)/.test(ing[5]))) return forms;
  const [, before, be, middle, verb, after] = ing;
  const not = /^not\b/.test(middle.trim());
  const rest = middle.trim().replace(/^not\b\s*/, '');
  const asked = before.trim().replace(/^(?:and|hello|alex|now)\b ?/, '');
  const question = asked === '' || /^(?:what|where|when|who|how|why|which|at what time|what time)\b[^,]*$/.test(asked);
  const helper = be === 'is' ? 'does' : 'do';
  for (const v of ingBases(verb)) {
    if (question && rest !== '') add(`${before}${helper} ${rest} ${not ? 'not ' : ''}${v}${after}`);
    else if (not) add(`${before}${helper} not ${rest} ${v}${after}`);
    else add(`${before}${rest} ${be === 'is' ? thirdPerson(v) : v}${after}`);
  }
  return forms;
}

/** Other ways to say an answer that are not true the other way round ("It is raining." is not "This is raining."). */
function englishAlso(answer: string): string[] {
  const out = [answer];
  const add = (from: RegExp, to: readonly string[]) => {
    for (const text of [...out]) if (from.test(text)) for (const one of to) out.push(text.replace(from, one));
  };
  add(/^((?:yes,? |no,? |thanks,? |thank you,? )?)(?:this is|that's|that is) /i, ['$1this is ', '$1that is ', '$1it is ']);
  add(/^Mom /, ['My mother ']);
  add(/\bbeautiful\b/i, ['nice']);
  add(/\bkind\b(?! of)/i, ['nice', 'friendly']);
  add(/\bnice\b(?=[.!?]?$)/i, ['kind']);
  return out;
}

function englishRight(typed: string, accepted: readonly string[], more: boolean): string | undefined {
  const own = new Set(englishForms(typed));
  // "bátyám" is an older brother, and the answers may just say "my brother"
  if (more) for (const form of englishForms(typed.replace(/\b(?:older|younger|elder|big|little) (?=brother|sister)/i, ''))) own.add(form);
  return accepted.find((answer) => (more ? englishAlso(answer) : [answer]).some((one) => [...englishForms(one)].some((form) => own.has(form))));
}

// ---- Spanish ----

// The same thing said with another word (the grammar around it does not change).
const ES_SAME: readonly (readonly string[])[] = [
  ['carro', 'coche', 'auto'], ['teléfono', 'celular'], ['amigo', 'cuate'], ['autobús', 'camión'], ['pequeño', 'chico'], ['pequeña', 'chica'], ['bonito', 'lindo'], ['bonita', 'linda'],
  ['feliz', 'contento', 'contenta'], ['bebo', 'tomo'], ['bebe', 'toma'], ['beber', 'tomar'], ['profesor', 'maestro'], ['profesora', 'maestra'], ['médico', 'doctor'],
  ['televisión', 'tele'], ['supermercado', 'súper'], ['manejar', 'conducir'], ['mamá', 'madre'], ['papá', 'padre'], ['nunca', 'jamás'], ['habitación', 'recámara'], ['rápido', 'rápidamente'],
  ['estudio', 'aprendo'], ['quiero', 'deseo'], ['allí', 'allá', 'ahí'], ['aquí', 'acá'], ['responde', 'contesta'], ['esposa', 'mujer'], ['esposo', 'marido'], ['ducho', 'baño'],
  ['bonito', 'lindo'], ['bonita', 'linda'], ['rico', 'delicioso'], ['rica', 'deliciosa'], ['cuarto', 'dormitorio'], ['lentes', 'anteojos'], ['boleto', 'billete'],
  ['papa', 'patata'], ['papas', 'patatas'], ['refrigerador', 'refri', 'frigorífico'], ['alberca', 'piscina'], ['departamento', 'apartamento', 'piso'], ['playera', 'camiseta'], ['chamarra', 'chaqueta'],
  ['pluma', 'lapicera'], ['tina', 'bañera'], ['durazno', 'melocotón'], ['enojado', 'enfadado'], ['enojada', 'enfadada'], ['suéter', 'jersey'], ['tenis', 'zapatillas'], ['mesera', 'camarera'], ['pantalón', 'pantalones'],
  ['solamente', 'solo'], ['reserva', 'reservación'], ['pijama', 'piyama'], ['jugo', 'zumo'], ['cartera', 'billetera'], ['elevador', 'ascensor'], ['mesero', 'camarero'],
];
const EVERY: Record<string, string> = {
  día: 'todos los días', año: 'todos los años', mes: 'todos los meses', semana: 'todas las semanas', mañana: 'todas las mañanas', tarde: 'todas las tardes', noche: 'todas las noches',
  verano: 'todos los veranos', invierno: 'todos los inviernos', lunes: 'todos los lunes', viernes: 'todos los viernes', sábado: 'todos los sábados', domingo: 'todos los domingos',
};
const HOUR = /^(una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)$/;
const WEEKDAYS = /^(lunes|martes|miércoles|jueves|viernes|sábado|domingo)$/;
// Said with another word too, but only when the English sentence has this word ("hermoso" for "beautiful", never for "nice").
const ES_SAME_WHEN: readonly (readonly [RegExp, readonly (readonly [string, string])[]])[] = [
  [/\bbeautiful\b/, [['bonito', 'hermoso'], ['bonita', 'hermosa'], ['bonitos', 'hermosos'], ['bonitas', 'hermosas'], ['hermoso', 'bonito'], ['hermosa', 'bonita']]],
  [/\bold\b/, [['antiguo', 'viejo'], ['antigua', 'vieja']]],
  [/^the (?!.*\b(man|woman|men|women|dog|cat|people)\b).*\bold\b/, [['viejo', 'antiguo'], ['vieja', 'antigua']]],
  [/\b(tasty|delicious)\b/, [['rico', 'sabroso'], ['rica', 'sabrosa'], ['ricos', 'sabrosos'], ['ricas', 'sabrosas']]],
  [/\b(wear|wears|wearing)\b/, [['llevo', 'uso'], ['lleva', 'usa'], ['llevo', 'traigo'], ['lleva', 'trae'], ['uso', 'llevo'], ['usa', 'lleva']]],
  [/\b(refrigerator|fridge)\b/, [['refrigerador', 'refri'], ['refrigerador', 'frigorífico']]],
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
const MOVABLE = ['hoy', 'ahora', 'mañana', 'ahorita', 'aquí', 'también', 'siempre', 'ayer', 'anoche'];
// What a person has one of: Spanish says it with or without the article ("Tengo perro" = "Tengo un perro").
const OWNED: Record<string, 'un' | 'una'> = {
  casa: 'una', perro: 'un', perra: 'una', gato: 'un', gata: 'una', carro: 'un', coche: 'un', auto: 'un', moto: 'una', bicicleta: 'una', teléfono: 'un',
  celular: 'un', computadora: 'una', jardín: 'un', novio: 'un', novia: 'una', mapa: 'un', reserva: 'una', reservación: 'una',
  clase: 'una', chimenea: 'una', encendedor: 'un', lavadora: 'una', licuadora: 'una', microondas: 'un', cámara: 'una', laptop: 'una', licencia: 'una', tapa: 'una',
  manija: 'una', florería: 'una', ferretería: 'una', barba: 'una', bigote: 'un',
};
// The same with what a person wears ("Llevo corbata" = "Llevo una corbata").
const WORN: Record<string, 'un' | 'una'> = {
  corbata: 'una', cubrebocas: 'un', casco: 'un', uniforme: 'un', traje: 'un', pijama: 'un', bata: 'una', gorro: 'un', gorra: 'una', sombrero: 'un', short: 'un', pañuelo: 'un',
};
const HAVE = /^(tengo|tienes|tiene|tenemos|tienen)$/;
const ARTICLE = /^(el|la|los|las|mi|tu|su)$/;
const WEAR = /^llev(o|as|a|amos|an)$/;
const GAMES = /^(fútbol|tenis|béisbol|voleibol|basquetbol|básquetbol|ajedrez|golf|dominó)$/;
const SEASON = /^(primavera|verano|otoño|invierno)$/;
const MONTH = /^(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)$/;
const WEEKDAY = /^(lunes|martes|miércoles|jueves|viernes|sábado|domingo)$/;
const LIKING = /^(gustan?|encantan?|interesan?|molestan?|duelen?)$/;
// Words that may stand before a verb with no subject of its own ("Hoy no estoy cansado").
const NO_SUBJECT = new Set(['no', 'hoy', 'ya', 'sí', 'hola', 'gracias', 'ahora', 'ahorita', 'pero', 'también', 'yo', 'tú', 'ayer', 'anoche']);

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
  // "cada año" = "todos los años"
  grow((words) => {
    const at = words.findIndex((w, i) => w === 'cada' && EVERY[words[i + 1]] !== undefined);
    if (at >= 0) add([...words.slice(0, at), ...EVERY[words[at + 1]].split(' '), ...words.slice(at + 2)]);
    const all = words.findIndex((w, i) => /^tod[oa]s$/.test(w) && /^l[oa]s$/.test(words[i + 1] ?? ''));
    const one = all < 0 ? undefined : Object.keys(EVERY).find((k) => EVERY[k] === words.slice(all, all + 3).join(' '));
    if (one) add([...words.slice(0, all), 'cada', one, ...words.slice(all + 3)]);
  });
  // "miedo a los perros" = "miedo de los perros", "junto al hotel" = "al lado del hotel"
  grow((words) => {
    const at = words.findIndex((w, i) => /^(a|al|de|del)$/.test(w) && words[i - 1] === 'miedo');
    if (at > 0) add(words.map((w, i) => (i === at ? { a: 'de', al: 'del', de: 'a', del: 'al' }[w] ?? w : w)));
    const by = words.findIndex((w, i) => w === 'junto' && /^al?$/.test(words[i + 1] ?? ''));
    if (by >= 0) add([...words.slice(0, by), 'al', 'lado', words[by + 1] === 'al' ? 'del' : 'de', ...words.slice(by + 2)]);
  });
  if (!sentence.includes('?')) {
    // "Los rayos me dan miedo" = "Me dan miedo los rayos"
    grow((words) => {
      const me = words.findIndex((w) => /^(me|te|le|nos)$/.test(w));
      const no = words[me - 1] === 'no' ? me - 1 : me;
      if (no >= 2 && ARTICLE.test(words[0]) && /^(dan?|duelen?|gustan?|encantan?|interesan?|importan?)$/.test(words[me + 1] ?? '')) add([...words.slice(no), ...words.slice(0, no)]);
    });
    // "Hay un lago en el parque" = "En el parque hay un lago"
    grow((words) => {
      const hay = words.indexOf('hay');
      const place = words.lastIndexOf('en');
      if (hay === 0 && place >= 2 && place < words.length - 1) add([...words.slice(place), ...words.slice(0, place)]);
      if (words[0] === 'en' && hay >= 2 && hay < words.length - 1) add([...words.slice(hay), ...words.slice(0, hay)]);
    });
    // "El tren sale a las seis" = "A las seis sale el tren", "El bebé llora" = "Llora el bebé"
    grow((words) => {
      const at = words.findIndex((w, i) => w === 'a' && /^las?$/.test(words[i + 1] ?? '') && HOUR.test(words[i + 2] ?? ''));
      if (at >= 2 && words.slice(at + 3).every((w) => /^(en|punto)$/.test(w))) add([...words.slice(at), ...words.slice(0, at)]);
    });
    grow((words) => {
      const from = words[0] === 'a' && HOUR.test(words[2] ?? '') ? 3 : words[0] === 'cada' || (words[0] === 'el' && WEEKDAYS.test(words[1])) ? 2 : /^(hoy|ayer|anoche|mañana)$/.test(words[0]) ? 1 : 0;
      const [article, noun, verb, ...more] = words.slice(from);
      if (/([ae]n?|ó|ron)$/.test(verb ?? '') && more.length === 0 && ARTICLE.test(article)) add([...words.slice(0, from), verb, article, noun]);
    });
  }
  // Words that are the same only for what the English says
  for (const [said, pairs] of ES_SAME_WHEN) {
    if (!said.test(english)) continue;
    grow((words) => {
      for (const [word, other] of pairs) {
        const at = words.indexOf(word);
        if (at >= 0) add(words.map((w, i) => (i === at ? other : w)));
      }
    });
  }
  // "en la mesa" = "sobre la mesa" when the English says "on the table"
  if (/\bon (the|a|my) (table|floor|roof|bed|couch|rug|tray|bread|rock)\b/.test(english)) {
    grow((words) => {
      const at = words.findIndex((w, i) => w === 'en' && /^(el|la|una?|mi)$/.test(words[i + 1] ?? '') && /^(mesa|piso|techo|cama|sofá|tapete|bandeja|pan|roca)$/.test(words[i + 2] ?? ''));
      if (at > 0) add(words.map((w, i) => (i === at ? 'sobre' : w)));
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
        // a bus is taken, not drunk
        if (/^tom(o|a|ar)$/.test(w) && words.some((x) => /^(autobús|camión|tren|taxi|metro)$/.test(x))) return;
        if (same.includes(w)) for (const other of same) if (other !== w) add(words.map((x, i) => (i === at ? other : x)));
      });
    }
  });
  // "Tengo perro" = "Tengo un perro": without the article only when nothing describes the thing ("Tengo un perro negro")
  grow((words) => {
    const at = words.findIndex((w) => HAVE.test(w) || WEAR.test(w)) + 1;
    if (at === 0) return;
    const things = HAVE.test(words[at - 1]) ? OWNED : WORN;
    if (things[words[at]]) add([...words.slice(0, at), things[words[at]], ...words.slice(at)]);
    const rest = words[at + 2];
    if (things[words[at + 1]] === words[at] && (rest === undefined || rest === 'aquí')) add([...words.slice(0, at), ...words.slice(at + 1)]);
    // "Tiene el pelo rizado" = "Tiene pelo rizado"
    if (/^(pelo|cabello)$/.test(words[at]) && words[at + 1]) add([...words.slice(0, at), 'el', ...words.slice(at)]);
    if (words[at] === 'el' && /^(pelo|cabello)$/.test(words[at + 1]) && words[at + 2]) add([...words.slice(0, at), ...words.slice(at + 1)]);
  });
  // "Compro unos zapatos" = "Compro zapatos"
  grow((words) => {
    const at = words.findIndex((w, i) => i > 0 && /^un[oa]s$/.test(w));
    if (at > 0 && at < words.length - 1) add(words.filter((_, i) => i !== at));
  });
  // "Una herida pequeña" = "Una pequeña herida"
  grow((words) => {
    const at = words.findIndex((w, i) => /^pequeñ[oa]$/.test(w) && /^una?$/.test(words[i - 2] ?? ''));
    if (at > 0) add([...words.slice(0, at - 1), words[at], words[at - 1], ...words.slice(at + 1)]);
  });
  // "Tal vez mañana" = "Quizás mañana"; after them "llueve" may also be "llueva"
  grow((words) => {
    if (words[0] !== 'tal' || words[1] !== 'vez') return;
    for (const rest of [words.slice(2), words.slice(2).map((w) => (w === 'llueve' ? 'llueva' : w))]) {
      add(['tal', 'vez', ...rest]);
      add(['quizás', ...rest]);
      add(['quizá', ...rest]);
    }
  });
  // "Siempre como aquí" = "Como siempre aquí"
  grow((words) => {
    const at = words.indexOf('siempre');
    if (at < 0 || at > words.length - 2) return;
    const verb = /^(me|te|se|nos|lo|la|le|los|las|les)$/.test(words[at + 1]) ? at + 2 : at + 1;
    if (verb < words.length) add([...words.slice(0, at), ...words.slice(at + 1, verb + 1), 'siempre', ...words.slice(verb + 1)]);
  });
  // "Juego fútbol" = "Juego al fútbol"
  grow((words) => {
    const at = words.findIndex((w) => GAMES.test(w));
    if (at > 0 && /^(jueg|jug)/.test(words[words[at - 1] === 'mucho' ? at - 2 : at - 1] ?? '')) add([...words.slice(0, at), 'al', ...words.slice(at)]);
  });
  // "en la noche" = "por la noche" = "de noche"
  grow((words) => {
    const at = words.findIndex((w, i) => w === 'en' && words[i + 1] === 'la' && /^(mañana|tarde|noche)$/.test(words[i + 2] ?? ''));
    if (at < 0) return;
    add(words.map((w, i) => (i === at ? 'por' : w)));
    if (words[at + 2] === 'noche') add([...words.slice(0, at), 'de', ...words.slice(at + 2)]);
  });
  // "Me gusta el té" = "A mí me gusta el té"
  grow((words) => {
    const at = words[0] === 'no' ? 1 : 0;
    if (words[at] === 'me' && LIKING.test(words[at + 1] ?? '')) add(['a', 'mí', ...words]);
  });
  // "en primavera" = "en la primavera"
  grow((words) => {
    const at = words.findIndex((w, i) => w === 'en' && SEASON.test(words[i + 1] ?? ''));
    const the = words.findIndex((w, i) => w === 'en' && /^(el|la)$/.test(words[i + 1] ?? '') && SEASON.test(words[i + 2] ?? ''));
    if (at >= 0) add([...words.slice(0, at + 1), words[at + 1] === 'primavera' ? 'la' : 'el', ...words.slice(at + 1)]);
    if (the >= 0) add(words.filter((_, i) => i !== the + 1));
  });
  // "En mayo viajo" = "Viajo en mayo", "El martes trabajo" = "Trabajo el martes"
  if (!sentence.includes('?')) {
    grow((words) => {
      const when = (part: string[]) =>
        (part[0] === 'en' && (part.length === 2 ? MONTH.test(part[1]) || SEASON.test(part[1]) : /^(el|la)$/.test(part[1]) && SEASON.test(part[2]))) ||
        (part[0] === 'el' && part.length === 2 && WEEKDAY.test(part[1])) ||
        (part[0] === 'durante' && part.length === 3 && ARTICLE.test(part[1]));
      for (const size of [2, 3]) {
        // a date ("Hoy es el lunes") or a bare "Es en mayo" keeps its order
        if (words.length <= size || words.some((w) => /^(es|son)$/.test(w))) continue;
        if (when(words.slice(0, size))) add([...words.slice(size), ...words.slice(0, size)]);
        if (when(words.slice(-size))) add([...words.slice(-size), ...words.slice(0, -size)]);
      }
    });
  }
  // "Toco bien la guitarra" = "Toco la guitarra bien", "Me gusta mucho el té" = "Me gusta el té mucho"
  grow((words) => {
    const end = words.length;
    const how = words.findIndex((w, i) => /^(bien|mal)$/.test(w) || (w === 'mucho' && LIKING.test(words[i - 1] ?? '')));
    if (how >= 0) {
      const from = words[how - 1] === 'muy' ? how - 1 : how;
      if (how === end - 3 && from > 0 && ARTICLE.test(words[how + 1])) add([...words.slice(0, from), ...words.slice(how + 1), ...words.slice(from, how + 1)]);
      if (how === end - 1 && words[how] !== 'mucho' && ARTICLE.test(words[from - 2] ?? '') && from > 2) add([...words.slice(0, from - 2), ...words.slice(from), ...words.slice(from - 2, from)]);
    }
  });
  // "un restaurante bueno" = "un buen restaurante", "un problema grande" = "un gran problema"
  grow((words) => {
    const at = words.findIndex((w, i) => words[i - 2] === 'un' && (w === 'bueno' || (w === 'grande' && /^(problema|favor)$/.test(words[i - 1]))));
    if (at > 0) add([...words.slice(0, at - 1), words[at] === 'bueno' ? 'buen' : 'gran', words[at - 1], ...words.slice(at + 1)]);
  });
  // the pronoun of the person the prompt speaks about
  const own = english.split(/[\s,.!?]+/).find((w) => PRONOUNS[w]);
  if (own) {
    grow((words) => {
      if (PRONOUNS[own].some((p) => words.includes(p))) return;
      const at = words.findIndex((w) => !/^(sí|no|hoy|hola|gracias|ahora|mañana|ayer|anoche)$/.test(w));
      const verb = at > 0 && words[at - 1] === 'no' ? at - 1 : Math.max(0, at);
      for (const p of PRONOUNS[own]) add([...words.slice(0, verb), p, ...words.slice(verb)]);
    });
  }
  return [...forms.keys()];
}

const GERUNDS: Record<string, string> = { duerm: 'durmiendo', hierv: 'hirviendo', vien: 'viniendo', llueve: 'lloviendo', dice: 'diciendo', jueg: 'jugando', hag: 'haciendo', ca: 'cayendo', caig: 'cayendo', le: 'leyendo' };

/** "Está llegando" where the data has "Llega": right when the English sentence says "is arriving". The typed gerund must belong to the verb of the answer. `english` null: not asked. */
function progressiveRight(typed: string, forms: readonly string[], english: string | null, strictAccents: boolean): string | undefined {
  const prompted = english?.toLowerCase();
  if (prompted !== undefined && !/(?:'m|'re|'s|\b(?:am|is|are)) (?:not |\w+ )?\w{2,}ing\b/.test(prompted)) return undefined;
  // "is wearing" and "I'm traveling next month" are no "está llevando" / "estoy viajando"
  if (prompted !== undefined && /\b(?:wearing|tomorrow|next (?:week|month|year|summer))\b/.test(prompted)) return undefined;
  if (!/\best(?:oy|ás|as|á|a|amos|án|an) \w+ndo\b/.test(plainWords(typed).join(' '))) return undefined;
  for (const form of forms) {
    const words = form.split(' ');
    for (const [at, word] of words.entries()) {
      const [, stem = '', ending = ''] = /^(\p{L}+?)(amos|emos|imos|as|es|an|en|o|a|e)$/u.exec(word) ?? [];
      if (stem === '') continue;
      const be = ending === 'o' ? 'estoy' : /mos$/.test(ending) ? 'estamos' : /s$/.test(ending) ? 'estás' : /n$/.test(ending) ? 'están' : 'está';
      const gerunds = GERUNDS[stem] ?? GERUNDS[word] ? [GERUNDS[stem] ?? GERUNDS[word]] : [...(/^[ei]/.test(ending) ? [] : [`${stem}ando`]), ...(/^a/.test(ending) ? [] : [`${stem}iendo`])];
      for (const gerund of gerunds) {
        const full = [...words.slice(0, at), be, gerund, ...words.slice(at + 1)].join(' ');
        if (suggestedGrade(gradeSentenceAnswer(stripSentencePunct(typed), full, strictAccents, 'es', { altOrders: false })) === 'good') return full;
      }
    }
  }
  return undefined;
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
  ['koszos', 'piszkos'], ['csokoládé', 'csoki'], ['csokoládét', 'csokit'], ['fagylalt', 'fagyi'], ['fagylaltot', 'fagyit'], ['azután', 'aztán'], ['fénykép', 'fotó'], ['fényképet', 'fotót'],
  ['szálloda', 'hotel'], ['szállodában', 'hotelben'], ['szállodába', 'hotelbe'], ['krumpli', 'burgonya'],
  ['hűtő', 'hűtőszekrény'], ['hűtőben', 'hűtőszekrényben'], ['hűtőbe', 'hűtőszekrénybe'], ['bolt', 'üzlet'], ['boltban', 'üzletben'], ['boltba', 'üzletbe'], ['krumplit', 'burgonyát'],
  ...['', 't', 'm', 'd', 'nk', 'ja', 'mat', 'ban', 'ba', 'ból', 'val', 'hoz', 'k'].map((end) => [`autó${end}`, `kocsi${end}`]),
];
// English and Spanish do not tell the elder from the younger one unless they say so ("My sister" is "a nővérem" and "a húgom").
const HU_SIBLINGS: readonly (readonly [RegExp, readonly (readonly string[])[]])[] = [
  [/\bsisters?\b/, [['nővérem', 'húgom'], ['nővéred', 'húgod'], ['nővére', 'húga'], ['nővéremmel', 'húgommal'], ['nővéremnek', 'húgomnak'], ['nővéremet', 'húgomat']]],
  [/\bbrothers?\b/, [['bátyám', 'öcsém', 'fivérem'], ['bátyád', 'öcséd', 'fivéred'], ['bátyja', 'öccse', 'fivére'], ['bátyámmal', 'öcsémmel', 'fivéremmel'], ['bátyámnak', 'öcsémnek', 'fivéremnek'], ['bátyámat', 'öcsémet', 'fivéremet']]],
];
// "live" of where somebody lives
const HU_LIVE: readonly (readonly string[])[] = [['lakom', 'élek', 'lakok'], ['laksz', 'élsz'], ['lakik', 'él'], ['lakunk', 'élünk'], ['laknak', 'élnek']];
const HU_HOURS = /^(egy|kettő|három|négy|öt|hat|hét|nyolc|kilenc|tíz|tizenegy|tizenkettő)kor$/;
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
  if (/\bliv(?:e|es|ed|ing)\b/.test(prompt)) same.push(...HU_LIVE);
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
  // "hatkor" = "hat órakor"
  grow((words) => {
    const at = words.findIndex((w) => HU_HOURS.test(w));
    if (at >= 0) add([...words.slice(0, at), words[at].slice(0, -3).replace('kettő', 'két'), 'órakor', ...words.slice(at + 1)]);
  });
  // "Hogyan mész haza?" = "Hogy mész haza?", "Apa soha nem szid meg." = "Apa sosem szid meg."
  grow((words) => {
    if (words[0] === 'hogyan') add(['hogy', ...words.slice(1)]);
    const never = words.findIndex((w, i) => w === 'soha' && words[i + 1] === 'nem');
    if (never >= 0) for (const one of ['sosem', 'sohasem']) add([...words.slice(0, never), one, ...words.slice(never + 2)]);
  });
  // "Szárítom a hajamat." = "Szárítom a hajam."
  if (/\b(?:my|your)\b/.test(prompt)) {
    grow((words) => {
      const at = words.findIndex((w) => /..[aáeéiíoóöőuúüű][md][ae]t$/.test(w));
      if (at >= 0) add(words.map((w, i) => (i === at ? w.slice(0, -2) : w)));
    });
  }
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

// Numbers typed as digits ("um 8 Uhr", "10-kor"): the word is what the data has.
const NUMBERS: Record<AnswerSide, Record<string, string>> = {
  en: { 1: 'one', 2: 'two', 3: 'three', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten', 12: 'twelve', 20: 'twenty', 30: 'thirty', 80: 'eighty' },
  de: { 1: 'ein', 2: 'zwei', 3: 'drei', 5: 'fünf', 6: 'sechs', 7: 'sieben', 8: 'acht', 9: 'neun', 10: 'zehn', 12: 'zwölf', 20: 'zwanzig', 30: 'dreißig', 80: 'achtzig' },
  hu: { 1: 'egy', 2: 'két', 3: 'három', 5: 'öt', 6: 'hat', 7: 'hét', 8: 'nyolc', 9: 'kilenc', 10: 'tíz', 12: 'tizenkét', 20: 'húsz', 30: 'harminc', 80: 'nyolcvan' },
  es: { 1: 'una', 2: 'dos', 3: 'tres', 5: 'cinco', 6: 'seis', 7: 'siete', 8: 'ocho', 9: 'nueve', 10: 'diez', 12: 'doce', 20: 'veinte', 30: 'treinta', 80: 'ochenta' },
};
const spelled = (typed: string, side: AnswerSide): string => typed.replace(/\b(\d+)(?:-(?=\p{L}))?/gu, (all, n: string) => NUMBERS[side][n] ?? all);

function germanRight(typed: string, answers: readonly string[], english: string, strictAccents: boolean): string | undefined {
  const own = germanTyped(typed);
  const forms = answers.map((answer) => germanForms(answer, english));
  const at = forms.findIndex((all) => own.some((one) => all.includes(one)));
  if (at >= 0) return answers[at];
  return answers.find((_, i) => forms[i].some((form) => suggestedGrade(gradeSentenceAnswer(own[0], form, strictAccents, 'de')) === 'good'));
}

/**
 * Checks a typed translation. `accepted` = the text of the data, its alternatives between ' / '; `prompt` = the sentence that was
 * to be translated (its English when that is another language). An answer that is right by one of the rules is right; else the closest accepted one is shown.
 * `wide`: the sentences of German and English learners (lib/sentenceSet.ts): digits are numbers, and `own` = the learner writes in their own language.
 */
export function checkTranslation(typed: string, accepted: string, side: AnswerSide, prompt: string, strictAccents = false, wide?: { own: boolean }): SentenceCheck {
  const answers = acceptedAnswers(accepted);
  if (typed.trim() === '') return { ok: false, best: answers[0] };
  if (wide) {
    const text = spelled(typed, side);
    if (wide.own && (side === 'hu' || side === 'es')) {
      const key = ownKey(text, side, strictAccents);
      const hit = answers.find((answer) => ownKey(answer, side, strictAccents) === key);
      if (hit) return { ok: true, best: hit };
      const said = side === 'es' ? answers.find((answer) => progressiveRight(text, spanishForms(answer, prompt), null, strictAccents)) : undefined;
      if (said) return { ok: true, best: said };
    }
    if (text !== typed) return checkTranslation(text, accepted, side, prompt, strictAccents, wide);
  }
  if (side === 'de') {
    const hit = germanRight(typed, answers, prompt, strictAccents);
    if (hit) return { ok: true, best: hit };
    const own = new Set(plainGerman(typed).split(' '));
    const shared = (answer: string) => {
      const list = plainGerman(answer).split(' ');
      return list.filter((w) => own.has(w)).length / Math.max(list.length, own.size);
    };
    return { ok: false, best: answers.reduce((a, b) => (shared(b) > shared(a) ? b : a)) };
  }
  if (side === 'en') {
    const hit = englishRight(typed, answers, wide !== undefined);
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
  if (!right && side === 'es') {
    const said = answers.find((answer) => progressiveRight(typed, spanishForms(answer, prompt), prompt, strictAccents));
    if (said) return { ok: true, best: said };
  }
  if (right) return { ok: true, best: side === 'hu' ? answers[0] : right };
  return { ok: false, best: answers[0], sameWords };
}
