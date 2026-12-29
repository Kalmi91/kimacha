// The English side of the sentence answers (lib/sentenceAnswers.ts): the same thing said in another way. Pure.

import { stripSentencePunct } from '@/lib/sentenceCards';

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

export function englishRight(typed: string, accepted: readonly string[], more: boolean): string | undefined {
  const own = new Set(englishForms(typed));
  // "bátyám" is an older brother, and the answers may just say "my brother"
  if (more) for (const form of englishForms(typed.replace(/\b(?:older|younger|elder|big|little) (?=brother|sister)/i, ''))) own.add(form);
  return accepted.find((answer) => (more ? englishAlso(answer) : [answer]).some((one) => [...englishForms(one)].some((form) => own.has(form))));
}
