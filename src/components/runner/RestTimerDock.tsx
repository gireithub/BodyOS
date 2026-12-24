import { SkipForward } from 'lucide-react';
import type { RestTimerState } from '../../types/models';
import { formatClock } from './RunnerShell';

/**
 * 主训与康复共用的底部组间休息条（纯展示，倒计时由调用方 Dock 的 useDriftFreeTimer 驱动）。
 */
export function RestTimerDock({
  restTimer,
  remainingSec,
  stepSec,
  onAdjustRest,
  onSkipRest,
}: {
  restTimer: RestTimerState;
  remainingSec: number;
  stepSec: number;
  onAdjustRest: (deltaSec: number) => void;
  onSkipRest: () => void;
}) {
  const pct =
    restTimer.totalSec > 0
      ? Math.min(100, Math.max(0, ((restTimer.totalSec - remainingSec) / restTimer.totalSec) * 100))
      : 0;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2.5">
          <span className="text-xs font-bold text-[var(--timer)]">组间休息</span>
          <span className="tabular-nums text-3xl font-black text-[var(--text-primary)]">
            {formatClock(remainingSec)}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onAdjustRest(-stepSec)}
            className="tap-scale inline-flex h-11 items-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-extrabold"
          >
            -{stepSec}s
          </button>
          <button
            type="button"
            onClick={() => onAdjustRest(stepSec)}
            className="tap-scale inline-flex h-11 items-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-extrabold"
          >
            +{stepSec}s
          </button>
          <button
            type="button"
            onClick={onSkipRest}
            className="tap-scale inline-flex h-11 items-center gap-1 rounded-2xl bg-[var(--timer)] px-4 text-xs font-black text-[var(--timer-fg)]"
          >
            <SkipForward className="h-3.5 w-3.5" />
            <span>跳过</span>
          </button>
        </div>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
        <div
          className="h-full rounded-full bg-[var(--timer)] transition-all duration-200"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
