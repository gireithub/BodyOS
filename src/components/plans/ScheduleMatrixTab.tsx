import { useMemo, useState } from 'react';
import { Dumbbell, Play } from 'lucide-react';
import { EXERCISE_MAP } from '../../catalog/exercises';
import { composeExerciseTarget, isDeloadSession } from '../../domain/compose';
import { SegmentedControl } from '../ui/FormKit';
import type { QueueState } from '../../domain/queue';
import type { ExerciseDef, PlansFile, ResistanceTier, SessionRef, StateFile } from '../../types/models';

export interface ScheduleMatrixTabProps {
  plans: PlansFile;
  state: StateFile;
  days: string[];
  queueState: QueueState;
  currentCycle: number;
  onJumpToSession: (ref: SessionRef) => void;
  onStartFromMatrix: (ref: SessionRef, isAdHoc: boolean) => void;
  onOpenGuide: (exercise: ExerciseDef, tier?: ResistanceTier) => void;
}

export function ScheduleMatrixTab({
  plans,
  state,
  days,
  queueState,
  currentCycle,
  onJumpToSession,
  onStartFromMatrix,
  onOpenGuide,
}: ScheduleMatrixTabProps) {
  const [matrixWeek, setMatrixWeek] = useState<number>(1);
  const weeks = useMemo(
    () => Array.from({ length: plans.cycle.weeks }, (_, i) => i + 1),
    [plans.cycle.weeks],
  );
  const safeMatrixWeek = Math.min(Math.max(1, matrixWeek), plans.cycle.weeks);

  return (
    <div className="space-y-3">
      <SegmentedControl
        className="w-full"
        value={safeMatrixWeek}
        options={weeks.map((w) => ({
          value: w,
          label: `第 ${w} 周`,
          badge: plans.cycle.peakWeeks.includes(w) ? '峰值' : undefined,
        }))}
        onChange={setMatrixWeek}
      />

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {days.map((dayId) => {
          const sess = plans.sessions[dayId];
          if (!sess || sess.deletedAt) return null;
          const deload = isDeloadSession(plans.cycle, safeMatrixWeek, dayId);
          const isCurrentNext =
            queueState.status === 'ready' &&
            queueState.session.week === safeMatrixWeek &&
            queueState.session.day === dayId;

          return (
            <div
              key={dayId}
              className={`surface-card space-y-3 rounded-3xl p-4 ${
                isCurrentNext ? 'ring-2 ring-[var(--accent)]' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs font-black text-[var(--accent)]">
                      W{safeMatrixWeek} · {dayId}
                    </span>
                    {deload && (
                      <span className="rounded bg-[var(--timer-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--timer)]">
                        减载
                      </span>
                    )}
                    {isCurrentNext && (
                      <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-black text-[var(--accent)]">
                        下一节
                      </span>
                    )}
                  </div>
                  <h3 className="mt-0.5 text-base font-black">{sess.name}</h3>
                </div>

                <div className="flex shrink-0 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onJumpToSession({
                        cycle: currentCycle,
                        week: safeMatrixWeek,
                        day: dayId,
                      })
                    }
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-secondary)]"
                  >
                    设为下节
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onStartFromMatrix(
                        { cycle: currentCycle, week: safeMatrixWeek, day: dayId },
                        !isCurrentNext,
                      )
                    }
                    className="tap-scale inline-flex items-center gap-1 rounded-xl bg-[var(--accent)] px-3 py-1.5 text-[11px] font-black text-[var(--accent-fg)]"
                  >
                    <Play className="h-3 w-3 fill-current" />
                    <span>开练</span>
                  </button>
                </div>
              </div>

              <ul className="divide-y divide-[var(--border-subtle)] text-xs">
                {sess.exercises.map((item, idx) => {
                  const ex = EXERCISE_MAP[item.exerciseId] ?? plans.customExercises[item.exerciseId];
                  const presc = item.weeks[safeMatrixWeek];
                  if (!ex || !presc) return null;
                  const composed = composeExerciseTarget(
                    presc,
                    ex,
                    state.exerciseResistance[item.exerciseId],
                    plans.tierRules,
                    deload,
                  );
                  return (
                    <li
                      key={`${item.exerciseId}-${idx}`}
                      className="flex items-center justify-between gap-2 py-2"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenGuide(ex, composed.tier)}
                        className="flex min-w-0 items-center gap-2 text-left hover:text-[var(--accent)]"
                      >
                        <Dumbbell className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                        <span className="truncate font-bold">{composed.displayName}</span>
                      </button>
                      <span className="shrink-0 font-mono text-[11px] text-[var(--text-secondary)]">
                        {composed.weightKg !== undefined ? `${composed.weightKg}kg · ` : ''}
                        {composed.sets}×
                        {composed.measure === 'time'
                          ? `${composed.targetReps}s`
                          : composed.targetReps}
                        {composed.measure === 'time' ? '' : ` · ${composed.tempo}`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
