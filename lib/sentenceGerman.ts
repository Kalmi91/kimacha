// The other right ways to write a German sentence (the answers of the growing sentence and the conversation, lib/sentenceAnswers.ts):
// another word order ("Heute arbeite ich." = "Ich arbeite heute."), and another word for the same thing ("möchte" / "will",
// "Oma" / "Großmutter"). The sentences are A1 / A2 ones of 2 to 6 words, so a small reading of the sentence is enough:
// the part before the verb, the verb, and the parts after it. Pure.

const words = (text: string): Set<string> => new Set(text.split(' '));
const PREPOSITION = words('mit in im am um zu zum zur bei beim für vor nach aus ohne auf an ans ins von vom bis');
const DETERMINER = words(
  'der die das den dem des ein eine einen einem einer kein keine keinen keinem keiner viel viele zu zwei drei vier fünf sechs sieben acht neun zehn zwölf zwanzig dreißig beide alle jeden jede jedes noch mehr nur ' +
    'mein meine meinen meinem meiner dein deine deinen deinem deiner sein seine seinen seinem seiner ihr ihre ihren ihrem ihrer unser unsere unseren unserem unserer euer eure euren eurem dieser diese dieses diesen diesem',
);
const PRONOUN = words('ich du er sie es wir ihr mich dich ihn uns euch mir dir ihm ihnen das man alles alle nichts');
const SUBJECT = words('ich du er sie es wir ihr man');
const SHORT_OBJECT = words('mich dich ihn uns euch mir dir ihm ihnen es');
const TIME = words('heute morgen gestern jetzt nun bald abends morgens manchmal');
const PLACE = words('hier dort da draußen links rechts');
/** Words that keep their place in front of what they belong to. */
const FIXED = words('nicht auch schon wieder immer nie niemals oft gern gerne noch sehr zu so');
const MODAL = /^(will|willst|wollen|wollt|möchte|möchtest|möchten|möchtet|kann|kannst|können|könnt|muss|musst|müssen|müsst|darf|darfst|dürfen|dürft|soll|sollst|sollen|mag|magst|mögen)$/;
const PREFIX = words('an auf zu aus ein mit her hierher weg ab');
const GREETING = /^(?:(?:ja|nein|hallo|danke|alex|anna)[,!.]|und)\s/i;

interface Part {
  words: string[];
  kind: 'subject' | 'object' | 'time' | 'place' | 'fixed' | 'other';
  /** Starts with "der", "mein", ... or a preposition: a word like "heute" may stand after it. */
  definite: boolean;
}

const isNoun = (word: string): boolean => /^\p{Lu}/u.test(word);

/** Reads the part that starts at `at`: "mit dem Zug", "eine schöne Stadt", "jeden Tag", "sehr müde". */
function readPart(list: readonly string[], at: number): { part: Part; next: number } {
  const low = (i: number) => (list[i] ?? '').toLowerCase();
  let i = at;
  const preposition = PREPOSITION.has(low(i)) && i + 1 < list.length && !(low(i) === 'zu' && !isNoun(list[i + 1]) && !DETERMINER.has(low(i + 1)));
  if (preposition) i++;
  if (!preposition && (TIME.has(low(i)) || PLACE.has(low(i)))) return { part: { words: list.slice(at, i + 1), kind: TIME.has(low(i)) ? 'time' : 'place', definite: true }, next: i + 1 };
  let end = -1;
  // a determiner or adjectives, then the noun
  for (let j = i; j < list.length; j++) {
    const lower = low(j);
    if (j > 0 && isNoun(list[j]) && !DETERMINER.has(lower) && !PRONOUN.has(lower)) {
      end = j;
      break;
    }
    const adjective = /(e|en|er|es|em)$/.test(lower) && !FIXED.has(lower) && !PRONOUN.has(lower) && (j > i || isNoun(list[j + 1] ?? ''));
    if (!DETERMINER.has(lower) && !adjective) break;
  }
  if (end < 0) end = i;
  while (low(end + 1) === 'und' && list[end + 2]) {
    end += 2;
    while (end + 1 < list.length && !isNoun(list[end]) && isNoun(list[end + 1])) end++;
  }
  const taken = list.slice(at, end + 1);
  const first = low(at);
  const text = taken.join(' ').toLowerCase();
  const single = taken.length === 1;
  const time = /^(jeden tag|diese woche|diesen monat|(am|um|im) (montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|morgen|abend|wochenende|sommer|winter|\p{L}+ uhr|eins|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf)|um \p{L}+ uhr)$/u.test(text);
  let kind: Part['kind'];
  if (time) kind = 'time';
  else if (preposition) kind = 'place';
  else if (single && FIXED.has(first)) kind = 'fixed';
  else if (single && SUBJECT.has(first)) kind = 'subject';
  else if (single && !isNoun(taken[0]) && !PRONOUN.has(first)) kind = 'other';
  else kind = 'object';
  return { part: { words: taken, kind, definite: preposition || /^(der|die|das|den|dem|mein|dein|sein|ihr|unser|dies)/.test(first) }, next: end + 1 };
}

function readParts(list: readonly string[]): Part[] {
  const out: Part[] = [];
  for (let i = 0; i < list.length; ) {
    const { part, next } = readPart(list, i);
    out.push(part);
    i = next;
  }
  return out;
}

const joined = (parts: readonly Part[]): string[] => parts.flatMap((p) => p.words);

/** The places a time ("heute", "am Montag") may take among the parts after the verb and the subject. */
function withTime(rest: readonly Part[]): Part[][] {
  const at = rest.findIndex((p) => p.kind === 'time');
  if (at < 0) return [[...rest]];
  const time = rest[at];
  const others = rest.filter((_, i) => i !== at);
  let from = 0;
  while (from < others.length && others[from].words.length === 1 && SHORT_OBJECT.has(others[from].words[0].toLowerCase())) from++;
  // "Heute geht es mir besser." = "Es geht mir heute besser.": the short pronoun first
  const out: Part[][] = at < from ? [] : [[...rest]];
  for (let i = from; i <= others.length; i++) {
    if (i > from && !(others[i - 1].definite && others[i - 1].kind !== 'fixed' && !others.slice(0, i).some((p) => p.kind === 'fixed'))) break;
    out.push([...others.slice(0, i), time, ...others.slice(i)]);
  }
  return out;
}

/** Every order of the sentence that says the same, the written one first. */
export function germanOrders(sentence: string): string[] {
  const greeting = GREETING.exec(sentence)?.[0] ?? '';
  const body = sentence.slice(greeting.length);
  const clean = body.replace(/[.,!?;:…]/g, ' ').replace(/\s+/g, ' ').trim();
  const list = clean.split(' ');
  const own = [clean];
  const done = (all: string[]) => [...new Set(all)].map((text) => `${greeting.replace(/[,!.]/, '')}${text}`);
  // two sentences in one, or a call ("Komm her!"): only as it is written
  if (/[.,!?;].*\p{L}/u.test(body) || / und \p{Ll}/u.test(clean) || /^bitte /i.test(clean) || list.length < 3) return done(own);
  const question = body.includes('?');
  if (!question && body.includes('!') && !SUBJECT.has(list[0].toLowerCase())) return done(own);

  const asked = question && /^(was|wer|wen|wo|wohin|woher|wann|warum|wieso|wie)$/i.test(list[0]);
  let front: Part | null = null;
  let verbAt = 0;
  if (asked) {
    verbAt = /^(viel|alt|lang|groß|spät)$/.test(list[1]) ? 2 : 1;
    front = { words: list.slice(0, verbAt), kind: 'other', definite: false };
  } else if (!question) {
    const read = readPart(list, 0);
    front = read.part;
    verbAt = read.next;
  }
  const verb = list[verbAt];
  if (!verb || isNoun(verb) !== (verbAt === 0) || PREPOSITION.has(verb)) return done(own);
  let tail = list.slice(verbAt + 1);
  let last: string[] = [];
  const end = tail[tail.length - 1] ?? '';
  if (tail.length > 1 && !isNoun(end) && ((MODAL.test(verb.toLowerCase()) && /(en|n|gehen)$/.test(end)) || PREFIX.has(end))) {
    last = [end];
    tail = tail.slice(0, -1);
  }
  const parts = readParts(tail);
  const build = (start: Part | null, middle: readonly Part[]) => own.push([...(start?.words ?? []), verb, ...joined(middle), ...last].join(' '));

  if (question) {
    // "Kommst du heute mit Anna?" = "Kommst du mit Anna heute?"
    const [subject, ...rest] = parts;
    if (subject) for (const order of withTime(rest)) build(front, [subject, ...order]);
    return done(own);
  }
  if (!front) return done(own);
  // The subject stands before the verb, or right after it when something else does.
  const fronted = front.kind === 'time' || front.kind === 'place' || (parts[0]?.kind === 'subject' && front.kind !== 'subject');
  const subject = fronted ? parts[0] : front;
  if (!subject || subject.kind === 'time' || subject.kind === 'fixed' || subject.kind === 'other' || subject.kind === 'place') return done(own);
  const rest = fronted ? [front, ...parts.slice(1)] : parts;
  const state = /^(ist|sind|bin|bist|war|seid|heiße|heißt)$/.test(verb);
  for (const order of withTime(rest)) {
    build(subject, order);
    for (const part of rest) {
      const movable = part.kind === 'time' || part.kind === 'place' || (part.kind === 'object' && !state && !(part.words.length === 1 && SHORT_OBJECT.has(part.words[0].toLowerCase())));
      if (movable) build(part, [subject, ...order.filter((p) => p !== part)]);
    }
  }
  return done(own);
}

// The same thing said with other words; the grammar around them does not change.
const SAME: readonly (readonly string[])[] = [
  ['möchte', 'will'], ['möchtest', 'willst'], ['möchten', 'wollen'], ['möchtet', 'wollt'], ['gern', 'gerne'], ['am morgen', 'morgens'], ['am abend', 'abends'],
  ['warum', 'wieso', 'weshalb'], ['jetzt', 'nun', 'gerade'], ['nie', 'niemals'], ['dort', 'da'], ['wohne', 'lebe'], ['wohnst', 'lebst'], ['wohnt', 'lebt'], ['wohnen', 'leben'],
  ['brauche', 'benötige'], ['braucht', 'benötigt'], ['brauchen', 'benötigen'], ['spricht', 'redet'], ['bezahle', 'zahle'], ['bezahlen', 'zahlen'], ['großmutter', 'oma'], ['großvater', 'opa'], ['mutter', 'mama', 'mutti'], ['vater', 'papa', 'vati'], ['mein mann', 'mein ehemann'],
  ['meine frau', 'meine ehefrau'], ['hallo', 'hi'], ['tschüss', 'auf wiedersehen'], ['vielen dank', 'danke schön', 'danke sehr'], ['ein bisschen', 'ein wenig'], ['handy', 'telefon'],
  ['badezimmer', 'bad'], ['leute', 'menschen'], ['samstag', 'sonnabend'], ['fahrrad', 'rad'],
];
const ALSO: readonly (readonly [RegExp, string])[] = [
  [/^((?:ja |nein |danke )?)das ist /, '$1es ist '], [/^((?:ja |nein |danke )?)das ist /, '$1dies ist '], [/ zu hause\b/, ' daheim'], [/ nach hause\b/, ' heim'],
  [/^(mama|mutter) /, 'meine mutter '], [/^((?:und )?(?:was|wie viel) kostet) das$/, '$1 es'], [/ am ((?:mon|diens|donners|frei|sams|sonn)tag|mittwoch)\b/, ' $1'],
  [/ offen$/, ' geöffnet'], [/ offen$/, ' auf'], [/ geschlossen$/, ' zu'], [/\bum eins\b/, 'um ein uhr'], [/\bum ein uhr\b/, 'um eins'],
  [/\b(um (?!ein)\S+)(?! uhr)( |$)/, '$1 uhr$2'], [/\b(um (?!ein )\S+) uhr\b/, '$1'],
];
const ADJECTIVE: readonly (readonly string[])[] = [
  ['schön', 'hübsch', 'wunderschön'], ['nett', 'freundlich', 'lieb'], ['billig', 'günstig'], ['lustig', 'witzig'], ['klug', 'intelligent'], ['glücklich', 'froh'], ['schmutzig', 'dreckig'],
  ['still', 'ruhig', 'leise'], ['richtig', 'korrekt'], ['schwer', 'schwierig'], ['einfach', 'leicht'],
];
/** "schwer" and "leicht" are also heavy and light: the other word fits only for what the English says. */
const ONLY_WHEN: Record<string, RegExp> = { schwer: /\b(difficult|hard)\b/i, einfach: /\beasy\b/i };

/** Every other right way to write the sentence, itself first, lower case and without marks. `english` is what it says. */
export function germanForms(sentence: string, english: string): string[] {
  const forms = new Set(germanOrders(sentence).map((s) => plainGerman(s)));
  const grow = (step: (text: string) => string[]) => {
    for (const text of [...forms]) for (const other of step(text)) forms.add(other);
  };
  for (const same of SAME) {
    grow((text) => same.filter((from) => ` ${text} `.includes(` ${from} `)).flatMap((from) => same.filter((to) => to !== from).map((to) => ` ${text} `.replace(` ${from} `, ` ${to} `).trim())));
  }
  for (const [from, to] of ALSO) grow((text) => (from.test(text) ? [text.replace(from, to)] : []));
  for (const same of ADJECTIVE) {
    if (ONLY_WHEN[same[0]] && !ONLY_WHEN[same[0]].test(english)) continue;
    grow((text) =>
      text.split(' ').flatMap((word, at, all) => {
        const [, stem, ending] = /^(.*?)(e|en|er|es|em)?$/.exec(word)!;
        const from = same.find((one) => one === word) ?? same.find((one) => one === stem);
        if (!from) return [];
        return same.filter((to) => to !== from).map((to) => all.map((w, i) => (i === at ? to + (from === word ? '' : ending ?? '') : w)).join(' '));
      }),
    );
  }
  return [...forms];
}

/** What was typed, and the same without the words that change nothing here: "gerade", "gern" with "möchte", "großer" Bruder. */
export function germanTyped(typed: string): string[] {
  const text = plainGerman(typed);
  const less = text
    .replace(/\bhätte(n|st|t)? gerne?\b/, 'möchte$1')
    .replace(/^(.*(?:möchte|mag|mögen).*?) gerne?\b/, '$1')
    .replace(/ (?:groß|klein|älter|jünger)(?:er?|er[er])? (bruder|schwester)\b/, ' $1');
  return [...new Set([text, less, less.replace(/ gerade\b/, '')])];
}

/** Lower case, no marks, and one spelling where German has two ("zuhause", "wieviel", "geht's", "ich hab"). */
export const plainGerman = (text: string): string =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[’‘ʼ´`′']/g, '')
    .replace(/[.,!?;:…„“"-]/g, ' ')
    .replace(/\bzuhause\b/g, 'zu hause')
    .replace(/\bwieviel\b/g, 'wie viel')
    .replace(/\bich hab\b/g, 'ich habe')
    .replace(/\bin dem\b/g, 'im')
    .replace(/\s+/g, ' ')
    .trim();
