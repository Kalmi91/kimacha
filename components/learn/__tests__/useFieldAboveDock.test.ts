import { act, renderHook } from '@testing-library/react-native';
import { TextInput, type LayoutChangeEvent, type ScrollView } from 'react-native';

import { useFieldAboveDock } from '../useFieldAboveDock';

// The numbers of the small phone (360 dp wide): the Forms drill at 720 x 1280.
describe('useFieldAboveDock', () => {
  let field: { measureLayout: jest.Mock } | null;
  const scrollTo = jest.fn();
  const scrollRef = { current: { getInnerViewRef: () => ({}), scrollTo } as unknown as ScrollView };
  const layout = (height: number) => ({ nativeEvent: { layout: { height } } }) as LayoutChangeEvent;

  beforeEach(() => {
    jest.useFakeTimers();
    scrollTo.mockClear();
    field = { measureLayout: jest.fn((_inner, done) => done(0, 74, 270, 57)) };
    jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockImplementation(() => field as never);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  const setup = (first: { kbHeight: number; on?: boolean; cardKey?: string }) => {
    const hook = renderHook((props: typeof first) => useFieldAboveDock({ scrollRef, dockH: 67, dockLift: props.kbHeight ? props.kbHeight + 48 : 0, ...props }), { initialProps: first });
    act(() => hook.result.current.onLayout(layout(460)));
    return hook;
  };
  const wait = () => act(() => { jest.advanceTimersByTime(500); });

  it('a keyboard that was open already: the field ends 12 above the bar', () => {
    setup({ kbHeight: 251 });
    wait();
    // 460 - 67 - 299 = 94 is in view; the field ends at 131
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 49, animated: false });
  });

  it('a field that fits stays where it is', () => {
    field!.measureLayout.mockImplementation((_inner, done) => done(0, 10, 270, 57));
    setup({ kbHeight: 251 });
    wait();
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: false });
  });

  it('measures again when the content got its room, and on the next card', () => {
    const { result, rerender } = setup({ kbHeight: 251, cardKey: 'a' });
    wait();
    scrollTo.mockClear();
    act(() => result.current.onContentSizeChange(320, 900));
    wait();
    expect(scrollTo).toHaveBeenCalled();
    scrollTo.mockClear();
    rerender({ kbHeight: 251, cardKey: 'b' });
    wait();
    expect(scrollTo).toHaveBeenCalled();
  });

  it('does nothing with the keyboard closed, switched off, or without a focused field', () => {
    setup({ kbHeight: 0 });
    setup({ kbHeight: 251, on: false });
    field = null;
    setup({ kbHeight: 251 });
    wait();
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
