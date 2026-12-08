// after a gap-choice task the learner can replay the spoken (filled-in, correct) sentence:
// `choice-speak` exists only in the answered state, in both skins, in every learned language.

jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

import { fireEvent, render, screen } from '@testing-library/react-native';

import GrammarDrill from '../grammar/GrammarDrill';
import type { LessonV2 } from '@/lib/grammar/lessonTypes';
import { getDb } from '@/lib/database';

const speech = require('@/lib/speech') as { speak: jest.Mock };

const makeLesson = (sentence: string, options: string[]): LessonV2 => ({
  schema: 2,
  topic: 'replay-test',
  level: 'A1',
  title: { en: 't', es: 't' },
  body: [],
  speak: { en: 'e', es: 's' },
  items: [
    {
      id: 'gap-1',
      sentence,
      options,
      correct: 0,
      why: { en: 'why', es: 'w' },
      wrong: { [options[1]]: { en: 'no' }, [options[2]]: { en: 'no' } },
      examples: [],
    },
  ],
});

const es = makeLesson('Yo ___ estudiante.', ['soy', 'estoy', 'eres']);
const hu = makeLesson('A ___ piros.', ['sapka', 'szapka', 'csapka']);

describe.each(['brand', 'classic'] as const)('GrammarDrill choice replay (%s skin)', (palette) => {
  beforeEach(async () => {
    await getDb().setGrammarPalette(palette);
    speech.speak.mockClear();
  });

  const open = (lesson: LessonV2, lang: string) =>
    render(<GrammarDrill topic={lesson} learnedLang={lang} contentLang="en" onFinish={jest.fn()} />);

  it('is not shown before the answer', () => {
    open(es, 'es');
    expect(screen.queryByTestId('choice-speak')).toBeNull();
  });

  it('after a right answer it replays the filled sentence, any number of times', () => {
    open(es, 'es');
    fireEvent.press(screen.getByText('soy'));
    speech.speak.mockClear();
    fireEvent.press(screen.getByTestId('choice-speak'));
    expect(speech.speak).toHaveBeenCalledTimes(1);
    expect(speech.speak).toHaveBeenCalledWith('Yo soy estudiante.', 'es-MX');
    fireEvent.press(screen.getByTestId('choice-speak'));
    expect(speech.speak).toHaveBeenCalledTimes(2);
  });

  it('after a wrong answer it speaks the CORRECT option, not the chosen one', () => {
    open(es, 'es');
    fireEvent.press(screen.getByText('estoy'));
    speech.speak.mockClear();
    fireEvent.press(screen.getByTestId('choice-speak'));
    expect(speech.speak).toHaveBeenCalledTimes(1);
    expect(speech.speak).toHaveBeenCalledWith('Yo soy estudiante.', 'es-MX');
    fireEvent.press(screen.getByTestId('choice-speak'));
    expect(speech.speak).toHaveBeenCalledTimes(2);
  });

  it('a Hungarian item speaks in Hungarian', () => {
    open(hu, 'hu');
    fireEvent.press(screen.getByText('csapka')); // wrong
    speech.speak.mockClear();
    fireEvent.press(screen.getByTestId('choice-speak'));
    expect(speech.speak).toHaveBeenCalledWith('A sapka piros.', 'hu-HU');
  });
});
