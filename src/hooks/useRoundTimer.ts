import { useEffect, useRef, useState } from 'react';

/**
 * A countdown driven by the wall clock, not by counting ticks.
 * `endsAt` is fixed when the timer starts, so the remaining time stays
 * correct even if the app is backgrounded mid-round and the interval
 * is throttled while it is away.
 */
export function useRoundTimer(
  durationMs: number,
  active: boolean,
  onEnd: () => void,
): number {
  const [remainingMs, setRemainingMs] = useState(durationMs);
  const endsAtRef = useRef(0);
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;

  useEffect(() => {
    if (!active) return;
    endsAtRef.current = Date.now() + durationMs;
    setRemainingMs(durationMs);

    const id = setInterval(() => {
      const remaining = endsAtRef.current - Date.now();
      if (remaining <= 0) {
        setRemainingMs(0);
        clearInterval(id);
        onEndRef.current();
      } else {
        setRemainingMs(remaining);
      }
    }, 100);

    return () => clearInterval(id);
  }, [active, durationMs]);

  return remainingMs;
}
