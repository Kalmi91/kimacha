// The real conditional lesson through LessonBody (no stubs): the tap blocks show the sentence with the conditional form
// highlighted, and the tap-to-translate words of the sentence still open their bubble.
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';

import LessonBody from '../grammar/LessonBody';
import { LessonGlossProvider } from '../grammar/LessonGloss';
import { lessonFor } from '@/lib/grammar/syllabus';
import { makeFlush } from '@/test-utils/flush';

jest.mock('@/lib/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

const flush = makeFlush(6);
const lesson = lessonFor('es', 'condicional-simple')!;

const mount = (contentLang = 'en') =>
  render(
    <LessonGlossProvider lesson={lesson} learnedLang="es" contentLang={contentLang}>
      <LessonBody blocks={lesson.body} contentLang={contentLang as 'en'} learnedLang="es" />
    </LessonGlossProvider>,
  );

describe('LessonBody with the real tap blocks', () => {
  it('highlights the conditional form of the shown sentence and moves it with the chip', () => {
    mount();
    const first = within(screen.getAllByTestId('tap-usage-view')[0]);
    const hl = first.getByTestId('mark-hl');
    expect(hl.props.children).toBe('podría');
    const style = StyleSheet.flatten(hl.props.style);
    expect(style.fontWeight).toBe('700');
    expect(style.color).not.toBe(StyleSheet.flatten(first.getAllByTestId('mark-plain')[0].props.style).color);
    // the rest of the sentence is plain text
    expect(first.getAllByTestId('mark-plain').map((n) => n.props.children).join('')).toContain('decir');
    fireEvent.press(screen.getAllByTestId('tap-chip-2')[0]);
    expect(within(screen.getAllByTestId('tap-usage-view')[0]).getByTestId('mark-hl').props.children).toBe('gustaría');
  });

  it('highlights both forms in the contrast view, the imperfect and the conditional', () => {
    mount();
    const a = within(screen.getByTestId('tap-contrast-a')).getByTestId('mark-hl');
    const b = within(screen.getByTestId('tap-contrast-b')).getByTestId('mark-hl');
    expect([a.props.children, b.props.children]).toEqual(['hacía', 'haría']);
  });

  it('the glossed words of the tap sentences are still tappable: a tap opens the gloss bubble', async () => {
    mount();
    // find the chip whose sentence has a tappable word (the lesson glosses only some words)
    const usages = lesson.body.filter((b) => b.kind === 'usage');
    let found: ReturnType<typeof screen.getAllByTestId> = [];
    outer: for (let u = 0; u < usages.length; u++) {
      const n = usages[u].kind === 'usage' ? usages[u].points.length : 0;
      for (let i = 0; i < n; i++) {
        fireEvent.press(screen.getAllByTestId(`tap-chip-${i}`)[u]);
        found = within(screen.getAllByTestId('tap-usage-view')[u]).queryAllByTestId('gloss-word');
        if (found.length > 0) break outer;
      }
    }
    expect(found.length).toBeGreaterThan(0);
    expect(screen.queryByTestId('gloss-speak')).toBeNull();
    fireEvent.press(found[0]);
    await flush();
    expect(screen.getByTestId('gloss-speak')).toBeTruthy();
  });
});
