// The Spanish grammar terms the es lessons write in Spanish (pretérito, subjuntivo, participio ...): each one gives a
// meaning in en, hu and de, from the shared form glosses (grammar-forms/es.json) or the word deck.
import { getGrammarTopic, getGrammarTopicIds } from '@/lib/games/content';
import { resolveGloss } from '@/lib/games/gloss';
import { formGlosses } from '@/lib/grammar/formGlosses';

const TERMS = (
  'acento adjetivo adverbio afirmativa afirmativo artículo artículos auxiliar cambio cambios cardinal compuesto compuestos comparativo ' +
  'complemento concordancia condicional conector conectores conjugación conjugar conjunción consonante cuantificador demostrativo ' +
  'demostrativos diptongo directo femenino forma formas futuro gerundio imperativo imperfecto impersonal indefinido indicativo indirecto ' +
  'infinitivo interrogativo irregular irregulares marcador marcadores masculino modo negación negativa negativo numeral número oración ' +
  'oraciones ordinal participio pasada pasado pasiva perfecto perífrasis persona personas plural pluscuamperfecto posesivo posesivos ' +
  'preposición preposiciones presente pretérito principal pronombre pronombres raíz reflexivo reflexivos regular regulares relativo ' +
  'relativos simple simples singular sílaba subjuntivo subordinada sujeto superlativo sustantivo terminación terminaciones tiempo ' +
  'tiempos tilde verbo verbos vocal voz activa género'
).split(' ');

const lessonSpanish = (): string => {
  const parts: string[] = [];
  const walk = (o: unknown): void => {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === 'object') {
      for (const [k, v] of Object.entries(o)) {
        if (k === 'es' && typeof v === 'string') parts.push(v.toLowerCase());
        else walk(v);
      }
    }
  };
  for (const id of getGrammarTopicIds('es')) walk(getGrammarTopic('es', id));
  return parts.join('\n');
};

describe('Spanish grammar terms have a gloss', () => {
  const shared = formGlosses('es');
  it.each(['en', 'hu', 'de'])('every listed term resolves to a non-empty %s meaning', (lang) => {
    const missing = TERMS.filter((w) => !(shared[w]?.[lang] || resolveGloss(w, { learnedLang: 'es', nativeLang: lang })?.native));
    expect(missing).toEqual([]);
  });

  it('the list is real: every term occurs in the Spanish text of some es lesson', () => {
    const text = lessonSpanish();
    const absent = TERMS.filter((w) => !new RegExp(`(^|[^\\p{L}])${w}([^\\p{L}]|$)`, 'u').test(text));
    expect(absent).toEqual([]);
  });

  it('"pretérito" has its own gloss (the term the review found missing)', () => {
    expect(shared['pretérito']).toMatchObject({ en: expect.any(String), hu: expect.any(String), de: expect.any(String) });
  });
});
