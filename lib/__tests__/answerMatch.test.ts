import { sentenceBuildMatch, strictAnswerMatch } from '../answerMatch';

describe('strictAnswerMatch', () => {
  it('rejects a missing verb ending ("she speak" for "She speaks")', () => {
    expect(strictAnswerMatch('she speak', 'She speaks.')).toBe(false);
  });

  it('rejects a wrong conjugation', () => {
    expect(strictAnswerMatch('yo habla', 'yo hablo')).toBe(false);
  });

  it('forgives case, punctuation and missing accents', () => {
    expect(strictAnswerMatch('como estas', '¿Cómo estás?')).toBe(true);
    expect(strictAnswerMatch('Yo hablo español', 'yo hablo español.')).toBe(true);
  });

  it('forgives a stray space typed inside a word', () => {
    expect(strictAnswerMatch('Yo trabajo en una ofi cina.', 'Yo trabajo en una oficina.')).toBe(true);
  });

  it('forgives a double space between words', () => {
    expect(strictAnswerMatch('Yo  hablo   español', 'yo hablo español.')).toBe(true);
  });

  it('rejects missing or extra words', () => {
    expect(strictAnswerMatch('hablo español', 'yo hablo español')).toBe(false);
    expect(strictAnswerMatch('yo hablo mucho español', 'yo hablo español')).toBe(false);
  });

  it('accepts an exact answer', () => {
    expect(strictAnswerMatch('Tú hablas muy bien', 'Tú hablas muy bien.')).toBe(true);
  });
});

// User feedback: "for Spanish I want accents to count as mistakes from now
// on, I want to write them exactly ... but as something I can switch on and
// off". Only the accents get stricter, case and
// punctuation stay forgiven either way.
describe('strictAnswerMatch with strict accents', () => {
  it('fails a missing accent that the default grader forgives', () => {
    expect(strictAnswerMatch('como estas', '¿Cómo estás?')).toBe(true);
    expect(strictAnswerMatch('como estas', '¿Cómo estás?', { strictAccents: true })).toBe(false);
  });

  it('accepts the accented answer', () => {
    expect(strictAnswerMatch('¿Cómo estás?', '¿Cómo estás?', { strictAccents: true })).toBe(true);
    expect(strictAnswerMatch('el año', 'El año.', { strictAccents: true })).toBe(true);
  });

  it('still forgives case and punctuation', () => {
    expect(strictAnswerMatch('cómo estás', '¿Cómo estás?', { strictAccents: true })).toBe(true);
  });

  it('still forgives a stray space inside a word', () => {
    expect(strictAnswerMatch('la ofi cina', 'La oficina.', { strictAccents: true })).toBe(true);
  });

  it('keeps rejecting a wrong letter', () => {
    expect(strictAnswerMatch('she speak', 'She speaks', { strictAccents: true })).toBe(false);
  });
});

// User feedback (easy:"The engine makes a lot of noise."): "shouldn't it have
// been hace?? I think I put the wrong one in here and it accepted it". Tap-to-order has
// no typing, so the typing cards' 2-character tolerance must not apply here.
describe('sentenceBuildMatch', () => {
  const target = ['El', 'motor', 'hace', 'mucho', 'ruido.'];

  it('rejects a trap tile one character away from the right one', () => {
    expect(sentenceBuildMatch(['El', 'motor', 'hacen', 'mucho', 'ruido.'], target)).toBe(false);
    expect(sentenceBuildMatch(['El', 'motor', 'haces', 'mucho', 'ruido.'], target)).toBe(false);
  });

  it('rejects a wrong order', () => {
    expect(sentenceBuildMatch(['El', 'motor', 'mucho', 'hace', 'ruido.'], target)).toBe(false);
  });

  it('rejects a missing or an extra tile', () => {
    expect(sentenceBuildMatch(['El', 'motor', 'hace', 'ruido.'], target)).toBe(false);
    expect(sentenceBuildMatch(['El', 'El', 'motor', 'hace', 'mucho', 'ruido.'], target)).toBe(false);
  });

  it('accepts the exact build', () => {
    expect(sentenceBuildMatch(target, target)).toBe(true);
  });

  it('forgives case and edge punctuation only', () => {
    expect(sentenceBuildMatch(['el', 'motor', 'hace', 'mucho', 'ruido'], target)).toBe(true);
    expect(sentenceBuildMatch(['¿Tú', 'hablas?'], ['Tú', 'hablas'])).toBe(true);
  });

  it('keeps rejecting a missing accent, the tiles carry it', () => {
    expect(sentenceBuildMatch(['El', 'camion', 'es', 'grande.'], ['El', 'camión', 'es', 'grande.'])).toBe(false);
  });
});

describe('strictAnswerMatch, parenthetical gloss', () => {
  it('accepts the answer without the gloss', () => {
    expect(strictAnswerMatch('van', 'van (ő)')).toBe(true);
    expect(strictAnswerMatch('óra', 'óra (idő)')).toBe(true);
    expect(strictAnswerMatch('én vagyok', 'én vagyok (állapot)')).toBe(true);
    expect(strictAnswerMatch('ver', 'ver (veremos)')).toBe(true);
  });

  it('still accepts the full form with the gloss typed out', () => {
    expect(strictAnswerMatch('van (ő)', 'van (ő)')).toBe(true);
    expect(strictAnswerMatch('van ő', 'van (ő)')).toBe(true);
  });

  it('does not turn the gloss into an answer of its own', () => {
    expect(strictAnswerMatch('ő', 'van (ő)')).toBe(false);
    expect(strictAnswerMatch('', 'van (ő)')).toBe(false);
    expect(strictAnswerMatch('vagyok', 'van (ő)')).toBe(false);
  });

  it('keeps the strictness inside the bare form', () => {
    expect(strictAnswerMatch('she speak', 'she speaks (now)')).toBe(false);
  });
});

// German writes ß as ss and an umlaut as vowel+e, and a phone keyboard often
// produces neither. All three spellings are the same word, so all three pass —
// but only while accents are forgiven, and never at the cost of an ending.
describe('strictAnswerMatch, German spellings', () => {
  const de = { lang: 'de' };

  it('accepts ß typed as ss, and back', () => {
    expect(strictAnswerMatch('Strasse', 'die Straße'.split(' ')[1], de)).toBe(true);
    expect(strictAnswerMatch('Straße', 'Straße', de)).toBe(true);
    expect(strictAnswerMatch('grüßen', 'gruessen', de)).toBe(true);
  });

  it('accepts the umlaut, its digraph and the bare vowel', () => {
    for (const typed of ['schön', 'schoen', 'schon']) {
      expect(strictAnswerMatch(typed, 'schön', de)).toBe(true);
    }
    expect(strictAnswerMatch('fuenf Buecher', 'fünf Bücher', de)).toBe(true);
  });

  it('works on a whole sentence', () => {
    expect(strictAnswerMatch('Ich moechte eine grosse Tasse.', 'Ich möchte eine große Tasse.', de)).toBe(true);
  });

  it('does not let the digraph reading eat an ending', () => {
    expect(strictAnswerMatch('neu', 'neue', de)).toBe(false);
    expect(strictAnswerMatch('neue', 'neu', de)).toBe(false);
    expect(strictAnswerMatch('Mutter', 'Mütter', de)).toBe(true); // accents forgiven, as everywhere
  });

  it('holds every word to the same strictness', () => {
    expect(strictAnswerMatch('Ich gehe Haus', 'Ich gehe nach Hause', de)).toBe(false);
    expect(strictAnswerMatch('der Tasche', 'die Tasche', de)).toBe(false);
  });

  it('grades ß and the umlaut when strict accents are on', () => {
    expect(strictAnswerMatch('Strasse', 'Straße', { lang: 'de', strictAccents: true })).toBe(false);
    expect(strictAnswerMatch('schoen', 'schön', { lang: 'de', strictAccents: true })).toBe(false);
    expect(strictAnswerMatch('schön', 'schön', { lang: 'de', strictAccents: true })).toBe(true);
  });

  it('leaves other languages alone', () => {
    expect(strictAnswerMatch('schoen', 'schön')).toBe(false);
    expect(strictAnswerMatch('Strasse', 'Straße', { lang: 'es' })).toBe(false);
  });
});

// On a card with two meanings, both sides are a correct answer.
describe('alternative meanings', () => {
  it('accepts either side of a " / " gloss', () => {
    expect(strictAnswerMatch('padló', 'padló / emelet')).toBe(true);
    expect(strictAnswerMatch('emelet', 'padló / emelet')).toBe(true);
  });

  it('accepts the whole written form as well', () => {
    expect(strictAnswerMatch('padló / emelet', 'padló / emelet')).toBe(true);
  });

  it('still rejects a wrong word', () => {
    expect(strictAnswerMatch('ablak', 'padló / emelet')).toBe(false);
  });

  it('keeps the strictness inside an alternative', () => {
    expect(strictAnswerMatch('emelete', 'padló / emelet')).toBe(false);
  });

  it('combines with the parenthetical gloss rule', () => {
    expect(strictAnswerMatch('folytatni', 'folytatni / követni (te folytatod)')).toBe(true);
    expect(strictAnswerMatch('követni', 'folytatni / követni (te folytatod)')).toBe(true);
  });

  it('leaves a lone slash-free answer alone', () => {
    expect(strictAnswerMatch('casa', 'casa')).toBe(true);
  });
});


describe('eitherArticle (PROMPT-POLICY 5)', () => {
  it('accepts the other article on a common-gender noun', () => {
    expect(strictAnswerMatch('la guardia', 'el guardia', { eitherArticle: true })).toBe(true);
    expect(strictAnswerMatch('el guardia', 'el guardia', { eitherArticle: true })).toBe(true);
  });

  it('does not swap articles on ordinary nouns', () => {
    expect(strictAnswerMatch('la perro', 'el perro')).toBe(false);
    expect(strictAnswerMatch('la perro', 'el perro', { eitherArticle: false })).toBe(false);
  });
});

// indefinido-10-verbos: according to the lesson's own text, in Mexico the
// vosotros form is never used and ustedes always replaces it, but the `accept`
// list of the vosotros items used to accept only the vosotros form;
// a learner who typed the ustedes form got a correct answer marked red. The
// GrammarDrill `check()` (components/grammar/GrammarDrill.tsx) checks
// a transform item in exactly this way: against any of `[item.answer, ...(item.accept ?? [])]`.
describe('indefinido-10-verbos transform accept lists', () => {
  it('accepts the Mexican ustedes form alongside the taught vosotros form', () => {
    const candidates = ['Mirasteis la película tarde.', 'Vosotros mirasteis la película tarde.', 'Ustedes miraron la película tarde.'];
    expect(candidates.some((c) => strictAnswerMatch('Ustedes miraron la película tarde.', c))).toBe(true);
  });
});

describe('strictAnswerMatch, Hungarian answers (lang "hu")', () => {
  // Hungarian follows the accent switch: off forgives a missing accent, on grades it (kor / kór, öt / őt are
  // different words).
  it('forgives a missing accent with the switch off, not with it on', () => {
    expect(strictAnswerMatch('kor', 'kór', { lang: 'hu' })).toBe(true);
    expect(strictAnswerMatch('kor', 'kór', { lang: 'hu', strictAccents: false })).toBe(true);
    expect(strictAnswerMatch('kor', 'kór', { lang: 'hu', strictAccents: true })).toBe(false);
    expect(strictAnswerMatch('őt', 'öt', { lang: 'hu', strictAccents: true })).toBe(false);
  });

  it.each([
    ['kor', 'kór'],
    ['ot', 'őt'],
    ['öt', 'őt'],
    ['tu', 'tű'],
    ['fuzo', 'fűző'],
    ['koszonom', 'köszönöm'],
  ])('%s for %s follows the switch', (typed, target) => {
    expect(strictAnswerMatch(typed, target, { lang: 'hu', strictAccents: false })).toBe(true);
    expect(strictAnswerMatch(typed, target, { lang: 'hu', strictAccents: true })).toBe(false);
  });

  it('a real letter error stays wrong with the switch off', () => {
    expect(strictAnswerMatch('kar', 'kór', { lang: 'hu', strictAccents: false })).toBe(false);
  });

  it('keeps case and punctuation forgiven, and accepts the accented spelling', () => {
    expect(strictAnswerMatch('Kór', 'kór', { lang: 'hu' })).toBe(true);
    expect(strictAnswerMatch('Szia!', 'szia', { lang: 'hu' })).toBe(true);
    expect(strictAnswerMatch('köszönöm.', 'Köszönöm', { lang: 'hu' })).toBe(true);
  });

  it('does not swap Spanish articles in a Hungarian answer', () => {
    expect(strictAnswerMatch('la ház', 'el ház', { lang: 'hu', eitherArticle: true })).toBe(false);
  });

  it('Spanish answers are unchanged: accents are forgiven unless strict', () => {
    expect(strictAnswerMatch('como estas', '¿Cómo estás?', { lang: 'es' })).toBe(true);
    expect(strictAnswerMatch('como estas', '¿Cómo estás?', { lang: 'es', strictAccents: true })).toBe(false);
    expect(strictAnswerMatch('la guardia', 'el guardia', { lang: 'es', eitherArticle: true })).toBe(true);
  });
});
describe('strictAnswerMatch, German typing where the umlaut and the ß are graded (lang "de", keepUmlauts)', () => {
  const opts = { lang: 'de', keepUmlauts: true } as const;

  it('never forgives dropped dots: Vater is not Väter, schon is not schön, in either accent setting', () => {
    for (const strictAccents of [false, true]) {
      expect(strictAnswerMatch('Vater', 'Väter', { ...opts, strictAccents })).toBe(false);
      expect(strictAnswerMatch('schon', 'schön', { ...opts, strictAccents })).toBe(false);
      expect(strictAnswerMatch('die Fusse', 'die Füße', { ...opts, strictAccents })).toBe(false);
    }
  });

  it('takes the real letters, and case and closing punctuation stay forgiven', () => {
    expect(strictAnswerMatch('Väter', 'Väter', opts)).toBe(true);
    expect(strictAnswerMatch('die väter.', 'die Väter', opts)).toBe(true);
    expect(strictAnswerMatch('Straße', 'Straße', { ...opts, strictAccents: true })).toBe(true);
  });

  it('takes the typewriter digraphs only while accents are forgiven', () => {
    expect(strictAnswerMatch('Vaeter', 'Väter', opts)).toBe(true);
    expect(strictAnswerMatch('Strasse', 'Straße', opts)).toBe(true);
    expect(strictAnswerMatch('Vaeter', 'Väter', { ...opts, strictAccents: true })).toBe(false);
    expect(strictAnswerMatch('Strasse', 'Straße', { ...opts, strictAccents: true })).toBe(false);
  });

  it('keeps an "a / b" alternative list and never swaps der / die / das', () => {
    expect(strictAnswerMatch('Tage', 'die Tage / Tage', opts)).toBe(true);
    expect(strictAnswerMatch('die Hund', 'der Hund', { ...opts, eitherArticle: true })).toBe(false);
  });

  it('without keepUmlauts the word-card rule is unchanged (dots forgiven while accents are forgiven)', () => {
    expect(strictAnswerMatch('Vater', 'Väter', { lang: 'de' })).toBe(true);
    expect(strictAnswerMatch('Vater', 'Väter', { lang: 'de', strictAccents: true })).toBe(false);
  });
});

describe('FB619: the "ni … ni" pair (neg-form-09) takes dots, spaces and marks', () => {
  it.each(['ni … ni', 'ni ... ni', 'ni...ni', 'ni…ni', 'Ni, ni.', ' ni  ...  ni ', '¿ni ... ni?', 'ni ... ni!'])('accepts %j', (typed) => {
    expect(strictAnswerMatch(typed, 'ni … ni', { strictAccents: true })).toBe(true);
  });
  it('still rejects the wrong pair', () => {
    expect(strictAnswerMatch('no ... no', 'ni … ni', { strictAccents: true })).toBe(false);
    expect(strictAnswerMatch('ni ... o', 'ni … ni', { strictAccents: true })).toBe(false);
  });
});

describe('apostrophe variants and English contractions', () => {
  const ok = (a: string, c: string, o = {}) => expect(strictAnswerMatch(a, c, o)).toBe(true);
  const no = (a: string, c: string, o = {}) => expect(strictAnswerMatch(a, c, o)).toBe(false);

  it('reads a contraction and its long form as the same', () => {
    ok('i don\'t work', 'I do not work');
    ok('I do not work', 'I don\'t work');
    ok('I could not open the door', 'I couldn\'t open the door.');
    ok('I couldn\'t open the door', 'I could not open the door.');
  });

  it.each(['’', '‘', 'ʼ', '´', '`', '′'])('takes apostrophe %j as the straight one', (ap) => {
    ok(`isn${ap}t`, 'isn\'t');
    ok(`isn${ap}t`, 'isn\'t', { strictAccents: true });
    ok(`isn${ap}t`, 'is not');
  });

  it('can\'t, cannot and can not agree; won\'t is will not', () => {
    for (const a of ['can\'t', 'cannot', 'can not']) {
      for (const c of ['can\'t', 'cannot', 'can not']) ok(a, c);
    }
    ok('won\'t', 'will not');
    ok('shan\'t', 'shall not');
  });

  it('reads \'s and \'d both ways, keeps the possessive', () => {
    ok('it\'s', 'it is');
    ok('it\'s', 'it has');
    ok('she\'d', 'she would');
    ok('she\'d', 'she had');
    ok('I am', 'I\'m');
    ok('they are', 'they\'re');
    ok('John\'s car', 'John\'s car');
  });

  it('still rejects grammar errors', () => {
    no('she speak', 'She speaks');
    no('I do work', 'I don\'t work');
    no('I am', 'I was');
    no('he is', 'he was');
  });
});
