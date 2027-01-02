// The short reason under a wrong answer of the running sentences, by the kind of mistake, and the "(formal)" after a prompt.
import { pcicItemsForLevel, setPcicTarget } from '@/data/pcic';
import { politeness } from '@/lib/sentencePolite';
import { whyWrong } from '@/lib/sentenceWhy';
import { meaningsFor } from '@/lib/sentenceWordMeaning';

beforeAll(() => setPcicTarget('es', 'en'));
const where = (text: string) => ({ target: 'es' as const, source: 'en' as const, text, items: pcicItemsForLevel('A2'), level: 'A2' as const });
const spanish = (typed: string, best: string) => whyWrong(typed, best, { side: 'es', ...meaningsFor({ side: 'es', ...where(best) }) });
const english = (typed: string, best: string, text: string) => whyWrong(typed, best, { side: 'en', ...meaningsFor({ side: 'en', ...where(text) }) });

describe('why it is wrong', () => {
  it.each([
    ['El banco esta cerca.', 'El banco está cerca.', [{ kind: 'accent', right: 'está', typed: 'esta' }]],
    ['La banco está cerca', 'El banco está cerca.', [{ kind: 'article', right: 'el banco', typed: 'la' }]],
    ['El banco está lejos', 'El banco está cerca.', [{ kind: 'word', right: 'cerca', typed: 'lejos', means: 'near', typedMeans: 'far' }]],
    ['El carro es roja', 'El carro es rojo.', [{ kind: 'ending', right: 'rojo', typed: 'roja' }]],
    ['Gracis, me siento mejor', 'Gracias, ya me siento mejor.', [{ kind: 'missing', right: 'ya', means: 'already' }, { kind: 'spelling', right: 'gracias', typed: 'gracis' }]],
    ['Tengo fiebre o tos', '¿Tienes fiebre o tos?', [{ kind: 'person', right: 'tienes', typed: 'tengo', who: 'tu', typedWho: 'yo' }]],
    ['Vivo aquí con Ana', '¿Usted vive aquí con Ana?', [{ kind: 'person', right: 'vive', typed: 'vivo', who: 'el', typedWho: 'yo' }]],
    ['Me gusta los gatos', 'Me gustan los gatos.', [{ kind: 'ending', right: 'gustan', typed: 'gusta' }]],
  ])('%s', (typed, best, reasons) => expect(spanish(typed, best)).toEqual(reasons));

  it('in the learner\'s own language the word of the sentence is told', () => {
    expect(english('Do you have a fever or a cof?', 'Do you have a fever or a cough?', '¿Tienes fiebre o tos?')).toEqual([{ kind: 'word', right: 'cough', typed: 'cof', means: 'tos' }]);
  });

  it('a missing accent is not the reason beside a real mistake', () => {
    expect(spanish('Vives aqui con Ana', '¿Usted vive aquí con Ana?')).toEqual([{ kind: 'person', right: 'vive', typed: 'vives', who: 'el', typedWho: 'tu' }]);
  });

  it('nothing typed, or only the order is wrong: nothing to say', () => {
    expect(spanish('', 'Voy a la casa.')).toEqual([]);
    expect(spanish('Voy a casa la', 'Voy a la casa.')).toEqual([]);
  });

  it('never more than two', () => expect(spanish('zzz', 'El carro rojo es de mi hermana.')).toHaveLength(2));
});

describe('who the sentence speaks to', () => {
  it.each([
    ['¿Usted vive aquí con Ana?', 'Do you live here with Ana?', 'formal'],
    ['¿Tiene fiebre?', 'Do you have a fever?', 'formal'],
    ['¿Cuál es su domicilio?', 'What is your address?', 'formal'],
    ['¿Tienen una mesa?', 'Do you have a table?', 'plural'],
    ['¿Tienes fiebre o tos?', 'Do you have a fever or a cough?', undefined],
    ['¿Dónde están tus llaves nuevas?', 'Where are your new keys?', undefined],
    ['¿Cómo está hoy?', 'How is he today?', undefined],
    ['Quiero hablar contigo.', 'I want to talk to you.', undefined],
    ['Hasta mañana.', 'See you tomorrow.', undefined],
  ])('%s', (es, en, who) => expect(politeness(es, en)).toBe(who));
});
