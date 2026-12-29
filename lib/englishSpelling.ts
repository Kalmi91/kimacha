// British and American spellings of the same English word: the deck writes the American one, both are right.
// The word lists hold the words of the deck (data/words/en), so a wrong spelling of another word is never let through.

const OUR = 'behavior color endeavor favor flavor harbor honor humor neighbor rumor tumor'.split(' ');
const IZE = [
  'antagonize apologize authorize characterize civilize criticize emphasize galvanize incentivize jeopardize legalize',
  'organize penalize prioritize realize recognize regularize scrutinize',
].join(' ').split(' ');
const PAIRS: Record<string, string> = {
  acknowledgment: 'acknowledgement', aesthetic: 'esthetic', analyze: 'analyse', ax: 'axe', catalog: 'catalogue', checkup: 'check-up',
  curb: 'kerb', defense: 'defence', dialogue: 'dialog', enroll: 'enrol', fulfill: 'fulfil', gray: 'grey', grueling: 'gruelling',
  installment: 'instalment', instill: 'instil', jewelry: 'jewellery', judgment: 'judgement', math: 'maths', mom: 'mum',
  offense: 'offence', pajamas: 'pyjamas', program: 'programme', skeptical: 'sceptical', skillful: 'skilful', theater: 'theatre',
  traveled: 'travelled', yogurt: 'yoghurt',
};
const AMERICAN = new Map(Object.entries(PAIRS).map(([us, uk]) => [uk, us]));

function americanWord(word: string): string {
  const paired = AMERICAN.get(word);
  if (paired) return paired;
  for (const stem of OUR) {
    const british = `${stem.slice(0, -2)}our`;
    if (word.startsWith(british)) return stem + word.slice(british.length);
  }
  for (const verb of IZE) {
    const british = `${verb.slice(0, -2)}s`;
    if (word.startsWith(british) && /^(e|es|ed|er|ers|ing|ation|ations)$/.test(word.slice(british.length))) return `${verb.slice(0, -2)}z${word.slice(british.length)}`;
  }
  return word;
}

/** The text with every British spelling written the American way; other words stay as they are. */
export function americanSpelling(text: string): string {
  return text.replace(/[a-z]+(?:-[a-z]+)*/gi, (word) => {
    const american = americanWord(word.toLowerCase());
    return american === word.toLowerCase() ? word : american;
  });
}
