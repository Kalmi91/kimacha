// The two modes of the Sentences tab (components/sentences/SentenceModes.tsx).
import type en from '../en/sentenceModes';

const hu: typeof en = {
  sentenceModes: {
    grow: 'Növő mondat',
    talk: 'Beszélgetés',
    modesLabel: 'Mondatgyakorlás',
    writeEs: 'Írd le spanyolul',
    writeEn: 'Írd le angolul',
    writeHu: 'Írd le magyarul',
    writeDe: 'Írd le németül',
    typeEs: 'Írd ide a mondatot spanyolul',
    typeEn: 'Írd ide a mondatot angolul',
    typeHu: 'Írd ide a mondatot magyarul',
    typeDe: 'Írd ide a mondatot németül',
    partnerSays: (name: string) => `Mit mond ${name}?`,
    answerEs: 'Válaszolj spanyolul',
    answerHu: 'Válaszolj magyarul',
    answerDe: 'Válaszolj németül',
    answerEn: 'Válaszolj angolul',
    words: (n: number) => `${n} szó`,
    newWord: 'Új szó',
    again: 'Most egy hasonló mondat jön azzal a szóval, amit elrontottál',
    sameAgain: 'Most még egyszer ugyanaz a mondat jön',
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
