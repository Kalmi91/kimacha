// The two modes of the Sentences tab at A1 and A2 of Spanish and Hungarian (components/sentences/SentenceModes.tsx).
import type en from '../en/sentenceModes';

const es: typeof en = {
  sentenceModes: {
    grow: 'Frase que crece',
    talk: 'Conversación',
    modesLabel: 'Práctica de frases',
    writeEs: 'Escríbela en español',
    writeEn: 'Escríbela en inglés',
    writeHu: 'Escríbela en húngaro',
    partnerSays: (name: string) => `¿Qué dice ${name}?`,
    answerEs: 'Responde en español',
    answerHu: 'Responde en húngaro',
    wordOf: (n: number, total: number) => `Palabra ${n} de ${total}`,
    words: (n: number) => (n === 1 ? '1 palabra' : `${n} palabras`),
    soon: 'Viene pronto',
    newWord: 'Palabra nueva',
    again: 'Ahora viene una frase parecida con la palabra que fallaste',
    sameAgain: 'Ahora viene la misma frase otra vez',
    score: (right: number, all: number) => `${right} de ${all} respuestas correctas`,
    length: (n: number) => `Ahora vas con frases de ${n} palabras`,
    growDone: 'Ronda terminada',
    talkDone: 'La conversación terminó',
    nextTalk: 'Otra conversación',
    more: 'Más frases',
    empty: 'Todavía no hay con qué practicar. Primero aprende algunas palabras',
  },
};

export default es;
