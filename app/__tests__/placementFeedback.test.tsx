// The feedback button is on every part of the placement test, and the
// card id says which part it is (placement:<part>). Pattern: placement.test.tsx.


jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), replace: jest.fn(), push: jest.fn() }),
}));

jest.mock('@/components/FeedbackModal', () => {
  const { Text } = require('react-native');
  return {
    __esModule: true,
    default: (p: { currentCard: string; languagePair: string; level: string }) => (
      <Text testID="fb-card">{`${p.currentCard} | ${p.languagePair} | ${p.level}`}</Text>
    ),
  };
});

// At odd positions grammar, otherwise a word question (as in placement.test.tsx).
jest.mock('@/lib/exam/placementQuestions', () => ({
  ...jest.requireActual('@/lib/exam/placementQuestions'),
  buildPlacementQuestion: (input: { level: string; position: number; used: Set<string> }) =>
    input.position % 2 === 1
      ? { kind: 'gap', level: input.level, topicId: 'presente-regular', itemId: `g${input.used.size}`, sentence: 'Yo ___ español.', options: ['hablo', 'hablas', 'habla'], correctIndex: 0 }
      : { kind: 'word', level: input.level, itemId: `o${100 + input.used.size}`, word: 'la ventana', options: ['the window', 'the door', 'the wall', 'the roof'], correctIndex: 0 },
}));

jest.mock('@/lib/exam/placementTyping', () => ({
  ...jest.requireActual('@/lib/exam/placementTyping'),
  buildTypingQuestions: () => ['gyönyörű', 'bögre', 'szék', 'víz', 'kávé'].map((answer, i) => ({ itemId: `t${i}`, prompt: `meaning ${i}`, answer })),
}));

import { fireEvent, render } from '@testing-library/react-native';

import { setPcicTarget } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { LearnerProvider, LearnerStore } from '@/lib/learner';
import PlacementScreen from '../placement';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);

const flush = makeFlush(8);

describe('Placement test: feedback button on every part', () => {
  it('word question, grammar question, exit, result: all with their own identifier', async () => {
    const s = render(<PlacementScreen />);
    await flush();
    const card = () => s.getByTestId('fb-card').props.children as string;
    const press = async (id: string) => {
      fireEvent.press(s.getByTestId(id));
      await flush();
    };

    expect(card()).toBe('placement:q1:word | en→es | A2');
    await press('placement-option-0');
    expect(card()).toBe('placement:q2:gap | en→es | A2');
    await press('placement-close');
    expect(card()).toBe('placement:leave | en→es | A2');
    await press('placement-keep-going');
    expect(card()).toMatch(/^placement:q2:gap /);
    // Goes through the questions (with correct answers) until the result page appears.
    for (let n = 0; n < 40 && s.queryByTestId('placement-dont-know'); n++) await press('placement-option-0');
    expect(s.getByTestId('placement-result')).toBeTruthy();
    expect(card()).toMatch(/^placement:result \| en→es \| /);
    s.unmount();
  });
});

describe('Placement test: feedback button on the typing round (Hungarian B2/C1)', () => {
  afterAll(() => setPcicTarget('es'));

  it('the typing part has its own identifier, counting from t1', async () => {
    setPcicTarget('hu', 'en');
    await getDb().setOnboarding('en', 'hu');
    const store = new LearnerStore();
    await store.refresh(['direction']);
    const s = render(
      <LearnerProvider store={store}>
        <PlacementScreen />
      </LearnerProvider>,
    );
    await flush();
    // 15 right answers place the learner at B2, then the typing round starts.
    for (let n = 0; n < 40 && s.queryByTestId('placement-dont-know'); n++) {
      fireEvent.press(s.getByTestId(n < 15 ? 'placement-option-0' : 'placement-dont-know'));
      await flush();
    }
    expect(s.getByTestId('exam-input')).toBeTruthy();
    expect(s.getByTestId('fb-card').props.children).toMatch(/^placement:t1:word \| en→hu \| /);
    fireEvent.press(s.getByTestId('exam-dont-know'));
    await flush();
    expect(s.getByTestId('fb-card').props.children).toMatch(/^placement:t2:word /);
    s.unmount();
  });
});
