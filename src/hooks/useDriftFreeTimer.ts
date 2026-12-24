import { useEffect, useRef, useState } from 'react';

export interface DriftFreeTimerCompleteInfo {
  /** 触发完成时已超过目标结束时间戳的毫秒数（用于识别锁屏许久后解锁导致的过期计时） */
  overdueMs: number;
}

// 共享单一定时器总线：多个休息倒计时视图（如底部 Dock + 图片居中浮层）同帧同步跳秒，零 1s 错位、零重复 interval
const tickSubscribers = new Set<() => void>();
let sharedIntervalId: number | null = null;
let visibilityBound = false;

function broadcastTick(): void {
  for (const fn of Array.from(tickSubscribers)) {
    fn();
  }
}

function onSharedVisibilityChange(): void {
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
    broadcastTick();
  }
}

function subscribeSharedTick(listener: () => void): () => void {
  tickSubscribers.add(listener);
  if (typeof window !== 'undefined' && sharedIntervalId === null) {
    sharedIntervalId = window.setInterval(broadcastTick, 250);
  }
  if (typeof document !== 'undefined' && !visibilityBound) {
    visibilityBound = true;
    document.addEventListener('visibilitychange', onSharedVisibilityChange);
  }

  return () => {
    tickSubscribers.delete(listener);
    if (tickSubscribers.size === 0) {
      if (sharedIntervalId !== null && typeof window !== 'undefined') {
        window.clearInterval(sharedIntervalId);
        sharedIntervalId = null;
      }
      if (visibilityBound && typeof document !== 'undefined') {
        visibilityBound = false;
        document.removeEventListener('visibilitychange', onSharedVisibilityChange);
      }
    }
  };
}

export function useDriftFreeTimer(
  endTimestamp: number | null | undefined,
  onComplete?: (info: DriftFreeTimerCompleteInfo) => void,
): { remainingSec: number; running: boolean } {
  const calc = (end: number | null | undefined): number => {
    if (!end) return 0;
    return Math.max(0, Math.ceil((end - Date.now()) / 1000));
  };

  const [, setRemainingSec] = useState<number>(() => calc(endTimestamp));
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const firedForEndRef = useRef<number | null>(null);

  useEffect(() => {
    if (!endTimestamp) {
      setRemainingSec(0);
      firedForEndRef.current = null;
      return;
    }

    let unsubscribe: (() => void) | null = null;
    const stopSub = () => {
      if (unsubscribe) {
        unsubscribe();
        unsubscribe = null;
      }
    };

    const tick = () => {
      const now = Date.now();
      const rem = Math.max(0, Math.ceil((endTimestamp - now) / 1000));
      setRemainingSec(rem);
      if (rem <= 0) {
        stopSub();
        if (firedForEndRef.current !== endTimestamp) {
          firedForEndRef.current = endTimestamp;
          onCompleteRef.current?.({ overdueMs: Math.max(0, now - endTimestamp) });
        }
      }
    };

    tick();
    if (firedForEndRef.current !== endTimestamp) {
      unsubscribe = subscribeSharedTick(tick);
    }

    return () => {
      stopSub();
    };
  }, [endTimestamp]);

  const liveRemaining = endTimestamp ? calc(endTimestamp) : 0;
  const effectiveRemaining = endTimestamp ? Math.max(0, liveRemaining) : 0;

  return {
    remainingSec: effectiveRemaining,
    running: Boolean(endTimestamp && effectiveRemaining > 0),
  };
}
