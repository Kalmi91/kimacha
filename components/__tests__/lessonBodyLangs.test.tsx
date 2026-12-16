// The conditional lesson read in Hungarian and in German: rule lines, the chips card title and legend, the signal-word meaning and
// translation, the contrast labels (all of them come from the overlay sidecars or the components' own en/es/hu/de labels).
import { fireEvent, render, screen, within } from '@testing-library/react-native';

import LessonBody from '../grammar/LessonBody';
import { lessonFor } from '@/lib/grammar/syllabus';

jest.mock('@/lib/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

const lesson = lessonFor('es', 'condicional-simple')!;

describe.each([
  ['hu', {
    title: 'Mit fejez ki',
    rule: 'Finomabb módja a kérésnek és a tanácsadásnak',
    chips: 'Szabályos',
    legend: 'Koppints egy igére. ',
    meaning: '¿me podría…? = tudná…? (magázva)',
    tr: 'Meg tudná mondani, hány óra van?',
    group: 'Udvarias kérés',
    side: ['Imperfektum', 'Feltételes mód'],
    contrastMeaning: 'csináltam (rendszeresen)',
  }],
  ['de', {
    title: 'Was es ausdrückt',
    rule: 'Eine weichere Art zu bitten oder zu raten',
    chips: 'Regelmäßig',
    legend: 'Tippe ein Verb an. ',
    meaning: '¿me podría…? = könnten Sie…?',
    tr: 'Könnten Sie mir die Uhrzeit sagen?',
    group: 'Höflich bitten',
    side: ['Imperfekt', 'Konditional'],
    contrastMeaning: 'ich machte früher',
  }],
] as const)('the conditional lesson in %s', (lang, t) => {
  it('shows the translated rules, chips card, signal-word meaning, translation and labels', () => {
    render(<LessonBody blocks={lesson.body} contentLang={lang} learnedLang="es" />);
    expect(screen.getByText(t.title)).toBeTruthy();
    expect(screen.getByText(t.rule, { exact: false })).toBeTruthy();
    expect(screen.getByText(t.chips)).toBeTruthy();
    expect(screen.getByText(t.legend, { exact: false })).toBeTruthy();
    expect(screen.queryByText('Tap a verb. ', { exact: false })).toBeNull();
    expect(screen.getByText(t.group)).toBeTruthy();
    const first = within(screen.getAllByTestId('tap-usage-view')[0]);
    expect(first.getByText(t.meaning)).toBeTruthy();
    expect(first.getByText(t.tr)).toBeTruthy();
    // no English column in the verb rows
    expect(screen.queryByTestId('verbchips-en-0')).toBeNull();
    const a = within(screen.getByTestId('tap-contrast-a'));
    const b = within(screen.getByTestId('tap-contrast-b'));
    expect(a.getByText(t.side[0])).toBeTruthy();
    expect(b.getByText(t.side[1])).toBeTruthy();
    expect(a.getByText(t.contrastMeaning)).toBeTruthy();
    // the note and the example translation of another chip are translated too
    fireEvent.press(screen.getAllByTestId('tap-chip-1')[screen.getAllByTestId('tap-chip-1').length - 1]);
    expect(within(screen.getByTestId('tap-contrast-b')).queryByText(/could help you tomorrow/)).toBeNull();
  });
});
