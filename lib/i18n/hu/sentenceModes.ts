// The two modes of the Sentences tab for Spanish A1 and A2 (components/sentences/SentenceModes.tsx).
import type en from '../en/sentenceModes';

const hu: typeof en = {
  sentenceModes: {
    grow: 'Növő mondat',
    talk: 'Beszélgetés',
    modesLabel: 'Mondatgyakorlás',
    writeEs: 'Írd le spanyolul',
    writeEn: 'Írd le angolul',
    anaSays: 'Mit mond Ana?',
    answerEs: 'Válaszolj spanyolul',
    wordOf: (n: number, total: number) => `${n}. szó a ${total}-ból`,
    words: (n: number) => `${n} szó`,
    soon: 'Ez következik',
    newWord: 'Új szó',
    again: 'Most egy hasonló mondat jön azzal a szóval, amit elrontottál',
    score: (right: number, all: number) => `${all} válaszból ${right} jó`,
    length: (n: number) => `Most ${n} szavas mondatoknál tartasz`,
    growDone: 'Kész a kör',
    talkDone: 'Vége a beszélgetésnek',
    nextTalk: 'Következő beszélgetés',
    more: 'Több mondat',
    empty: 'Még nincs miből mondatot építeni. Előbb tanulj meg néhány szót',
  },
};

export default hu;
