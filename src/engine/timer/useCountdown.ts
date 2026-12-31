import { useCallback, useEffect, useRef, useState } from 'react';

export type CountdownStatus = 'idle' | 'running' | 'paused' | 'finished';

interface UseCountdownOptions {
  initialSeconds: number;
  onWarn?: () => void;
  onComplete?: () => void;
}

export function formatSeconds(totalSec: number): string {
  const safe = Math.max(0, Math.ceil(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function useCountdown({ initialSeconds, onWarn, onComplete }: UseCountdownOptions) {
  const [totalSeconds, setTotalSeconds] = useState(initialSeconds);
  const [remainingSeconds, setRemainingSeconds] = useState(initialSeconds);
  const [status, setStatus] = useState<CountdownStatus>('idle');

  const endTimestampRef = useRef<number | null>(null);
  const warnedRef = useRef(false);
  const completedRef = useRef(false);
  const onWarnRef = useRef(onWarn);
  const onCompleteRef = useRef(onComplete);
  const baseDurationRef = useRef(initialSeconds);
  const remainingRef = useRef(remainingSeconds);

  useEffect(() => {
    onWarnRef.current = onWarn;
  }, [onWarn]);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    remainingRef.current = remainingSeconds;
  }, [remainingSeconds]);

  useEffect(() => {
    if (status !== 'running') return;

    const tick = () => {
      if (endTimestampRef.current === null) return;
      const msLeft = endTimestampRef.current - Date.now();
      const secsLeft = Math.max(0, Math.ceil(msLeft / 1000));

      setRemainingSeconds(secsLeft);

      if (
        secsLeft <= 10 &&
        secsLeft > 0 &&
        baseDurationRef.current > 15 &&
        !warnedRef.current
      ) {
        warnedRef.current = true;
        onWarnRef.current?.();
      }

      if (msLeft <= 0) {
        endTimestampRef.current = null;
        setRemainingSeconds(0);
        setStatus('finished');
        if (!completedRef.current) {
          completedRef.current = true;
          onCompleteRef.current?.();
        }
      }
    };

    tick();
    const interval = window.setInterval(tick, 200);
    return () => window.clearInterval(interval);
  }, [status]);

  const start = useCallback(() => {
    setRemainingSeconds((curr) => {
      const next = curr <= 0 ? baseDurationRef.current : curr;
      endTimestampRef.current = Date.now() + next * 1000;
      if (next > 10) warnedRef.current = false;
      completedRef.current = false;
      return next;
    });
    setStatus('running');
  }, []);

  const pause = useCallback(() => {
    if (endTimestampRef.current !== null) {
      const secsLeft = Math.max(0, Math.ceil((endTimestampRef.current - Date.now()) / 1000));
      setRemainingSeconds(secsLeft);
      endTimestampRef.current = null;
    }
    setStatus((prev) => (prev === 'running' ? 'paused' : prev));
  }, []);

  const toggle = useCallback(() => {
    if (status === 'running') {
      pause();
    } else {
      start();
    }
  }, [status, pause, start]);

  const reset = useCallback(
    (nextSeconds?: number) => {
      const target = Math.max(5, nextSeconds ?? baseDurationRef.current);
      baseDurationRef.current = target;
      endTimestampRef.current = null;
      warnedRef.current = false;
      completedRef.current = false;
      setTotalSeconds(target);
      setRemainingSeconds(target);
      setStatus('idle');
    },
    [],
  );

  const setDuration = useCallback((seconds: number) => {
    const safe = Math.max(5, seconds);
    baseDurationRef.current = safe;
    endTimestampRef.current = null;
    warnedRef.current = false;
    completedRef.current = false;
    setTotalSeconds(safe);
    setRemainingSeconds(safe);
    setStatus('idle');
  }, []);

  const addSeconds = useCallback((delta: number) => {
    if (delta === 0) return;

    if (status === 'running' && endTimestampRef.current !== null) {
      const currentLeft = Math.max(0, Math.ceil((endTimestampRef.current - Date.now()) / 1000));
      const nextLeft = Math.max(1, currentLeft + delta);
      endTimestampRef.current = Date.now() + nextLeft * 1000;
      remainingRef.current = nextLeft;
      setRemainingSeconds(nextLeft);
      setTotalSeconds((prev) => Math.max(prev, nextLeft));
      if (nextLeft > 10) warnedRef.current = false;
      completedRef.current = false;
      return;
    }

    if (status === 'finished' && delta > 0) {
      endTimestampRef.current = Date.now() + delta * 1000;
      warnedRef.current = delta <= 10;
      completedRef.current = false;
      remainingRef.current = delta;
      setRemainingSeconds(delta);
      setTotalSeconds((prev) => Math.max(prev, delta));
      setStatus('running');
      return;
    }

    const next = Math.max(5, remainingRef.current + delta);
    remainingRef.current = next;
    setRemainingSeconds(next);
    if (status === 'idle') {
      baseDurationRef.current = next;
      setTotalSeconds(next);
    } else {
      setTotalSeconds((prevTotal) => Math.max(prevTotal, next));
    }
    if (next > 10) warnedRef.current = false;
  }, [status]);

  const progress =
    totalSeconds > 0 ? Math.max(0, Math.min(1, remainingSeconds / totalSeconds)) : 0;

  return {
    remainingSeconds,
    totalSeconds,
    status,
    progress,
    start,
    pause,
    toggle,
    reset,
    addSeconds,
    setDuration,
  };
}
