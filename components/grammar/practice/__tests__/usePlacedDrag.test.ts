import { Animated } from 'react-native';
import { placedDragConfig } from '@/components/grammar/practice/usePlacedDrag';

const frames = [0, 1, 2].map((i) => ({ x: i * 100, y: 0, width: 80, height: 40 }));
const run = (pos: number, dx: number, dy: number, row: number[]) => {
  const pan = new Animated.ValueXY();
  const setDragging = jest.fn();
  let out = row;
  const setPlaced = (f: (r: number[]) => number[]) => {
    out = f(out);
  };
  const cfg = placedDragConfig(pos, { frames }, pan, setDragging, setPlaced as never);
  cfg.onPanResponderGrant!(null as never, { dx: 0, dy: 0 } as never);
  cfg.onPanResponderRelease!(null as never, { dx, dy } as never);
  return { out, setDragging };
};

describe('placedDragConfig', () => {
  it('captures only a move of more than 8 px', () => {
    const cfg = placedDragConfig(0, { frames }, new Animated.ValueXY(), jest.fn(), jest.fn());
    expect(cfg.onMoveShouldSetPanResponderCapture!(null as never, { dx: 3, dy: 3 } as never)).toBe(false);
    expect(cfg.onMoveShouldSetPanResponderCapture!(null as never, { dx: 12, dy: 0 } as never)).toBe(true);
  });
  it('drops the first placed word at the end of the row', () => {
    const { out, setDragging } = run(0, 200, 0, [5, 6, 7]);
    expect(out).toEqual([6, 7, 5]);
    expect(setDragging).toHaveBeenLastCalledWith(null);
  });
  it('keeps the row when the word is let go where it was', () => {
    expect(run(1, 0, 0, [5, 6, 7]).out).toEqual([5, 6, 7]);
  });
});
