import { checkTranslation } from '@/lib/sentenceAnswers';

const en = (typed: string, accepted: string, prompt = '') => checkTranslation(typed, accepted, 'en', prompt).ok;
const es = (typed: string, accepted: string, prompt: string, strict = false) => checkTranslation(typed, accepted, 'es', prompt, strict).ok;

describe('English answers', () => {
  it.each([
    ['I drink milk', "I drink milk."],
    ["i dont drink milk", "I don't drink milk."],
    ['I do not drink milk.', "I don't drink milk."],
    ['I am drinking milk', 'I drink milk.'],
    ["He's living alone", 'He lives alone.'],
    ['My father is studying', 'My father studies.'],
    ["I'm not working today", "I don't work today."],
    ['What are you eating?', 'What do you eat?'],
    ['Is your team winning?', 'Does your team win?'],
    ['I like to swim', 'I like swimming.'],
    ['My mom cooks', 'My mother cooks.'],
    ["She's not hungry", "She isn't hungry."],
    ["I don't have any money", "I don't have money."],
  ])('%s is right for %s', (typed, accepted) => expect(en(typed, accepted)).toBe(true));

  it.each([
    ['I drink water', 'I drink milk.'],
    ['I drink milk', "I don't drink milk."],
    ['The cats drink milk', 'The cat drinks milk.'],
    ['I drank milk', 'I drink milk.'],
    ['You are hungry', 'Are you hungry?'],
    ['', 'I drink milk.'],
  ])('%s is wrong for %s', (typed, accepted) => expect(en(typed, accepted)).toBe(false));

  it('takes any listed translation and shows the closest one after a mistake', () => {
    const accepted = "I'm going home. / I go home.";
    expect(checkTranslation('I go home', accepted, 'en', '')).toEqual({ ok: true, best: "I'm going home." });
    expect(checkTranslation('I see a film', 'It is hot. / I see a movie.', 'en', '')).toEqual({ ok: true, best: 'I see a movie.' });
    expect(checkTranslation('I see a dog', 'It is hot. / I see a movie.', 'en', '').best).toBe('I see a movie.');
  });
});

describe('Spanish answers', () => {
  it('the place may come first when the pronoun is left out', () => {
    const right = (typed: string) => checkTranslation(typed, 'Yo no estoy bien aquí.', 'es', "I'm not well here.").ok;
    expect(['Aqui no estoy bien', 'Aquí yo no estoy bien', 'No estoy bien aquí', 'Yo aquí no estoy bien'].map(right)).toEqual([true, true, true, true]);
    expect(['Aquí no soy bien', 'Aquí estoy bien', 'Aquí tú no estás bien'].map(right)).toEqual([false, false, false]);
  });

  it.each([
    ['Yo bebo leche', 'Bebo leche.', 'I drink milk.'],
    ['Tomo leche', 'Bebo leche.', 'I drink milk.'],
    ['No trabajo hoy', 'Hoy no trabajo.', "I don't work today."],
    ['Yo no trabajo hoy', 'Hoy no trabajo.', "I don't work today."],
    ['Estoy muy cansada', 'Estoy muy cansado.', "I'm very tired."],
    ['Soy ingeniera', 'Soy ingeniero.', "I'm an engineer."],
    ['Tengo una amiga aquí', 'Tengo un amigo aquí.', 'I have a friend here.'],
    ['Mi amiga es mexicana', 'Mi amigo es mexicano.', 'My friend is Mexican.'],
    ['Mi coche es nuevo', 'Mi carro es nuevo.', 'My car is new.'],
    ['Tengo un perro', 'Tengo perro.', 'I have a dog.'],
    ['Tengo un coche', 'Tengo carro.', 'I have a car.'],
    ['Mi hermano tiene una novia', 'Mi hermano tiene novia.', 'My brother has a girlfriend.'],
    ['No tengo casa', 'No tengo una casa.', "I don't have a house."],
    ['Mi hijo juega al fútbol aquí', 'Mi hijo juega fútbol aquí.', 'My son plays soccer here.'],
    ['Yo trabajo por la noche', 'Trabajo en la noche.', 'I work at night.'],
    ['Trabajo de noche', 'Trabajo en la noche.', 'I work at night.'],
    ['Toco bien la guitarra', 'Toco la guitarra bien.', 'I play the guitar well.'],
    ['Conozco la ciudad muy bien', 'Conozco muy bien la ciudad.', 'I know the city very well.'],
    ['Me gusta el bosque mucho', 'Me gusta mucho el bosque.', 'I like the forest a lot.'],
    ['Es un buen restaurante', 'Es un restaurante bueno.', "It's a good restaurant."],
    ['Necesito un gran favor', 'Necesito un favor grande.', 'I need a big favor.'],
    ['Juego al ajedrez con mi abuelo', 'Juego ajedrez con mi abuelo.', 'I play chess with my grandfather.'],
    ['Mi hija tiene el pelo rizado', 'Mi hija tiene pelo rizado.', 'My daughter has curly hair.'],
    ['Mi padre tiene un bigote', 'Mi padre tiene bigote.', 'My father has a mustache.'],
    ['Mi padre lleva una corbata', 'Mi padre lleva corbata.', 'My father wears a tie.'],
    ['Llevo zapatos marrones', 'Llevo unos zapatos marrones.', "I'm wearing brown shoes."],
    ['Es una pequeña herida', 'Es una herida pequeña.', "It's a small wound."],
    ['Quizás mañana', 'Tal vez mañana.', 'Maybe tomorrow.'],
    ['Tal vez llueva hoy', 'Tal vez llueve hoy.', 'Maybe it will rain today.'],
    ['Llevo siempre una gorra roja', 'Siempre llevo una gorra roja.', 'I always wear a red cap.'],
    ['Siempre llevo sandalias en verano', 'En verano siempre llevo sandalias.', 'In summer I always wear sandals.'],
    ['Estornudo mucho en primavera', 'Estornudo mucho en la primavera.', 'I sneeze a lot in spring.'],
    ['Hace calor en mayo', 'En mayo hace calor.', "It's hot in May."],
    ['Voy al cine el martes', 'El martes voy al cine.', "I'm going to the movies on Tuesday."],
    ['A mí me gusta el queso', 'Me gusta el queso.', 'I like cheese.'],
    ['Estoy esperando una llamada', 'Espero una llamada.', "I'm waiting for a call."],
    ['El agua está hirviendo', 'El agua hierve.', 'The water is boiling.'],
    ['¿Qué estás haciendo aquí?', '¿Qué haces aquí?', 'What are you doing here?'],
    ['mi telefono es nuevo', 'Mi teléfono es nuevo.', 'My phone is new.'],
  ])('%s is right for %s', (typed, accepted, prompt) => expect(es(typed, accepted, prompt)).toBe(true));

  it.each([
    ['Tengo una perro', 'Tengo perro.', 'I have a dog.'],
    ['Tengo gato negro', 'Tengo un gato negro.', 'I have a black cat.'],
    ['Tengo un hambre', 'Tengo hambre.', "I'm hungry."],
    ['Estoy bebiendo leche', 'Bebo leche.', 'I drink milk.'],
    ['Estoy buscando una llamada', 'Espero una llamada.', "I'm waiting for a call."],
    ['Está esperando una llamada', 'Espero una llamada.', "I'm waiting for a call."],
    ['Mi padre lleva un corbata', 'Mi padre lleva corbata.', 'My father wears a tie.'],
    ['Voy al cine en martes', 'El martes voy al cine.', "I'm going to the movies on Tuesday."],
    ['Tú bebo leche', 'Bebo leche.', 'I drink milk.'],
    ['Mi padre está cansada', 'Mi padre está cansado.', 'My father is tired.'],
    ['Ella es alto', 'Es alta.', "She's tall."],
    ['Quiero comer con la', 'Quiero comer con ella.', 'I want to eat with her.'],
    ['La casa es blanco', 'La casa es blanca.', 'The house is white.'],
    ['', 'Bebo leche.', 'I drink milk.'],
  ])('%s is wrong for %s', (typed, accepted, prompt) => expect(es(typed, accepted, prompt)).toBe(false));

  it.each([
    ['El precio sube todos los años', 'El precio sube cada año.', 'The price goes up every year.'],
    ['Practico cada día', 'Practico todos los días.', 'I practice every day.'],
    ['Tengo miedo de las alturas', 'Tengo miedo a las alturas.', "I'm afraid of heights."],
    ['El banco está al lado del hotel', 'El banco está junto al hotel.', 'The bank is next to the hotel.'],
    ['La bahía es muy hermosa', 'La bahía es muy bonita.', 'The bay is very beautiful.'],
    ['El faro es muy antiguo', 'El faro es muy viejo.', 'The lighthouse is very old.'],
    ['Mi abuela lleva un rebozo', 'Mi abuela usa un rebozo.', 'My grandmother wears a rebozo.'],
    ['Hay ceniza sobre la mesa', 'Hay ceniza en la mesa.', 'There is ash on the table.'],
    ['Me dan miedo los rayos', 'Los rayos me dan miedo.', 'Lightning scares me.'],
    ['No me interesa la fama', 'La fama no me interesa.', "Fame doesn't interest me."],
    ['En el jardín hay un mapache', 'Hay un mapache en el jardín.', 'There is a raccoon in the garden.'],
    ['A las ocho empieza el programa', 'El programa empieza a las ocho.', 'The show starts at eight.'],
    ['Llora el bebé', 'El bebé llora.', 'The baby cries.'],
  ])('another way to say it: %s for %s', (typed, accepted, prompt) => expect(es(typed, accepted, prompt)).toBe(true));

  it.each([
    ['Mi abuelo es antiguo', 'Mi abuelo es viejo.', 'My grandfather is old.'],
    ['La bahía es muy hermosa', 'La bahía es muy bonita.', 'The bay is very nice.'],
    ['Hay un mapache sobre el jardín', 'Hay un mapache en el jardín.', 'There is a raccoon in the garden.'],
    ['Humano el cuerpo', 'El cuerpo humano.', 'The human body.'],
  ])('not the same: %s for %s', (typed, accepted, prompt) => expect(es(typed, accepted, prompt)).toBe(false));

  it('follows the strict accent setting', () => {
    expect(es('telefono nuevo', 'Teléfono nuevo.', 'New phone.', true)).toBe(false);
  });
});

describe('a missing apostrophe in English', () => {
  it.each([['Its OK.', "It's OK. / It's fine."], ['hes here', "He's here."], ['Well go tomorrow', "We'll go tomorrow."], ['were happy', "We're happy."]])(
    'is no mistake for a learner of Spanish: %s',
    (typed, accepted) => expect(checkTranslation(typed, accepted, 'en', 'x').ok).toBe(true),
  );
  it('is one for a learner of English', () => {
    expect(checkTranslation('were happy', "We're happy.", 'en', 'x', false, { own: false }).ok).toBe(false);
  });
  it('does not make another word right', () => {
    expect(checkTranslation('It OK', "It's OK.", 'en', 'x').ok).toBe(false);
  });
});
