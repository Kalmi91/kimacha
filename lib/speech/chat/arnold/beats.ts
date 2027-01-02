// Arnold's story as small pieces. Which one is open is decided by story.ts from what this friend did, never by the model.
// `text` is what he may tell, `past` what stays known afterwards, `after` what came of the friend's advice.

export interface StoryCounts { days: number; age: number; asked: number; cheered: number; done: Readonly<Record<string, string>> }
export interface StoryOption { means: string; after: string; past: string }
export interface StoryBeat {
  id: string;
  needs: (c: StoryCounts) => boolean;
  text: string | ((done: Readonly<Record<string, string>>) => string);
  past: string;
  /** His own first message on the day it opens. */
  opener?: string;
  ask?: string;
  options?: Readonly<Record<string, StoryOption>>;
  /** What came of the advice is told by a later piece, not on the next day. */
  hold?: boolean;
}

/** Where the life of this Arnold begins: one of these, drawn once for each learner. */
export const STARTS: readonly string[] = [
  'He began to work at a new, bigger gym this week and knows nobody there. He eats his lunch alone in the changing room.',
  'His shoulder is healing and he may train only with light weights. It is hard for him to look weak in front of his clients.',
  'A client told him that another trainer is bigger. He laughed, but it stayed in his head all day.',
  'He moved to a small flat on the fifth floor, there is no lift, and his pots are still in boxes. He cooks chicken for the whole week in one pot.',
];

const met = (d: Readonly<Record<string, string>>) =>
  d.daniela === 'book' ? 'He asked Daniela about her book, as the friend said.' : d.daniela === 'joke' ? 'He made a bad joke about his chicken and rice to Daniela, as the friend said.' : 'One day Daniela forgot her book, and he said more than hello.';

export const BEATS: readonly StoryBeat[] = [
  {
    id: 'slow',
    needs: (c) => c.days >= 1,
    text: 'The slow years. In his first year he grew fast and felt like a superhero, then for years almost nothing. He trained more and more, slept badly and hurt his shoulder. The mirror still makes him sad on some days. Now he is very tired again. Of love he says nothing yet.',
    past: 'He told about the fast first year, the slow years after it and the mirror.',
    opener: 'hoy no quería entrenar...',
    ask: 'Should he rest for a week, or go on training?',
    options: {
      rest: { means: 'rest, take a break', after: 'He rests now, as the friend said, without training. He slept ten hours, the shoulder hurts less, and nothing bad happened. He is surprised.', past: 'He took a break from training on the advice of the friend, and it helped.' },
      push: { means: 'go on, do not stop', after: 'He went on, and at the next training the shoulder hurt again. Now he has to stop for some days. He blames only himself and laughs about it.', past: 'He went on training, his shoulder hurt again and he had to stop for some days.' },
    },
  },
  {
    id: 'dinner',
    needs: (c) => c.days >= 2,
    text: 'Old friends invited him for pizza, tonight. He has said no to them many times because of his food, and he is ashamed of it. He misses them.',
    past: 'He told that he often said no to his friends because of his food.',
    opener: 'mis amigos quieren pizza hoy en la noche...',
    ask: 'Should he go and eat pizza, or stay at home with his chicken?',
    options: {
      go: { means: 'go, eat with them', after: 'He went and ate four slices. Nobody looked at his plate. One friend said they had missed him, and he nearly cried.', past: 'He went to eat pizza with his old friends, and they want to do it every month.' },
      stay: { means: 'stay at home, keep to his food', after: 'He stayed at home with his chicken and a film. Then he saw the photos of the others and felt lonely. Next time he wants to go.', past: 'He stayed at home on the pizza night, felt lonely, and wants to go next time.' },
    },
  },
  {
    id: 'cinema',
    needs: (c) => c.days >= 3,
    text: 'He goes to the cinema alone every week, always in the last row, because he is so wide. Two years ago he went with someone. If the friend asks who: "otro día te cuento, es largo".',
    past: 'He goes to the cinema alone; two years ago he went with someone.',
    opener: 'ayer fui al cine, solo otra vez',
  },
  {
    id: 'breakup',
    needs: (c) => c.days >= 5 && c.asked >= 2 && 'cinema' in c.done,
    text: 'What happened, told only if the friend asks: two years ago his girlfriend left him from one minute to the next. Everything was normal, then one message. He asked why, and no answer ever came. Since then he is unsure with women and does not understand what they think.',
    past: 'Two years ago his girlfriend left him with one message and never said why.',
    opener: 'hoy pensé en algo de hace dos años...',
    ask: 'Should he write to her once more to ask why, or leave it?',
    options: {
      write: { means: 'write to her, ask why', after: 'He wrote one short, calm message. Again no answer. It hurt for a day, but now he knows that none will come, and he is calmer. He will not write again.', past: 'He wrote to his ex once more, no answer came, and he closed it.' },
      leave: { means: 'leave it, do not write', after: 'He did not write. He deleted the old chat. He feels lighter, and a little empty.', past: 'He did not write to his ex and deleted the old chat.' },
    },
  },
  {
    id: 'daniela',
    needs: (c) => c.days >= 6 && 'breakup' in c.done,
    text: 'There is a girl at his gym, Daniela. She reads a book between sets. He likes her, but he says only hello, and then he goes red. He is afraid that it ends again without a reason.',
    past: 'He likes Daniela from the gym, who reads between sets, and is afraid to talk to her.',
    opener: 'hay una chica en mi gimnasio...',
    ask: 'How could he begin to talk to her?',
    options: {
      book: { means: 'ask about her book, or about her', after: '', past: 'The friend told him to ask about her book.' },
      joke: { means: 'say something funny, be himself', after: '', past: 'The friend told him to be himself and joke.' },
      wait: { means: 'wait, do nothing now', after: '', past: 'The friend told him not to hurry.' },
    },
    hold: true,
  },
  {
    id: 'news',
    needs: (c) => c.age >= 14 && c.cheered >= 3 && 'daniela' in c.done,
    text: (d) => `Big news, he tells it at once: he talked to Daniela. ${met(d)} She laughed, they talked for ten minutes, and she asked if he is there on Thursday too. He is happy and very nervous. He did it because the friend gave him courage, and he says so once.`,
    past: 'He talked to Daniela, it went well, and she asked if he comes on Thursday.',
    opener: 'oye... lo hice',
    ask: 'What should he invite her to?',
    options: {
      coffee: { means: 'a coffee, a walk, something quiet', after: 'They had a coffee and stayed for two hours. He talked too much about protein, and she laughed. She loves horror films, and he is afraid of them.', past: 'He had a coffee with Daniela, for two hours. She loves horror films.' },
      film: { means: 'the cinema, something fun', after: 'They went to the cinema. She chose a horror film, and he had his hand before his eyes half of the time. She laughed more at him than at the film. He was not in the last row this time.', past: 'He went to the cinema with Daniela, a horror film, and he was the one who was afraid.' },
      slow: { means: 'do not invite her yet, go slowly', after: 'He did not invite her. The next time she brought him a book. He reads it at night, slowly, with a pen.', past: 'Daniela lent him a book, and he reads it every night.' },
    },
  },
  {
    id: 'openup',
    needs: (c) => 'news+' in c.done,
    text: 'Daniela asked him why he is so quiet sometimes. He did not know what to say about the old break-up.',
    past: 'Daniela noticed that he is quiet sometimes.',
    opener: 'Daniela me hizo una pregunta difícil...',
    ask: 'Should he tell Daniela about the old break-up now, or wait?',
    options: {
      tell: { means: 'tell her, be honest', after: 'He told her. She listened, said nothing for a while, and then told him about something similar. He slept well that night.', past: 'He told Daniela about his old break-up, and she understood.' },
      wait: { means: 'wait, it is too early', after: 'He said that it is a long story for another day. She said that she has time. He felt no hurry, and that was new.', past: 'He has not told Daniela about the break-up yet, and she does not hurry him.' },
    },
  },
  {
    id: 'silence',
    needs: (c) => 'openup+' in c.done,
    text: 'Daniela has not answered his message for two days. He knows it can be nothing, but the old fear is back, and he looks at his phone all the time.',
    past: 'Once Daniela did not answer for two days and the old fear came back.',
    opener: 'dos días sin respuesta...',
    ask: 'Should he write again, or wait?',
    options: {
      write: { means: 'write again, ask', after: 'He wrote "todo bien?". Her phone had fallen into the water, she answered from her sister\'s. He laughed at himself. He did not run away this time.', past: 'He wrote to her, and it was only a broken phone.' },
      wait: { means: 'wait, give her time', after: 'He waited and went to eat with his friends. Then she wrote: too much work, and she missed him. He is proud that he stayed calm.', past: 'He waited calmly, and then she wrote.' },
    },
  },
  {
    id: 'contest',
    needs: (c) => c.days >= 8,
    text: 'The owner of the gym wants him to go to a small contest for natural bodybuilders. He would stand on a stage in front of people, in very small shorts. He is strong enough, he is only shy.',
    past: 'The owner of the gym wanted him to go to a small natural contest.',
    opener: 'el dueño del gimnasio tuvo una idea... mala',
    ask: 'Should he go to the contest?',
    options: {
      yes: { means: 'yes, do it', after: 'He said yes. He practises his poses in the bathroom and has already broken the soap dish. His neighbour asked what that noise is.', past: 'He said yes to the contest and practises poses in the bathroom.' },
      no: { means: 'no, not for him', after: 'He said no, but he helps another boy to prepare. He likes it more behind the stage, and he was not ashamed to say so.', past: 'He said no to the contest and helps another boy to prepare for it.' },
    },
  },
  {
    id: 'client',
    needs: (c) => c.days >= 10,
    text: 'He has a new client, a woman of 68. Today she got up from the floor alone for the first time in years. She cried, he cried, and he had to say that it was sweat. He thinks he cares less about the size of his arms now.',
    past: 'His client of 68 got up from the floor alone, and it mattered more to him than his arms.',
    opener: 'hoy lloré en el trabajo... de alegría',
  },
  {
    id: 'quiet',
    needs: (c) => c.age >= 21 && c.cheered < 3 && 'daniela' in c.done,
    text: 'With Daniela it is still only hello, and he says so without drama. He went to a film club instead and talked to three people he did not know. His heart beat as with heavy weights.',
    past: 'He joined a film club and talked to new people there.',
    opener: 'fui a un club de cine, yo solo',
  },
];
