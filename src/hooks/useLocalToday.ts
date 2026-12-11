import { useEffect, useState } from 'react';
import { toLocalDate } from '../sync/clock';
import type { LocalDate } from '../types/models';

/**
 * 响应跨午夜与前后台切换的本地日期 Hook，避免 iOS PWA 隔夜保活仍显示昨天日期。
 */
export function useLocalToday(): LocalDate {
  const [today, setToday] = useState<LocalDate>(() => toLocalDate());

  useEffect(() => {
    const sync = () => {
      const next = toLocalDate();
      setToday((prev) => (prev === next ? prev : next));
    };

    const scheduleMidnight = () => {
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
      return window.setTimeout(() => {
        sync();
        timerId = scheduleMidnight();
      }, delayMs);
    };

    let timerId = scheduleMidnight();
    const onVis = () => {
      if (document.visibilityState === 'visible') sync();
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  return today;
}
