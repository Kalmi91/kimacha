// The accent key row sits on the Hungarian Words card before Check, and types the letter into the answer.
import { fireEvent, render } from '@testing-library/react-native';
import PcicCardView, { type PcicCardViewProps } from '../PcicCardView';
import { setLanguage } from '@/lib/i18n';
import type { Sm2Card } from '@/lib/sm2';

jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('@/lib/screenFeedback', () => ({ __esModule: true, default: () => null }));
jest.mock('../MistakesEntry', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/LevelPickerSheet', () => ({ __esModule: true, default: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const current: Sm2Card = { itemId: 'e1', state: 'new', step: 0, ease: 2.5, interval: 0, reps: 0, lapses: 0, due: '', lastReview: null, introducedAt: null };
const noop = () => {};
const asyncNoop = async () => {};
const props: PcicCardViewProps = {
  loading: false, level: 'B1', newOrder: [], dueRemaining: 0, newRemaining: 1, doneToday: 0, xpToday: 0,
  target: 'hu', sourceLang: 'es', dockLift: 0, kbHeight: 0, dockH: 0, languagePair: 'es→hu',
  current, currentItem: { id: 'e1', es: 'leer', en: 'read', kind: 'word', section: '', order: 1 },
  allLevelCards: [], allCards: new Map([[current.itemId, current]]), queue: [current], today: '2026-11-16',
  batchBase: { day: '', level: '', n: 0 }, answerText: 'olvas', promptSource: 'leer',
  grade: null, articlePick: '', typedAnswer: 'ol', cardSeq: 0, inputRef: { current: null },
  setLevelSheetOpen: noop, lastGraded: null, handleUndo: asyncNoop,
  introducedTodayByKind: { words: 0, sentences: 0 }, todayNewBudget: 0,
  askMoreNew: false, handleAskMoreNew: noop, handleDeclineMoreNew: noop, levelSheetOpen: false,
  openPlacement: noop, openLevelSettings: noop, handleSelectLevel: asyncNoop, strictAccents: false,
  setDockH: noop, sessionAnswered: 0, sessionNew: 0, sessionAgain: 0, handleMoreNew: noop,
  noteOpenFor: null, setNoteOpenFor: noop, setArticlePick: noop, setTypedAnswer: noop,
  handleCheck: asyncNoop, handleGrade: asyncNoop, handleDontLearn: asyncNoop,
  tired: false, showTired: false, handleTired: asyncNoop, parkedCards: [], progressQueue: [current],
  fatigueOffer: null, handleFatigueOfferAccept: asyncNoop, handleFatigueOfferDecline: asyncNoop,
};
beforeEach(() => setLanguage('en'));

it('shows the accent row for hu before Check and types the letter', () => {
  const setTypedAnswer = jest.fn();
  const view = render(<PcicCardView {...props} setTypedAnswer={setTypedAnswer} />);
  expect(view.getByTestId('accent-keys')).toBeTruthy();
  fireEvent.press(view.getByTestId('accent-key-0'));
  expect(setTypedAnswer).toHaveBeenCalledWith('olá');
});

it('has no accent row after Check', () => {
  const view = render(<PcicCardView {...props} grade={{ best: 'olvas', match: 'exact' }} />);
  expect(view.queryByTestId('accent-keys')).toBeNull();
});

it('has no accent row for es', () => {
  const view = render(<PcicCardView {...props} target="es" />);
  expect(view.queryByTestId('accent-keys')).toBeNull();
});
