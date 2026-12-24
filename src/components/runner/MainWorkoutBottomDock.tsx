import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  useDriftFreeTimer,
  type DriftFreeTimerCompleteInfo,
} from '../../hooks/useDriftFreeTimer';
import type { DraftMainExercise, RestTimerState } from '../../types/models';
import { RestTimerDock } from './RestTimerDock';

/** 隔离底部组休/主按钮 Dock：计时跳秒只重绘底部栏，永不遮挡上方内容 */
export function MainWorkoutBottomDock({
  exercise,
  exerciseIdx,
  totalExercises,
  restTimer,
  onCompleteNextSet,
  onAdjustRest,
  onSkipRest,
  onRestDone,
  onPrevExercise,
  onNextExercise,
  onGoStretch,
}: {
  exercise: DraftMainExercise | undefined;
  exerciseIdx: number;
  totalExercises: number;
  restTimer: RestTimerState | undefined;
  onCompleteNextSet: (setIdx: number) => void;
  onAdjustRest: (deltaSec: number) => void;
  onSkipRest: () => void;
  onRestDone: (info: DriftFreeTimerCompleteInfo) => void;
  onPrevExercise: () => void;
  onNextExercise: () => void;
  onGoStretch: () => void;
}) {
  const timer = useDriftFreeTimer(restTimer?.endTimestamp, onRestDone);
  const isResting = Boolean(restTimer && timer.running);

  if (isResting && restTimer) {
    return (
      <RestTimerDock
        restTimer={restTimer}
        remainingSec={timer.remainingSec}
        stepSec={15}
        onAdjustRest={onAdjustRest}
        onSkipRest={onSkipRest}
      />
    );
  }

  const nextSetIdx = exercise ? exercise.sets.findIndex((s) => !s.completed) : -1;
  const nextSet = nextSetIdx >= 0 && exercise ? exercise.sets[nextSetIdx] : null;
  const hasPrev = exerciseIdx > 0;
  const hasNext = exerciseIdx < totalExercises - 1;

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        disabled={!hasPrev}
        onClick={onPrevExercise}
        aria-label="上一动作"
        className="tap-scale inline-flex h-13 w-12 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] disabled:opacity-30"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>

      {nextSet && exercise ? (
        <button
          type="button"
          onClick={() => onCompleteNextSet(nextSetIdx)}
          className="tap-scale flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-4 text-sm font-black text-[var(--accent-fg)] shadow-lg"
        >
          <Check className="h-5 w-5 stroke-[3]" />
          <span className="truncate">
            完成第 {nextSetIdx + 1} 组
            <span className="ml-1.5 font-mono text-xs opacity-85">
              {nextSet.actualWeightKg !== undefined
                ? `${nextSet.actualWeightKg}kg × ${nextSet.actualReps}`
                : `${nextSet.actualReps}${exercise.measure === 'time' ? 's' : ' 次'}`}
            </span>
          </span>
        </button>
      ) : hasNext ? (
        <button
          type="button"
          onClick={onNextExercise}
          className="tap-scale flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-4 text-sm font-black text-[var(--accent-fg)] shadow-lg"
        >
          <span>下一动作</span>
          <ChevronRight className="h-5 w-5" />
        </button>
      ) : (
        <button
          type="button"
          onClick={onGoStretch}
          className="tap-scale flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--timer)] px-4 text-sm font-black text-[var(--timer-fg)] shadow-lg"
        >
          <span>全部完成 · 进入拉伸</span>
          <ChevronRight className="h-5 w-5" />
        </button>
      )}

      <button
        type="button"
        disabled={!hasNext}
        onClick={onNextExercise}
        aria-label="下一动作"
        className="tap-scale inline-flex h-13 w-12 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] disabled:opacity-30"
      >
        <ChevronRight className="h-5 w-5" />
      </button>
    </div>
  );
}
