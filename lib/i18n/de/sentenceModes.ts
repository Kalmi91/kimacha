// The two modes of the Sentences tab (components/sentences/SentenceModes.tsx).
import type en from '../en/sentenceModes';

const de: typeof en = {
  sentenceModes: {
    grow: 'Wachsender Satz',
    talk: 'Gespräch',
    modesLabel: 'Satzübung',
    typeEs: 'Schreib den Satz auf Spanisch',
    typeEn: 'Schreib den Satz auf Englisch',
    typeHu: 'Schreib den Satz auf Ungarisch',
    typeDe: 'Schreib den Satz auf Deutsch',
    answerEs: 'Antworte auf Spanisch',
    answerHu: 'Antworte auf Ungarisch',
    answerDe: 'Antworte auf Deutsch',
    answerEn: 'Antworte auf Englisch',
    words: (n: number) => (n === 1 ? '1 Wort' : `${n} Wörter`),
    newWord: 'Neues Wort',
    again: 'Jetzt kommt ein ähnlicher Satz mit dem Wort, das falsch war',
    sameAgain: 'Jetzt kommt derselbe Satz noch einmal',
    score: (right: number, all: number) => `${right} von ${all} Antworten richtig`,
    length: (n: number) => `Du bist jetzt bei Sätzen mit ${n} Wörtern`,
    growDone: 'Runde fertig',
    talkDone: 'Das Gespräch ist zu Ende',
    nextTalk: 'Nächstes Gespräch',
    more: 'Mehr Sätze',
    empty: 'Noch nichts zum Üben da. Lerne zuerst ein paar Wörter',
  },
};

export default de;
