import { EXERCISE_MAP } from '../../catalog/exercises';
import { computeWorkoutVolume } from '../../domain/analytics';
import type { StateFileV3, WorkoutLog } from '../../types/models';

interface VolumeTrendChartProps {
  workouts: WorkoutLog[];
  state: StateFileV3;
}

export function VolumeTrendChart({ workouts, state }: VolumeTrendChartProps) {
  const recent = [...workouts]
    .filter((w) => !w.deletedAt)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .slice(-12);

  const series = recent.map((w) => ({
    id: w.id,
    date: w.date.slice(5),
    day: w.session.day,
    ...computeWorkoutVolume(w),
  }));

  const maxVol = Math.max(100, ...series.map((s) => s.volumeKg));
  const width = 320;
  const height = 110;
  const padX = 16;
  const padY = 14;

  const pointsAttr = series
    .map((pt, i) => {
      const x =
        series.length <= 1
          ? width / 2
          : padX + (i / (series.length - 1)) * (width - padX * 2);
      const y = height - padY - (pt.volumeKg / maxVol) * (height - padY * 2);
      return `${x},${y}`;
    })
    .join(' ');

  const tierEntries = Object.entries(state.exerciseResistance).filter(
    ([id]) => EXERCISE_MAP[id],
  );

  return (
    <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="font-bold">主训容量趋势与当前抗阻等级</h2>
        <span className="text-[11px] text-[var(--text-secondary)]">近 {series.length} 次主训</span>
      </div>

      {series.length === 0 ? (
        <p className="py-4 text-center text-xs text-[var(--text-secondary)]">
          完成首次力量主训后，这里将按 pair/single 与单侧口径自动绘制总容量折线。
        </p>
      ) : (
        <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full">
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
                ? width / 2
                : padX + (i / (series.length - 1)) * (width - padX * 2);
            const y = height - padY - (pt.volumeKg / maxVol) * (height - padY * 2);
            return (
              <g key={pt.id}>
                <circle cx={x} cy={y} r="3.5" fill="var(--accent)" />
                <text
                  x={x}
                  y={height - 2}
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

      {/* 当前抗阻等级总览 */}
      <div className="flex flex-wrap gap-1.5 border-t border-[var(--border-subtle)] pt-3">
        {tierEntries.slice(0, 12).map(([id, res]) => (
          <span
            key={id}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 text-[11px]"
          >
            <span className="text-[var(--text-secondary)]">{EXERCISE_MAP[id].name}</span>{' '}
            <span className="font-bold text-[var(--accent)]">L{res.tier}</span>
            {res.weightKg !== undefined && (
              <span className="text-[var(--text-secondary)]">·{res.weightKg}kg</span>
            )}
          </span>
        ))}
      </div>
    </section>
  );
}
