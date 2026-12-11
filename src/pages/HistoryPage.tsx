import { useMemo, useState } from 'react';
import {
  ChevronRight,
  Dumbbell,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { EXERCISE_MAP } from '../catalog/exercises';
import { ActivityHeatmap } from '../components/charts/ActivityHeatmap';
import { AnklePainChart } from '../components/charts/AnklePainChart';
import { VolumeTrendChart } from '../components/charts/VolumeTrendChart';
import { buildActivityHeatmap, buildAnkleLoadPainSeries } from '../domain/analytics';
import { useLocalToday } from '../hooks/useLocalToday';
import { useAppStore } from '../stores/useAppStore';
import type { RehabLog, RehabMode, WorkoutLog } from '../types/models';

const MODE_NAME: Record<RehabMode, string> = {
  daily: '脚踝每日完整版',
  protective: '脚踝红灯保护降阶',
  minimal: '脚踝 2 分钟保底版',
  core_strength: '核心护腰完整版',
  core_quick: '侧桥+臀桥精简版',
  acute_relief: '长途开车 5 分钟急救',
};

function summarizeWorkout(w: WorkoutLog): { doneSets: number; totalSets: number; volumeKg: number } {
  let doneSets = 0;
  let totalSets = 0;
  let volumeKg = 0;
  for (const ex of w.exercises) {
    const mult = ex.loadMode === 'pair' ? 2 : 1;
    const sideMult = ex.repUnit === 'per-side' ? 2 : 1;
    for (const s of ex.sets) {
      totalSets += 1;
      if (s.completed) {
        doneSets += 1;
        if (s.actualWeightKg) {
          volumeKg += s.actualWeightKg * mult * s.actualReps * sideMult;
        }
      }
    }
  }
  return { doneSets, totalSets, volumeKg: Math.round(volumeKg) };
}

export function HistoryPage() {
  const state = useAppStore((s) => s.state);
  const plans = useAppStore((s) => s.plans);
  const workouts = useAppStore((s) => s.workouts);
  const rehabLogs = useAppStore((s) => s.rehabLogs);
  const checkIns = useAppStore((s) => s.checkIns);
  const updateWorkoutLog = useAppStore((s) => s.updateWorkoutLog);
  const deleteWorkoutLog = useAppStore((s) => s.deleteWorkoutLog);

  const [editingWorkout, setEditingWorkout] = useState<WorkoutLog | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const today = useLocalToday();
  const validWorkouts = useMemo(
    () =>
      workouts
        .filter((w) => !w.deletedAt)
        .sort((a, b) => (a.endedAt < b.endedAt ? 1 : -1)),
    [workouts],
  );
  const validRehabs = useMemo(
    () =>
      rehabLogs
        .filter((r) => !r.deletedAt)
        .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)),
    [rehabLogs],
  );
  const validCheckIns = useMemo(() => checkIns.filter((c) => !c.deletedAt), [checkIns]);

  const heatmapCells = useMemo(
    () => buildActivityHeatmap(today, 12, validWorkouts, validRehabs, validCheckIns),
    [today, validWorkouts, validRehabs, validCheckIns],
  );
  const painSeries = useMemo(
    () => buildAnkleLoadPainSeries(today, validCheckIns, 28),
    [today, validCheckIns],
  );

  if (!state) return null;

  const recentRehabs = validRehabs.slice(0, 12);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 pt-2 pb-6">
      <header>
        <h1 className="text-2xl font-black tracking-tight">记录与趋势</h1>
        <p className="text-xs text-[var(--text-secondary)]">
          日历热力图 · 脚踝步行痛阈 · 力量容量 · 历史训练明细可点击修订/删除
        </p>
      </header>

      <div className="grid grid-cols-3 gap-2.5">
        <div className="surface-card rounded-3xl p-4 text-center">
          <div className="tabular-nums text-2xl font-black text-[var(--accent)]">
            {validWorkouts.length}
          </div>
          <div className="mt-0.5 text-xs font-bold text-[var(--text-secondary)]">主训记录</div>
        </div>
        <div className="surface-card rounded-3xl p-4 text-center">
          <div className="tabular-nums text-2xl font-black text-[var(--rehab)]">
            {validRehabs.length}
          </div>
          <div className="mt-0.5 text-xs font-bold text-[var(--text-secondary)]">康复/急救</div>
        </div>
        <div className="surface-card rounded-3xl p-4 text-center">
          <div className="tabular-nums text-2xl font-black text-[var(--timer)]">
            {validCheckIns.length}
          </div>
          <div className="mt-0.5 text-xs font-bold text-[var(--text-secondary)]">微日志天数</div>
        </div>
      </div>

      {/* 图表区：宽屏自动双列 */}
      <ActivityHeatmap cells={heatmapCells} weeks={12} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <AnklePainChart buckets={painSeries.buckets} points={painSeries.points} />
        <VolumeTrendChart
          workouts={validWorkouts}
          state={state}
          customExercises={plans?.customExercises}
        />
      </div>

      {/* 历史明细两栏区：左=主训历史（可点开修订/删改），右=康复与急救历史 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
        <section className="surface-card rounded-3xl p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black">近期力量主训记录</h2>
            <span className="text-[11px] text-[var(--text-muted)]">点条目查看或修订</span>
          </div>
          {validWorkouts.length === 0 ? (
            <p className="mt-3 text-xs text-[var(--text-secondary)]">暂无主训记录。</p>
          ) : (
            <ul className="mt-2 divide-y divide-[var(--border-subtle)]">
              {validWorkouts.slice(0, 20).map((w) => {
                const stats = summarizeWorkout(w);
                const sessName = plans?.sessions[w.session.day]?.name ?? w.session.day;
                return (
                  <li key={w.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteId(null);
                        setEditingWorkout(structuredClone(w));
                      }}
                      className="tap-scale flex w-full items-center justify-between gap-2 py-3 text-left"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <Dumbbell className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                          <span className="truncate text-xs font-extrabold">
                            C{w.session.cycle}·W{w.session.week}·{w.session.day} {sessName}
                          </span>
                          {w.outcome === 'incomplete' && (
                            <span className="rounded bg-[var(--rehab-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--rehab)]">
                              未完
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                          {stats.doneSets}/{stats.totalSets} 组
                          {stats.volumeKg > 0 ? ` · 容量 ${stats.volumeKg} kg` : ''}
                          {w.note ? ` · ${w.note}` : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1 font-mono text-[11px] text-[var(--text-secondary)]">
                        <span>{w.date}</span>
                        <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="surface-card rounded-3xl p-4">
          <h2 className="text-sm font-black">近期康复与护腰急救历史</h2>
          {recentRehabs.length === 0 ? (
            <p className="mt-3 text-xs text-[var(--text-secondary)]">暂无康复或急救打卡记录。</p>
          ) : (
            <ul className="mt-2 divide-y divide-[var(--border-subtle)] text-xs">
              {recentRehabs.map((log: RehabLog) => {
                const modName = plans?.rehabModules[log.moduleId]?.name;
                const label =
                  log.moduleId === 'right-ankle' || log.moduleId === 'core-back'
                    ? MODE_NAME[log.mode]
                    : modName
                      ? `${modName}${log.mode === 'minimal' ? '（保底版）' : log.mode === 'protective' ? '（保护版）' : ''}`
                      : MODE_NAME[log.mode];
                return (
                  <li key={log.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div>
                      <span className="font-extrabold">{label}</span>
                      {log.stage !== undefined && (
                        <span className="ml-1.5 rounded-lg bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                          阶段 {log.stage}
                        </span>
                      )}
                      {log.note && (
                        <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{log.note}</p>
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-[var(--text-secondary)]">{log.date}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* 历史主训明细查看 / 修订 / 软删除弹窗 */}
      {editingWorkout && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center"
          onClick={() => setEditingWorkout(null)}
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
                  C{editingWorkout.session.cycle}·W{editingWorkout.session.week}·{editingWorkout.session.day}{' '}
                  训练明细
                </h3>
                <p className="font-mono text-[11px] text-[var(--text-secondary)]">
                  {editingWorkout.date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingWorkout(null)}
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
                  value={editingWorkout.note ?? ''}
                  onChange={(e) =>
                    setEditingWorkout((prev) => (prev ? { ...prev, note: e.target.value } : prev))
                  }
                  placeholder="补充或修改本次备注…"
                  className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs outline-none focus:border-[var(--accent)]"
                />
              </div>

              {editingWorkout.exercises.map((exLog, exIdx) => {
                const exDef =
                  EXERCISE_MAP[exLog.exerciseId] ?? plans?.customExercises[exLog.exerciseId];
                return (
                  <div
                    key={`${exLog.exerciseId}-${exIdx}`}
                    className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3"
                  >
                    <div className="flex items-center justify-between text-xs font-black">
                      <span>{exLog.variantName ?? exDef?.name ?? exLog.exerciseId}</span>
                      <span className="font-mono text-[11px] text-[var(--accent)]">
                        L{exLog.tier}
                      </span>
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
                              setEditingWorkout((prev) => {
                                if (!prev) return prev;
                                const nextExs = prev.exercises.map((ex, i) =>
                                  i === exIdx
                                    ? {
                                        ...ex,
                                        sets: ex.sets.map((st, j) =>
                                          j === setIdx ? { ...st, completed: e.target.checked } : st,
                                        ),
                                      }
                                    : ex,
                                );
                                return { ...prev, exercises: nextExs };
                              })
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
                              setEditingWorkout((prev) => {
                                if (!prev) return prev;
                                const nextExs = prev.exercises.map((ex, i) =>
                                  i === exIdx
                                    ? {
                                        ...ex,
                                        sets: ex.sets.map((st, j) =>
                                          j === setIdx
                                            ? {
                                                ...st,
                                                actualWeightKg: Number.isFinite(n) && n > 0 ? n : undefined,
                                              }
                                            : st,
                                        ),
                                      }
                                    : ex,
                                );
                                return { ...prev, exercises: nextExs };
                              });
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
                              setEditingWorkout((prev) => {
                                if (!prev) return prev;
                                const nextExs = prev.exercises.map((ex, i) =>
                                  i === exIdx
                                    ? {
                                        ...ex,
                                        sets: ex.sets.map((st, j) =>
                                          j === setIdx
                                            ? { ...st, actualReps: Number.isFinite(n) && n >= 0 ? n : 0 }
                                            : st,
                                        ),
                                      }
                                    : ex,
                                );
                                return { ...prev, exercises: nextExs };
                              });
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
              {confirmDeleteId === editingWorkout.id ? (
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs">
                  <span className="font-bold text-[var(--danger)]">
                    确定删除此条记录？（将同步回滚队列）
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteWorkoutLog(editingWorkout.id);
                        setConfirmDeleteId(null);
                        setEditingWorkout(null);
                      }}
                      className="rounded-xl bg-[var(--danger)] px-3 py-1.5 font-black text-white"
                    >
                      确认删除
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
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
                    onClick={() => setConfirmDeleteId(editingWorkout.id)}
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
                        const { updatedAt: _u, updatedBy: _ub, ...rest } = editingWorkout;
                        await updateWorkoutLog(rest);
                        setEditingWorkout(null);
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
      )}
    </div>
  );
}
