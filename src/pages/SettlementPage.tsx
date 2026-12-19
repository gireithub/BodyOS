import { useEffect, useMemo, useState } from 'react';
import { Award, ChevronLeft } from 'lucide-react';
import { EXERCISE_MAP } from '../catalog/exercises';
import { exerciseUsesWeightAtTier } from '../domain/compose';
import { deriveQueueState } from '../domain/queue';
import { computeCycleSettlement } from '../domain/settlement';
import { navigateTo } from '../router';
import { useAppStore } from '../stores/useAppStore';
import type { ResistanceTier, SettlementDecision } from '../types/models';

export function SettlementPage() {
  const plans = useAppStore((s) => s.plans);
  const state = useAppStore((s) => s.state);
  const workouts = useAppStore((s) => s.workouts);
  const queueEvents = useAppStore((s) => s.queueEvents);
  const settlements = useAppStore((s) => s.settlements);
  const submitCycleSettlement = useAppStore((s) => s.submitCycleSettlement);

  const queueState = useMemo(() => {
    if (!plans) return null;
    return deriveQueueState(plans.cycle, workouts, queueEvents, settlements);
  }, [plans, workouts, queueEvents, settlements]);

  const cycleNum =
    queueState?.status === 'pending_settlement'
      ? queueState.cycle
      : queueState?.session.cycle ?? 1;

  const initialDecisions = useMemo(() => {
    if (!plans || !state) return [];
    return computeCycleSettlement(cycleNum, plans, state, EXERCISE_MAP, workouts);
  }, [cycleNum, plans, state, workouts]);

  const [decisions, setDecisions] = useState<SettlementDecision[]>(initialDecisions);
  const [initializedCycle, setInitializedCycle] = useState<number>(cycleNum);
  const [submitting, setSubmitting] = useState(false);

  // 后台同步刷新时保留用户已手动覆写的条目，仅在切换周期或未覆写条目上同步最新计算结果
  useEffect(() => {
    if (initializedCycle !== cycleNum) {
      setInitializedCycle(cycleNum);
      setDecisions(initialDecisions);
      return;
    }
    setDecisions((prev) => {
      if (prev.length === 0) return initialDecisions;
      const prevMap = new Map(prev.map((d) => [d.exerciseId, d]));
      return initialDecisions.map((fresh) => {
        const existing = prevMap.get(fresh.exerciseId);
        return existing?.overridden ? existing : fresh;
      });
    });
  }, [initialDecisions, cycleNum, initializedCycle]);

  if (!plans || !state || !queueState) return null;

  if (queueState.status !== 'pending_settlement') {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-[var(--bg-page)] p-6 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent)]/15 text-[var(--accent)]">
          <Award className="h-6 w-6" />
        </div>
        <h2 className="text-base font-black">当前周期尚未到达结算节点</h2>
        <p className="max-w-xs text-xs text-[var(--text-secondary)]">
          当前待练课次为第 {queueState.session.cycle} 周期 W{queueState.session.week}·
          {queueState.session.day}。完成本周期全部课次后再进入结算。
        </p>
        <button
          type="button"
          onClick={() => navigateTo('today', { replace: true })}
          className="tap-scale rounded-2xl bg-[var(--accent)] px-5 py-2.5 text-sm font-black text-[var(--accent-fg)]"
        >
          返回今日页
        </button>
      </div>
    );
  }

  const stepsKg = [...state.equipment.dumbbellStepsKg].sort((a, b) => a - b);

  const patchDecision = (
    idx: number,
    patch: Partial<SettlementDecision['to']>,
  ) => {
    setDecisions((prev) =>
      prev.map((d, i) => {
        if (i !== idx) return d;
        const nextTo = { ...d.to, ...patch };
        if (patch.tier !== undefined) {
          const ex = EXERCISE_MAP[d.exerciseId] ?? plans.customExercises[d.exerciseId];
          const nextUsesWeight = exerciseUsesWeightAtTier(ex, patch.tier);
          if (nextUsesWeight && nextTo.weightKg === undefined && stepsKg.length > 0) {
            nextTo.weightKg = stepsKg[0];
          } else if (!nextUsesWeight) {
            delete nextTo.weightKg;
          }
        }
        return {
          ...d,
          to: nextTo,
          overridden: true,
        };
      }),
    );
  };

  return (
    <div className="flex h-full flex-col bg-[var(--bg-page)]">
      <header className="pt-safe-header shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 pb-2">
        <div className="mx-auto flex max-w-2xl items-center justify-between">
          <button
            type="button"
            onClick={() => navigateTo('today')}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)]"
          >
            <ChevronLeft className="h-4 w-4" />
            返回
          </button>
          <div className="flex items-center gap-1.5 font-extrabold">
            <Award className="h-5 w-5 text-[var(--accent)]" />
            <span>第 {cycleNum} 周期结算</span>
          </div>
          <span className="w-10" />
        </div>
      </header>

      <div className="flex-1 overflow-y-auto overscroll-y-contain px-4 pt-2.5 pb-16">
        <div className="mx-auto max-w-2xl space-y-3">
          <p className="text-xs text-[var(--text-secondary)]">
            以下推荐基于本周期非减载课次的重量与次数达标率（≥{Math.round(plans.tierRules.passRate * 100)}%）及峰值周表现自动计算；可逐项手动覆写，确认后自动开启第{' '}
            {cycleNum + 1} 周期 W1·D1。
          </p>

          {decisions.map((d, idx) => {
            const ex = EXERCISE_MAP[d.exerciseId] ?? plans.customExercises[d.exerciseId];
            const maxTier = ex?.maxTier ?? 4;
            const tiers: ResistanceTier[] = ([1, 2, 3, 4] as const).filter((t) => t <= maxTier);
            const usesWeight = exerciseUsesWeightAtTier(ex, d.to.tier);
            const changed =
              d.from.tier !== d.to.tier ||
              d.from.weightKg !== d.to.weightKg ||
              d.from.repBonus !== d.to.repBonus;

            return (
              <div
                key={d.exerciseId}
                className="surface-card rounded-3xl p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold">{ex?.name ?? d.exerciseId}</div>
                    <div className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
                      <span className="rounded bg-[var(--bg-card-elevated)] px-2 py-0.5 text-[var(--text-secondary)]">
                        完成率 {Math.round(d.passRate * 100)}%
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 ${
                          d.peakOk
                            ? 'bg-[var(--accent)]/15 text-[var(--accent)]'
                            : 'bg-zinc-500/15 text-[var(--text-secondary)]'
                        }`}
                      >
                        {d.peakOk ? '峰值周达标' : '峰值周未达标'}
                      </span>
                      {d.manuallyAdjusted && (
                        <span className="rounded bg-[var(--rehab-soft)] px-2 py-0.5 font-semibold text-[var(--rehab)]">
                          本周期已手动调整，默认维持
                        </span>
                      )}
                      {d.overridden && (
                        <span className="rounded bg-[var(--timer-soft)] px-2 py-0.5 font-semibold text-[var(--timer)]">
                          已手动覆写
                        </span>
                      )}
                    </div>
                  </div>

                  <span
                    className={`shrink-0 rounded-xl px-2.5 py-1 text-xs font-bold ${
                      changed
                        ? 'bg-[var(--accent)]/15 text-[var(--accent)]'
                        : 'bg-[var(--bg-card-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    L{d.from.tier}
                    {d.from.weightKg !== undefined ? `·${d.from.weightKg}kg` : ''} → L{d.to.tier}
                    {d.to.weightKg !== undefined ? `·${d.to.weightKg}kg` : ''}
                    {d.to.repBonus > 0 ? ` (+${d.to.repBonus}次)` : ''}
                  </span>
                </div>

                {/* 手动覆写控件 */}
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
                  <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-0.5">
                    {tiers.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => patchDecision(idx, { tier: t })}
                        className={`rounded-lg px-2.5 py-1 font-bold ${
                          d.to.tier === t
                            ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        L{t}
                      </button>
                    ))}
                  </div>

                  {usesWeight && (
                    <select
                      aria-label={`${ex?.name ?? d.exerciseId} 下周期重量`}
                      value={d.to.weightKg ?? stepsKg[0]}
                      onChange={(e) =>
                        patchDecision(idx, { weightKg: Number.parseFloat(e.target.value) })
                      }
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 font-bold"
                    >
                      {stepsKg.map((s) => (
                        <option key={s} value={s}>
                          {s} kg
                        </option>
                      ))}
                    </select>
                  )}

                  <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1">
                    <span className="text-[var(--text-secondary)]">附加次数</span>
                    <button
                      type="button"
                      onClick={() =>
                        patchDecision(idx, { repBonus: Math.max(0, d.to.repBonus - 2) })
                      }
                      className="px-1.5 font-bold"
                    >
                      -2
                    </button>
                    <span className="font-mono font-bold">+{d.to.repBonus}</span>
                    <button
                      type="button"
                      onClick={() => patchDecision(idx, { repBonus: d.to.repBonus + 2 })}
                      className="px-1.5 font-bold"
                    >
                      +2
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="pb-safe-compact shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 pt-2">
        <div className="mx-auto max-w-2xl pb-1.5">
          <button
            type="button"
            disabled={submitting}
            onClick={async () => {
              if (submitting) return;
              setSubmitting(true);
              try {
                await submitCycleSettlement(cycleNum, decisions);
              } finally {
                setSubmitting(false);
              }
            }}
            className="w-full rounded-2xl bg-[var(--accent)] py-4 text-base font-extrabold text-[var(--accent-fg)] disabled:opacity-50"
          >
            {submitting ? '正在提交结算…' : `确认结算并开启第 ${cycleNum + 1} 周期`}
          </button>
        </div>
      </div>
    </div>
  );
}
