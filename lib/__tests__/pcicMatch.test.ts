import { findPcicItem, setPcicTarget } from '@/data/pcic';
import { pcicAlternatives, gradePcicAnswer, preferExampleForm, gradeSentenceAnswer, suggestedGrade, withoutLeadingSubjectPronoun, typedSentenceForWord } from '../pcicMatch';

describe('pcicAlternatives', () => {
  it('expands a slash alternative into both single-word forms', () => {
    expect(pcicAlternatives('tocar/sentir frío')).toEqual(['tocar frío', 'sentir frío']);
  });

  it('expands a slash alternative when the parts are multi-word', () => {
    expect(pcicAlternatives('asiento/fila de un teatro')).toEqual([
      'asiento de un teatro',
      'fila de un teatro',
    ]);
  });

  it('expands an optional parenthetical part', () => {
    expect(pcicAlternatives('al final (de)')).toEqual(['al final de', 'al final']);
  });

  // a " / " separates complete alternatives.
  it('splits a " / " separated answer into whole alternatives', () => {
    expect(pcicAlternatives('el carro / el coche / el auto')).toEqual(['el carro', 'el coche', 'el auto']);
  });

  it('keeps the no-space "a/b" behaviour inside a " / " alternative', () => {
    expect(pcicAlternatives('tocar/sentir frío / jugar')).toEqual(['tocar frío', 'sentir frío', 'jugar']);
  });
});

describe('gradePcicAnswer', () => {
  it('any alternative of a " / " form is exact, best is the typed form', () => {
    const target = 'el carro / el coche / el auto';
    expect(gradePcicAnswer('el coche', target)).toEqual({ match: 'exact', best: 'el coche' });
    expect(gradePcicAnswer('el carro', target)).toEqual({ match: 'exact', best: 'el carro' });
    expect(gradePcicAnswer('el auto', target)).toEqual({ match: 'exact', best: 'el auto' });
    expect(gradePcicAnswer('el tren', target).match).toBe('wrong');
  });

  it('accepts either side of a slash alternative as exact', () => {
    expect(gradePcicAnswer('tocar frío', 'tocar/sentir frío').match).toBe('exact');
    expect(gradePcicAnswer('sentir frío', 'tocar/sentir frío').match).toBe('exact');
  });

  it('accepts the form without the optional parenthetical part as exact', () => {
    expect(gradePcicAnswer('al final', 'al final (de)').match).toBe('exact');
  });

  it('grades a missing accent as near', () => {
    expect(gradePcicAnswer('cafe', 'café').match).toBe('near');
  });

  it('grades a word-final ending mistake as wrong, not near', () => {
    expect(gradePcicAnswer('buena', 'bueno').match).toBe('wrong');
  });

  it('ignores a missing trailing period', () => {
    expect(gradePcicAnswer('Buenos días', 'Buenos días.').match).toBe('exact');
  });

  it('grades an empty answer as wrong, revealing the correct word', () => {
    const g = gradePcicAnswer('', 'hola');
    expect(g.match).toBe('wrong');
    expect(g.best).toBe('hola');
  });
});

// The accent-strictness switch in Settings
// also decides on PCIC typing, and it drives the suggestion of the Next button.
describe('gradePcicAnswer strict accents', () => {
  it('a missing accent is near + accentOnly when strict is off (default)', () => {
    const g = gradePcicAnswer('cafe', 'café');
    expect(g.match).toBe('near');
    expect(g.accentOnly).toBe(true);
  });

  it('a missing accent is wrong, without accentOnly, when strict is on', () => {
    const g = gradePcicAnswer('cafe', 'café', true);
    expect(g.match).toBe('wrong');
    expect(g.accentOnly).toBeUndefined();
  });

  it('a real letter mistake stays wrong either way', () => {
    expect(gradePcicAnswer('buena', 'bueno', false).match).toBe('wrong');
    expect(gradePcicAnswer('buena', 'bueno', true).match).toBe('wrong');
  });
});

// Acceptance rule C1: with accents not counting, any number of missing accents is right.
describe('gradePcicAnswer: several missing accents (C1)', () => {
  it('"ultimo ano" is right for "último año" when accents do not count', () => {
    const g = gradePcicAnswer('ultimo ano', 'último año');
    expect(g).toMatchObject({ match: 'near', accentOnly: true });
    expect(suggestedGrade(g)).toBe('good');
  });

  it('three missing accents are right when accents do not count', () => {
    expect(suggestedGrade(gradePcicAnswer('tambien esta aqui', 'también está aquí'))).toBe('good');
  });

  it('strict accents stay strict', () => {
    expect(gradePcicAnswer('ultimo ano', 'último año', true).match).toBe('wrong');
  });

  it('a real letter difference next to missing accents stays wrong', () => {
    expect(gradePcicAnswer('ultima ano', 'último año').match).toBe('wrong');
  });
});

// Acceptance rule C6: a missing apostrophe is right on a word card.
describe('gradePcicAnswer: missing apostrophe (C6)', () => {
  it('"dont" is right for "don\'t" (strict accents off and on)', () => {
    expect(suggestedGrade(gradePcicAnswer('dont', "don't"))).toBe('good');
    expect(suggestedGrade(gradePcicAnswer('dont', "don't", true))).toBe('good');
  });

  it('a missing apostrophe inside a longer English answer is right', () => {
    expect(suggestedGrade(gradePcicAnswer('i dont know', "I don't know"))).toBe('good');
  });

  it('a real letter difference stays wrong', () => {
    expect(gradePcicAnswer('dnt', "don't").match).toBe('wrong');
    expect(gradePcicAnswer('doesnt', "don't").match).toBe('wrong');
  });
});

describe('suggestedGrade', () => {
  it('an exact match suggests Knew it', () => {
    expect(suggestedGrade({ match: 'exact', best: 'x' })).toBe('good');
  });

  it('an accent-only near (strict off) suggests Knew it', () => {
    expect(suggestedGrade({ match: 'near', best: 'x', accentOnly: true })).toBe('good');
  });

  it('a non-accent near suggests Didn’t know', () => {
    expect(suggestedGrade({ match: 'near', best: 'x' })).toBe('again');
  });

  it('a wrong match suggests Didn’t know', () => {
    expect(suggestedGrade({ match: 'wrong', best: 'x' })).toBe('again');
  });
});

// question and exclamation marks are never a mistake.
describe('gradePcicAnswer: punctuation', () => {
  it('a missing ¿ and ? is not an error', () => {
    expect(gradePcicAnswer('Dónde estás', '¿Dónde estás?').match).toBe('exact');
    expect(gradePcicAnswer('¿Dónde estás', '¿Dónde estás?').match).toBe('exact');
    expect(gradePcicAnswer('Dónde estás?', '¿Dónde estás?').match).toBe('exact');
  });

  it('a missing ¡ and ! is not an error', () => {
    expect(gradePcicAnswer('Qué bien', '¡Qué bien!').match).toBe('exact');
  });

  it('a missing comma inside the sentence is not an error either', () => {
    expect(gradePcicAnswer('Hola cómo estás', 'Hola, ¿cómo estás?').match).toBe('exact');
  });

  it('a word wrong even without punctuation stays wrong', () => {
    expect(gradePcicAnswer('Donde estas', '¿Dónde estás?', true).match).toBe('wrong');
  });

  it('the English apostrophe stays part of the word', () => {
    expect(gradePcicAnswer("dont", "don't").match).toBe('exact'); // C6: a missing apostrophe is accepted
    expect(gradePcicAnswer("don't", "Don't.").match).toBe('exact');
  });
});

// a sentence without the pronoun is correct too.
describe('gradeSentenceAnswer: subject pronoun', () => {
  it('an answer without the pronoun is accepted if the correct sentence starts with a pronoun', () => {
    expect(gradeSentenceAnswer('como en casa', 'Yo como en casa').match).toBe('exact');
    expect(gradeSentenceAnswer('Como en casa', 'Yo como en casa.').match).toBe('exact');
    expect(gradeSentenceAnswer('vivimos aquí', 'Nosotros vivimos aquí').match).toBe('exact');
  });

  it('an answer written with the pronoun is still right, and the shown form is the full sentence', () => {
    const g = gradeSentenceAnswer('yo como en casa', 'Yo como en casa');
    expect(g.match).toBe('exact');
    expect(gradeSentenceAnswer('como en casa', 'Yo como en casa').best).toBe('Yo como en casa');
  });

  it('the article "El" is not a pronoun: "El libro..." cannot be dropped', () => {
    expect(gradeSentenceAnswer('libro es rojo', 'El libro es rojo').match).not.toBe('exact');
    expect(withoutLeadingSubjectPronoun('El libro es rojo')).toBeNull();
    expect(withoutLeadingSubjectPronoun('Él es médico')).toBe('es médico');
  });

  it('the possessive "Tu" is not a pronoun, "Tú" is', () => {
    expect(withoutLeadingSubjectPronoun('Tu casa es grande')).toBeNull();
    expect(withoutLeadingSubjectPronoun('Tú eres alto')).toBe('eres alto');
  });

  it('a wrong answer is wrong even without the pronoun', () => {
    expect(gradeSentenceAnswer('bebo en casa', 'Yo como en casa').match).toBe('wrong');
  });
});

describe('gradePcicAnswer, Hungarian answers (lang "hu")', () => {
  it('kor for kór is accent-only near with the switch off, wrong with it on; the accented spelling is exact', () => {
    const g = gradePcicAnswer('kor', 'kór', false, 'hu');
    expect(g.match).toBe('near');
    expect(g.accentOnly).toBe(true);
    expect(suggestedGrade(g)).toBe('good');
    expect(gradePcicAnswer('kor', 'kór', true, 'hu').match).toBe('wrong');
    expect(gradePcicAnswer('Kór', 'kór', false, 'hu').match).toBe('exact');
    expect(gradePcicAnswer('őt', 'öt', true, 'hu').match).toBe('wrong');
  });

  it.each([
    ['kor', 'kór'],
    ['ot', 'őt'],
    ['öt', 'őt'],
    ['tu', 'tű'],
    ['fuzo', 'fűző'],
    ['koszonom', 'köszönöm'],
  ])('%s for %s: accepted with the switch off, wrong with it on', (typed, target) => {
    const g = gradePcicAnswer(typed, target, false, 'hu');
    expect(g.match).toBe('near');
    expect(g.accentOnly).toBe(true);
    expect(suggestedGrade(g)).toBe('good');
    expect(gradePcicAnswer(typed, target, true, 'hu').match).toBe('wrong');
  });

  it('a real letter error stays wrong with the switch off', () => {
    expect(gradePcicAnswer('kar', 'kór', false, 'hu').match).toBe('wrong');
  });

  it('German is unchanged: umlaut digraph accepted with the switch off, wrong with it on', () => {
    expect(gradePcicAnswer('schoen', 'schön', false, 'de').match).toBe('exact');
    expect(gradePcicAnswer('schoen', 'schön', true, 'de').match).toBe('wrong');
  });

  it('Spanish: a missing accent is still near (accent only) when strict accents are off', () => {
    const g = gradePcicAnswer('cafe', 'café', false, 'es');
    expect(g.match).toBe('near');
    expect(g.accentOnly).toBe(true);
    expect(gradePcicAnswer('cafe', 'café', true, 'es').match).toBe('wrong');
  });

  it('a Hungarian sentence keeps its subject pronoun: only Spanish may drop it', () => {
    expect(gradeSentenceAnswer('eszem otthon', 'Én eszem otthon', false, 'hu').match).not.toBe('exact');
  });
});

describe('gradePcicAnswer, German (de)', () => {
  it('takes ss for ß and the vowel plus e for an umlaut while accents are forgiven', () => {
    expect(gradePcicAnswer('die Strasse', 'die Straße', false, 'de').match).toBe('exact');
    expect(gradePcicAnswer('schoen', 'schön', false, 'de').match).toBe('exact');
    expect(gradePcicAnswer('das Maedchen', 'das Mädchen', false, 'de').match).toBe('exact');
    expect(gradePcicAnswer('gross', 'groß', false, 'de').match).toBe('exact');
  });

  it('still takes the bare vowel for an umlaut as an accent-only slip', () => {
    const grade = gradePcicAnswer('schon', 'schön', false, 'de');
    expect(grade).toMatchObject({ match: 'near', accentOnly: true });
    expect(suggestedGrade(grade)).toBe('good');
  });

  it('grades ß and the umlauts as spelling once strict accents is on', () => {
    expect(gradePcicAnswer('die Strasse', 'die Straße', true, 'de').match).not.toBe('exact');
    expect(gradePcicAnswer('schoen', 'schön', true, 'de').match).not.toBe('exact');
    expect(gradePcicAnswer('die Straße', 'die Straße', true, 'de').match).toBe('exact');
  });

  it('the digraph reading does not make a different word right', () => {
    expect(gradePcicAnswer('neu', 'neue', false, 'de').match).toBe('wrong');
    expect(gradePcicAnswer('der Hund', 'der Hut', false, 'de').match).not.toBe('exact');
  });

  it('accepts every " / " alternative of a German card', () => {
    expect(gradePcicAnswer('der Platz', 'der Ort / der Platz', false, 'de').match).toBe('exact');
    expect(gradePcicAnswer('Platz', 'der Ort / der Platz', false, 'de').match).not.toBe('exact');
  });

  it('does not drop a leading subject pronoun in a German sentence (Spanish rule only)', () => {
    expect(gradeSentenceAnswer('trinke Wasser.', 'Ich trinke Wasser.', false, 'de').match).not.toBe('exact');
    expect(gradeSentenceAnswer('Ich trinke Wasser.', 'Ich trinke Wasser.', false, 'de').match).toBe('exact');
  });
});

// FB561: the (i) note of the quizá card says any of the four forms is a right answer; this proves it on the real card.
describe('gradePcicAnswer on the quizá / quizás / tal vez / acaso card (o436)', () => {
  beforeEach(() => setPcicTarget('es'));

  it('accepts each of the four forms as exact, with and without strict accents', () => {
    const es = findPcicItem('o436')?.es ?? '';
    expect(es).toBe('quizá / quizás / tal vez / acaso');
    for (const form of ['quizá', 'quizás', 'tal vez', 'acaso']) {
      expect(gradePcicAnswer(form, es)).toEqual({ match: 'exact', best: form });
      expect(gradePcicAnswer(form, es, true).match).toBe('exact');
    }
    expect(gradePcicAnswer('quiza', es).match).not.toBe('wrong');
    expect(gradePcicAnswer('quizas', es, true).match).toBe('wrong');
  });
});

describe('gradePcicAnswer, empty Spanish answer and Spain-only forms', () => {
  it('reveals the Mexican alternative even when the Spain-only one is shorter', () => {
    expect(gradePcicAnswer('', 'descomponerse / estropearse', false, 'es').best).toBe('descomponerse');
    expect(gradePcicAnswer('', 'la aeromoza / la azafata', false, 'es').best).toBe('la aeromoza');
  });

  it('still accepts the Spain-only form when it is typed', () => {
    expect(gradePcicAnswer('estropearse', 'descomponerse / estropearse', false, 'es')).toEqual({ match: 'exact', best: 'estropearse' });
    expect(gradePcicAnswer('la azafata', 'la aeromoza / la azafata', false, 'es')).toEqual({ match: 'exact', best: 'la azafata' });
  });

  it('keeps the shortest alternative when no Spain-only form is involved, and outside Spanish', () => {
    expect(gradePcicAnswer('', 'el trabajo / la chamba', false, 'es').best).toBe('la chamba');
    expect(gradePcicAnswer('', 'descomponerse / estropearse').best).toBe('estropearse');
  });
});

// A keyboard or a paste can send an accented letter decomposed (base letter + combining mark, NFD).
// It looks the same on screen, so it is graded like the composed (NFC) letter. The strings use
// escapes so the form of each letter is visible: é is the composed é, é the decomposed one.
describe('gradePcicAnswer, decomposed (NFD) accents', () => {
  it('a decomposed accent in the typed answer is exact, with strict accents on or off', () => {
    expect(gradePcicAnswer('café', 'café', true).match).toBe('exact');
    expect(gradePcicAnswer('mañana', 'mañana', true).match).toBe('exact');
    expect(gradePcicAnswer('está aquí', 'está aquí', false).match).toBe('exact');
  });

  it('a decomposed accent in the stored answer is exact too', () => {
    expect(gradePcicAnswer('café', 'café', true).match).toBe('exact');
  });

  it('Hungarian: a decomposed long vowel is exact, a different accent is accent-only (wrong with the switch on)', () => {
    expect(gradePcicAnswer('őt', 'őt', false, 'hu').match).toBe('exact');
    expect(gradePcicAnswer('öt', 'őt', false, 'hu').accentOnly).toBe(true);
    expect(gradePcicAnswer('öt', 'őt', true, 'hu').match).toBe('wrong');
  });

  it('a missing accent is still judged by the strict-accents switch', () => {
    expect(gradePcicAnswer('cafe', 'café', true).match).toBe('wrong');
    expect(gradePcicAnswer('cafe', 'café', false)).toMatchObject({ match: 'near', accentOnly: true });
  });
});

describe('Hungarian hyphen, dash and quote tolerance', () => {
  it('a hyphen difference is exact', () => {
    expect(gradePcicAnswer('email', 'e-mail', false, 'hu')).toEqual({ match: 'exact', best: 'e-mail' });
    expect(gradePcicAnswer('e mail', 'e-mail', false, 'hu')).toEqual({ match: 'exact', best: 'e-mail' });
    expect(gradePcicAnswer('e-mail', 'e-mail', false, 'hu')).toEqual({ match: 'exact', best: 'e-mail' });
    expect(gradePcicAnswer('e\u2013mail', 'e-mail', false, 'hu').match).toBe('exact');
  });
  it('quote marks around the answer do not count', () => {
    expect(gradePcicAnswer('\u201Eszia\u201D', 'szia', false, 'hu').match).toBe('exact');
    expect(gradePcicAnswer('"szia"', 'szia', false, 'hu').match).toBe('exact');
  });
  it('a hyphen difference together with a missing accent grades like the missing accent alone', () => {
    expect(gradePcicAnswer('kekkorond', 'kék-körönd', false, 'hu')).toEqual({ match: 'near', best: 'kék-körönd', accentOnly: true });
    expect(gradePcicAnswer('kekkorond', 'kék-körönd', true, 'hu')).toEqual(gradePcicAnswer('kek-korond', 'kék-körönd', true, 'hu'));
  });
  it('a really wrong answer stays wrong', () => {
    expect(gradePcicAnswer('levél', 'e-mail', false, 'hu').match).toBe('wrong');
  });
  it('es and en keep today behaviour', () => {
    expect(gradePcicAnswer('email', 'e-mail', false, 'es')).toEqual({ match: 'near', best: 'e-mail' });
    expect(gradePcicAnswer('email', 'e-mail', false, 'en')).toEqual({ match: 'near', best: 'e-mail' });
  });
  it('sentences go through the same reading', () => {
    expect(gradeSentenceAnswer('Kuldj egy emailt.', 'Küldj egy e-mailt.', false, 'hu').match).not.toBe('wrong');
    expect(gradeSentenceAnswer('Kuldj egy emailt.', 'Küldj egy e-mailt.', false, 'hu')).toMatchObject({ accentOnly: true });
    expect(gradeSentenceAnswer('Egy emailt kuldok.', 'Egy e-mailt küldök.', true, 'hu').match).toBe('wrong');
    expect(gradeSentenceAnswer('Egy emailt kérek.', 'Egy e-mailt kérek.', false, 'hu')).toEqual({ match: 'exact', best: 'Egy e-mailt kérek.' });
  });
});

describe('typedSentenceForWord', () => {
  it('is true only when the typed answer has at least 2 more words than the asked word', () => {
    expect(typedSentenceForWord('szia hogy vagy', 'szia')).toBe(true);
    expect(typedSentenceForWord('szia te', 'szia')).toBe(false);
    expect(typedSentenceForWord('', 'szia')).toBe(false);
    expect(typedSentenceForWord('mi padre compró un carro', 'el carro')).toBe(true);
  });
});

describe('German card "bitte" (hu)', () => {
  const card = (require('../../data/words/de/a1.json') as { id: number; hu: string }[]).find((w) => w.id === 306110)!;

  it('accepts kérem and kérlek, not kérek', () => {
    expect(gradePcicAnswer('kérlek', card.hu, false, 'hu').match).toBe('exact');
    expect(gradePcicAnswer('kérem', card.hu, false, 'hu').match).toBe('exact');
    expect(gradePcicAnswer('kérek', card.hu, false, 'hu').match).not.toBe('exact');
  });
});

// FB845: the shown form of a wrong answer no longer flips with what was typed.
describe('preferExampleForm', () => {
  const answer = 'el interruptor / el apagador';
  const example = 'No encuentro el interruptor: ¿dónde está el apagador?';
  it('shows the form the example uses first, whatever was typed', () => {
    for (const typed of ['la luz', 'apagadora', 'xyz']) {
      const g = preferExampleForm(gradePcicAnswer(typed, answer, false, 'es'), answer, example);
      expect(g.best).toBe('el interruptor');
    }
  });
  it('picks the alternative that comes first in the sentence, else the first listed', () => {
    expect(preferExampleForm(gradePcicAnswer('xyz', answer, false, 'es'), answer, 'Uso el apagador.').best).toBe('el apagador');
    expect(preferExampleForm(gradePcicAnswer('xyz', answer, false, 'es'), answer, undefined).best).toBe('el interruptor');
  });
  it('keeps the nearest form for an exact or near answer', () => {
    const g = gradePcicAnswer('el apagador', answer, false, 'es');
    expect(preferExampleForm(g, answer, example)).toBe(g);
  });
});
