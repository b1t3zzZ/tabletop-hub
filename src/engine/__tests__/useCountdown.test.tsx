import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatSeconds, useCountdown } from '../timer/useCountdown.ts';

describe('useCountdown', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-31T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('formats MM:SS cleanly', () => {
    expect(formatSeconds(0)).toBe('00:00');
    expect(formatSeconds(9)).toBe('00:09');
    expect(formatSeconds(65)).toBe('01:05');
    expect(formatSeconds(300)).toBe('05:00');
  });

  it('tracks wall-clock time accurately, warns once at <=10s, and completes once', () => {
    const onWarn = vi.fn();
    const onComplete = vi.fn();

    const { result } = renderHook(() =>
      useCountdown({ initialSeconds: 20, onWarn, onComplete }),
    );

    act(() => result.current.start());
    expect(result.current.status).toBe('running');

    // Jump 11 seconds via wall-clock advance
    act(() => {
      vi.advanceTimersByTime(11000);
    });
    expect(result.current.remainingSeconds).toBe(9);
    expect(onWarn).toHaveBeenCalledTimes(1);

    // Pause for 5 seconds — remaining must not decrease while paused
    act(() => result.current.pause());
    expect(result.current.status).toBe('paused');
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(result.current.remainingSeconds).toBe(9);

    // Resume and finish
    act(() => result.current.start());
    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(result.current.status).toBe('finished');
    expect(result.current.remainingSeconds).toBe(0);
    expect(onWarn).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('supports +30s extension both mid-run and after finishing, plus reset', () => {
    const { result } = renderHook(() => useCountdown({ initialSeconds: 10 }));

    act(() => result.current.start());
    act(() => result.current.addSeconds(30));
    expect(result.current.remainingSeconds).toBe(40);
    expect(result.current.totalSeconds).toBe(40);

    // Let finish
    act(() => {
      vi.advanceTimersByTime(41000);
    });
    expect(result.current.status).toBe('finished');

    // Extend after finished resumes running cleanly
    act(() => result.current.addSeconds(30));
    expect(result.current.status).toBe('running');
    expect(result.current.remainingSeconds).toBe(30);

    act(() => result.current.reset());
    expect(result.current.status).toBe('idle');
    expect(result.current.remainingSeconds).toBe(10);
    expect(result.current.totalSeconds).toBe(10);

    act(() => result.current.reset(60));
    expect(result.current.status).toBe('idle');
    expect(result.current.remainingSeconds).toBe(60);
    expect(result.current.totalSeconds).toBe(60);
  });
});
