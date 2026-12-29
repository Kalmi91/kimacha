// Tap-to-translate in a Hungarian grammar lesson (learned language hu): a word of the lesson's own level opens its meaning in the
// learner's language, a word of a lower level and a name have no tap target.
import { fireEvent, render } from '@testing-library/react-native';
import { Text } from '@/components/KText';
import type { Level } from '@/data/words';
import { GlossRuns, LessonGlossProvider } from '@/components/grammar/LessonGloss';
import { speak } from '@/lib/speech';
import { makeFlush } from '@/test-utils/flush';

jest.mock('@/lib/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

const flush = makeFlush(6);
const TEXT = 'Te tanár vagy, én diák vagyok. Kati otthon van.';

function show(text: string, level: Level, contentLang = 'en') {
  return render(
    <LessonGlossProvider lesson={{ level }} learnedLang="hu" contentLang={contentLang}>
      <Text>
        <GlossRuns text={text} />
      </Text>
    </LessonGlossProvider>,
  );
}

const tappable = (view: ReturnType<typeof show>): string[] => view.queryAllByTestId('gloss-word').map((n) => String(n.props.children));

describe('tap-to-translate in a hu lesson', () => {
  it('"tanár" (A1) is tappable in an A1 lesson and the bubble shows "the teacher"', async () => {
    const view = show(TEXT, 'A1');
    expect(tappable(view)).toContain('tanár');
    fireEvent.press(view.getByText('tanár'));
    await flush();
    expect(view.getByText('the teacher')).toBeTruthy();
  });

  it('the bubble speaks the learner\'s language (es, de)', async () => {
    const es = show(TEXT, 'A1', 'es');
    fireEvent.press(es.getByText('tanár'));
    await flush();
    expect(es.getByText('el profesor')).toBeTruthy();
    const de = show(TEXT, 'A1', 'de');
    fireEvent.press(de.getByText('tanár'));
    await flush();
    expect(de.getByText('der Lehrer')).toBeTruthy();
  });

  it.each([['alma', 'the apple'], ['ágy', 'the bed']])('the bubble shows and says "%s" without its article', async (word, meaning) => {
    const view = show(word, 'A1');
    fireEvent.press(view.getByTestId('gloss-word'));
    await flush();
    expect(view.getByText(meaning)).toBeTruthy();
    expect(view.queryByText(`az ${word}`)).toBeNull();
    fireEvent.press(view.getByTestId('gloss-speak'));
    expect(speak).toHaveBeenCalledWith(word, expect.anything());
  });

  it('an A1 word in an A2 lesson has no tap target', () => {
    expect(tappable(show(TEXT, 'A2')).filter((w) => /tanár|diák|otthon/.test(w))).toEqual([]);
  });

  it('a name has no tap target at any level', () => {
    for (const level of ['A1', 'A2', 'B1'] as const) expect(tappable(show(TEXT, level)).filter((w) => /Kati/.test(w))).toEqual([]);
  });

  it('a small function word is tappable in an A1 lesson only (és = and)', async () => {
    const a1 = show('Anna és Péter otthon vannak.', 'A1');
    fireEvent.press(a1.getByText('és'));
    await flush();
    expect(a1.getByText('and')).toBeTruthy();
    expect(tappable(show('Anna és Péter otthon vannak.', 'A2'))).not.toContain('és');
  });
});
