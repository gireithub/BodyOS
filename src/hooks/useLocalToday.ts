import { useEffect, useState } from 'react';
import { toLocalDate } from '../sync/clock';
import type { LocalDate } from '../types/models';

/**
 * 响应跨午夜、夏令时与长休眠前后台切换的本地日期 Hook，避免 iOS PWA 隔夜保活仍显示昨天日期。
 */
export function useLocalToday(): LocalDate {
  const [today, setToday] = useState<LocalDate>(() => toLocalDate());

  useEffect(() => {
    let timerId: number | null = null;

    const sync = () => {
      const next = toLocalDate();
      setToday((prev) => (prev === next ? prev : next));
    };

    const scheduleMidnight = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        1,
      );
      const delayMs = Math.max(1000, nextMidnight.getTime() - now.getTime());
      timerId = window.setTimeout(() => {
        sync();
        scheduleMidnight();
      }, delayMs);
    };

    scheduleMidnight();
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        sync();
        scheduleMidnight();
      }
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  return today;
}
