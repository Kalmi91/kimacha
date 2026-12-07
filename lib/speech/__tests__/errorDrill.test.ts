// The speech drill engine (lib/speech/errorDrill.ts): repeat the model sentence, then say it again from memory (any listed answer is
// right); a wrong try gets the hint and "Repítelo", two wrong tries show the answer and move on. Pure logic, a small fixture drill.
import {
  MAX_TRIES,
  answerDrill,
  continueDrill,
  currentItem,
  judgeDrill,
  parseDrillRun,
  savedDrillRun,
  setDrillMode,
  skipDrill,
  startDrill,
  type Drill,
} from '@/lib/speech/errorDrill';

const drill: Drill = {
  id: 'fixture',
  target: 'es',
  title: 'En la cocina',
  items: [
    { id: 'a', word: 'el horno', meaning: { en: 'oven', hu: 'sütő', de: 'der Ofen' }, answers: ['Saco el pan del horno.'], hint: 'De + el = del.' },
    { id: 'b', word: 'la receta', meaning: { en: 'recipe', hu: 'recept', de: 'das Rezept' }, answers: ['Dime una receta de eso.', 'Dame una receta de eso.'], hint: 'Receta es femenino.' },
  ],
};

describe('judgeDrill', () => {
  it('the repeat step compares with the model sentence and reports a missing word', () => {
    const item = drill.items[1];
    const wrong = judgeDrill(item, 'repeat', 'dime receta de eso', {});
    expect(wrong.right).toBe(false);
    expect(wrong.words.filter((w) => !w.right).map((w) => w.word)).toEqual(['una']);
    expect(judgeDrill(item, 'repeat', 'Dime una receta de eso', {}).right).toBe(true);
    // the other listed answer is not the model: it is wrong while repeating
    expect(judgeDrill(item, 'repeat', 'Dame una receta de eso', {}).right).toBe(false);
  });

  it('the own step accepts any listed answer', () => {
    const item = drill.items[1];
    expect(judgeDrill(item, 'own', 'Dame una receta de eso', {}).right).toBe(true);
    expect(judgeDrill(item, 'own', 'Dime una receta de eso', {}).right).toBe(true);
    expect(judgeDrill(item, 'own', 'Dime un receta de eso', {}).right).toBe(false);
  });

  it('a recognizer without accents is right; typed with strict accents it is not', () => {
    const item = { ...drill.items[0], answers: ['Saco el pan del horno, más caliente.'] };
    expect(judgeDrill(item, 'own', 'saco el pan del horno mas caliente', {}).right).toBe(true);
    expect(judgeDrill(item, 'own', 'saco el pan del horno mas caliente', { strictAccents: true }).right).toBe(false);
  });
});

describe('the run', () => {
  it('starts on the first item, repeat step, nothing tried', () => {
    const run = startDrill(drill, 'type');
    expect(run).toMatchObject({ id: 'fixture', mode: 'type', index: 0, step: 'repeat', tries: 0, firstTry: 0, done: false });
    expect(currentItem(drill, run).id).toBe('a');
  });

  it('repeat right goes to the own turn; own right is "Bien." and Next moves to the next item', () => {
    let run = startDrill(drill, 'type');
    run = answerDrill(run, drill, true);
    expect(run).toMatchObject({ index: 0, step: 'own', tries: 0 });
    run = answerDrill(run, drill, true);
    expect(run).toMatchObject({ index: 0, step: 'right', firstTry: 1 });
    run = continueDrill(run, drill);
    expect(run).toMatchObject({ index: 1, step: 'repeat', tries: 0, firstTry: 1, done: false });
    expect(currentItem(drill, run).id).toBe('b');
  });

  it('a wrong try stays on the step with one more try; two wrong tries on the own turn show the answer, then Next moves on without a point', () => {
    let run = answerDrill(startDrill(drill, 'type'), drill, true);
    run = answerDrill(run, drill, false);
    expect(run).toMatchObject({ step: 'own', tries: 1 });
    run = answerDrill(run, drill, false);
    expect(run).toMatchObject({ step: 'shown', tries: MAX_TRIES });
    run = continueDrill(run, drill);
    expect(run).toMatchObject({ index: 1, step: 'repeat', tries: 0, firstTry: 0 });
  });

  it('an own turn right on the second try is right but gives no first-try point', () => {
    let run = answerDrill(startDrill(drill, 'type'), drill, true);
    run = answerDrill(run, drill, false);
    run = answerDrill(run, drill, true);
    expect(run).toMatchObject({ step: 'right', firstTry: 0 });
  });

  it('two wrong repeats let Next lead on to the own turn (the model stays visible while repeating)', () => {
    let run = startDrill(drill, 'type');
    run = answerDrill(run, drill, false);
    expect(continueDrill(run, drill)).toEqual(run);
    run = answerDrill(run, drill, false);
    expect(continueDrill(run, drill)).toMatchObject({ index: 0, step: 'own', tries: 0 });
  });

  it('Skip leaves the item without a point; after the last item the drill is done', () => {
    let run = skipDrill(startDrill(drill, 'type'), drill);
    expect(run).toMatchObject({ index: 1, step: 'repeat', firstTry: 0, done: false });
    run = answerDrill(answerDrill(run, drill, true), drill, true);
    run = continueDrill(run, drill);
    expect(run).toMatchObject({ done: true, firstTry: 1 });
    // a finished run does not change
    expect(answerDrill(run, drill, true)).toEqual(run);
    expect(skipDrill(run, drill)).toEqual(run);
  });

  it('the way of answering changes the run only', () => {
    const run = startDrill(drill, 'voice');
    expect(setDrillMode(run, 'type')).toEqual({ ...run, mode: 'type' });
    expect(setDrillMode(run, 'voice')).toBe(run);
  });
});

describe('saving', () => {
  it('a saved run comes back as it was', () => {
    let run = answerDrill(startDrill(drill, 'type'), drill, true);
    run = answerDrill(run, drill, false);
    expect(parseDrillRun(JSON.parse(JSON.stringify(savedDrillRun(run))), drill)).toEqual(run);
  });

  it('a broken, foreign or out-of-range run is dropped', () => {
    const run = startDrill(drill, 'type');
    const saved = savedDrillRun(run) as Record<string, unknown>;
    for (const bad of [null, 'x', {}, { ...saved, v: 2 }, { ...saved, id: 'other' }, { ...saved, index: 9 }, { ...saved, step: 'nope' }, { ...saved, tries: -1 }, { ...saved, mode: 'x' }]) {
      expect(parseDrillRun(bad, drill)).toBeNull();
    }
  });
});
