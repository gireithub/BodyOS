import { useState } from 'react';
import { Save, Trash2, X } from 'lucide-react';
import { EXERCISE_MAP } from '../../catalog/exercises';
import type { ExerciseDef, WorkoutLog } from '../../types/models';

export interface WorkoutEditModalProps {
  initialWorkout: WorkoutLog;
  customExercises?: Record<string, ExerciseDef>;
  onClose: () => void;
  onSave: (log: Omit<WorkoutLog, 'updatedAt' | 'updatedBy'>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

/**
 * 隔离的训练明细修订弹窗：按键输入状态完全局限于弹窗内部，绝不触发 HistoryPage 全页图表重绘。
 */
export function WorkoutEditModal({
  initialWorkout,
  customExercises = {},
  onClose,
  onSave,
  onDelete,
}: WorkoutEditModalProps) {
  const [draft, setDraft] = useState<WorkoutLog>(() => structuredClone(initialWorkout));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center"
      onClick={() => {
        if (!saving) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div>
            <h3 className="text-base font-black">
              C{draft.session.cycle}·W{draft.session.week}·{draft.session.day} 训练明细
            </h3>
            <p className="font-mono text-[11px] text-[var(--text-secondary)]">{draft.date}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-elevated)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--text-secondary)]">
              训练备注
            </label>
            <input
              type="text"
              value={draft.note ?? ''}
              onChange={(e) => setDraft((prev) => ({ ...prev, note: e.target.value }))}
              placeholder="补充或修改本次备注…"
              className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs outline-none focus:border-[var(--accent)]"
            />
          </div>

          {draft.exercises.map((exLog, exIdx) => {
            const exDef = EXERCISE_MAP[exLog.exerciseId] ?? customExercises[exLog.exerciseId];
            return (
              <div
                key={`${exLog.exerciseId}-${exIdx}`}
                className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3"
              >
                <div className="flex items-center justify-between text-xs font-black">
                  <span>{exLog.variantName ?? exDef?.name ?? exLog.exerciseId}</span>
                  <span className="font-mono text-[11px] text-[var(--accent)]">L{exLog.tier}</span>
                </div>
                <div className="space-y-1.5">
                  {exLog.sets.map((s, setIdx) => (
                    <div
                      key={setIdx}
                      className="flex items-center gap-2 rounded-xl bg-[var(--bg-card)] px-2.5 py-1.5 text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={s.completed}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            exercises: prev.exercises.map((ex, i) =>
                              i === exIdx
                                ? {
                                    ...ex,
                                    sets: ex.sets.map((st, j) =>
                                      j === setIdx ? { ...st, completed: e.target.checked } : st,
                                    ),
                                  }
                                : ex,
                            ),
                          }))
                        }
                        className="h-4 w-4 accent-[var(--accent)]"
                      />
                      <span className="w-8 font-mono text-[11px] text-[var(--text-muted)]">
                        #{setIdx + 1}
                      </span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        placeholder="自重"
                        value={s.actualWeightKg ?? ''}
                        onChange={(e) => {
                          const n = Number.parseFloat(e.target.value);
                          setDraft((prev) => ({
                            ...prev,
                            exercises: prev.exercises.map((ex, i) =>
                              i === exIdx
                                ? {
                                    ...ex,
                                    sets: ex.sets.map((st, j) =>
                                      j === setIdx
                                        ? {
                                            ...st,
                                            actualWeightKg:
                                              Number.isFinite(n) && n > 0 ? n : undefined,
                                          }
                                        : st,
                                    ),
                                  }
                                : ex,
                            ),
                          }));
                        }}
                        className="h-8 w-16 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 text-center font-mono text-xs outline-none focus:border-[var(--accent)]"
                      />
                      <span className="text-[11px] text-[var(--text-muted)]">kg ×</span>
                      <input
                        type="number"
                        min="0"
                        value={s.actualReps}
                        onChange={(e) => {
                          const n = Number.parseInt(e.target.value, 10);
                          setDraft((prev) => ({
                            ...prev,
                            exercises: prev.exercises.map((ex, i) =>
                              i === exIdx
                                ? {
                                    ...ex,
                                    sets: ex.sets.map((st, j) =>
                                      j === setIdx
                                        ? {
                                            ...st,
                                            actualReps: Number.isFinite(n) && n >= 0 ? n : 0,
                                          }
                                        : st,
                                    ),
                                  }
                                : ex,
                            ),
                          }));
                        }}
                        className="h-8 w-14 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 text-center font-mono text-xs outline-none focus:border-[var(--accent)]"
                      />
                      <span className="text-[11px] text-[var(--text-muted)]">次</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <div className="space-y-2.5 border-t border-[var(--border-subtle)] p-4">
          {confirmDelete ? (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs">
              <span className="font-bold text-[var(--danger)]">
                确定删除此条记录？（将同步回滚队列）
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    setSaving(true);
                    try {
                      await onDelete(draft.id);
                      onClose();
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="rounded-xl bg-[var(--danger)] px-3 py-1.5 font-black text-white disabled:opacity-50"
                >
                  确认删除
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-xl bg-[var(--bg-card)] px-3 py-1.5 font-bold"
                >
                  取消
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmDelete(true)}
                className="tap-scale inline-flex h-11 items-center gap-1 rounded-2xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-3.5 text-xs font-bold text-[var(--danger)]"
              >
                <Trash2 className="h-4 w-4" />
                <span>删除</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  setSaving(true);
                  try {
                    const { updatedAt: _u, updatedBy: _ub, ...rest } = draft;
                    await onSave(rest);
                    onClose();
                  } finally {
                    setSaving(false);
                  }
                }}
                className="tap-scale inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[var(--accent)] text-xs font-black text-[var(--accent-fg)] disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                <span>{saving ? '保存中…' : '保存修订'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
