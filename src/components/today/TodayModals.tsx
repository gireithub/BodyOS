import { Minus, Plus, X } from 'lucide-react';
import { exerciseUsesWeightAtTier } from '../../domain/compose';
import {
  applyExerciseResistanceWithUndo,
  computeNextTierPatch,
  computeSteppedWeightPatch,
} from '../../domain/resistanceActions';
import type {
  ExerciseDef,
  PlansFile,
  ResistanceTier,
  SessionRef,
  StateFile,
} from '../../types/models';

export function SwitchSessionModal({
  open,
  plans,
  currentCycle,
  hasActiveWorkoutDraft,
  onClose,
  onJump,
  onStartAdHoc,
  onRequestOverwrite,
}: {
  open: boolean;
  plans: PlansFile;
  currentCycle: number;
  hasActiveWorkoutDraft: boolean;
  onClose: () => void;
  onJump: (ref: SessionRef) => void;
  onStartAdHoc: (ref: SessionRef) => void;
  onRequestOverwrite: (ref: SessionRef) => void;
}) {
  if (!open) return null;
  const weeks = Array.from({ length: plans.cycle.weeks }, (_, i) => i + 1);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="max-h-[85dvh] w-full max-w-md space-y-3 overflow-y-auto rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-black">临时切换 / 跳转课次</h3>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-elevated)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-xs text-[var(--text-secondary)]">
          「临时开练」默认不推进队列；「设为下节」会更新弹性队列指针。
        </p>
        <div className="space-y-3">
          {weeks.map((w) => (
            <div key={w} className="space-y-1.5">
              <div className="text-xs font-bold text-[var(--text-secondary)]">第 {w} 周</div>
              <div className="grid grid-cols-1 gap-1.5">
                {plans.cycle.days.map((d) => {
                  const sess = plans.sessions[d];
                  if (!sess || sess.deletedAt) return null;
                  const ref: SessionRef = { cycle: currentCycle, week: w, day: d };
                  return (
                    <div
                      key={`${w}-${d}`}
                      className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--bg-page)] px-3 py-2 text-xs"
                    >
                      <span className="truncate font-bold">
                        W{w}·{d} {sess.name}
                      </span>
                      <div className="flex shrink-0 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onJump(ref);
                            onClose();
                          }}
                          className="rounded-xl border border-[var(--border-subtle)] px-2.5 py-1 font-bold text-[var(--text-secondary)]"
                        >
                          设为下节
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            if (hasActiveWorkoutDraft) {
                              onRequestOverwrite(ref);
                            } else {
                              onStartAdHoc(ref);
                            }
                          }}
                          className="rounded-xl bg-[var(--accent)] px-2.5 py-1 font-black text-[var(--accent-fg)]"
                        >
                          临时开练
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function QuickTweakModal({
  exercise,
  state,
  dumbbellSteps,
  onClose,
}: {
  exercise: ExerciseDef | null;
  state: StateFile;
  dumbbellSteps: number[];
  onClose: () => void;
}) {
  if (!exercise) return null;
  const cur = state.exerciseResistance[exercise.id] ?? { tier: 1 as const, repBonus: 0 };
  const maxTier = exercise.maxTier ?? 4;
  const canWeight = exerciseUsesWeightAtTier(exercise, cur.tier);
  const sortedSteps = [...dumbbellSteps].sort((a, b) => a - b);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-sm space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-black">快调 · {exercise.name}</h3>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-elevated)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-bold text-[var(--text-secondary)]">抗阻等级</div>
          <div className="grid grid-cols-4 gap-1.5">
            {([1, 2, 3, 4] as ResistanceTier[]).map((t) => (
              <button
                key={t}
                type="button"
                disabled={t > maxTier}
                onClick={() => {
                  const next = computeNextTierPatch(exercise, t, sortedSteps);
                  void applyExerciseResistanceWithUndo(exercise, next);
                }}
                className={`min-h-[42px] rounded-xl text-xs font-black disabled:opacity-25 ${
                  cur.tier === t
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'bg-[var(--bg-page)] text-[var(--text-secondary)]'
                }`}
              >
                L{t}
              </button>
            ))}
          </div>
        </div>

        {canWeight && (
          <div className="space-y-2">
            <div className="text-xs font-bold text-[var(--text-secondary)]">固定负重（kg）</div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = computeSteppedWeightPatch(exercise.id, -1, sortedSteps);
                  void applyExerciseResistanceWithUndo(exercise, next);
                }}
                className="inline-flex h-11 w-12 items-center justify-center rounded-2xl bg-[var(--bg-page)]"
              >
                <Minus className="h-4 w-4" />
              </button>
              <div className="tabular-nums flex-1 text-center font-mono text-xl font-black">
                {cur.weightKg !== undefined
                  ? `${cur.weightKg} kg`
                  : `未设（起 ${sortedSteps[0] ?? 5} kg）`}
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = computeSteppedWeightPatch(exercise.id, 1, sortedSteps);
                  void applyExerciseResistanceWithUndo(exercise, next);
                }}
                className="inline-flex h-11 w-12 items-center justify-center rounded-2xl bg-[var(--bg-page)]"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
              {dumbbellSteps.map((step) => (
                <button
                  key={step}
                  type="button"
                  onClick={() =>
                    void applyExerciseResistanceWithUndo(exercise, {
                      tier: cur.tier,
                      repBonus: cur.repBonus,
                      weightKg: step,
                    })
                  }
                  className={`shrink-0 rounded-xl px-3 py-1.5 font-mono text-xs font-bold ${
                    cur.weightKg === step
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'bg-[var(--bg-page)] text-[var(--text-secondary)]'
                  }`}
                >
                  {step}
                </button>
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="min-h-[46px] w-full rounded-2xl bg-[var(--accent)] text-xs font-black text-[var(--accent-fg)]"
        >
          完成
        </button>
      </div>
    </div>
  );
}

export function OverwriteAdHocModal({
  target,
  onClose,
  onResumeCurrent,
  onConfirmOverwrite,
}: {
  target: SessionRef | null;
  onClose: () => void;
  onResumeCurrent: () => void;
  onConfirmOverwrite: (ref: SessionRef) => void;
}) {
  if (!target) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-sm space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base font-black">当前有进行中的训练草稿</h3>
        <p className="text-xs text-[var(--text-secondary)]">
          直接临时开练 W{target.week}·{target.day} 将覆盖当前未完成草稿。
        </p>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onResumeCurrent();
            }}
            className="min-h-[44px] w-full rounded-2xl bg-[var(--accent)] text-xs font-black text-[var(--accent-fg)]"
          >
            继续原草稿
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onConfirmOverwrite(target);
              }}
              className="flex-1 rounded-2xl bg-[var(--danger)] py-2.5 text-xs font-black text-white"
            >
              覆盖并临时开练
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-2xl bg-[var(--bg-elevated)] py-2.5 text-xs font-bold"
            >
              取消
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export type DiscardDraftTarget =
  | null
  | { kind: 'workout' }
  | { kind: 'rehab'; slot: string; label: string };

export function ConfirmDiscardDraftModal({
  target,
  onClose,
  onConfirm,
}: {
  target: DiscardDraftTarget;
  onClose: () => void;
  onConfirm: (target: NonNullable<DiscardDraftTarget>) => void;
}) {
  if (!target) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-sm space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base font-black">确认放弃进行中的草稿？</h3>
        <p className="text-xs text-[var(--text-secondary)]">
          {target.kind === 'workout'
            ? '本次已打勾的主训组次将不会保存（放弃后 5 秒内仍可点击顶部撤销条恢复）。'
            : `「${target.label}」未保存进度将被清除（5 秒内可撤销恢复）。`}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              onConfirm(target);
              onClose();
            }}
            className="flex-1 rounded-2xl bg-[var(--danger)] py-2.5 text-xs font-black text-white"
          >
            确认放弃
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-2xl bg-[var(--bg-elevated)] py-2.5 text-xs font-bold"
          >
            保留草稿
          </button>
        </div>
      </div>
    </div>
  );
}
