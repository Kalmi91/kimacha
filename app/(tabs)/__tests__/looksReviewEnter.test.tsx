/**
 * @jest-environment jsdom
 */
// Slice 5 of the looks: on the web, Enter on a focused button of the new-word card does that button's job. Drawn with
// react-native-web into a DOM, as the laptop browser gets it.
jest.mock('react-native', () => jest.requireActual('react-native-web'));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

import { act } from 'react';
// react-dom ships no types here
const { createRoot } = require('react-dom/client') as { createRoot: (el: Element) => { render: (node: React.ReactNode) => void; unmount: () => void } };

import DockedAction from '@/components/learn/DockedAction';
import Colors from '@/constants/Colors';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it('Enter presses the focused button, and only that one', () => {
  const onLearned = jest.fn();
  const onNotYet = jest.fn();
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  act(() => {
    root.render(<DockedAction testID="intro-learned" tone="check" label="I learned it" pair inline bottom={0} colors={Colors.light} onPress={onLearned} secondary={{ label: 'Not yet', testID: 'intro-not-yet', onPress: onNotYet }} />);
  });
  const enter = (id: string) => {
    const button = host.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
    button.focus();
    expect(document.activeElement).toBe(button);
    act(() => {
      button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      button.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
      // a <button> element turns Enter into a click by itself; jsdom does not
      if (button.tagName === 'BUTTON') button.click();
    });
  };
  enter('intro-not-yet');
  expect([onNotYet.mock.calls.length, onLearned.mock.calls.length]).toEqual([1, 0]);
  enter('intro-learned');
  expect([onNotYet.mock.calls.length, onLearned.mock.calls.length]).toEqual([1, 1]);
  act(() => root.unmount());
});
