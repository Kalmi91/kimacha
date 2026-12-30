// The "that word is right too" notice on the Learn word card.
import { render } from '@testing-library/react-native';
import { Platform } from 'react-native';
import PcicCardView, { type PcicCardViewProps } from '../PcicCardView';
import { setLanguage, t } from '@/lib/i18n';
import type { Sm2Card } from '@/lib/sm2';

jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('@/lib/screenFeedback', () => ({ __esModule: true, default: () => null }));
jest.mock('../MistakesEntry', () => ({ __esModule: true, default: () => null }));
jest.mock('../BadgeRow', () => ({ __esModule: true, default: () => null })); // measures with the DOM on the web
jest.mock('@/components/LevelPickerSheet', () => ({ __esModule: true, default: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
let mockWindow = { width: 411, height: 914, scale: 1, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));
const mockAboveKeys = jest.fn();
jest.mock('../useAnswerAboveKeys', () => {
  const actual = jest.requireActual('../useAnswerAboveKeys');
  return {
    useAnswerAboveKeys: (...args: unknown[]) => {
      mockAboveKeys(...args);
      return actual.useAnswerAboveKeys(...args);
    },
  };
});

const current: Sm2Card = { itemId: 'h1', state: 'new', step: 0, ease: 2.5, interval: 0, reps: 0, lapses: 0, due: '', lastReview: null, introducedAt: null };
const noop = () => {};
const asyncNoop = async () => {};
const props: PcicCardViewProps = {
  loading: false, level: 'B1', newOrder: [], dueRemaining: 0, newRemaining: 1, doneToday: 0, xpToday: 0,
  target: 'hu', sourceLang: 'en', dockLift: 0, kbHeight: 0, dockH: 0, languagePair: 'en→hu',
  current, currentItem: { id: 'h1', es: 'confiar', en: 'to trust', hu: 'bízik', kind: 'word', section: '', order: 1 },
  allLevelCards: [], allCards: new Map([[current.itemId, current]]), queue: [current], today: '2026-11-16',
  batchBase: { day: '', level: '', n: 0 }, answerText: 'bízik', promptSource: 'to trust',
  grade: null, articlePick: '', typedAnswer: '', cardSeq: 0, inputRef: { current: null },
  setLevelSheetOpen: noop, lastGraded: null, handleUndo: asyncNoop,
  introducedTodayByKind: { words: 0, sentences: 0 }, todayNewBudget: 0,
  askMoreNew: false, handleAskMoreNew: noop, handleDeclineMoreNew: noop, levelSheetOpen: false,
  examRow: [], openPlacement: noop, handleSelectLevel: asyncNoop, strictAccents: false,
  setDockH: noop, sessionAnswered: 0, sessionNew: 0, sessionAgain: 0, handleMoreNew: noop,
  noteOpenFor: null, setNoteOpenFor: noop, setArticlePick: noop, setTypedAnswer: noop,
  handleCheck: asyncNoop, handleGrade: asyncNoop, handleDontLearn: asyncNoop,
  tired: false, showTired: false, handleTired: asyncNoop, parkedCards: [], progressQueue: [current],
  fatigueOffer: null, handleFatigueOfferAccept: asyncNoop, handleFatigueOfferDecline: asyncNoop,
};
beforeEach(() => setLanguage('en'));

it('shows the notice with the other word', () => {
  const view = render(<PcicCardView {...props} otherWord="megbízik" />);
  expect(view.getByTestId('learn-other-word')).toHaveTextContent(t().pcic.otherWordToo('megbízik'));
});

it('says that the dictionary form is asked when the word itself was typed in another form', () => {
  const view = render(<PcicCardView {...props} otherWord="bízni" otherWordIsForm />);
  expect(view.getByTestId('learn-other-word')).toHaveTextContent(t().pcic.otherFormToo('bízni'));
});

it('has no notice without another word, nor after Check', () => {
  const view = render(<PcicCardView {...props} />);
  expect(view.queryByTestId('learn-other-word')).toBeNull();
  view.rerender(<PcicCardView {...props} otherWord="megbízik" grade={{ best: 'bízik', match: 'exact' }} />);
  expect(view.queryByTestId('learn-other-word')).toBeNull();
});

it('asks for the field to be kept above the keys while the notice is on the card', () => {
  const view = render(<PcicCardView {...props} />);
  expect(mockAboveKeys.mock.lastCall?.[5]).toBe(false);
  view.rerender(<PcicCardView {...props} otherWord="megbízik" />);
  expect(mockAboveKeys.mock.lastCall?.[5]).toBe(true);
  view.rerender(<PcicCardView {...props} otherWord="megbízik" grade={{ best: 'bízik', match: 'exact' }} />);
  expect(mockAboveKeys.mock.lastCall?.[5]).toBe(false);
});

it('shows the notice in place of the answer hint', () => {
  const verb = { ...props, currentItem: { ...props.currentItem!, pos: 'verb' as const } };
  const view = render(<PcicCardView {...verb} />);
  expect(view.queryByTestId('learn-answer-hint')).not.toBeNull();
  view.rerender(<PcicCardView {...verb} otherWord="megbízik" />);
  expect(view.queryByTestId('learn-answer-hint')).toBeNull();
});

it('puts the notice before the field on a short Android window', () => {
  const os = jest.replaceProperty(Platform, 'OS', 'android');
  mockWindow = { ...mockWindow, height: 600 };
  const view = render(<PcicCardView {...props} otherWord="megbízik" />);
  const tree = JSON.stringify(view.toJSON());
  const note = tree.indexOf('learn-other-word');
  const field = tree.indexOf(t().card.typeIn('hu'));
  os.restore();
  mockWindow = { ...mockWindow, height: 914 };
  expect(note).toBeGreaterThan(-1);
  expect(field).toBeGreaterThan(note);
});

it.each([[600, 'otherWordTooShort'], [914, 'otherWordToo']] as const)('picks the text for an Android window of height %i', (height, key) => {
  const os = jest.replaceProperty(Platform, 'OS', 'android');
  mockWindow = { ...mockWindow, height };
  const view = render(<PcicCardView {...props} otherWord="megbízik" />);
  os.restore();
  mockWindow = { ...mockWindow, height: 914 };
  expect(view.getByTestId('learn-other-word')).toHaveTextContent(t().pcic[key]('megbízik'));
});

// Enter must not blur the field on a card that can show the notice: Android would hide the keyboard with it.
it.each([
  ['android', 'hu', 'word', 'submit'],
  ['android', 'hu', 'sentence', undefined],
  ['android', 'de', 'word', undefined],
  ['web', 'hu', 'word', undefined],
] as const)('submit behavior on %s, target %s, %s card: %s', (platform, target, kind, expected) => {
  const os = jest.replaceProperty(Platform, 'OS', platform);
  const view = render(<PcicCardView {...props} target={target} currentItem={{ ...props.currentItem!, kind }} />);
  os.restore();
  expect(view.getByPlaceholderText(t().card.typeIn(target)).props.submitBehavior).toBe(expected);
});

describe('the difference after the answer', () => {
  const card: PcicCardViewProps = {
    ...props, target: 'es', languagePair: 'en→es', current: { ...current, itemId: 'o870' }, currentItem: { id: 'o870', es: 'fuera', en: 'outside', kind: 'word', section: '', order: 1 } as PcicCardViewProps['currentItem'],
    answerText: 'fuera', promptSource: 'outside', typedAnswer: 'fuera', grade: { best: 'fuera', match: 'exact' }, nextGrade: 'good',
  } as PcicCardViewProps;

  it('explains the asked word and the other right word typed before it', () => {
    const view = render(<PcicCardView {...card} otherWords={['afuera']} />);
    expect(view.getByTestId('word-difference')).toHaveTextContent(new RegExp(`^${t().pcic.differenceTitle}`));
    const lines = view.getAllByTestId('word-difference-line');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toHaveTextContent(/^fuera = /);
    expect(lines[1]).toHaveTextContent(/^afuera = /);
  });

  it('is not there when no other word was typed', () => {
    expect(render(<PcicCardView {...card} />).queryByTestId('word-difference')).toBeNull();
  });
});
