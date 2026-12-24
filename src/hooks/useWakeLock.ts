import { useEffect, useRef, useState } from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: 'release', listener: () => void) => void;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

/** 单个可见周期内手势补申请的最大重试次数，避免 iOS 低电量模式下每次点击都无效请求 */
const MAX_GESTURE_RETRIES_PER_CYCLE = 2;

/**
 * 屏幕常亮 Hook：
 * - 自动在页面恢复可见时重连
 * - 若 iOS 独立 PWA 首次自动申请被拒，则在用户手势时静默补申请（每可见周期限重试 2 次）
 */
export function useWakeLock(enabled: boolean): { supported: boolean; active: boolean } {
  const supported =
    typeof navigator !== 'undefined' &&
    Boolean((navigator as unknown as NavigatorWithWakeLock).wakeLock?.request);

  const [active, setActive] = useState(false);
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    if (!supported || !enabled) {
      requestSeqRef.current += 1;
      if (sentinelRef.current && !sentinelRef.current.released) {
        void sentinelRef.current.release().catch(() => {});
      }
      sentinelRef.current = null;
      setActive(false);
      return;
    }

    let cancelled = false;
    let acquiring = false;
    let gestureRetries = 0;
    let lastGestureAtMs = 0;

    const acquire = async (fromGesture = false) => {
      if (cancelled || acquiring || document.visibilityState !== 'visible') return;
      if (sentinelRef.current && !sentinelRef.current.released) return;
      if (fromGesture && gestureRetries >= MAX_GESTURE_RETRIES_PER_CYCLE) return;
      if (fromGesture) gestureRetries += 1;

      acquiring = true;
      const mySeq = ++requestSeqRef.current;
      try {
        const nav = navigator as unknown as NavigatorWithWakeLock;
        const sentinel = await nav.wakeLock!.request('screen');
        if (cancelled || mySeq !== requestSeqRef.current) {
          await sentinel.release().catch(() => {});
          return;
        }
        if (sentinelRef.current && sentinelRef.current !== sentinel && !sentinelRef.current.released) {
          await sentinelRef.current.release().catch(() => {});
        }
        sentinelRef.current = sentinel;
        gestureRetries = 0;
        setActive(true);
        sentinel.addEventListener?.('release', () => {
          if (!cancelled && sentinelRef.current === sentinel) {
            sentinelRef.current = null;
            setActive(false);
          }
        });
      } catch {
        if (!cancelled && mySeq === requestSeqRef.current) setActive(false);
      } finally {
        acquiring = false;
      }
    };

    void acquire(false);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        gestureRetries = 0;
        void acquire(false);
      }
    };

    const onGesture = () => {
      if (!sentinelRef.current || sentinelRef.current.released) {
        const now = Date.now();
        // 单次点击会连续触发 pointerup + click，400ms 内去重避免一次手势消耗 2 次配额
        if (now - lastGestureAtMs < 400) return;
        lastGestureAtMs = now;
        void acquire(true);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pointerup', onGesture, { passive: true });
    window.addEventListener('click', onGesture, { passive: true });

    return () => {
      cancelled = true;
      requestSeqRef.current += 1;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointerup', onGesture);
      window.removeEventListener('click', onGesture);
      if (sentinelRef.current && !sentinelRef.current.released) {
        void sentinelRef.current.release().catch(() => {});
      }
      sentinelRef.current = null;
      setActive(false);
    };
  }, [enabled, supported]);

  return { supported, active };
}
