import { useState } from 'react';
import type { HeatmapCell } from '../../domain/analytics';

interface ActivityHeatmapProps {
  cells: HeatmapCell[];
  weeks: number;
}

const LEVEL_FILL: Record<HeatmapCell['level'], string> = {
  0: 'var(--bg-card-elevated)',
  1: 'color-mix(in srgb, var(--accent) 28%, transparent)',
  2: 'color-mix(in srgb, var(--accent) 62%, transparent)',
  3: 'var(--accent)',
};

const DAY_LABELS = ['一', '', '三', '', '五', '', '日'];

export function ActivityHeatmap({ cells, weeks }: ActivityHeatmapProps) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const selected = selectedDate ? cells.find((c) => c.date === selectedDate) ?? null : null;

  const cellSize = 14;
  const gap = 3;
  const leftPad = 18;
  const width = leftPad + weeks * (cellSize + gap);
  const height = 7 * (cellSize + gap) + 4;

  return (
    <section className="surface-card rounded-3xl p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-bold">近 {weeks} 周训练与康复热力图</h2>
        <div className="flex items-center gap-1 text-[10px] text-[var(--text-secondary)]">
          <span>少</span>
          {([0, 1, 2, 3] as const).map((lv) => (
            <span
              key={lv}
              className="inline-block h-2.5 w-2.5 rounded-sm"
              style={{ backgroundColor: LEVEL_FILL[lv] }}
            />
          ))}
          <span>多</span>
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full min-w-[260px]">
          {DAY_LABELS.map((lbl, row) =>
            lbl ? (
              <text
                key={row}
                x={0}
                y={row * (cellSize + gap) + 11}
                fontSize="9"
                fill="var(--text-secondary)"
              >
                {lbl}
              </text>
            ) : null,
          )}
          {cells.map((cell, idx) => {
            const col = Math.floor(idx / 7);
            const row = idx % 7;
            const x = leftPad + col * (cellSize + gap);
            const y = row * (cellSize + gap);
            const isSel = selected?.date === cell.date;
            return (
              <rect
                key={cell.date}
                x={x}
                y={y}
                width={cellSize}
                height={cellSize}
                rx={3}
                fill={LEVEL_FILL[cell.level]}
                stroke={isSel ? 'var(--text-primary)' : 'none'}
                strokeWidth={isSel ? 1.5 : 0}
                className="cursor-pointer"
                onClick={() => setSelectedDate(cell.date)}
              />
            );
          })}
        </svg>
      </div>

      {selected && (
        <div className="mt-2 rounded-xl bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-secondary)]">
          <span className="font-mono font-bold text-[var(--text-primary)]">{selected.date}</span>
          {' · '}
          {[
            selected.hasWorkout ? '力量主训' : null,
            selected.hasAnkle ? '脚踝康复' : null,
            selected.hasCore ? '核心护腰' : null,
            selected.hasCustomRehab ? '其他康复' : null,
            selected.hasCheckIn ? '微日志' : null,
          ]
            .filter(Boolean)
            .join(' + ') || '休息日（无记录）'}
        </div>
      )}
    </section>
  );
}
