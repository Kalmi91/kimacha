import { AppState } from 'react-native';
import {
  startUsageTimer,
  stopUsageTimer,
  noteInteraction,
  addListenedSeconds,
  onActiveMinute,
  onUsageMilestone,
  __resetForTests,
} from '../usageTimer';

const mockAddUsageMinute = jest.fn().mockResolvedValue(0);
// The day-rollover check (checkDayRollover) also calls the db and fires depending on the clock:
// when a run crossed a day boundary, the missing getDayStats broke the test.
// The mock now covers BOTH db calls of the timer, so the file no longer depends on when it runs.
const mockGetDayStats = jest.fn().mockResolvedValue({ minutes: 0, words: 0 });
jest.mock('../database', () => ({
  getDb: () => ({ addUsageMinute: mockAddUsageMinute, getDayStats: mockGetDayStats }),
}));

const mockAddSectionMinute = jest.fn().mockResolvedValue(undefined);
jest.mock('../usageSectionsDb', () => ({ addSectionMinute: (...args: unknown[]) => mockAddSectionMinute(...args) }));

describe('usageTimer', () => {
  let changeHandler: (state: string) => void = () => {};

  beforeEach(() => {
    // Day-rollover detection looks at the real calendar date, while the tests
    // advance in half-hour steps. Without a fixed mid-day start time, a run starting
    // after 23:30 crossed midnight, the rollover zeroed the
    // session minutes, and the 30-minute milestone never fired.
    jest.useFakeTimers({ now: new Date(2026, 0, 15, 10, 0, 0) });
    mockAddUsageMinute.mockClear();
    mockAddUsageMinute.mockResolvedValue(0);
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, handler) => {
      changeHandler = handler as (state: string) => void;
      return { remove: jest.fn() } as any;
    });
    (AppState as any).currentState = 'active';
    __resetForTests();
  });

  afterEach(() => {
    stopUsageTimer();
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('fires onActiveMinute + persists after 60s of continuous interaction', () => {
    const onMinute = jest.fn();
    onActiveMinute(onMinute);
    startUsageTimer();

    // Simulate continuous tapping (a ping roughly every second) so the
    // rolling 30s idle window never lapses across the full minute.
    for (let i = 0; i < 59; i++) {
      noteInteraction();
      jest.advanceTimersByTime(1_000);
    }
    expect(onMinute).not.toHaveBeenCalled();

    noteInteraction();
    jest.advanceTimersByTime(1_000);
    expect(onMinute).toHaveBeenCalledTimes(1);
    expect(mockAddUsageMinute).toHaveBeenCalledTimes(1);
  });

  it('gives the full minute to the part of the app touched last', () => {
    mockAddSectionMinute.mockClear();
    startUsageTimer();
    for (let i = 0; i < 60; i++) {
      noteInteraction(i < 50 ? 'words' : 'speaking');
      jest.advanceTimersByTime(1_000);
    }
    expect(mockAddSectionMinute.mock.calls).toEqual([['speaking']]);
  });

  it('counts what a recording played with the phone locked, without the messages', () => {
    const onMinute = jest.fn();
    onActiveMinute(onMinute);
    mockAddSectionMinute.mockClear();
    startUsageTimer();
    changeHandler('background');
    for (let i = 0; i < 130; i++) {
      jest.setSystemTime(Date.now() + 500);
      addListenedSeconds(0.5);
    }
    expect(mockAddUsageMinute).toHaveBeenCalledTimes(1);
    // a report that was held back: all of it
    jest.setSystemTime(Date.now() + 180_000);
    addListenedSeconds(180);
    expect(mockAddUsageMinute).toHaveBeenCalledTimes(4);
    expect(mockAddSectionMinute.mock.calls).toEqual([['listening'], ['listening'], ['listening'], ['listening']]);
    expect(onMinute).not.toHaveBeenCalled();
  });

  it('counts listening once while the learner touches the screen too', () => {
    startUsageTimer();
    for (let i = 0; i < 300; i++) {
      if (i % 2 === 0) noteInteraction('words');
      jest.advanceTimersByTime(500);
      addListenedSeconds(0.5);
    }
    expect(mockAddUsageMinute).toHaveBeenCalledTimes(2);
  });

  it('does not accrue seconds before the first interaction', () => {
    const onMinute = jest.fn();
    onActiveMinute(onMinute);
    startUsageTimer();

    jest.advanceTimersByTime(60_000);
    expect(onMinute).not.toHaveBeenCalled();
  });

  it('pauses accrual after 30s idle but keeps the partial count instead of discarding it', () => {
    const onMinute = jest.fn();
    onActiveMinute(onMinute);
    startUsageTimer();
    noteInteraction();

    // 10 active seconds banked, all within the 30s idle window.
    jest.advanceTimersByTime(10_000);
    // Let 25 more seconds pass with no further interaction: ticks up to the
    // 30s mark since the last interaction still count (elapsed <= 30s), the
    // rest are idle-paused. So exactly 20 more seconds accrue here (total 30).
    jest.advanceTimersByTime(25_000);
    expect(onMinute).not.toHaveBeenCalled();

    // Resume interacting. If the earlier partial progress had been discarded
    // instead of kept, this would need a full 60s more; it only needs 30.
    noteInteraction();
    jest.advanceTimersByTime(29_000);
    expect(onMinute).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1_000);
    expect(onMinute).toHaveBeenCalledTimes(1);
  });

  it('does not accrue while the app is backgrounded, but resumes from the banked count', () => {
    const onMinute = jest.fn();
    onActiveMinute(onMinute);
    startUsageTimer();
    noteInteraction();

    jest.advanceTimersByTime(10_000); // 10 active seconds banked
    changeHandler('background');
    jest.advanceTimersByTime(120_000); // long time away, must not accrue
    expect(onMinute).not.toHaveBeenCalled();

    changeHandler('active');
    // Resume with continuous interaction; only 50 more seconds are needed to
    // reach the 60s mark, proving the pre-background 10s wasn't discarded.
    for (let i = 0; i < 49; i++) {
      noteInteraction();
      jest.advanceTimersByTime(1_000);
    }
    expect(onMinute).not.toHaveBeenCalled();
    noteInteraction();
    jest.advanceTimersByTime(1_000); // 10 + 49 + 1 = 60
    expect(onMinute).toHaveBeenCalledTimes(1);
  });

  // one full active minute, split so the 30s idle window never lapses.
  const advanceOneMinute = () => {
    noteInteraction();
    jest.advanceTimersByTime(30_000);
    noteInteraction();
    jest.advanceTimersByTime(30_000);
  };

  it('fires the session milestone once at 30 active minutes', () => {
    // Day total kept away from 30/60 so only the session milestone can fire.
    mockAddUsageMinute.mockResolvedValue(500);
    const onMilestone = jest.fn();
    onUsageMilestone(onMilestone);
    startUsageTimer();

    for (let i = 0; i < 29; i++) advanceOneMinute();
    expect(onMilestone).not.toHaveBeenCalled();

    advanceOneMinute();
    expect(onMilestone).toHaveBeenCalledTimes(1);
    expect(onMilestone).toHaveBeenCalledWith({ scope: 'session', minutes: 30 });

    // 31st minute must stay quiet, the milestone is a one-shot.
    advanceOneMinute();
    expect(onMilestone).toHaveBeenCalledTimes(1);
  });

  it('tells the session milestone after the plain minute, so the one toast ends up showing the milestone', () => {
    // User feedback 2026-12-27: nothing was seen of the 30 minute message, the "+1 minute" of the same second replaced it.
    mockAddUsageMinute.mockResolvedValue(500);
    const order: string[] = [];
    onUsageMilestone(() => order.push('milestone'));
    onActiveMinute(() => order.push('minute'));
    startUsageTimer();

    for (let i = 0; i < 30; i++) advanceOneMinute();
    expect(order.slice(-2)).toEqual(['minute', 'milestone']);
  });

  it('fires the daily milestone on the minute that reaches the day total', async () => {
    const onMilestone = jest.fn();
    onUsageMilestone(onMilestone);
    startUsageTimer();

    mockAddUsageMinute.mockResolvedValue(29);
    advanceOneMinute();
    await Promise.resolve();
    expect(onMilestone).not.toHaveBeenCalled();

    mockAddUsageMinute.mockResolvedValue(30);
    advanceOneMinute();
    await Promise.resolve();
    expect(onMilestone).toHaveBeenCalledWith({ scope: 'daily', minutes: 30 });

    // The next minute is past the threshold, so nothing fires again.
    mockAddUsageMinute.mockResolvedValue(31);
    advanceOneMinute();
    await Promise.resolve();
    expect(onMilestone).toHaveBeenCalledTimes(1);
  });

  it('unsubscribe stops further notifications', () => {
    const onMinute = jest.fn();
    const unsubscribe = onActiveMinute(onMinute);
    startUsageTimer();
    noteInteraction();
    unsubscribe();

    jest.advanceTimersByTime(60_000);
    expect(onMinute).not.toHaveBeenCalled();
  });

  it('stopUsageTimer halts accrual entirely', () => {
    const onMinute = jest.fn();
    onActiveMinute(onMinute);
    startUsageTimer();
    noteInteraction();
    jest.advanceTimersByTime(30_000);

    stopUsageTimer();
    jest.advanceTimersByTime(60_000);
    expect(onMinute).not.toHaveBeenCalled();
  });
});
