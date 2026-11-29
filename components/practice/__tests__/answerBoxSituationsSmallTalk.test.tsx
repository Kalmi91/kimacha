// Q5 (2026-11-27): Situations and Small talk show a right / wrong verdict in the shared AnswerFeedbackBox
// (testID `situations-feedback` / `smalltalk-feedback`). Mock pattern: SituationGame.test.tsx.

jest.mock('@/lib/speech', () => ({ ...require('@/test-utils/mocks').speechMock(), stop: jest.fn() }));
jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());
jest.mock('@/lib/buildFlavor', () => ({ IS_PLAY_BUILD: false, FEEDBACK_URL: 'https://example.test/feedback' }));

import { fireEvent, render, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import SituationGame from '@/components/practice/SituationGame';
import SmallTalkGame from '@/components/practice/SmallTalkGame';
import { getDb } from '@/lib/database';
import { setLanguage, t } from '@/lib/i18n';
import { SITUATIONS, SITUATIONS_MODE, savedSituation, startSituation, type SituationState } from '@/lib/practice/situations';
import { SMALLTALK_MODE, savedSmallTalk, smalltalkTopics, startSmallTalk } from '@/lib/practice/smalltalk';
import { saveResumeValue } from '@/lib/resumeStore';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const flush = makeFlush(20);
const FEEDBACK = () => t().feedback.button;

const family = SITUATIONS[0];
const EVERYTHING = new Set(family.words.flatMap((w) => w.forms.map((f) => f.toLowerCase())));
const at = (patch: Partial<SituationState>): SituationState => ({ ...startSituation(family, EVERYTHING, 11), ...patch });

const mountWith = async (node: React.ReactElement) => {
  const view = render(<ThemeProvider>{node}</ThemeProvider>);
  await flush();
  return view;
};
const toneOf = (view: { getByTestId: (id: string) => { props: { style?: unknown } } }, id: string) =>
  (StyleSheet.flatten(view.getByTestId(id).props.style as object) as { borderStyle?: string }).borderStyle;

beforeEach(async () => {
  await getDb().resetPcicCards();
  await getDb().setOnboarding('en', 'es');
  await saveResumeValue(getDb(), SITUATIONS_MODE, null);
  await saveResumeValue(getDb(), SMALLTALK_MODE, null);
});
afterEach(() => setLanguage('en'));

describe('Situations: the answer box', () => {
  const check = async (view: Awaited<ReturnType<typeof mountWith>>, text: string) => {
    fireEvent.press(view.getByTestId('situations-type'));
    await flush();
    fireEvent.changeText(view.getByTestId('situations-type-input'), text);
    fireEvent.press(view.getByTestId('situations-check'));
    await flush();
  };

  it('no box before the answer; a right typed answer shows the solid box with the badge and the heard line; the feedback button stays', async () => {
    await saveResumeValue(getDb(), SITUATIONS_MODE, savedSituation(at({ step: 'say', index: 0 })));
    const view = await mountWith(<SituationGame />);
    expect(view.queryByTestId('situations-feedback')).toBeNull();
    expect(view.getByLabelText(FEEDBACK())).toBeTruthy();
    const line = String(view.getByTestId('situations-line-text').props.children);
    await check(view, line);
    const box = view.getByTestId('situations-feedback');
    expect(within(box).getByTestId('situations-result')).toBeTruthy();
    expect(within(box).getByTestId('situations-heard')).toBeTruthy();
    expect(toneOf(view, 'situations-feedback')).toBe('solid');
    expect(view.getByLabelText(FEEDBACK())).toBeTruthy();
    view.unmount();
  });

  it('a wrong typed answer shows the dashed box with the badge and the heard line', async () => {
    await saveResumeValue(getDb(), SITUATIONS_MODE, savedSituation(at({ step: 'say', index: 0 })));
    const view = await mountWith(<SituationGame />);
    await check(view, 'zzz qqq');
    const box = view.getByTestId('situations-feedback');
    expect(within(box).getByTestId('situations-result')).toBeTruthy();
    expect(within(box).getByTestId('situations-heard')).toBeTruthy();
    expect(toneOf(view, 'situations-feedback')).toBe('dashed');
    view.unmount();
  });
});

describe('Small talk: the answer box', () => {
  const topic = () => smalltalkTopics('es')[0];
  const resumed = (right: boolean) => ({ ...startSmallTalk(topic(), 5), step: 'asks' as const, index: 0, done: true, right, pick: 0 });

  it('no box on an open question; the feedback button is there', async () => {
    await saveResumeValue(getDb(), SMALLTALK_MODE, savedSmallTalk({ ...startSmallTalk(topic(), 5), step: 'asks', index: 0 }));
    const view = await mountWith(<SmallTalkGame />);
    expect(view.getByTestId('smalltalk-question')).toBeTruthy();
    expect(view.queryByTestId('smalltalk-feedback')).toBeNull();
    expect(view.getByLabelText(FEEDBACK())).toBeTruthy();
    view.unmount();
  });

  it.each([
    [true, 'solid'],
    [false, 'dashed'],
  ])('a resumed answered question (right=%s): the badge is inside the %s box; the feedback button stays', async (right, tone) => {
    await saveResumeValue(getDb(), SMALLTALK_MODE, savedSmallTalk(resumed(right)));
    const view = await mountWith(<SmallTalkGame />);
    expect(within(view.getByTestId('smalltalk-feedback')).getByTestId('smalltalk-result')).toBeTruthy();
    expect(toneOf(view, 'smalltalk-feedback')).toBe(tone);
    expect(view.getByLabelText(FEEDBACK())).toBeTruthy();
    view.unmount();
  });
});
