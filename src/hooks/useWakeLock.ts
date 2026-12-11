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

  useEffect(() => {
    if (!supported || !enabled) {
      if (sentinelRef.current && !sentinelRef.current.released) {
        void sentinelRef.current.release().catch(() => {});
      }
      sentinelRef.current = null;
      setActive(false);
      return;
    }

    let cancelled = false;

    const acquire = async () => {
      if (cancelled || document.visibilityState !== 'visible') return;
      if (sentinelRef.current && !sentinelRef.current.released) return;
      try {
        const nav = navigator as unknown as NavigatorWithWakeLock;
        const sentinel = await nav.wakeLock!.request('screen');
        if (cancelled) {
          await sentinel.release().catch(() => {});
          return;
        }
        sentinelRef.current = sentinel;
        setActive(true);
        sentinel.addEventListener?.('release', () => {
          if (!cancelled) {
            sentinelRef.current = null;
            setActive(false);
          }
        });
      } catch {
        if (!cancelled) setActive(false);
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
