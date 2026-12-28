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
    ['mi telefono es nuevo', 'Mi teléfono es nuevo.', 'My phone is new.'],
  ])('%s is right for %s', (typed, accepted, prompt) => expect(es(typed, accepted, prompt)).toBe(true));

  it.each([
    ['Tú bebo leche', 'Bebo leche.', 'I drink milk.'],
    ['Mi padre está cansada', 'Mi padre está cansado.', 'My father is tired.'],
    ['Ella es alto', 'Es alta.', "She's tall."],
    ['Quiero comer con la', 'Quiero comer con ella.', 'I want to eat with her.'],
    ['La casa es blanco', 'La casa es blanca.', 'The house is white.'],
    ['', 'Bebo leche.', 'I drink milk.'],
  ])('%s is wrong for %s', (typed, accepted, prompt) => expect(es(typed, accepted, prompt)).toBe(false));

  it('follows the strict accent setting', () => {
    expect(es('telefono nuevo', 'Teléfono nuevo.', 'New phone.', true)).toBe(false);
  });
});
