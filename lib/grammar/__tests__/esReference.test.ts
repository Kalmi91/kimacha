// The Spanish reference the lesson check (esLessonTruth.test.ts) measures the lessons against, checked here against forms
// written out by hand from the RAE's conjugation models (Nueva gramática, the DLE conjugation tables). The reference was
// also compared, outside the repository, with Fred Jehle's verb database for the verbs it lists as irregular and for the
// regular models: it differs only where that database has a typo (seais, sonemos) or uses vayamos for the let's-go form,
// where the RAE gives vamos. A verb it does not list is conjugated as regular.
import {
  attachClitics,
  cliticPair,
  conj,
  diminutive,
  formsOf,
  gerund,
  imperative,
  isimo,
  isRegularIn,
  negImperative,
  participle,
  perfecto,
  splitClitics,
  vosImperative,
  vosPresent,
} from '@/test-utils/esReference';

describe('the Spanish reference', () => {
  it('conjugates the regular models', () => {
    expect(conj('hablar', 'presente')).toEqual(['hablo', 'hablas', 'habla', 'hablamos', 'habláis', 'hablan']);
    expect(conj('comer', 'indefinido')).toEqual(['comí', 'comiste', 'comió', 'comimos', 'comisteis', 'comieron']);
    expect(conj('vivir', 'imperfecto')).toEqual(['vivía', 'vivías', 'vivía', 'vivíamos', 'vivíais', 'vivían']);
    expect(conj('vivir', 'futuro')).toEqual(['viviré', 'vivirás', 'vivirá', 'viviremos', 'viviréis', 'vivirán']);
    expect(conj('hablar', 'subjuntivo')).toEqual(['hable', 'hables', 'hable', 'hablemos', 'habléis', 'hablen']);
    expect(conj('levantarse', 'presente')[0]).toBe('levanto');
  });

  it('knows the strong preterites and the short ones', () => {
    expect(conj('tener', 'indefinido')).toEqual(['tuve', 'tuviste', 'tuvo', 'tuvimos', 'tuvisteis', 'tuvieron']);
    expect(conj('hacer', 'indefinido')[2]).toBe('hizo');
    expect(conj('decir', 'indefinido')[5]).toBe('dijeron');
    expect(conj('traer', 'indefinido')[5]).toBe('trajeron');
    expect(conj('conducir', 'indefinido')[5]).toBe('condujeron');
    expect(conj('dar', 'indefinido')).toEqual(['di', 'diste', 'dio', 'dimos', 'disteis', 'dieron']);
    expect(conj('ver', 'indefinido')).toEqual(['vi', 'viste', 'vio', 'vimos', 'visteis', 'vieron']);
    expect(conj('ser', 'indefinido')).toEqual(conj('ir', 'indefinido'));
  });

  it('changes the stem vowel where the RAE does', () => {
    expect(conj('pedir', 'presente')).toEqual(['pido', 'pides', 'pide', 'pedimos', 'pedís', 'piden']);
    expect(conj('pedir', 'indefinido')).toEqual(['pedí', 'pediste', 'pidió', 'pedimos', 'pedisteis', 'pidieron']);
    expect(conj('dormir', 'indefinido')[5]).toBe('durmieron');
    expect(conj('dormir', 'subjuntivo')[3]).toBe('durmamos');
    expect(conj('sentir', 'subjuntivo')[3]).toBe('sintamos');
    expect(conj('pensar', 'indefinido')[2]).toBe('pensó'); // -ar verbs keep the vowel in the preterite
    expect(conj('seguir', 'presente')[0]).toBe('sigo');
    expect(conj('jugar', 'presente')[2]).toBe('juega');
    expect(conj('leer', 'indefinido')).toEqual(['leí', 'leíste', 'leyó', 'leímos', 'leísteis', 'leyeron']);
    expect(conj('oír', 'indefinido')[5]).toBe('oyeron');
  });

  it('keeps the sound of the stem in the spelling', () => {
    expect(conj('buscar', 'indefinido')[0]).toBe('busqué');
    expect(conj('llegar', 'indefinido')[0]).toBe('llegué');
    expect(conj('empezar', 'indefinido')[0]).toBe('empecé');
    expect(conj('cruzar', 'subjuntivo')[1]).toBe('cruces');
    expect(conj('coger', 'presente')[0]).toBe('cojo');
    expect(conj('conocer', 'presente')[0]).toBe('conozco');
    expect(conj('conocer', 'presente')[1]).toBe('conoces');
  });

  it('builds the irregular futures, participles and gerunds', () => {
    expect(conj('tener', 'futuro')[0]).toBe('tendré');
    expect(conj('haber', 'futuro')[2]).toBe('habrá');
    expect(conj('decir', 'futuro')[3]).toBe('diremos');
    expect(participle('hacer')).toBe('hecho');
    expect(participle('leer')).toBe('leído');
    expect(participle('volver')).toBe('vuelto');
    expect(gerund('leer')).toBe('leyendo');
    expect(gerund('dormir')).toBe('durmiendo');
    expect(perfecto('comer')).toEqual(['he comido', 'has comido', 'ha comido', 'hemos comido', 'habéis comido', 'han comido']);
  });

  it('builds the commands', () => {
    expect(imperative('hablar', 'tú')).toBe('habla');
    expect(imperative('tener', 'tú')).toBe('ten');
    expect(imperative('ser', 'tú')).toBe('sé');
    expect(imperative('ir', 'nosotros')).toBe('vamos');
    expect(imperative('hablar', 'nosotros')).toBe('hablemos');
    expect(imperative('oír', 'vosotros')).toBe('oíd');
    expect(imperative('decir', 'usted')).toBe('diga');
    expect(imperative('ir', 'ustedes')).toBe('vayan');
    expect(negImperative('venir', 'tú')).toBe('no vengas');
    expect(negImperative('hablar', 'vosotros')).toBe('no habléis');
    expect(vosPresent('tener')).toBe('tenés');
    expect(vosPresent('ser')).toBe('sos');
    expect(vosImperative('venir')).toBe('vení');
    expect(vosImperative('ir')).toBe('andá');
  });

  it('puts the accent the stress needs when pronouns join the end', () => {
    expect(attachClitics('di', ['me'])).toBe('dime');
    expect(attachClitics('di', ['me', 'lo'])).toBe('dímelo');
    expect(attachClitics('da', ['se', 'lo'])).toBe('dáselo');
    expect(attachClitics('ayuda', ['me'])).toBe('ayúdame');
    expect(attachClitics('sienten', ['se'])).toBe('siéntense');
    expect(attachClitics('dé', ['se', 'lo'])).toBe('déselo');
    expect(attachClitics('llevar', ['te', 'lo'])).toBe('llevártelo');
    expect(attachClitics('escribiendo', ['se', 'la'])).toBe('escribiéndosela');
    expect(attachClitics('levantar', ['me'])).toBe('levantarme');
    expect(attachClitics('sentad', ['os'])).toBe('sentaos'); // the -d drops before os
    expect(attachClitics('id', ['os'])).toBe('idos');
    expect(attachClitics('decí', ['me'])).toBe('decime');
    expect(splitClitics('dímelo', ['di'])).toEqual({ base: 'di', clitics: ['me', 'lo'] });
    expect(splitClitics('di', ['di'])).toBeNull();
    expect(cliticPair('le', 'lo')).toBe('se lo');
    expect(cliticPair('te', 'la')).toBe('te la');
  });

  it('lists every form of a verb, with hay for haber', () => {
    const forms = formsOf('haber');
    expect(forms.get('hay')).toEqual([{ inf: 'haber', tense: 'presente', person: 2 }]);
    expect(formsOf('salir').get('sal')?.map((f) => f.tense)).toEqual(['imperativo']);
    expect(isRegularIn('cerrar', 'indefinido')).toBe(true);
    expect(isRegularIn('cerrar', 'presente')).toBe(false);
    expect(isRegularIn('ver', 'imperfecto')).toBe(false);
  });

  it('builds diminutives and -ísimo', () => {
    expect(diminutive('casa')).toBe('casita');
    expect(diminutive('poco')).toBe('poquito');
    expect(diminutive('amigo')).toBe('amiguito');
    expect(diminutive('taza')).toBe('tacita');
    expect(diminutive('café')).toBe('cafecito');
    expect(diminutive('camión')).toBe('camioncito');
    expect(diminutive('papel')).toBe('papelito');
    expect(diminutive('pan')).toBe('panecito');
    expect(diminutive('pan', 'la')).toBe('pancito');
    expect(diminutive('flor')).toBe('florecita');
    expect(diminutive('luz')).toBe('lucecita');
    expect(diminutive('gato', 'co')).toBe('gatico');
    expect(diminutive('casa', 'co')).toBe('casita');
    expect(isimo('rico')).toBe('riquísimo');
    expect(isimo('largo')).toBe('larguísimo');
    expect(isimo('fácil')).toBe('facilísimo');
    expect([isimo('limpio'), isimo('frío'), isimo('feliz'), isimo('amable'), diminutive('agua')]).toEqual(['limpísimo', 'friísimo', 'felicísimo', 'amabilísimo', 'agüita']);
    // where usage varies (pie, madre, chocolate, lápiz, joven; pueblecito in Spain, pueblito in America) it gives no form rather than a wrong one
    for (const w of ['pie', 'madre', 'chocolate', 'lápiz', 'pueblo', 'fiesta', 'nuevo', 'mano']) expect(() => diminutive(w)).toThrow();
    expect(diminutive('abuela')).toBe('abuelita');
    expect(() => isimo('joven')).toThrow();
  });

  it('drops the -d and the -s before os, nos and se, and writes no accent on one syllable', () => {
    expect(['vestirse', 'divertirse', 'sentarse'].map((v) => attachClitics(imperative(v, 'vosotros'), ['os']))).toEqual(['vestíos', 'divertíos', 'sentaos']);
    expect(attachClitics('oíd', ['os'])).toBe('oíos');
    expect(attachClitics(imperative('sentarse', 'nosotros'), ['nos'])).toBe('sentémonos');
    expect(attachClitics(imperative('ir', 'nosotros'), ['nos'])).toBe('vámonos');
    expect(attachClitics(imperative('decir', 'nosotros'), ['se', 'lo'])).toBe('digámoselo');
    expect(attachClitics(imperative('hablar', 'nosotros'), ['le'])).toBe('hablémosle');
    expect([vosPresent('dar'), vosPresent('ver'), vosImperative('dar'), vosImperative('ver'), vosImperative('ser')]).toEqual(['das', 'ves', 'da', 've', 'sé']);
    expect([vosPresent('oír'), vosImperative('oír')]).toEqual(['oís', 'oí']);
    expect([conj('aprobar', 'presente')[0], imperative('aprobar', 'tú')]).toEqual(['apruebo', 'aprueba']);
  });
});
