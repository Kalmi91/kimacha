// The "that word is right too" notice on the Learn word card.
import { render } from '@testing-library/react-native';
import PcicCardView, { type PcicCardViewProps } from '../PcicCardView';
import { setLanguage, t } from '@/lib/i18n';
import type { Sm2Card } from '@/lib/sm2';

jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('@/lib/screenFeedback', () => ({ __esModule: true, default: () => null }));
jest.mock('../MistakesEntry', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/LevelPickerSheet', () => ({ __esModule: true, default: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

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

it('has no notice without another word, nor after Check', () => {
  const view = render(<PcicCardView {...props} />);
  expect(view.queryByTestId('learn-other-word')).toBeNull();
  view.rerender(<PcicCardView {...props} otherWord="megbízik" grade={{ best: 'bízik', match: 'exact' }} />);
  expect(view.queryByTestId('learn-other-word')).toBeNull();
});
