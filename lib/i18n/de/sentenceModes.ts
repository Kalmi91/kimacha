// The two modes of the Sentences tab (components/sentences/SentenceModes.tsx).
import type en from '../en/sentenceModes';

const de: typeof en = {
  sentenceModes: {
    stream: 'Sätze',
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
    newWord: 'Neues Wort',
    again: 'Jetzt kommt ein ähnlicher Satz mit dem Wort, das falsch war',
    sameAgain: 'Jetzt kommt derselbe Satz noch einmal',
    score: (right: number, all: number) => `${right} von ${all} Antworten richtig`,
    review: 'Wiederholung',
    forTalk: 'Für das nächste Gespräch',
    today: (n: number) => (n === 1 ? 'Heute 1 richtiger Satz' : `Heute ${n} richtige Sätze`),
    slip: (words: string) => `Nur ein Tippfehler, das zählt. Richtig: ${words}`,
    // shown when the two forms were mixed up (lib/sentenceGrammar.ts)
    rules: {
      'ser-estar': 'soy, es: wer oder wie jemand ist. estoy, está: wo jemand ist oder wie es ihm gerade geht.',
      'hay-estar': 'hay: es gibt etwas. está: wo etwas Bestimmtes ist.',
      'tener-estar': 'tengo: Hunger, Durst, Kälte, Müdigkeit (sueño), Alter. estoy: wie du gerade bist (cansado, triste).',
      'muy-mucho': 'muy steht vor einem Adjektiv oder Adverb (muy grande). mucho steht bei einem Nomen oder Verb (mucho trabajo, trabajo mucho).',
      'gusta-gustan': 'gusta: eine Sache oder eine Tätigkeit. gustan: mehrere Sachen.',
      'por-para': 'por: Grund, Tausch, durch einen Ort. para: Ziel, für wen, Termin.',
      'saber-conocer': 'sé: eine Tatsache oder etwas, das du kannst. conozco: eine Person, ein Ort oder eine Sache.',
      'personal-a': 'Vor einer Person steht a (veo a Ana), vor einer Sache nicht (veo la casa).',
      'pasado': 'comí: es ist einmal passiert und vorbei. comía: es war früher so oder lief gerade.',
      'ban-ba': '-ban, -ben: wo etwas ist. -ba, -be: wohin es geht.',
      'van-nincs': 'van: es gibt, es ist da. nincs: die Verneinung (nie „nem van“).',
      'ok-om': '-ok, -ek, -ök: etwas allgemein (kérek egy kávét). -om, -em, -öm: etwas Bestimmtes (kérem a kávét).',
      'der-die-das': 'Der Artikel gehört zum Wort: Lern ihn mit dem Nomen zusammen.',
      'nicht-kein': 'kein steht vor einem Nomen ohne Artikel oder mit ein. nicht steht bei allem anderen.',
      'dem-den': 'im, auf dem: wo etwas ist. ins, auf den: wohin es geht.',
      'a-an': 'an vor einem Vokallaut (an apple), a vor den anderen (a dog).',
      'do-does': 'does steht bei he, she und it, do bei allen anderen.',
      'in-on-at': 'in: in etwas, Monat, Jahr. on: auf etwas, Tag. at: ein Punkt, Uhrzeit.',
    },
    talkDone: 'Das Gespräch ist zu Ende',
    nextTalk: 'Nächstes Gespräch',
    empty: 'Noch nichts zum Üben da. Lerne zuerst ein paar Wörter',
  },
};

export default de;
