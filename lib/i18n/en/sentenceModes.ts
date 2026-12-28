// The two modes of the Sentences tab for Spanish A1 and A2 (components/sentences/SentenceModes.tsx).
export default {
  sentenceModes: {
    grow: 'Growing sentence',
    talk: 'Conversation',
    modesLabel: 'Sentence practice',
    writeEs: 'Write it in Spanish',
    writeEn: 'Write it in English',
    anaSays: 'What does Ana say?',
    answerEs: 'Answer in Spanish',
    wordOf: (n: number, total: number) => `Word ${n} of ${total}`,
    words: (n: number) => (n === 1 ? '1 word' : `${n} words`),
    soon: 'Coming up next',
    newWord: 'New word',
    again: 'Next comes a similar sentence with the word you missed',
    score: (right: number, all: number) => `${right} of ${all} answers right`,
    length: (n: number) => `You are at sentences of ${n} words now`,
    growDone: 'Round done',
    talkDone: 'The conversation is over',
    nextTalk: 'Next conversation',
    more: 'More sentences',
    empty: 'Nothing to build from yet. Learn a few words first',
  },
};
