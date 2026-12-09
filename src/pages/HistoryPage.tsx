import { ActivityHeatmap } from '../components/charts/ActivityHeatmap';
import { AnklePainChart } from '../components/charts/AnklePainChart';
import { VolumeTrendChart } from '../components/charts/VolumeTrendChart';
import { buildActivityHeatmap, buildAnkleLoadPainSeries } from '../domain/analytics';
import { useAppStore } from '../stores/useAppStore';
import { toLocalDate } from '../sync/clock';
import type { RehabMode } from '../types/models';

const MODE_NAME: Record<RehabMode, string> = {
  daily: '脚踝每日完整版',
  protective: '脚踝红灯保护降阶',
  minimal: '脚踝 2 分钟保底版',
  core_strength: '核心护腰完整版',
  core_quick: '侧桥+臀桥精简版',
  acute_relief: '长途开车 5 分钟急救',
};

export function HistoryPage() {
  const { state, workouts, rehabLogs, checkIns } = useAppStore();
  if (!state) return null;

  const today = toLocalDate();
  const validWorkouts = workouts.filter((w) => !w.deletedAt);
  const validRehabs = rehabLogs.filter((r) => !r.deletedAt);
  const validCheckIns = checkIns.filter((c) => !c.deletedAt);

  const heatmapCells = buildActivityHeatmap(today, 12, validWorkouts, validRehabs, validCheckIns);
  const painSeries = buildAnkleLoadPainSeries(today, validCheckIns, 28);

  const recentRehabs = [...validRehabs]
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
    .slice(0, 10);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-1.5 pb-3">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight">记录</h1>
        <p className="text-xs text-[var(--text-secondary)]">
          日历热力图 · 脚踝步行痛阈 · 力量容量与康复日志
        </p>
      </header>

      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5 text-center">
          <div className="text-2xl font-extrabold text-[var(--accent)]">{validWorkouts.length}</div>
          <div className="mt-0.5 text-xs text-[var(--text-secondary)]">主训记录</div>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5 text-center">
          <div className="text-2xl font-extrabold text-[var(--accent)]">{validRehabs.length}</div>
          <div className="mt-0.5 text-xs text-[var(--text-secondary)]">康复/急救</div>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5 text-center">
          <div className="text-2xl font-extrabold text-[var(--accent)]">{validCheckIns.length}</div>
          <div className="mt-0.5 text-xs text-[var(--text-secondary)]">微日志天数</div>
        </div>
      </div>

      <ActivityHeatmap cells={heatmapCells} weeks={12} />
      <AnklePainChart buckets={painSeries.buckets} points={painSeries.points} />
      <VolumeTrendChart workouts={validWorkouts} state={state} />

      {/* 护腰急救与康复最近打卡历史 */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
        <h2 className="font-bold">近期康复与护腰急救历史</h2>
        {recentRehabs.length === 0 ? (
          <p className="mt-2 text-xs text-[var(--text-secondary)]">暂无康复或急救打卡记录。</p>
        ) : (
          <ul className="mt-2 divide-y divide-[var(--border-subtle)] text-xs">
            {recentRehabs.map((log) => (
              <li key={log.id} className="flex items-center justify-between gap-2 py-2.5">
                <div>
                  <span className="font-bold">{MODE_NAME[log.mode]}</span>
                  {log.stage !== undefined && log.moduleId === 'right-ankle' && (
                    <span className="ml-1.5 rounded bg-[var(--bg-card-elevated)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                      阶段 {log.stage}
                    </span>
                  )}
                  {log.note && (
                    <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{log.note}</p>
                  )}
                </div>
                <span className="shrink-0 font-mono text-[var(--text-secondary)]">{log.date}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
