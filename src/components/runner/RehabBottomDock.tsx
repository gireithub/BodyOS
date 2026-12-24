import { Check, ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react';
import {
  useDriftFreeTimer,
  type DriftFreeTimerCompleteInfo,
} from '../../hooks/useDriftFreeTimer';
import type { RehabDraftStep, RestTimerState } from '../../types/models';
import { RestTimerDock } from './RestTimerDock';

/** 隔离底部组休/主按钮 Dock：倒计时刷新完全局限于本组件，不触发 RehabRunner 重渲染 */
export function RehabBottomDock({
  step,
  hasPrev,
  hasNext,
  restTimer,
  onPrev,
  onNext,
  onUndoSet,
  onCompleteSet,
  onOpenFinish,
  onAdjustRest,
  onSkipRest,
  onRestDone,
}: {
  step: RehabDraftStep | undefined;
  hasPrev: boolean;
  hasNext: boolean;
  restTimer: RestTimerState | undefined;
  onPrev: () => void;
  onNext: () => void;
  onUndoSet: () => void;
  onCompleteSet: () => void;
  onOpenFinish: () => void;
  onAdjustRest: (deltaSec: number) => void;
  onSkipRest: () => void;
  onRestDone: (info: DriftFreeTimerCompleteInfo) => void;
}) {
  const timer = useDriftFreeTimer(restTimer?.endTimestamp, onRestDone);
  const isResting = Boolean(restTimer && timer.running);

  if (isResting && restTimer) {
    return (
      <RestTimerDock
        restTimer={restTimer}
        remainingSec={timer.remainingSec}
        stepSec={10}
        onAdjustRest={onAdjustRest}
        onSkipRest={onSkipRest}
      />
    );
  }

  if (!step) return null;
  const stepDone = step.completedSets >= step.sets;

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        disabled={!hasPrev}
        onClick={onPrev}
        aria-label="上一项"
        className="tap-scale inline-flex h-13 w-12 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] disabled:opacity-30"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>

      {step.completedSets > 0 && (
        <button
          type="button"
          onClick={onUndoSet}
          aria-label="撤回 1 组"
          className="tap-scale inline-flex h-13 w-12 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]"
        >
          <Minus className="h-5 w-5" />
        </button>
      )}

      {!stepDone ? (
        <button
          type="button"
          onClick={onCompleteSet}
          className="tap-scale flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--rehab)] px-4 text-sm font-black text-[var(--rehab-fg)] shadow-lg"
        >
          <Plus className="h-5 w-5 stroke-[3]" />
          <span>
            完成第 {step.completedSets + 1}/{step.sets} 组
          </span>
        </button>
      ) : hasNext ? (
        <button
          type="button"
          onClick={onNext}
          className="tap-scale flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-4 text-sm font-black text-[var(--accent-fg)] shadow-lg"
        >
          <span>下一项</span>
          <ChevronRight className="h-5 w-5" />
        </button>
      ) : (
        <button
          type="button"
          onClick={onOpenFinish}
          className="tap-scale flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-4 text-sm font-black text-[var(--accent-fg)] shadow-lg"
        >
          <Check className="h-5 w-5 stroke-[3]" />
          <span>全部完成 · 提交打卡</span>
        </button>
      )}

      <button
        type="button"
        disabled={!hasNext}
        onClick={onNext}
        aria-label="下一项"
        className="tap-scale inline-flex h-13 w-12 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] disabled:opacity-30"
      >
        <ChevronRight className="h-5 w-5" />
      </button>
    </div>
  );
}
