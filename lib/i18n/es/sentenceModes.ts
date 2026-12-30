// The two modes of the Sentences tab (components/sentences/SentenceModes.tsx).
import type en from '../en/sentenceModes';

const es: typeof en = {
  sentenceModes: {
    stream: 'Frases',
    talk: 'Conversación',
    modesLabel: 'Práctica de frases',
    typeEs: 'Escribe aquí en español',
    typeEn: 'Escribe aquí en inglés',
    typeHu: 'Escribe aquí en húngaro',
    typeDe: 'Escribe aquí en alemán',
    answerEs: 'Responde en español',
    answerHu: 'Responde en húngaro',
    answerDe: 'Responde en alemán',
    answerEn: 'Responde en inglés',
    newWord: 'Palabra nueva',
    again: 'Ahora viene una frase parecida con la palabra que fallaste',
    sameAgain: 'Ahora viene la misma frase otra vez',
    score: (right: number, all: number) => `${right} de ${all} respuestas correctas`,
    review: 'Repaso',
    forTalk: 'Para la próxima conversación',
    today: (n: number) => (n === 1 ? 'Hoy 1 frase correcta' : `Hoy ${n} frases correctas`),
    slip: (words: string) => `Solo es un descuido, cuenta. Se escribe: ${words}`,
    // shown when the two forms were mixed up (lib/sentenceGrammar.ts)
    rules: {
      'ser-estar': 'soy, es: quién o cómo es alguien. estoy, está: dónde o cómo está ahora.',
      'hay-estar': 'hay: existe algo. está: dónde se encuentra algo concreto.',
      'tener-estar': 'tengo: hambre, sed, frío, sueño, edad. estoy: cómo te sientes ahora (cansado, triste).',
      'muy-mucho': 'muy va con un adjetivo o adverbio (muy grande). mucho va con un sustantivo o un verbo (mucho trabajo, trabajo mucho).',
      'gusta-gustan': 'gusta: una cosa o una actividad. gustan: varias cosas.',
      'por-para': 'por: causa, cambio, a través de un lugar. para: finalidad, destinatario, plazo.',
      'saber-conocer': 'sé: un dato o algo que puedes hacer. conozco: una persona, un lugar o una cosa.',
      'personal-a': 'Delante de una persona va a (veo a Ana), delante de una cosa no (veo la casa).',
      'pasado': 'comí: pasó una vez y terminó. comía: era costumbre o estaba pasando.',
      'ban-ba': '-ban, -ben: dónde está algo. -ba, -be: adónde va.',
      'van-nincs': 'van: hay, está. nincs: no hay, no está (nunca "nem van").',
      'ok-om': '-ok, -ek, -ök: algo en general (kérek egy kávét). -om, -em, -öm: algo concreto (kérem a kávét).',
      'der-die-das': 'El artículo es parte de la palabra: apréndelo junto con el sustantivo.',
      'nicht-kein': 'kein va delante de un sustantivo sin artículo o con ein. nicht va con todo lo demás.',
      'dem-den': 'im, auf dem: dónde está algo. ins, auf den: adónde va.',
      'a-an': 'an delante de un sonido vocálico (an apple), a delante de los demás (a dog).',
      'do-does': 'does va con he, she e it, do con los demás.',
      'in-on-at': 'in: dentro, mes, año. on: sobre algo, día. at: un punto, la hora.',
    },
    talkDone: 'La conversación terminó',
    nextTalk: 'Otra conversación',
    empty: 'Todavía no hay con qué practicar. Primero aprende algunas palabras',
  },
};

export default es;
