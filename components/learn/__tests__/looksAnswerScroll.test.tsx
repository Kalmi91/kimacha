// After an answer the card scrolls to the start of the result box, not to the middle of what stands above it,
// as long as the buttons under the box stay on screen. Without a result box (old looks) it scrolls as before.
import { act, renderHook } from '@testing-library/react-native';
import type { ScrollView, View } from 'react-native';

import { useRetypeRowScroll } from '@/components/learn/useRetypeRowScroll';

const box = (y: number, h: number) => ({ measureLayout: (_to: unknown, ok: (x: number, y: number, w: number, h: number) => void) => ok(0, y, 300, h) }) as unknown as View;

// viewport 500 high; the retype row ends at rowY + 56, today's scroll is that + 12 - 500
function scrolledTo(rowY: number, resultY: number | null): number[] {
  const scrollTo = jest.fn();
  const scroll = { current: { getInnerViewRef: () => ({}), scrollTo } as unknown as ScrollView };
  const top = { current: resultY === null ? null : box(resultY, 300) };
  const { result } = renderHook(() => useRetypeRowScroll(scroll, top, 'card-1'));
  result.current.rowRef.current = box(rowY, 56);
  act(() => result.current.setViewportH(500));
  minHeight = result.current.minHeight;
  return scrollTo.mock.calls.map((c) => c[0].y);
}
let minHeight: number | undefined;

it('stops just above the result box when the buttons under it still show', () => {
  expect(scrolledTo(600, 200)).toEqual([208]);
});

it('gives the scroller the room to get there, and only then', () => {
  scrolledTo(600, 200);
  expect(minHeight).toBe(708);
  scrolledTo(600, 100);
  expect(minHeight).toBeUndefined();
});

it('the gap above the box shrinks before anything is cut', () => {
  expect(scrolledTo(600, 145)).toEqual([156]);
});

it('keeps the position of the retype row when the box is too tall for both', () => {
  expect(scrolledTo(600, 100)).toEqual([168]);
});

it('does not scroll a card that fits', () => {
  expect(scrolledTo(300, 200)).toEqual([]);
});

it('without a result box it scrolls as before', () => {
  expect(scrolledTo(600, null)).toEqual([168]);
});

// The word's picture is 60 high here: `tight` says the card leaves it out, then the row stands 60 higher.
it('when the top of the box would be cut the picture goes, and a taller viewport brings it back', () => {
  const scrollTo = jest.fn();
  const scroll = { current: { getInnerViewRef: () => ({}), scrollTo } as unknown as ScrollView };
  const { result } = renderHook(() => useRetypeRowScroll(scroll, { current: box(100, 300) }, 'card-1'));
  const layout = () => { result.current.rowRef.current = box(result.current.tight ? 540 : 600, 56); };
  layout();
  act(() => result.current.setViewportH(500));
  expect(result.current.tight).toBe(true);
  layout();
  act(() => result.current.onContentSize());
  // the box starts at 100 and stands whole in the view now
  expect(scrollTo.mock.calls.pop()[0].y).toBe(108);
  expect(result.current.tight).toBe(true);
  act(() => result.current.setViewportH(600));
  expect(result.current.tight).toBe(false);
  layout();
  act(() => result.current.onContentSize());
  expect(result.current.tight).toBe(false);
});

it('a box that fits keeps its picture, and so does the next card', () => {
  const scroll = { current: { getInnerViewRef: () => ({}), scrollTo: jest.fn() } as unknown as ScrollView };
  const top = { current: box(100, 300) };
  const { result, rerender } = renderHook(({ card }: { card: string }) => useRetypeRowScroll(scroll, top, card), { initialProps: { card: 'card-1' } });
  result.current.rowRef.current = box(600, 56);
  act(() => result.current.setViewportH(500));
  expect(result.current.tight).toBe(true);
  rerender({ card: 'card-2' });
  expect(result.current.tight).toBe(false);
  top.current = box(200, 300);
  act(() => result.current.onRowLayout());
  expect(result.current.tight).toBe(false);
});
