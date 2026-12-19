import { useEffect, useRef, useState } from 'react';

export function useDriftFreeTimer(
  endTimestamp: number | null | undefined,
  onComplete?: () => void,
): { remainingSec: number; running: boolean } {
  const calc = (end: number | null | undefined): number => {
    if (!end) return 0;
    return Math.max(0, Math.ceil((end - Date.now()) / 1000));
  };

  const [remainingSec, setRemainingSec] = useState<number>(() => calc(endTimestamp));
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const firedForEndRef = useRef<number | null>(null);

  useEffect(() => {
    if (!endTimestamp) {
      setRemainingSec(0);
      firedForEndRef.current = null;
      return;
    }

    const tick = () => {
      const rem = calc(endTimestamp);
      setRemainingSec(rem);
      if (rem <= 0 && firedForEndRef.current !== endTimestamp) {
        firedForEndRef.current = endTimestamp;
        onCompleteRef.current?.();
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    const onVis = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [endTimestamp]);

  const liveRemaining = endTimestamp ? calc(endTimestamp) : 0;
  const effectiveRemaining = endTimestamp ? Math.max(0, liveRemaining) : remainingSec;

  return {
    remainingSec: effectiveRemaining,
    running: Boolean(endTimestamp && effectiveRemaining > 0),
  };
}
