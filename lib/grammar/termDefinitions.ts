// FB861: the form drill labels a task with a Spanish grammar term ("superlativo (Superlative)"). Tapping the term shows
// what it means, in the interface language. Keyed by the Spanish term as it stands in the item's `verb`.

import type { ContentLang, Lang4 } from '@/lib/grammar/lessonTypes';

export const TERM_DEFINITIONS: Record<string, Lang4> = {
  positivo: {
    en: 'Positive: the basic form of an adjective, with no comparison (alto = tall).',
    es: 'Positivo: la forma básica del adjetivo, sin comparar (alto).',
    hu: 'Alapfok: a melléknév alapalakja, összehasonlítás nélkül (alto = magas).',
    de: 'Positiv: die Grundform des Adjektivs, ohne Vergleich (alto = groß).',
  },
  comparativo: {
    en: 'Comparative: compares two things, "more than / less than / as ... as" (más alto = taller).',
    es: 'Comparativo: compara dos cosas, "más que / menos que / tan ... como" (más alto).',
    hu: 'Középfok: két dolgot hasonlít össze, "-bb / kevésbé / ugyanolyan" (más alto = magasabb).',
    de: 'Komparativ: vergleicht zwei Dinge, "mehr als / weniger als / so ... wie" (más alto = größer).',
  },
  superlativo: {
    en: 'Superlative: the highest degree, "the most / the least" (el más alto = the tallest; carísimo = very expensive).',
    es: 'Superlativo: el grado más alto, "el más / el menos" (el más alto; carísimo = muy caro).',
    hu: 'Felsőfok: a legmagasabb fok, "a leg-" (el más alto = a legmagasabb; carísimo = nagyon drága).',
    de: 'Superlativ: die höchste Stufe, "am meisten / am wenigsten" (el más alto = der größte; carísimo = sehr teuer).',
  },
};

/** The definition of a grammar term in the interface language, or undefined for a label that is not a known term. */
export function termDefinition(term: string, lang: ContentLang): string | undefined {
  const d = TERM_DEFINITIONS[term.trim().toLowerCase()];
  return d ? (d[lang] ?? d.en) : undefined;
}
