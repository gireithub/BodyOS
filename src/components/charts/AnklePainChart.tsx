import type { LoadPainBucket, PainPoint } from '../../domain/analytics';

interface AnklePainChartProps {
  buckets: LoadPainBucket[];
  points: PainPoint[];
}

export function AnklePainChart({ buckets, points }: AnklePainChartProps) {
  const hasData = points.length > 0;
  const width = 320;
  const height = 135;
  const padL = 26;
  const padB = 22;
  const padT = 12;
  const chartH = height - padT - padB;
  const chartW = width - padL - 12;

  const yForPain = (pain: number) => padT + chartH - (pain / 10) * chartH;

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="font-bold">脚踝「步行负荷 vs 痛感」趋势（近 28 天）</h2>
        <span className="text-[11px] text-[var(--text-secondary)]">{points.length} 条晚间记录</span>
      </div>

      {!hasData ? (
        <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
          填写晚间微日志后，这里会按步行负荷档位展示痛感均值，直观验证久走痛阈是否持续抬高。
        </p>
      ) : (
        <div className="space-y-3">
          {/* 分组均值柱状图 */}
          <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full">
            {/* Y 轴网格与红灯警戒线 (3/10) */}
            {[0, 3, 6, 10].map((v) => (
              <g key={v}>
                <line
                  x1={padL}
                  y1={yForPain(v)}
                  x2={width - 8}
                  y2={yForPain(v)}
                  stroke={v === 3 ? '#f87171' : 'var(--border-subtle)'}
                  strokeDasharray={v === 3 ? '4 3' : undefined}
                  strokeWidth={1}
                  opacity={v === 3 ? 0.7 : 0.6}
                />
                <text x={2} y={yForPain(v) + 3} fontSize="9" fill="var(--text-secondary)">
                  {v}
                </text>
              </g>
            ))}

            {buckets.map((b, i) => {
              const colW = chartW / buckets.length;
              const barW = 28;
              const cx = padL + colW * i + colW / 2;
              const x = cx - barW / 2;
              const val = b.avgPain ?? 0;
              const barH = b.avgPain !== null ? (val / 10) * chartH : 0;
              const y = padT + chartH - barH;
              return (
                <g key={b.load}>
                  {b.avgPain !== null && (
                    <>
                      <rect
                        x={x}
                        y={y}
                        width={barW}
                        height={Math.max(2, barH)}
                        rx={5}
                        fill={val > 3 ? '#f87171' : 'var(--accent)'}
                        opacity={0.85}
                      />
                      <text
                        x={cx}
                        y={y - 4}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="bold"
                        fill="var(--text-primary)"
                      >
                        {b.avgPain}
                      </text>
                    </>
                  )}
                  <text
                    x={cx}
                    y={height - 6}
                    textAnchor="middle"
                    fontSize="10"
                    fill="var(--text-secondary)"
                  >
                    {b.label}({b.count})
                  </text>
                </g>
              );
            })}
          </svg>

          {/* 近期逐日痛感点线 */}
          <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
            <span>虚线 = 3/10 红灯阈值</span>
            <span>
              锐痛次数：{points.filter((p) => p.sharpPain).length}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
