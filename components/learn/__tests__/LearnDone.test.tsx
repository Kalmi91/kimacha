// The done screen of the Words tab: the first day shows the learned words, tomorrow's line and (to a web guest) the save; a later
// day shows the counts.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { setPcicTarget, pcicItemsForLevel } from '@/data/pcic';
import { setCloudGuest, subscribeGateRequests } from '@/lib/cloud/guest';
import { getDb } from '@/lib/database';
import type { MemoryDB } from '@/lib/database.web';
import { sm2NewCard, type Sm2Card } from '@/lib/sm2';
import LearnDone, { firstDayWords } from '../LearnDone';

const TODAY = '2026-12-24';
setPcicTarget('hu', 'en');
const ids = pcicItemsForLevel('A1').slice(0, 8).map((i) => i.id);
const learned = (id: string, day = TODAY): Sm2Card => ({ ...sm2NewCard(id), introducedAt: day, lastReview: day });
const deck = (...cards: Sm2Card[]) => new Map(cards.map((c) => [c.itemId, c]));
const onMoreNew = jest.fn();

const show = (cards: Map<string, Sm2Card>) =>
  render(
    <LearnDone
      header={null} allCards={cards} allLevelCards={[...cards.values()]} newOrder={ids} parkedCards={[]} today={TODAY} srsDay={TODAY} target="hu" sourceLang="en"
      flowRows={[...cards.keys()].map((itemId) => ({ itemId, stage: 'recall' as const, due: '2026-12-25' }))}
      sessionAnswered={5} sessionNew={5} sessionAgain={0} onMoreNew={onMoreNew}
    />,
  );

afterEach(() => act(() => setCloudGuest(false)));

it('the first day: words learned today, in learning order, and none once a word is from an earlier day', () => {
  expect(firstDayWords([learned(ids[1]), learned(ids[0]), sm2NewCard(ids[2])], ids, TODAY)).toEqual([ids[0], ids[1]]);
  expect(firstDayWords([learned('another-level', '2026-12-23'), learned(ids[1])], ids, TODAY)).toBeNull();
  expect(firstDayWords([], ids, TODAY)).toBeNull();
});

it('shows the five words, what comes tomorrow, and one button for more', () => {
  show(deck(...ids.slice(0, 5).map((id) => learned(id))));
  expect(screen.getByText('You learned 5 words!')).toBeTruthy();
  expect(screen.getAllByTestId('learn-first-day-word')).toHaveLength(5);
  expect(screen.getByTestId('learn-tomorrow').props.children).toBe('Tomorrow these 5 words come back, and 5 new ones wait for you.');
  fireEvent.press(screen.getByTestId('learn-more-new-5'));
  expect(onMoreNew).toHaveBeenCalledWith(5);
  expect(screen.queryByTestId('learn-more-new')).toBeNull();
});

it('after more words the newest five stay in view and the title counts all', () => {
  show(deck(...ids.map((id) => learned(id))));
  expect(screen.getByText('You learned 8 words!')).toBeTruthy();
  expect(screen.getAllByTestId('learn-first-day-word')).toHaveLength(5);
});

it('offers the save to a web guest only', () => {
  const asked = jest.fn();
  const off = subscribeGateRequests(asked);
  show(deck(learned(ids[0])));
  expect(screen.queryByTestId('learn-save-words')).toBeNull();
  act(() => setCloudGuest(true));
  fireEvent.press(screen.getByTestId('learn-save-words'));
  expect(asked).toHaveBeenCalledWith('create');
  off();
});

it('a later day shows the counts, and the tomorrow line counts the beginner words too', () => {
  show(deck(learned(ids[0], '2026-12-23'), learned(ids[1])));
  expect(screen.queryByTestId('learn-first-day')).toBeNull();
  expect(screen.getByText('Done for today')).toBeTruthy();
  expect(screen.getByTestId('learn-tomorrow').props.children).toBe('2 words are waiting for you tomorrow.');
  expect(screen.getByTestId('learn-more-new')).toBeTruthy();
});

it('a later day still offers the save to a web guest, and says the days in a row', async () => {
  const db = getDb() as unknown as MemoryDB;
  db.__setStreakForTest({ current_count: 4, last_date: TODAY, longest_count: 4 });
  act(() => setCloudGuest(true));
  show(deck(learned(ids[0], '2026-12-23'), learned(ids[1])));
  expect(await screen.findByText('Day 4 in a row!')).toBeTruthy();
  expect(screen.getByTestId('learn-save-words')).toBeTruthy();
  db.__setStreakForTest();
});

it('on the web the share offers the days in a row, or the words of today; with neither there is none', async () => {
  const doc = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = doc ?? {};
  const os = jest.replaceProperty(Platform, 'OS', 'web');
  const first = show(deck(learned(ids[0])));
  expect(screen.getByTestId('learn-share')).toBeTruthy();
  first.unmount();
  const old = show(deck(learned(ids[0], '2026-12-23')));
  expect(screen.queryByTestId('learn-share')).toBeNull();
  old.unmount();
  const db = getDb() as unknown as MemoryDB;
  db.__setStreakForTest({ current_count: 4, last_date: TODAY, longest_count: 4 });
  show(deck(learned(ids[0], '2026-12-23')));
  expect(await screen.findByTestId('learn-share')).toBeTruthy();
  db.__setStreakForTest();
  os.restore();
  if (doc === undefined) delete (globalThis as { document?: unknown }).document;
});
