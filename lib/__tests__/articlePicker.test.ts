import {
  ARTICLE_OPTIONS,
  ARTICLE_OPTIONS_DE,
  articleOf,
  articleOptionsFor,
  articlePickerApplies,
  articleRowAppliesForPos,
  bodyOf,
  composeAnswer,
  maybeArticle,
  pressArticle,
  shownArticle,
} from '../articlePicker';
import { gradePcicAnswer, suggestedGrade as suggested } from '../pcicMatch';
import { kindOfEs, pcicItemsOfTarget } from '../../data/pcic';

describe('articlePickerApplies', () => {
  it('shows the chips on Spanish word cards', () => {
    expect(articlePickerApplies('es', true)).toBe(true);
  });

  it('stays on verb and adjective cards too, where ⊘ is the right answer', () => {
    // The button row does not depend on the part of speech: it is up to the learner to decide whether an article is needed.
    expect(articlePickerApplies('es', true)).toBe(true);
  });

  it('stays away from sentence cards', () => {
    expect(articlePickerApplies('es', false)).toBe(false);
  });

  it('stays away from the target languages without an article set', () => {
    expect(articlePickerApplies('en', true)).toBe(false);
    expect(articlePickerApplies('hu', true)).toBe(false);
  });
});

describe('composeAnswer', () => {
  it('joins the picked article to the typed body', () => {
    expect(composeAnswer('el', 'pimiento')).toBe('el pimiento');
    expect(composeAnswer('las', ' gafas ')).toBe('las gafas');
  });

  it('leaves the body alone when no article is picked', () => {
    // precedent: `correos` has no article, ⊘ has to stay possible.
    expect(composeAnswer('', 'correos')).toBe('correos');
  });

  it('never leaves a trailing space when nothing is typed yet', () => {
    expect(composeAnswer('la', '')).toBe('la');
    expect(composeAnswer('', '')).toBe('');
  });
});

describe('articleOf / bodyOf', () => {
  it('splits a definite article off the correct form', () => {
    expect(articleOf('el pimiento')).toBe('el');
    expect(bodyOf('el pimiento')).toBe('pimiento');
    expect(articleOf('las gafas')).toBe('las');
    expect(bodyOf('las gafas')).toBe('gafas');
  });

  it('reports no article for article-less forms', () => {
    expect(articleOf('correos')).toBe('');
    expect(bodyOf('correos')).toBe('correos');
  });

  it('does not mistake an indefinite article or a lookalike word for one', () => {
    // `un/una` is not offered as a chip, and `ellos` merely starts with "el".
    expect(articleOf('un libro')).toBe('');
    expect(articleOf('ellos hablan')).toBe('');
  });

  it('round-trips every offered article', () => {
    for (const art of ARTICLE_OPTIONS) {
      expect(articleOf(composeAnswer(art, 'casa'))).toBe(art);
      expect(bodyOf(composeAnswer(art, 'casa'))).toBe('casa');
    }
  });
});

describe('articlePickerApplies with the expected answer', () => {
  it('hides the chips on a bare multi-word phrase', () => {
    expect(articlePickerApplies('es', true, 'voy a viajar')).toBe(false);
    expect(articlePickerApplies('es', true, 'van a llegar')).toBe(false);
  });

  it('keeps the chips on single words and on article-led compounds', () => {
    expect(articlePickerApplies('es', true, 'perro')).toBe(true);
    expect(articlePickerApplies('es', true, 'el fin de semana')).toBe(true);
    expect(articlePickerApplies('es', true, 'las gafas')).toBe(true);
  });

  it('keeps the chips when any " / " alternative is a single word', () => {
    expect(articlePickerApplies('es', true, 'parar / detener')).toBe(true);
    expect(articlePickerApplies('es', true, 'ir a pie / caminar')).toBe(true);
  });
});

describe('articlePickerApplies on sentence cards', () => {
  it('hides the chips on a full sentence even when it starts with an article', () => {
    expect(articlePickerApplies('es', true, 'El gato está en la mesa.')).toBe(false);
    expect(articlePickerApplies('es', true, '¿Dónde está el baño?')).toBe(false);
  });

  it('keeps the earlier word-level rules', () => {
    expect(articlePickerApplies('es', true, 'el fin de semana')).toBe(true);
    expect(articlePickerApplies('es', true, 'perro')).toBe(true);
    expect(articlePickerApplies('es', true, 'voy a viajar')).toBe(false);
  });
});

describe('articleRowAppliesForPos (PCIC chip)', () => {
  it('applies when the pos is unknown (null), the ⊘ answer is still worth asking', () => {
    expect(articleRowAppliesForPos(null)).toBe(true);
  });

  it('applies on a noun', () => {
    expect(articleRowAppliesForPos({ pos: 'noun' })).toBe(true);
    expect(articleRowAppliesForPos({ pos: 'noun', gender: 'f' })).toBe(true);
  });

  it('does not apply once the chip already names a non-noun part of speech', () => {
    expect(articleRowAppliesForPos({ pos: 'verb' })).toBe(false);
    expect(articleRowAppliesForPos({ pos: 'adj' })).toBe(false);
    expect(articleRowAppliesForPos({ pos: 'adv' })).toBe(false);
    expect(articleRowAppliesForPos({ pos: 'pron' })).toBe(false);
    expect(articleRowAppliesForPos({ pos: 'prep' })).toBe(false);
    expect(articleRowAppliesForPos({ pos: 'num' })).toBe(false);
    expect(articleRowAppliesForPos({ pos: 'phrase' })).toBe(false);
    expect(articleRowAppliesForPos({ pos: 'conj' })).toBe(false);
  });
});

// A " / " form whose every alternative is
// "article + one word" behaves like a single-word noun.
describe('slash-separated (" / ") answer', () => {
  const answer = 'el carro / el coche / el auto';

  it('kind: word if every alternative is article + one word; phrase if any is multi-word', () => {
    expect(kindOfEs(answer)).toBe('word');
    expect(kindOfEs('hacer / ejecutar')).toBe('word');
    expect(kindOfEs('el fin de semana')).toBe('phrase');
    expect(kindOfEs('el carro / el fin de semana')).toBe('phrase');
    expect(kindOfEs('tocar/sentir frío')).toBe('phrase');
  });

  it('the article button row appears', () => {
    expect(articlePickerApplies('es', true, answer)).toBe(true);
  });

  it('the article + word of any alternative is accepted (composeAnswer + grader)', () => {
    expect(gradePcicAnswer(composeAnswer('el', 'coche'), answer).match).toBe('exact');
    expect(gradePcicAnswer(composeAnswer('el', 'auto'), answer).match).toBe('exact');
    expect(gradePcicAnswer(composeAnswer('la', 'obra'), 'la obra / el drama').match).toBe('exact');
    expect(gradePcicAnswer(composeAnswer('el', 'drama'), 'la obra / el drama').match).toBe('exact');
    expect(gradePcicAnswer(composeAnswer('', 'coche'), answer).match).not.toBe('exact');
  });

  it('on a wrong answer the article of the nearest alternative goes back to the button row', () => {
    const g = gradePcicAnswer(composeAnswer('el', 'cochee'), answer);
    expect(articleOf(g.best)).toBe('el');
    expect(bodyOf(g.best)).toBe('coche');
  });
});

describe('the German article chips (der / die / das)', () => {
  it('has its own three buttons, the Spanish four stay as they were', () => {
    expect(articleOptionsFor('de')).toEqual(['der', 'die', 'das']);
    expect(ARTICLE_OPTIONS_DE).toEqual(['der', 'die', 'das']);
    expect(articleOptionsFor('es')).toEqual([...ARTICLE_OPTIONS]);
    expect(articleOptionsFor('en')).toEqual([]);
  });

  it('shows on German word cards, with and without an article in the answer, not on sentence cards', () => {
    expect(articlePickerApplies('de', true)).toBe(true);
    expect(articlePickerApplies('de', true, 'der Hund')).toBe(true);
    expect(articlePickerApplies('de', true, 'gehen')).toBe(true);
    expect(articlePickerApplies('de', true, 'der Ort / der Platz')).toBe(true);
    expect(articlePickerApplies('de', true, 'guten Morgen')).toBe(false);
    expect(articlePickerApplies('de', false)).toBe(false);
    expect(articlePickerApplies('de', true, 'Der Hund schläft.')).toBe(false);
  });

  it('reads the article of a German headword, and a Spanish one is no German article', () => {
    expect(articleOf('der Hund', 'de')).toBe('der');
    expect(articleOf('Die Katze', 'de')).toBe('die');
    expect(articleOf('das Auto', 'de')).toBe('das');
    expect(articleOf('gehen', 'de')).toBe('');
    expect(articleOf('el perro', 'de')).toBe('');
    expect(articleOf('der Hund')).toBe('');
    expect(bodyOf('der Hund', 'de')).toBe('Hund');
    expect(bodyOf('gehen', 'de')).toBe('gehen');
  });

  it('a noun answered without its article is not a full match, as in Spanish; with the picked article it is', () => {
    expect(gradePcicAnswer('Hund', 'der Hund', false, 'de').match).not.toBe('exact');
    expect(suggested(gradePcicAnswer('Hund', 'der Hund', false, 'de'))).toBe('again');
    expect(gradePcicAnswer(composeAnswer('der', 'Hund'), 'der Hund', false, 'de').match).toBe('exact');
    expect(gradePcicAnswer(composeAnswer('die', 'Hund'), 'der Hund', false, 'de').match).not.toBe('exact');
  });

  it('on a wrong answer the right article goes back to the button row', () => {
    const grade = gradePcicAnswer('die Hund', 'der Hund', false, 'de');
    expect(articleOf(grade.best, 'de')).toBe('der');
  });
});

// 2026-12-30, Kálmán: "la champ" + a press on el has to become "el champ", with every button, and nothing else may change.
describe('pressArticle: a press swaps the article typed in the field', () => {
  const LANGS = ['es', 'de'] as const;

  it.each(LANGS)('%s: from every article to every other one, in the middle of the word', (lang) => {
    for (const from of articleOptionsFor(lang)) {
      for (const to of articleOptionsFor(lang)) {
        expect(pressArticle(to, '', `${from} champ`, lang)).toEqual({ pick: '', typed: `${to} champ` });
        expect(shownArticle('', `${to} champ`, lang)).toBe(to);
      }
      expect(pressArticle('', '', `${from} champ`, lang)).toEqual({ pick: '', typed: 'champ' });
    }
  });

  it('keeps the rest of the field to the letter: spaces, capitals, a second article', () => {
    expect(pressArticle('el', '', ' la  champ ', 'es').typed).toBe(' el  champ ');
    expect(pressArticle('el', '', 'La Champ', 'es').typed).toBe('El Champ');
    expect(pressArticle('el', '', 'la ', 'es').typed).toBe('el ');
    expect(pressArticle('los', '', 'el fin de la semana', 'es').typed).toBe('los fin de la semana');
    expect(pressArticle('la', '', 'el coche / el auto', 'es').typed).toBe('la coche / el auto');
  });

  it('without a typed article the press writes it in front, and ⊘ changes nothing', () => {
    for (const typed of ['champ', 'champiñón', 'lado', 'elefante', 'laso', 'lo mismo', 'casa la', 'fin de semana ']) {
      expect(pressArticle('el', '', typed, 'es')).toEqual({ pick: '', typed: `el ${typed}` });
      expect(pressArticle('', '', typed, 'es')).toEqual({ pick: '', typed });
    }
    expect(pressArticle('der', '', 'Hund', 'de').typed).toBe('der Hund');
  });

  it('an empty field gets the article and a space, a second press on it changes nothing', () => {
    expect(pressArticle('el', '', '', 'es')).toEqual({ pick: '', typed: 'el ' });
    expect(pressArticle('el', '', 'el ', 'es')).toEqual({ pick: '', typed: 'el ' });
    expect(pressArticle('', '', 'el ', 'es')).toEqual({ pick: '', typed: '' });
  });

  it('a bare "la" only lights the button, a second press clears it', () => {
    expect(pressArticle('el', '', 'la', 'es')).toEqual({ pick: 'el', typed: 'la' });
    expect(pressArticle('el', 'el', 'la', 'es')).toEqual({ pick: '', typed: 'la' });
  });

  it('the typed article is the one that is lit and graded, never both', () => {
    expect(shownArticle('el', 'la champ', 'es')).toBe('la');
    expect(composeAnswer('el', 'la champ', 'es')).toBe('la champ');
    expect(composeAnswer('der', 'die Katze', 'de')).toBe('die Katze');
    expect(composeAnswer('el', 'lado', 'es')).toBe('el lado');
  });

  it('waits with a bare article that may be the start of a word', () => {
    for (const typed of ['la', 'el', 'las', ' la']) expect(maybeArticle(typed, 'es')).toBe(true);
    for (const typed of ['', 'la ', 'lad', 'der', 'la c']) expect(maybeArticle(typed, 'es')).toBe(false);
  });

  it.each(LANGS)('%s: on every card, at every letter, only the article changes', (lang) => {
    const options = articleOptionsFor(lang);
    const bodies = new Set(
      pcicItemsOfTarget(lang)
        .filter((i) => i.kind !== 'sentence')
        .flatMap((i) => ((lang === 'de' ? i.de : i.es) ?? '').split(' / '))
        .filter((alt) => articlePickerApplies(lang, true, alt))
        .map((alt) => bodyOf(alt, lang)),
    );
    expect(bodies.size).toBeGreaterThan(1000);
    const wrong: string[] = [];
    for (const body of bodies) {
      for (let n = 1; n <= body.length; n++) {
        const part = body.slice(0, n);
        for (const to of options) {
          if (pressArticle(to, '', part, lang).typed !== (maybeArticle(part, lang) ? part : `${to} ${part}`)) wrong.push(`${part} + ${to}`);
          for (const from of options) if (pressArticle(to, '', `${from} ${part}`, lang).typed !== `${to} ${part}`) wrong.push(`${from} ${part} + ${to}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });
});
