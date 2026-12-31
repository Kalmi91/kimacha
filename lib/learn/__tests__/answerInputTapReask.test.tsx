// The phone can end the keyboard app for lack of memory. A field tapped at that moment takes the focus with no keyboard,
// and React Native's focus() on a focused field does nothing, so more taps did not help either. The tapped answer field
// asks again by itself, at 700, 2000 and 4500 ms, until the keyboard has shown up.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, DeviceEventEmitter, Keyboard, Platform, TextInput } from 'react-native';

import AnswerInput from '@/components/learn/AnswerInput';
import { forgetFocusedInput } from '../textInputRecord';

jest.mock('../textInputRecord', () => ({ forgetFocusedInput: jest.fn() }));

let focused = false;
let visible = false;
const forget = forgetFocusedInput as jest.Mock;
const focus = jest.fn();
const blur = jest.fn();

const advance = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });
const keyboard = (up: boolean) => act(() => {
  visible = up;
  DeviceEventEmitter.emit(up ? 'keyboardDidShow' : 'keyboardDidHide', { endCoordinates: { height: 300 } });
});
const field = (editable = true, bare = true) => (
  <AnswerInput testID="f" target="es" cardKey="a" bare={bare} editable={editable} value="" onChangeText={() => {}} />
);
// A tap: the press handler runs, and the field counts as focused from then on.
const tap = () => { fireEvent(screen.getByTestId('f'), 'press'); focused = true; focus.mockClear(); };

beforeEach(() => {
  jest.useFakeTimers();
  focused = false;
  visible = false;
  [focus, blur, forget].forEach((f) => f.mockReset());
  const proto = TextInput.prototype as unknown as { focus: () => void; blur: () => void; isFocused: () => boolean };
  jest.spyOn(proto, 'focus').mockImplementation(focus);
  jest.spyOn(proto, 'blur').mockImplementation(blur);
  jest.spyOn(proto, 'isFocused').mockImplementation(() => focused);
  jest.spyOn(Keyboard, 'isVisible').mockImplementation(() => visible);
  AppState.currentState = 'active';
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('a tapped answer field that gets no keyboard', () => {
  it('asks again at 700, 2000 and 4500 ms, without a native blur, then no more', () => {
    render(field());
    tap();
    advance(699);
    expect(focus).toHaveBeenCalledTimes(0);
    advance(1);
    expect(focus).toHaveBeenCalledTimes(1);
    advance(1300);
    expect(focus).toHaveBeenCalledTimes(2);
    advance(2500);
    expect(focus).toHaveBeenCalledTimes(3);
    advance(20_000);
    expect(focus).toHaveBeenCalledTimes(3);
    expect(forget).toHaveBeenCalledTimes(3); // without it focus() on a focused field does nothing
    expect(blur).not.toHaveBeenCalled();
  });

  it('a new tap starts the three asks again', () => {
    render(field());
    tap();
    advance(5000);
    tap();
    advance(5000);
    expect(focus).toHaveBeenCalledTimes(3);
  });
});

describe('nothing to ask for', () => {
  it('the keyboard came: no more asks, not even after it was closed with Back', () => {
    render(field());
    tap();
    advance(300);
    keyboard(true);
    advance(200);
    keyboard(false);
    advance(10_000);
    expect(focus).not.toHaveBeenCalled();
  });

  it('the keyboard is already up at the tap', () => {
    visible = true;
    render(field());
    tap();
    visible = false;
    advance(10_000);
    expect(focus).not.toHaveBeenCalled();
  });

  it('the field lost the focus, or the app went to the background', () => {
    render(field());
    tap();
    advance(800);
    expect(focus).toHaveBeenCalledTimes(1);
    focused = false;
    advance(10_000);
    expect(focus).toHaveBeenCalledTimes(1);

    tap();
    AppState.currentState = 'background';
    advance(10_000);
    expect(focus).not.toHaveBeenCalled();
  });

  it('a field that takes no typing, and a screen that is gone', () => {
    const view = render(field(false));
    tap();
    advance(10_000);
    expect(focus).not.toHaveBeenCalled();
    view.rerender(field(true));
    tap();
    view.unmount();
    advance(10_000);
    expect(focus).not.toHaveBeenCalled();
  });

  it('the answer was checked and the field locked: no more asks, no late focus, and Android shows no keyboard for it', () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const view = render(field(true, false));
    advance(200);
    tap();
    expect(screen.getByTestId('f').props.showSoftInputOnFocus).not.toBe(false);
    view.rerender(field(false, false));
    expect(screen.getByTestId('f').props.showSoftInputOnFocus).toBe(false);
    focused = false;
    advance(10_000);
    focused = true;
    advance(10_000);
    expect(focus).not.toHaveBeenCalled();
  });

  it('on the web the browser owns the keyboard', () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    render(field());
    tap();
    advance(10_000);
    expect(focus).not.toHaveBeenCalled();
  });
});
