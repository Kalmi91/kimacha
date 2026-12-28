// The two modes of the Sentences tab for Spanish A1 and A2 (components/sentences/SentenceModes.tsx).
import type en from '../en/sentenceModes';

const de: typeof en = {
  sentenceModes: {
    grow: 'Wachsender Satz',
    talk: 'Gespräch',
    modesLabel: 'Satzübung',
    writeEs: 'Schreib es auf Spanisch',
    writeEn: 'Schreib es auf Englisch',
    anaSays: 'Was sagt Ana?',
    answerEs: 'Antworte auf Spanisch',
    wordOf: (n: number, total: number) => `Wort ${n} von ${total}`,
    words: (n: number) => (n === 1 ? '1 Wort' : `${n} Wörter`),
    soon: 'Kommt als Nächstes',
    newWord: 'Neues Wort',
    again: 'Jetzt kommt ein ähnlicher Satz mit dem Wort, das falsch war',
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
