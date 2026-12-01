// Hungarian other word orders in the cards: accepted with a "less common" note, same words in an unlisted order get a hint.
import { fireEvent, render } from '@testing-library/react-native';
import EasySentenceCard from '../EasySentenceCard';
import TypedSentenceCard from '../TypedSentenceCard';
import PcicRevealedAnswer from '../learn/PcicRevealedAnswer';
import Colors from '@/constants/Colors';
import type { PcicItem } from '@/data/pcic';
import { t } from '@/lib/i18n';
import type { Sm2Card } from '@/lib/sm2';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/data/sentences/order-hu.json', () => ({ 'Az e-mail fontos.': ['Fontos az e-mail.'], 'Megeszem az almát.': ['Az almát eszem meg.'] }));
jest.mock('@/lib/speech', () => ({ ...require('@/test-utils/mocks').speechMock(), stop: jest.fn() }));
jest.setTimeout(30000);

const HU = { sourceSentence: 'The e-mail is important.', targetSentence: 'Az e-mail fontos.', lang: 'hu' };

const typeAndCheck = (view: ReturnType<typeof render>, text: string) => {
  fireEvent.changeText(view.getByPlaceholderText('Type the sentence'), text);
  fireEvent.press(view.getByText(/Check/));
};

describe('TypedSentenceCard, Hungarian', () => {
  it('a listed other order is correct and names the usual one', () => {
    const view = render(<TypedSentenceCard {...HU} onResult={jest.fn()} />);
    typeAndCheck(view, 'Fontos az e-mail.');
    expect(view.getByText('Correct')).toBeTruthy();
    expect(view.getByTestId('sentence-alt-order-note').props.children).toContain('Az e-mail fontos.');
  });

  it('while listening the heard order is required: wrong, no note', () => {
    const view = render(<TypedSentenceCard {...HU} listening onResult={jest.fn()} />);
    typeAndCheck(view, 'Fontos az e-mail.');
    expect(view.getByText('Not quite')).toBeTruthy();
    expect(view.queryByTestId('sentence-alt-order-note')).toBeNull();
  });

  it('the same words in an unlisted order are wrong and show the report hint', () => {
    const view = render(<TypedSentenceCard {...HU} onResult={jest.fn()} />);
    typeAndCheck(view, 'Fontos e-mail az.');
    expect(view.getByText('Not quite')).toBeTruthy();
    expect(view.getByTestId('sentence-same-words-hint')).toBeTruthy();
    expect(view.queryByTestId('sentence-alt-order-note')).toBeNull();
  });

  it('Spanish is unchanged: no note', () => {
    const view = render(<TypedSentenceCard sourceSentence="The book." targetSentence="El libro." lang="es" onResult={jest.fn()} />);
    typeAndCheck(view, 'El libro.');
    expect(view.getByText('Correct')).toBeTruthy();
    expect(view.queryByTestId('sentence-alt-order-note')).toBeNull();
    expect(view.queryByTestId('sentence-same-words-hint')).toBeNull();
  });
});

describe('EasySentenceCard, accepted other order', () => {
  const props = {
    sourceSentence: 'The e-mail is important.',
    targetWords: ['az', 'e-mail', 'fontos'],
    acceptWords: [['fontos', 'az', 'e-mail']],
    trapWords: [],
    onResult: jest.fn(),
  };
  const build = (view: ReturnType<typeof render>, words: string[]) => {
    for (const w of words) fireEvent.press(view.getAllByText(w)[0]);
    fireEvent.press(view.getByText(/Check/));
  };

  it('the alternative build is correct and names the usual sentence', () => {
    const view = render(<EasySentenceCard {...props} altOrderUsual="Az e-mail fontos." />);
    build(view, ['fontos', 'az', 'e-mail']);
    expect(view.getByText('Correct')).toBeTruthy();
    expect(view.getByTestId('sentence-alt-order-note').props.children).toContain('Az e-mail fontos.');
  });

  it('the taught build is correct with no note', () => {
    const view = render(<EasySentenceCard {...props} altOrderUsual="Az e-mail fontos." />);
    build(view, ['az', 'e-mail', 'fontos']);
    expect(view.getByText('Correct')).toBeTruthy();
    expect(view.queryByTestId('sentence-alt-order-note')).toBeNull();
  });

  it('without altOrderUsual an acceptWords build is correct and silent', () => {
    const view = render(<EasySentenceCard {...props} />);
    build(view, ['fontos', 'az', 'e-mail']);
    expect(view.getByText('Correct')).toBeTruthy();
    expect(view.queryByTestId('sentence-alt-order-note')).toBeNull();
  });
});

describe('PcicRevealedAnswer, Hungarian order notes', () => {
  const item = { id: 'x-1', es: 'fontos', en: 'important', kind: 'sentence', section: 's', order: 1 } as PcicItem;
  const card: Sm2Card = {
    itemId: 'x-1', state: 'learning', step: 0, ease: 2.5, interval: 0, reps: 0, lapses: 0,
    due: '', lastReview: null, introducedAt: null,
  };
  const renderGrade = (grade: object, nextGrade: 'again' | 'good') =>
    render(
      <ThemeProvider>
        <PcicRevealedAnswer
          colors={Colors.light}
          s={t()}
          typedAnswer="Fontos az e-mail."
          grade={grade as never}
          nextGrade={nextGrade}
          current={card}
          currentItem={item}
          today="2026-10-01"
          target="hu"
          onGrade={() => {}}
        />
      </ThemeProvider>,
    );

  it('altOrder shows the usual sentence', async () => {
    const view = renderGrade({ match: 'exact', best: 'Az e-mail fontos.', altOrder: true }, 'good');
    await makeFlush(6)();
    expect(view.getByTestId('pcic-alt-order-note').props.children).toContain('Az e-mail fontos.');
    expect(view.queryByTestId('pcic-same-words-hint')).toBeNull();
  });

  it('sameWords shows the report hint', async () => {
    const view = renderGrade({ match: 'wrong', best: 'Az e-mail fontos.', sameWords: true }, 'again');
    await makeFlush(6)();
    expect(view.getByTestId('pcic-same-words-hint')).toBeTruthy();
    expect(view.queryByTestId('pcic-alt-order-note')).toBeNull();
  });
});
