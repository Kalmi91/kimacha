// The "+1 minute" message goes into the empty stretch of a screen's own title row where there is one: the gap in front of the
// feedback button is only a few px wide then.
import type { View } from 'react-native';

import { addHeaderGap, measureHeaderGap } from '../headerGap';

const view = (x: number, width: number) => ({ measureInWindow: (done: (...rect: number[]) => void) => done(x, 10, width, 24) }) as unknown as View;
const origin = view(0, 1);

it('the gap of the title row wins on the focused tab, and only there', () => {
  let learn = true;
  const removers = [
    addHeaderGap({ view: () => view(300, 8), isFocused: () => learn }),
    addHeaderGap({ view: () => view(80, 150), isFocused: () => learn, inTitle: true }),
    addHeaderGap({ view: () => view(120, 200), isFocused: () => !learn }),
  ];
  const width = () => {
    const done = jest.fn();
    measureHeaderGap(origin, done);
    return done.mock.calls[0][0]?.width;
  };
  expect(width()).toBe(150);
  learn = false;
  expect(width()).toBe(200);
  removers.forEach((remove) => remove());
  expect(width()).toBeUndefined();
});
