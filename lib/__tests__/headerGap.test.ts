// Where the focused tab's header ends in front of the feedback button: the usage messages stand there.
import type { View } from 'react-native';

import { addHeaderGap, measureHeaderRow } from '../headerGap';

const view = (x: number, width: number) => ({ measureInWindow: (done: (...rect: number[]) => void) => done(x, 10, width, 24) }) as unknown as View;
const origin = view(0, 1);

it('is asked of the focused tab only, also when its title leaves no room in front of the button', () => {
  let learn = true;
  const removers = [
    addHeaderGap({ view: () => view(300, 0), isFocused: () => learn }),
    addHeaderGap({ view: () => view(120, 200), isFocused: () => !learn }),
  ];
  const row = () => {
    const done = jest.fn();
    measureHeaderRow(origin, done);
    return done.mock.calls[0][0];
  };
  expect(row()).toEqual({ end: 300, y: 0, height: 24 });
  learn = false;
  expect(row()).toEqual({ end: 320, y: 0, height: 24 });
  removers.forEach((remove) => remove());
  expect(row()).toBeNull();
});
