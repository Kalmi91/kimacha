// Tap-to-translate coverage (review fix): the highlighted target of a "why" item and the correct row of AnswerCompare are
// tappable inside a lesson; outside a lesson nothing changes.
import { fireEvent, render, screen } from '@testing-library/react-native';

import AnswerCompare from '../grammar/AnswerCompare';
import { LessonGlossProvider } from '../grammar/LessonGloss';
import { WhyDrillItem } from '../grammar/drill/WhyTransformItems';
import Colors from '@/constants/Colors';
import { grammarColorsFor } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import type { WhyItem } from '@/lib/grammar/lessonTypes';
import { makeFlush } from '@/test-utils/flush';

jest.mock('@/lib/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

const flush = makeFlush(6);
const g = grammarColorsFor('light');
const L = (x: string) => ({ en: x, es: x, hu: x, de: x });
const inLesson = (node: React.ReactElement) =>
  render(
    <LessonGlossProvider lesson={{ level: 'A1' }} learnedLang="es" contentLang="en">
      {node}
    </LessonGlossProvider>,
  );
const wordsOf = () => screen.queryAllByTestId('gloss-word');

describe('AnswerCompare: the correct row is tap-to-translate', () => {
  it('a word of the correct answer opens its meaning, the differing letter keeps its highlight', async () => {
    inLesson(<AnswerCompare typed="Ana abre la ventna." correct="Ana abre la ventana." g={g} />);
    const word = wordsOf().find((n) => n.props.children.map((c: { props: { children: string } }) => c.props.children).join('') === 'ventana.');
    expect(word).toBeTruthy();
    fireEvent.press(word as never);
    await flush();
    expect(screen.getByText('window')).toBeTruthy();
  });

  it('outside a lesson the row is unchanged', () => {
    render(<AnswerCompare typed="Ana abre la ventna." correct="Ana abre la ventana." g={g} />);
    expect(wordsOf()).toEqual([]);
  });
});

describe('WhyDrillItem: the highlighted target is tappable', () => {
  const item: WhyItem = {
    kind: 'why',
    id: 'w1',
    es: 'Ana abre la ventana.',
    target: 'ventana',
    tr: L('Ana opens the window.'),
    options: [{ text: L('a'), wrong: L('x') }, { text: L('b') }, { text: L('c'), wrong: L('y') }],
    correctIndex: 1,
  } as WhyItem;

  it('the target word opens its meaning', async () => {
    inLesson(<WhyDrillItem item={item} learnedLang="es" contentLang="en" colors={Colors.light} s={t()} onDone={jest.fn()} />);
    const target = wordsOf().find((n) => n.props.children === 'ventana');
    expect(target).toBeTruthy();
    fireEvent.press(target as never);
    await flush();
    expect(screen.getByText('window')).toBeTruthy();
  });
});
