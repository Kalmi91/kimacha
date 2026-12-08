import { renderHook } from '@testing-library/react-native';

import { say, useStopSpeechOnLeave } from '@/lib/say';
import { speak, stopSpeaking } from '@/lib/speech';
import { speechLang } from '@/lib/languages';

jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

beforeEach(() => {
  (speak as jest.Mock).mockClear();
  (stopSpeaking as jest.Mock).mockClear();
});

describe('say', () => {
  it('calls speak with exactly two arguments when there are no options', () => {
    say('hola', 'es');
    expect(speak).toHaveBeenCalledTimes(1);
    expect((speak as jest.Mock).mock.calls[0]).toHaveLength(2);
    expect(speak).toHaveBeenCalledWith('hola', speechLang('es'));
  });

  it('passes the same options object as a third argument', () => {
    const options = { rate: 0.55 };
    say('hola', 'es', options);
    const call = (speak as jest.Mock).mock.calls[0];
    expect(call).toHaveLength(3);
    expect(call[2]).toBe(options);
    expect(call[1]).toBe(speechLang('es'));
  });
});

describe('useStopSpeechOnLeave', () => {
  it('stops once on unmount, not on mount or rerender', () => {
    const view = renderHook(() => useStopSpeechOnLeave());
    view.rerender({});
    expect(stopSpeaking).not.toHaveBeenCalled();
    view.unmount();
    expect(stopSpeaking).toHaveBeenCalledTimes(1);
  });
});
