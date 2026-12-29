// The two modes of the Sentences tab (components/sentences/SentenceModes.tsx).
import type en from '../en/sentenceModes';

const es: typeof en = {
  sentenceModes: {
    grow: 'Frase que crece',
    talk: 'Conversación',
    modesLabel: 'Práctica de frases',
    writeEs: 'Escríbela en español',
    writeEn: 'Escríbela en inglés',
    writeHu: 'Escríbela en húngaro',
    writeDe: 'Escríbela en alemán',
    typeEs: 'Escribe aquí en español',
    typeEn: 'Escribe aquí en inglés',
    typeHu: 'Escribe aquí en húngaro',
    typeDe: 'Escribe aquí en alemán',
    partnerSays: (name: string) => `¿Qué dice ${name}?`,
    answerEs: 'Responde en español',
    answerHu: 'Responde en húngaro',
    answerDe: 'Responde en alemán',
    answerEn: 'Responde en inglés',
    words: (n: number) => (n === 1 ? '1 palabra' : `${n} palabras`),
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
