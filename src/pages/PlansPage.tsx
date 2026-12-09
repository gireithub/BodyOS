import { useState } from 'react';
import { Check, Eye, Play, RotateCcw } from 'lucide-react';
import { EXERCISE_MAP } from '../catalog/exercises';
import { ExerciseGuideModal } from '../components/ExerciseGuideModal';
import { CustomExercisesAccordion } from '../components/plans/CustomExercisesAccordion';
import { CycleRulesAccordion } from '../components/plans/CycleRulesAccordion';
import {
  NewRehabModuleCard,
  RehabModuleEditorAccordion,
} from '../components/plans/RehabModuleEditorAccordion';
import { SessionEditorPanel } from '../components/plans/SessionEditorPanel';
import { composeExerciseTarget, isDeloadSession } from '../domain/compose';
import { deriveQueueState } from '../domain/queue';
import { useAppStore } from '../stores/useAppStore';
import type { ExerciseDef, RehabModule, ResistanceTier } from '../types/models';

type PlansTab = 'matrix' | 'resistance' | 'session' | 'rehab';

function moduleUsesBandCondition(mod: RehabModule): boolean {
  if (mod.id === 'right-ankle') return true;
  const allItems = [
    ...mod.stages.flatMap((s) => s.items),
    ...(mod.quickItems ?? []),
    ...(mod.minimalItems ?? []),
  ];
  return allItems.some(
    (item) => item.bandCondition === 'with-band' || item.bandCondition === 'without-band',
  );
}

export function PlansPage() {
  const {
    plans,
    state,
    workouts,
    queueEvents,
    settlements,
    startWorkout,
    jumpToSession,
    updateExerciseResistance,
    updateRehabState,
  } = useAppStore();

  const [tab, setTab] = useState<PlansTab>('matrix');
  const [selectedDay, setSelectedDay] = useState<string>('D1');
  const [savedToast, setSavedToast] = useState('');
  const [guideTarget, setGuideTarget] = useState<{
    exercise: ExerciseDef;
    tier?: ResistanceTier;
    tempo?: string;
  } | null>(null);

  if (!plans || !state) return null;

  const days = plans.cycle.days;
  const activeDay = days.includes(selectedDay) ? selectedDay : days[0];
  const session = activeDay ? plans.sessions[activeDay] : undefined;
  const weeks = Array.from({ length: plans.cycle.weeks }, (_, i) => i + 1);
  const stepsKg = [...state.equipment.dumbbellStepsKg].sort((a, b) => a - b);

  const queueState = deriveQueueState(plans.cycle, workouts, queueEvents, settlements);
  const currentCycle =
    queueState.status === 'ready' ? queueState.session.cycle : queueState.cycle;

  // 收集计划中出现的全部动作（保持顺序去重）
  const activeExerciseIds: string[] = [];
  const seenEx = new Set<string>();
  for (const d of days) {
    const s = plans.sessions[d];
    if (!s || s.deletedAt) continue;
    for (const item of s.exercises) {
      if (!seenEx.has(item.exerciseId)) {
        seenEx.add(item.exerciseId);
        activeExerciseIds.push(item.exerciseId);
      }
    }
  }

  const showSaved = (msg: string) => {
    setSavedToast(msg);
    window.setTimeout(() => setSavedToast(''), 2200);
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-4">
      {savedToast && (
        <div className="pointer-events-none fixed top-[calc(env(safe-area-inset-top,0px)+0.75rem)] right-4 z-50">
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--accent)]/40 bg-[var(--bg-card)]/95 px-3 py-1.5 text-xs font-bold text-[var(--accent)] shadow-lg backdrop-blur">
            <Check className="h-3.5 w-3.5" />
            {savedToast}
          </span>
        </div>
      )}

      <header className="flex items-baseline justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">计划</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            {plans.cycle.weeks} 周 × {days.length} 天 · 模板 {plans.templateVersion}
          </p>
        </div>
      </header>

      {/* 4 个主子视图（手机窄屏一排均分无横滚） */}
      <div className="grid grid-cols-4 gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1">
        {(
          [
            { id: 'matrix', label: '课表矩阵' },
            { id: 'resistance', label: '负重等级' },
            { id: 'session', label: '单节编辑' },
            { id: 'rehab', label: '康复配置' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-xl py-2 text-xs font-bold transition-colors ${
              tab === item.id
                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* ─── 子视图 1：课表矩阵 + 周期与进阶规则（折叠） ─── */}
      {tab === 'matrix' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[220px_1fr]">
            <div className="flex gap-2 overflow-x-auto pb-1 lg:flex-col">
              {days.map((day) => {
                const s = plans.sessions[day];
                const active = day === activeDay;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setSelectedDay(day)}
                    className={`shrink-0 rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <div className="font-bold">{day}</div>
                    <div className="opacity-80">{s?.name ?? day}</div>
                  </button>
                );
              })}
            </div>

            {session && !session.deletedAt && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {weeks.map((w) => {
                    const deload = isDeloadSession(plans.cycle, w, activeDay);
                    return (
                      <div
                        key={w}
                        className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs"
                      >
                        <span className="font-bold">
                          W{w}·{activeDay}
                          {deload ? ' 减载' : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void startWorkout({ cycle: currentCycle, week: w, day: activeDay }, true)
                          }
                          className="inline-flex items-center gap-0.5 rounded-lg bg-[var(--accent)] px-2 py-1 text-[11px] font-bold text-[var(--accent-fg)]"
                        >
                          <Play className="h-3 w-3" />
                          补练
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void jumpToSession({ cycle: currentCycle, week: w, day: activeDay });
                            showSaved(`队列已跳至 W${w}·${activeDay}`);
                          }}
                          className="rounded-lg bg-[var(--bg-card-elevated)] px-2 py-1 text-[11px] text-[var(--text-secondary)]"
                        >
                          跳到此课
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="overflow-x-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
                  <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                        <th className="px-3 py-2.5 font-medium">动作（当前等级/负重）</th>
                        {weeks.map((w) => {
                          const deload = isDeloadSession(plans.cycle, w, activeDay);
                          return (
                            <th key={w} className="px-3 py-2.5 font-medium">
                              W{w}
                              {deload ? ' 减载' : ''}
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {session.exercises.map((item, idx) => {
                        const ex =
                          EXERCISE_MAP[item.exerciseId] ?? plans.customExercises[item.exerciseId];
                        const res = state.exerciseResistance[item.exerciseId];
                        return (
                          <tr key={`${item.exerciseId}-${idx}`}>
                            <td className="px-3 py-2.5">
                              {ex ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setGuideTarget({
                                      exercise: ex,
                                      tier: res?.tier ?? 1,
                                      tempo:
                                        item.weeks[1]?.tempo ??
                                        plans.tierRules.tempo[res?.tier ?? 1],
                                    })
                                  }
                                  className="group inline-flex items-center gap-1.5 text-left font-semibold hover:text-[var(--accent)]"
                                >
                                  <span>{ex.name}</span>
                                  <Eye className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)] group-hover:text-[var(--accent)]" />
                                </button>
                              ) : (
                                <div className="font-semibold">{item.exerciseId}</div>
                              )}
                              <div className="text-[11px] text-[var(--text-secondary)]">
                                L{res?.tier ?? 1}
                                {res?.weightKg !== undefined ? ` · ${res.weightKg} kg` : ' · 自重'}
                                {(res?.repBonus ?? 0) > 0 ? ` · +${res?.repBonus}次` : ''}
                              </div>
                            </td>
                            {weeks.map((w) => {
                              const presc = item.weeks[w];
                              if (!presc || !ex) {
                                return (
                                  <td key={w} className="px-3 py-2.5 text-[var(--text-secondary)]">
                                    —
                                  </td>
                                );
                              }
                              const deload = isDeloadSession(plans.cycle, w, activeDay);
                              const composed = composeExerciseTarget(
                                presc,
                                ex,
                                res,
                                plans.tierRules,
                                deload,
                              );
                              return (
                                <td key={w} className="px-3 py-2.5">
                                  <div className="font-medium">
                                    {composed.sets}×
                                    {presc.durationSec !== undefined && presc.reps === undefined
                                      ? `${presc.durationSec}s`
                                      : composed.targetReps}
                                  </div>
                                  <div className="text-[10px] text-[var(--text-secondary)]">
                                    {composed.tempo} · {composed.restSec}s
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <CycleRulesAccordion
            plans={plans}
            onSaved={showSaved}
            onSelectDay={(dayId) => setSelectedDay(dayId)}
          />
        </div>
      )}

      {/* ─── 子视图 2：固定负重与抗阻等级 + 自定义动作库（折叠） ─── */}
      {tab === 'resistance' && (
        <div className="space-y-4">
          <div className="space-y-2.5">
            {activeExerciseIds.map((exId) => {
              const ex = EXERCISE_MAP[exId] ?? plans.customExercises[exId];
              if (!ex) return null;
              const res = state.exerciseResistance[exId] ?? {
                tier: 1 as ResistanceTier,
                repBonus: 0,
              };
              const maxTier = ex.maxTier ?? 4;
              const tiers: ResistanceTier[] = ([1, 2, 3, 4] as const).filter((t) => t <= maxTier);
              const usesWeight =
                ex.kind === 'dumbbell' || ex.tierOverrides?.[res.tier]?.allowWeight === true;

              return (
                <div
                  key={exId}
                  className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() =>
                        setGuideTarget({
                          exercise: ex,
                          tier: res.tier,
                          tempo: plans.tierRules.tempo[res.tier],
                        })
                      }
                      className="group inline-flex items-center gap-1.5 text-left font-bold hover:text-[var(--accent)]"
                    >
                      <span>{ex.name}</span>
                      <Eye className="h-3.5 w-3.5 text-[var(--text-secondary)] group-hover:text-[var(--accent)]" />
                    </button>
                    <div className="text-xs text-[var(--text-secondary)]">
                      最高 L{maxTier}
                      {res.repBonus > 0 ? ` · 次数奖励 +${res.repBonus}` : ''}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* 抗阻等级切换 */}
                    <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-0.5 text-xs">
                      {tiers.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => {
                            const nextUsesWeight =
                              ex.kind === 'dumbbell' || ex.tierOverrides?.[t]?.allowWeight === true;
                            void updateExerciseResistance(exId, {
                              tier: t,
                              weightKg: nextUsesWeight
                                ? res.weightKg ?? stepsKg[0]
                                : res.weightKg,
                              repBonus: res.repBonus,
                            });
                            showSaved(`${ex.name} 已设为 L${t}`);
                          }}
                          className={`rounded-lg px-2.5 py-1.5 font-bold ${
                            res.tier === t
                              ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          L{t}
                        </button>
                      ))}
                    </div>

                    {/* 器械档位内重量选择 */}
                    {usesWeight && (
                      <select
                        aria-label={`${ex.name} 固定重量`}
                        value={res.weightKg ?? stepsKg[0]}
                        onChange={(e) => {
                          const w = Number.parseFloat(e.target.value);
                          void updateExerciseResistance(exId, {
                            tier: res.tier,
                            weightKg: w,
                            repBonus: res.repBonus,
                          });
                          showSaved(`${ex.name} 重量已更新为 ${w} kg`);
                        }}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-bold outline-none focus:border-[var(--accent)]"
                      >
                        {stepsKg.map((step) => (
                          <option key={step} value={step}>
                            {step} kg
                          </option>
                        ))}
                      </select>
                    )}

                    {res.repBonus > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          void updateExerciseResistance(exId, {
                            tier: res.tier,
                            weightKg: res.weightKg,
                            repBonus: 0,
                          });
                          showSaved('已清零次数奖励');
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)]"
                      >
                        <RotateCcw className="h-3 w-3" />
                        清零+次
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <CustomExercisesAccordion
            plans={plans}
            onSaved={showSaved}
            onPreview={(ex) => setGuideTarget({ exercise: ex })}
          />
        </div>
      )}

      {/* ─── 子视图 3：单节课编辑 + 热身/拉伸/急救流（折叠） ─── */}
      {tab === 'session' && (
        <SessionEditorPanel
          plans={plans}
          state={state}
          activeDay={activeDay}
          onSelectDay={setSelectedDay}
          onSaved={showSaved}
          onPreview={(target) => setGuideTarget(target)}
        />
      )}

      {/* ─── 子视图 4：模块化康复配置（运行状态 + 模块规则处方编辑） ─── */}
      {tab === 'rehab' && (
        <div className="space-y-3">
          {Object.values(plans.rehabModules)
            .filter((m) => !m.deletedAt)
            .map((mod) => {
              const rState = state.rehabStates[mod.id] ?? {
                enabled: true,
                stage: mod.stages[0]?.stage ?? 1,
                useResistanceBand: false,
                affectedSide: 'right' as const,
              };
              const showBandToggle = moduleUsesBandCondition(mod);

              return (
                <div
                  key={mod.id}
                  className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold">{mod.name}</h3>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {mod.schedule.type === 'daily'
                          ? '每日独立卡片'
                          : `每周目标 ${mod.schedule.target} 次`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void updateRehabState(mod.id, { enabled: !rState.enabled });
                        showSaved(rState.enabled ? '已停用模块' : '已启用模块');
                      }}
                      className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                        rState.enabled
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'border border-[var(--border-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {rState.enabled ? '已启用' : '已停用'}
                    </button>
                  </div>

                  {mod.stages.length > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
                      <span className="text-[var(--text-secondary)]">当前康复阶段</span>
                      <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-0.5">
                        {mod.stages.map((s) => (
                          <button
                            key={s.stage}
                            type="button"
                            onClick={() => {
                              void updateRehabState(mod.id, { stage: s.stage, clearSnooze: true });
                              showSaved(`已切换至阶段 ${s.stage}`);
                            }}
                            className={`rounded-lg px-3 py-1 font-bold ${
                              rState.stage === s.stage
                                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                                : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            阶段 {s.stage}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {mod.sided && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
                      <span className="text-[var(--text-secondary)]">重点患侧</span>
                      <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-0.5">
                        {(['right', 'left'] as const).map((side) => (
                          <button
                            key={side}
                            type="button"
                            onClick={() => {
                              void updateRehabState(mod.id, { affectedSide: side });
                              showSaved(`患侧已切为${side === 'right' ? '右侧' : '左侧'}`);
                            }}
                            className={`rounded-lg px-3 py-1 font-bold ${
                              (rState.affectedSide ?? 'right') === side
                                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                                : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            {side === 'right' ? '右侧' : '左侧'}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {showBandToggle && (
                    <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
                      <span className="text-[var(--text-secondary)]">弹力带增强项</span>
                      <button
                        type="button"
                        onClick={() => {
                          void updateRehabState(mod.id, {
                            useResistanceBand: !rState.useResistanceBand,
                          });
                          showSaved(
                            rState.useResistanceBand ? '已切回纯徒手版' : '已开启弹力带增强项',
                          );
                        }}
                        className={`rounded-xl px-3 py-1.5 font-bold ${
                          rState.useResistanceBand
                            ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                            : 'border border-[var(--border-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {rState.useResistanceBand ? '已开启' : '未开启（纯徒手）'}
                      </button>
                    </div>
                  )}

                  {rState.snoozedUntil && (
                    <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
                      <span className="text-amber-300">
                        已暂缓升阶提示至 {rState.snoozedUntil}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void updateRehabState(mod.id, { clearSnooze: true });
                          showSaved('已恢复升阶提示');
                        }}
                        className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-[var(--text-secondary)]"
                      >
                        清除暂缓
                      </button>
                    </div>
                  )}

                  {/* 当前阶段动作示范快捷预习 */}
                  {(() => {
                    const currentStage =
                      mod.stages.find((s) => s.stage === rState.stage) ?? mod.stages[0];
                    if (!currentStage) return null;
                    const uniqueExIds: string[] = [];
                    for (const item of currentStage.items) {
                      const cond = item.bandCondition ?? 'always';
                      if (cond === 'with-band' && !rState.useResistanceBand) continue;
                      if (cond === 'without-band' && rState.useResistanceBand) continue;
                      if (!uniqueExIds.includes(item.exerciseId)) {
                        uniqueExIds.push(item.exerciseId);
                      }
                    }
                    if (uniqueExIds.length === 0) return null;
                    return (
                      <div className="border-t border-[var(--border-subtle)] pt-3">
                        <div className="mb-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
                          当前阶段动作示范（点击查看动画与要点）：
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {uniqueExIds.map((exId) => {
                            const ex = EXERCISE_MAP[exId] ?? plans.customExercises[exId];
                            if (!ex) return null;
                            return (
                              <button
                                key={exId}
                                type="button"
                                onClick={() => setGuideTarget({ exercise: ex })}
                                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                              >
                                <Eye className="h-3 w-3 text-[var(--accent)]" />
                                <span>{ex.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {/* 折叠：编辑模块规则与处方 */}
                  <RehabModuleEditorAccordion plans={plans} mod={mod} onSaved={showSaved} />
                </div>
              );
            })}

          <NewRehabModuleCard plans={plans} onSaved={showSaved} />
        </div>
      )}

      <ExerciseGuideModal
        exercise={guideTarget?.exercise ?? null}
        tier={guideTarget?.tier}
        tempo={guideTarget?.tempo}
        onClose={() => setGuideTarget(null)}
      />
    </div>
  );
}
