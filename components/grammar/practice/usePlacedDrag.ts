import { useState, type Dispatch, type SetStateAction } from 'react';
import { Animated, PanResponder, type PanResponderCallbacks, type PanResponderInstance } from 'react-native';
import { dropIndex, moveItem, type TileFrame } from '@/lib/tileDrag';

// The word-order tasks' placed tiles can be dragged to another place in the row, as in the sentence builder
// (components/EasySentenceCard.tsx, FB537). A tap still sends the tile back to the bank: the drag only takes over once the
// finger moves more than 8 px. Where it is let go decides its place (lib/tileDrag.ts).

export interface PlacedLive {
  frames: (TileFrame | undefined)[];
}

/** The PanResponder config of the placed tile at `pos`. Exported so a test can run the release logic. */
export function placedDragConfig(
  pos: number,
  live: PlacedLive,
  pan: Animated.ValueXY,
  setDragging: (p: number | null) => void,
  setPlaced: Dispatch<SetStateAction<number[]>>,
): PanResponderCallbacks {
  const end = () => {
    pan.setValue({ x: 0, y: 0 });
    setDragging(null);
  };
  return {
    onMoveShouldSetPanResponderCapture: (_e, g) => Math.hypot(g.dx, g.dy) > 8,
    onPanResponderGrant: () => {
      pan.setValue({ x: 0, y: 0 });
      setDragging(pos);
    },
    onPanResponderMove: (_e, g) => pan.setValue({ x: g.dx, y: g.dy }),
    onPanResponderRelease: (_e, g) => {
      // Read now: PanResponder resets its gesture state after the release, before the updater below runs.
      const { dx, dy } = g;
      const frames = [...live.frames];
      end();
      setPlaced((row) => moveItem(row, pos, dropIndex(frames.slice(0, row.length), pos, dx, dy)));
    },
    onPanResponderTerminationRequest: () => false,
    onPanResponderTerminate: end,
  };
}

/** One responder per place, made once (one remade mid-drag would lose its gesture); the tiles' boxes are kept in `live` by onLayout. */
export function usePlacedDrag(maxTiles: number, setPlaced: Dispatch<SetStateAction<number[]>>) {
  const [live] = useState<PlacedLive>(() => ({ frames: [] }));
  const [pan] = useState(() => new Animated.ValueXY());
  const [dragging, setDragging] = useState<number | null>(null);
  const [responders] = useState<PanResponderInstance[]>(() =>
    Array.from({ length: maxTiles }, (_, pos) => PanResponder.create(placedDragConfig(pos, live, pan, setDragging, setPlaced))),
  );
  return { live, pan, dragging, responders };
}
