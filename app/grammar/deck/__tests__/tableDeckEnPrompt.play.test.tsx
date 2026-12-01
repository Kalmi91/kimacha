// "Practice the table" with an English prompt: on a lesson whose
// conjugation tables carry `enPrompt`, the deck screen shows the English
// sentence as the main prompt and the infinitive underneath, instead of the
// bare "person · verb" caption. Mock pattern from tableDeck.play.test.tsx.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({ topic: 'indefinido-regular' }),
}));

import { fireEvent, render, screen } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import { lessonFor } from '@/lib/grammar/syllabus';
import { tableCellsForLesson } from '@/lib/grammar/tableDeck';
import TableDeckScreen from '../[topic]';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(3);

const cells = tableCellsForLesson(lessonFor('es', 'indefinido-regular')!);

describe('table-deck screen: enPrompt', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
  });

  it('every cell in this lesson has an English prompt', () => {
    // Both indefinido-regular conjugation tables are fully filled in,
    // so this also proves the fixture is meaningful: whichever
    // cell the (now shuffled) deck shows first will have one.
    expect(cells.length).toBeGreaterThan(0);
    expect(cells.every((c) => typeof c.enPrompt === 'string' && c.enPrompt.length > 0)).toBe(true);
  });

  it('shows the English sentence as the prompt, the infinitive underneath, and the "translate" caption', async () => {
    render(<TableDeckScreen />);
    await flush();

    const first = cells.find((c) => screen.queryByText(c.enPrompt!) !== null);
    expect(first).toBeTruthy();
    expect(screen.queryByText('translate to Spanish')).toBeNull();
    // the infinitive is hidden by default, the hint button shows it.
    expect(screen.queryByText(first!.verb)).toBeNull();
    fireEvent.press(screen.getByTestId('tabledeck-hint'));
    expect(screen.getByText(first!.verb)).toBeTruthy();
    expect(screen.getByTestId('tabledeck-infinitive')).toBeTruthy();
    // The old bare caption/prompt style is not used for an enPrompt cell.
    expect(screen.queryByText('person · verb')).toBeNull();
    expect(screen.queryByText(`${first!.person} · ${first!.verb}`)).toBeNull();
  });

  it('still accepts the correct Spanish answer for an English-prompt cell', async () => {
    render(<TableDeckScreen />);
    await flush();

    const first = cells.find((c) => screen.queryByText(c.enPrompt!) !== null)!;
    fireEvent.changeText(screen.getByTestId('tabledeck-input'), first.answer);
    fireEvent.press(screen.getByText('✓ Check'));
    await flush();
    expect(screen.getByText('Correct')).toBeTruthy();
    expect(screen.getByText(first.answer)).toBeTruthy();
  });

  it('accepts the answer typed with its subject pronoun', async () => {
    render(<TableDeckScreen />);
    await flush();

    const first = cells.find((c) => screen.queryByText(c.enPrompt!) !== null)!;
    fireEvent.changeText(screen.getByTestId('tabledeck-input'), `${first.person.split('/')[0]} ${first.answer}`);
    fireEvent.press(screen.getByText('✓ Check'));
    await flush();
    expect(screen.getByText('Correct')).toBeTruthy();
  });
});
