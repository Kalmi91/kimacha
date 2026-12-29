// Tap-to-translate in a grammar lesson: only the words of the lesson's level are tappable (plus the words the lesson glosses);
// a lower-level word and a name render as plain text.
import { fireEvent, render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { Text } from '@/components/KText';
import { getOpenWords } from '@/data/openWords';
import type { Level } from '@/data/words';
import { GlossRuns, LessonGlossProvider } from '@/components/grammar/LessonGloss';
import { makeFlush } from '@/test-utils/flush';

jest.mock('@/lib/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

const flush = makeFlush(6);

function show(text: string, level: Level, glossary?: { word: string; gloss: Record<string, string> }[], contentLang = 'en') {
  return render(
    <LessonGlossProvider lesson={{ level, glossary }} learnedLang="es" contentLang={contentLang}>
      <Text>
        <GlossRuns text={text} />
      </Text>
    </LessonGlossProvider>,
  );
}

const tappableWords = (view: ReturnType<typeof show>): string[] =>
  view.queryAllByTestId('gloss-word').map((n) => String(n.props.children));

describe('tap-to-translate at the lesson level', () => {
  it('"la ventana" (A1) is tappable in an A1 lesson and the bubble shows "window"', async () => {
    const view = show('Ana abre la ventana.', 'A1');
    expect(tappableWords(view)).toContain('ventana.');
    fireEvent.press(view.getByText('ventana.'));
    await flush();
    expect(view.getByText('window')).toBeTruthy();
  });

  it('the bubble speaks the learner\'s language (hu, de)', async () => {
    const hu = show('la ventana', 'A1', undefined, 'hu');
    fireEvent.press(hu.getByText('ventana'));
    await flush();
    expect(hu.getByText('ablak')).toBeTruthy();
    const de = show('la ventana', 'A1', undefined, 'de');
    fireEvent.press(de.getByText('ventana'));
    await flush();
    expect(de.getByText('das Fenster')).toBeTruthy();
  });

  it('a word on a coloured ground (keepColor) takes the colour of the text around it', () => {
    const colorsOf = (keepColor: boolean) => {
      const view = render(
        <LessonGlossProvider lesson={{ level: 'A1', glossary: [{ word: 'ventana', gloss: { en: 'window' } }] }} learnedLang="es" contentLang="en">
          <Text>
            <GlossRuns keepColor={keepColor} text="la ventana" />
          </Text>
        </LessonGlossProvider>,
      );
      return view.getAllByTestId('gloss-word').map((n) => (StyleSheet.flatten(n.props.style) as { color?: string })?.color);
    };
    expect(colorsOf(false).some(Boolean)).toBe(true);
    expect(colorsOf(true).every((c) => c === undefined)).toBe(true);
  });

  it('an A1 word in an A2 lesson has no tap target', () => {
    const view = show('Ana abre la ventana.', 'A2');
    expect(tappableWords(view).filter((w) => /ventana/.test(w))).toEqual([]);
  });

  it('a name has no tap target at any level', () => {
    for (const level of ['A1', 'A2', 'B1'] as const) {
      const view = show('Ana abre la ventana.', level);
      expect(tappableWords(view).filter((w) => /Ana/.test(w))).toEqual([]);
    }
  });

  it('an A2 word is tappable in an A2 lesson, not in an A1 lesson, unless the lesson glosses it', async () => {
    const card = getOpenWords().find((w) => w.level === 'A2' && w.pos === 'noun' && /^el [a-záéíóúñ]+$/.test(w.es));
    expect(card).toBeTruthy();
    const word = card!.es.replace(/^el /, '');
    expect(tappableWords(show(`Veo el ${word}.`, 'A2'))).toContain(`${word}.`);
    expect(tappableWords(show(`Veo el ${word}.`, 'A1'))).not.toContain(`${word}.`);
    const glossed = show(`Veo el ${word}.`, 'A1', [{ word, gloss: { en: 'a glossed word' } }]);
    expect(tappableWords(glossed)).toContain(`${word}.`);
    fireEvent.press(glossed.getByText(`${word}.`));
    await flush();
    expect(glossed.getByText('a glossed word')).toBeTruthy();
  });

  it('outside a lesson provider the text stays plain', () => {
    const view = render(
      <Text>
        <GlossRuns text="la ventana" />
      </Text>,
    );
    expect(view.queryAllByTestId('gloss-word')).toEqual([]);
    expect(view.getByText('la ventana')).toBeTruthy();
  });
});
