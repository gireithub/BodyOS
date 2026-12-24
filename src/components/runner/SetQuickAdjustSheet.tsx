import { useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { stepDumbbellWeight } from '../../domain/compose';
import type { DraftMainExercise, DraftSetState } from '../../types/models';
import { LOAD_MODE_SUFFIX, REP_UNIT_HINT } from './MainSetRow';

/** 底部大触控调参抽屉：44px+ 步进器 + 器械档位直选 + 顺延剩余组 + 同步默认重量 */
export function SetQuickAdjustSheet({
  exercise,
  canSyncDefaultWeight,
  setIdx,
  setItem,
  dumbbellSteps,
  onClose,
  onApply,
  onSyncDefaultWeight,
}: {
  exercise: DraftMainExercise;
  canSyncDefaultWeight: boolean;
  setIdx: number;
  setItem: DraftSetState;
  dumbbellSteps: number[];
  onClose: () => void;
  onApply: (next: { weightKg?: number; reps: number; cascadeRemaining: boolean }) => void;
  onSyncDefaultWeight: (weightKg: number) => Promise<void>;
}) {
  const isTimed = exercise.measure === 'time';
  const [weightKg, setWeightKg] = useState<number | undefined>(setItem.actualWeightKg);
  const [reps, setReps] = useState<number>(setItem.actualReps);
  const [cascadeRemaining, setCascadeRemaining] = useState(
    setItem.actualWeightKg !== undefined,
  );
  const [syncedNotice, setSyncedNotice] = useState(false);

  const updateWeight = (nextKg: number | undefined) => {
    setWeightKg(nextKg);
    setSyncedNotice(false);
  };

  const stepWeight = (dir: -1 | 1) => {
    updateWeight(stepDumbbellWeight(weightKg, dumbbellSteps, dir));
  };

  const weightChanged = weightKg !== setItem.actualWeightKg;
  const showCascadeOption = weightKg !== undefined || weightChanged;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 sm:items-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isTimed ? '微调本组重量与时长' : '微调本组重量与次数'}
    >
      <div
        className="w-full max-w-md space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-black">
              第 {setIdx + 1} 组微调 · {exercise.displayName}
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              目标 {setItem.targetWeightKg !== undefined ? `${setItem.targetWeightKg} kg × ` : ''}
              {isTimed
                ? `${setItem.targetReps} 秒`
                : `${exercise.toFailure ? `≥${setItem.targetReps}` : setItem.targetReps} ${REP_UNIT_HINT[exercise.repUnit]}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-2 rounded-2xl bg-[var(--bg-page)] p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[var(--text-secondary)]">
              负重（{LOAD_MODE_SUFFIX[exercise.loadMode]}）
            </span>
            {weightKg !== undefined && (
              <button
                type="button"
                onClick={() => updateWeight(undefined)}
                className="text-[11px] font-semibold text-[var(--text-secondary)] underline"
              >
                改回自重
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => stepWeight(-1)}
              className="tap-scale inline-flex h-12 w-14 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]"
            >
              <Minus className="h-5 w-5" />
            </button>
            <div className="tabular-nums flex-1 text-center text-2xl font-black">
              {weightKg !== undefined ? `${weightKg} kg` : '自重'}
            </div>
            <button
              type="button"
              onClick={() => stepWeight(1)}
              className="tap-scale inline-flex h-12 w-14 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>

          {dumbbellSteps.length > 0 && (
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pt-1">
              {dumbbellSteps.map((step) => (
                <button
                  key={step}
                  type="button"
                  onClick={() => updateWeight(step)}
                  className={`tap-scale shrink-0 rounded-xl px-3 py-1.5 font-mono text-xs font-bold ${
                    weightKg === step
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                  }`}
                >
                  {step}
                </button>
              ))}
            </div>
          )}

          {showCascadeOption && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 text-xs">
              <label className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={cascadeRemaining}
                  onChange={(e) => setCascadeRemaining(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
                <span>同时顺延到后续未完成组</span>
              </label>
              {weightKg !== undefined && canSyncDefaultWeight && (
                <button
                  type="button"
                  onClick={async () => {
                    await onSyncDefaultWeight(weightKg);
                    setSyncedNotice(true);
                  }}
                  className="rounded-xl bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-extrabold text-[var(--accent)]"
                >
                  {syncedNotice ? '✓ 已设为今后默认' : '设为今后默认重量'}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="space-y-2 rounded-2xl bg-[var(--bg-page)] p-3.5">
          <div className="text-xs font-bold text-[var(--text-secondary)]">
            {isTimed ? '实际时长（秒）' : `实际次数（${REP_UNIT_HINT[exercise.repUnit]}）`}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setReps((r) => Math.max(0, r - (isTimed ? 10 : 2)))}
              className="tap-scale inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-black"
            >
              {isTimed ? '-10' : '-2'}
            </button>
            <button
              type="button"
              onClick={() => setReps((r) => Math.max(0, r - (isTimed ? 5 : 1)))}
              className="tap-scale inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]"
            >
              <Minus className="h-5 w-5" />
            </button>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={600}
              value={reps}
              onChange={(e) => {
                const n = Number.parseInt(e.target.value, 10);
                setReps(Number.isFinite(n) && n >= 0 ? n : 0);
              }}
              className="tabular-nums h-12 w-full flex-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-center text-2xl font-black outline-none focus:border-[var(--accent)]"
            />
            <button
              type="button"
              onClick={() => setReps((r) => r + (isTimed ? 5 : 1))}
              className="tap-scale inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]"
            >
              <Plus className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setReps((r) => r + (isTimed ? 10 : 2))}
              className="tap-scale inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-black"
            >
              {isTimed ? '+10' : '+2'}
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onApply({
              weightKg,
              reps,
              cascadeRemaining: showCascadeOption ? cascadeRemaining : false,
            });
            onClose();
          }}
          className="tap-scale min-h-[48px] w-full rounded-2xl bg-[var(--accent)] text-sm font-black text-[var(--accent-fg)]"
        >
          确认应用
        </button>
      </div>
    </div>
  );
}
