import { useMemo, useState } from 'react';
import { EXERCISE_MAP } from '../../catalog/exercises';
import { computeWorkoutVolume } from '../../domain/analytics';
import type { ExerciseDef, StateFile, WorkoutLog } from '../../types/models';

interface VolumeTrendChartProps {
  workouts: WorkoutLog[];
  state: StateFile;
  customExercises?: Record<string, ExerciseDef & { deletedAt?: string }>;
}

const CHART_WIDTH = 320;
const CHART_HEIGHT = 110;
const PAD_X = 16;
const PAD_Y = 14;

export function VolumeTrendChart({
  workouts,
  state,
  customExercises = {},
}: VolumeTrendChartProps) {
  const [showAllTiers, setShowAllTiers] = useState(false);

  const { series, maxVol, pointsAttr } = useMemo(() => {
    const recent = [...workouts]
      .filter((w) => !w.deletedAt)
      .sort((a, b) => {
        if (a.date !== b.date) return a.date < b.date ? -1 : 1;
        return a.endedAt < b.endedAt ? -1 : a.endedAt > b.endedAt ? 1 : 0;
      })
      .slice(-12);

    const computedSeries = recent.map((w) => ({
      id: w.id,
      date: w.date.slice(5),
      day: w.session.day,
      ...computeWorkoutVolume(w),
    }));

    const peak = Math.max(100, ...computedSeries.map((s) => s.volumeKg));
    const attr = computedSeries
      .map((pt, i) => {
        const x =
          computedSeries.length <= 1
            ? CHART_WIDTH / 2
            : PAD_X + (i / (computedSeries.length - 1)) * (CHART_WIDTH - PAD_X * 2);
        const y = CHART_HEIGHT - PAD_Y - (pt.volumeKg / peak) * (CHART_HEIGHT - PAD_Y * 2);
        return `${x},${y}`;
      })
      .join(' ');

    return { series: computedSeries, maxVol: peak, pointsAttr: attr };
  }, [workouts]);

  const tierEntries = useMemo(
    () =>
      Object.entries(state.exerciseResistance)
        .map(([id, res]) => {
          if (res.deletedAt) return null;
          const customEx = customExercises[id];
          const ex = EXERCISE_MAP[id] ?? (customEx && !customEx.deletedAt ? customEx : undefined);
          return ex ? { id, name: ex.name, res } : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null),
    [state.exerciseResistance, customExercises],
  );

  const visibleEntries = showAllTiers ? tierEntries : tierEntries.slice(0, 12);

  return (
    <section className="surface-card space-y-3 rounded-3xl p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="font-bold">主训容量趋势与当前抗阻等级</h2>
        <span className="text-[11px] text-[var(--text-secondary)]">近 {series.length} 次主训</span>
      </div>

      {series.length === 0 ? (
        <p className="py-4 text-center text-xs text-[var(--text-secondary)]">
          完成首次力量主训后，这里将按 pair/single 与单侧口径自动绘制总容量折线。
        </p>
      ) : (
        <svg viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`} className="h-auto w-full">
          <polyline
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={pointsAttr}
          />
          {series.map((pt, i) => {
            const x =
              series.length <= 1
                ? CHART_WIDTH / 2
                : PAD_X + (i / (series.length - 1)) * (CHART_WIDTH - PAD_X * 2);
            const y = CHART_HEIGHT - PAD_Y - (pt.volumeKg / maxVol) * (CHART_HEIGHT - PAD_Y * 2);
            return (
              <g key={pt.id}>
                <circle cx={x} cy={y} r="3.5" fill="var(--accent)" />
                <text
                  x={x}
                  y={CHART_HEIGHT - 2}
                  textAnchor="middle"
                  fontSize="8"
                  fill="var(--text-secondary)"
                >
                  {pt.day}
                </text>
              </g>
            );
          })}
        </svg>
      )}

      <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
        <div className="flex flex-wrap gap-1.5">
          {visibleEntries.map(({ id, name, res }) => (
            <span
              key={id}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 text-[11px]"
            >
              <span className="text-[var(--text-secondary)]">{name}</span>{' '}
              <span className="font-bold text-[var(--accent)]">L{res.tier}</span>
              {res.weightKg !== undefined && (
                <span className="text-[var(--text-secondary)]">·{res.weightKg}kg</span>
              )}
            </span>
          ))}
        </div>
        {tierEntries.length > 12 && (
          <button
            type="button"
            onClick={() => setShowAllTiers((v) => !v)}
            className="text-[11px] font-bold text-[var(--accent)]"
          >
            {showAllTiers ? '收起部分动作' : `展开全部 ${tierEntries.length} 项动作等级`}
          </button>
        )}
      </div>
    </section>
  );
}
