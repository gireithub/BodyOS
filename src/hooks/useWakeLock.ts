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

/**
 * 屏幕常亮 Hook：
 * - 自动在页面恢复可见时重连
 * - 若 iOS 独立 PWA 首次自动申请被拒，则在用户首次点击手势时静默补申请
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

    const acquire = async () => {
      if (cancelled || acquiring || document.visibilityState !== 'visible') return;
      if (sentinelRef.current && !sentinelRef.current.released) return;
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

    void acquire();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void acquire();
      }
    };

    const onGesture = () => {
      if (!sentinelRef.current || sentinelRef.current.released) {
        void acquire();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pointerdown', onGesture, { passive: true });

    return () => {
      cancelled = true;
      requestSeqRef.current += 1;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointerdown', onGesture);
      if (sentinelRef.current && !sentinelRef.current.released) {
        void sentinelRef.current.release().catch(() => {});
      }
      sentinelRef.current = null;
      setActive(false);
    };
  }, [enabled, supported]);

  return { supported, active };
}
