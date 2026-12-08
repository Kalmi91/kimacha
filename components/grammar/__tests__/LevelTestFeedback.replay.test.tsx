// The shared test feedback shows the replay button (level-test-speak) only when the screen passes `replay`; a press calls it and nothing else.

import { fireEvent, render, screen } from '@testing-library/react-native';

import LevelTestFeedback from '@/components/grammar/LevelTestFeedback';
import { buildLessonTest, type LessonTestQuestion } from '@/lib/grammar/lessonTest';
import { lessonFor } from '@/lib/grammar/syllabus';
import { ThemeProvider } from '@/lib/ThemeContext';
import { getDb } from '@/lib/database.web';

const od01 = (): LessonTestQuestion =>
  buildLessonTest(lessonFor('es', 'pronombres-od')!, { seed: 1, learnedLang: 'es', contentLang: 'en', size: 9999 }).find((q) => q.id === 'od-01')!;

describe.each(['brand', 'classic'] as const)('level-test-speak (%s palette)', (palette) => {
  beforeEach(async () => {
    await getDb().setGrammarPalette(palette);
  });
  const show = (extra: { replay?: () => void; ok?: boolean }) => {
    const onNext = jest.fn();
    render(
      <ThemeProvider>
        <LevelTestFeedback q={od01()} ok={extra.ok ?? true} given={extra.ok === false ? 'La' : undefined} onNext={onNext} replay={extra.replay} />
      </ThemeProvider>
    );
    return onNext;
  };

  it('is rendered when replay is passed, and a press calls it once without moving on', () => {
    const replay = jest.fn();
    const onNext = show({ replay });
    fireEvent.press(screen.getByTestId('level-test-speak'));
    expect(replay).toHaveBeenCalledTimes(1);
    expect(onNext).not.toHaveBeenCalled();
  });

  it('is rendered after a wrong answer too', () => {
    show({ replay: jest.fn(), ok: false });
    expect(screen.getByTestId('level-test-speak')).toBeTruthy();
  });

  it('is not rendered without replay', () => {
    show({});
    expect(screen.queryByTestId('level-test-speak')).toBeNull();
  });
});
