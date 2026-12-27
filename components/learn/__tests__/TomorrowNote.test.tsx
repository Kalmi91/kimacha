import { act, fireEvent, render, screen } from '@testing-library/react-native';

import TomorrowNote, { dueTomorrow } from '../TomorrowNote';
import type { Sm2Card } from '@/lib/sm2';

let mockAvailable = false;
const mockSet = jest.fn(async (_on: boolean) => {});
jest.mock('@/lib/dailyReminder', () => ({
  reminderAvailable: () => mockAvailable,
  useDailyReminder: () => ({ on: false, denied: false, set: mockSet }),
}));

const card = (itemId: string, state: Sm2Card['state'], due: string): Sm2Card => ({ itemId, state, due, step: 0, ease: 2.5, interval: 1, reps: 1, lapses: 0, lastReview: null, introducedAt: null });
const cards = [card('a', 'review', '2026-12-25'), card('b', 'learning', '2026-12-24'), card('c', 'review', '2026-12-26'), card('d', 'new', '')];

it('counts the reviews due by the next learning day, a parked card once', () => {
  expect(dueTomorrow(cards, '2026-12-24', [])).toBe(2);
  expect(dueTomorrow(cards, '2026-12-24', [cards[1]])).toBe(2);
  expect(dueTomorrow(cards, '2026-12-24', [card('p', 'learning', '2026-12-30')])).toBe(3);
});

it('counts the A1 beginner words that come back as a recall card, each once', () => {
  const rows = [
    { itemId: 'd', stage: 'recall' as const, due: '2026-12-25' },
    { itemId: 'a', stage: 'recall' as const, due: '2026-12-25' },
    { itemId: 'e', stage: 'recall' as const, due: '2026-12-26' },
    { itemId: 'f', stage: 'match' as const, at: 1 },
  ];
  expect(dueTomorrow([cards[3]], '2026-12-24', [], rows)).toBe(2);
  expect(dueTomorrow(cards, '2026-12-24', [], rows)).toBe(3);
});

const note = (list: Sm2Card[]) => render(<TomorrowNote cards={new Map(list.map((c) => [c.itemId, c]))} srsDay="2026-12-24" parked={[]} color="#000" />);

it('web: only the line, and nothing when nothing waits', () => {
  mockAvailable = false;
  note(cards);
  expect(screen.getByTestId('learn-tomorrow').props.children).toBe('2 words are waiting for you tomorrow.');
  expect(screen.queryByTestId('learn-remind')).toBeNull();
  screen.unmount();
  note([]);
  expect(screen.toJSON()).toBeNull();
});

it('Android: offers the reminder', async () => {
  mockAvailable = true;
  note(cards);
  await act(async () => fireEvent.press(screen.getByTestId('learn-remind')));
  expect(mockSet).toHaveBeenCalledWith(true);
});
