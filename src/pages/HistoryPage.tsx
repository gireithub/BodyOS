import { useMemo, useState } from 'react';
import { ChevronRight, Dumbbell } from 'lucide-react';
import { ActivityHeatmap } from '../components/charts/ActivityHeatmap';
import { AnklePainChart } from '../components/charts/AnklePainChart';
import { VolumeTrendChart } from '../components/charts/VolumeTrendChart';
import { WorkoutEditModal } from '../components/history/WorkoutEditModal';
import {
  buildActivityHeatmap,
  buildAnkleLoadPainSeries,
  computeWorkoutVolume,
} from '../domain/analytics';
import { useLocalToday } from '../hooks/useLocalToday';
import { useAppStore } from '../stores/useAppStore';
import type { RehabLog, RehabMode, WorkoutLog } from '../types/models';

const MODE_NAME: Record<RehabMode, string> = {
  daily: '脚踝每日完整版',
  protective: '脚踝红灯保护降阶',
  minimal: '脚踝 2 分钟保底版',
  core_strength: '核心护腰完整版',
  core_quick: '侧桥+臀桥精简版',
  acute_relief: '久坐护腰急救',
};

export function HistoryPage() {
  const state = useAppStore((s) => s.state);
  const plans = useAppStore((s) => s.plans);
  const workouts = useAppStore((s) => s.workouts);
  const rehabLogs = useAppStore((s) => s.rehabLogs);
  const checkIns = useAppStore((s) => s.checkIns);
  const updateWorkoutLog = useAppStore((s) => s.updateWorkoutLog);
  const deleteWorkoutLog = useAppStore((s) => s.deleteWorkoutLog);

  const [editingWorkout, setEditingWorkout] = useState<WorkoutLog | null>(null);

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

  const recentWorkoutItems = useMemo(
    () =>
      validWorkouts.slice(0, 20).map((w) => {
        const vol = computeWorkoutVolume(w);
        const totalSets = w.exercises.reduce((sum, ex) => sum + ex.sets.length, 0);
        return {
          workout: w,
          doneSets: vol.completedSets,
          totalSets,
          volumeKg: Math.round(vol.volumeKg),
        };
      }),
    [validWorkouts],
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

      <ActivityHeatmap cells={heatmapCells} weeks={12} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <AnklePainChart buckets={painSeries.buckets} points={painSeries.points} />
        <VolumeTrendChart
          workouts={validWorkouts}
          state={state}
          customExercises={plans?.customExercises}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
        <section className="surface-card rounded-3xl p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black">近期力量主训记录</h2>
            <span className="text-[11px] text-[var(--text-muted)]">点条目查看或修订</span>
          </div>
          {recentWorkoutItems.length === 0 ? (
            <p className="mt-3 text-xs text-[var(--text-secondary)]">暂无主训记录。</p>
          ) : (
            <ul className="mt-2 divide-y divide-[var(--border-subtle)]">
              {recentWorkoutItems.map(({ workout: w, doneSets, totalSets, volumeKg }) => {
                const sessName = plans?.sessions[w.session.day]?.name ?? w.session.day;
                return (
                  <li key={w.id}>
                    <button
                      type="button"
                      onClick={() => setEditingWorkout(w)}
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
                          {doneSets}/{totalSets} 组
                          {volumeKg > 0 ? ` · 容量 ${volumeKg} kg` : ''}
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

      {editingWorkout && (
        <WorkoutEditModal
          initialWorkout={editingWorkout}
          customExercises={plans?.customExercises}
          onClose={() => setEditingWorkout(null)}
          onSave={updateWorkoutLog}
          onDelete={deleteWorkoutLog}
        />
      )}
    </div>
  );
}
