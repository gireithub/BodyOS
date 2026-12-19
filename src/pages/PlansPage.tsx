import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Dumbbell,
  Eye,
  Footprints,
  Minus,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { EXERCISE_MAP } from '../catalog/exercises';
import { ExerciseGuideModal } from '../components/ExerciseGuideModal';
import { ExerciseVisual } from '../components/ExerciseVisual';
import { CustomExercisesAccordion } from '../components/plans/CustomExercisesAccordion';
import { CycleRulesAccordion } from '../components/plans/CycleRulesAccordion';
import { FlowsEditorAccordion } from '../components/plans/FlowsEditorAccordion';
import {
  NewRehabModuleCard,
  RehabModuleEditorAccordion,
} from '../components/plans/RehabModuleEditorAccordion';
import { SessionEditorPanel } from '../components/plans/SessionEditorPanel';
import {
  SegmentedControl,
  SplitMasterDetail,
  ToggleSwitch,
} from '../components/ui/FormKit';
import {
  composeExerciseTarget,
  exerciseUsesWeightAtTier,
  isDeloadSession,
  stepDumbbellWeight,
} from '../domain/compose';
import { deriveQueueState } from '../domain/queue';
import { moduleHasBandCondition } from '../domain/rehab';
import { resolveExerciseMedia } from '../domain/videoLinks';
import { WORKOUT_DRAFT_SLOT } from '../domain/workoutDraft';
import { useAppStore } from '../stores/useAppStore';
import { canonicalizeJson } from '../sync/serialize';
import type { ExerciseDef, ResistanceTier, SessionRef } from '../types/models';

type PlansTab = 'resistance' | 'editor' | 'matrix' | 'advanced';

const TIER_BRIEF: Record<ResistanceTier, string> = {
  1: '基础容量 · 标准节奏',
  2: '慢离心 3-1-1 · 底部停顿',
  3: '1.5次 / 4-2-1 深停顿 · 缩休',
  4: '高阶力学杠杆 / 单侧赤字变式',
};

export function PlansPage() {
  const plans = useAppStore((s) => s.plans);
  const state = useAppStore((s) => s.state);
  const workouts = useAppStore((s) => s.workouts);
  const queueEvents = useAppStore((s) => s.queueEvents);
  const settlements = useAppStore((s) => s.settlements);
  const updateExerciseResistance = useAppStore((s) => s.updateExerciseResistance);
  const updateRehabState = useAppStore((s) => s.updateRehabState);
  const jumpToSession = useAppStore((s) => s.jumpToSession);
  const startWorkout = useAppStore((s) => s.startWorkout);
  const resumeWorkout = useAppStore((s) => s.resumeWorkout);
  const hasWorkoutDraft = useAppStore((s) =>
    s.activeSessions.some((d) => d.slot === WORKOUT_DRAFT_SLOT),
  );
  const savePlansFromJson = useAppStore((s) => s.savePlansFromJson);
  const registerActionUndo = useAppStore((s) => s.registerActionUndo);
  const setPlansEditorDirty = useAppStore((s) => s.setPlansEditorDirty);

  const [tab, setTab] = useState<PlansTab>('resistance');
  const [selectedDayFilter, setSelectedDayFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeEditDay, setActiveEditDay] = useState<string>('D1');
  const [editorDirty, setEditorDirty] = useState(false);
  const [pendingLeave, setPendingLeave] = useState<
    null | { kind: 'day'; day: string } | { kind: 'tab'; tab: PlansTab }
  >(null);
  const [pendingOverwriteStart, setPendingOverwriteStart] = useState<{
    ref: SessionRef;
    isAdHoc: boolean;
  } | null>(null);
  const [matrixWeek, setMatrixWeek] = useState<number>(1);
  const [jsonOpen, setJsonOpen] = useState(false);
  const [jsonText, setJsonText] = useState('');
  const [jsonError, setJsonError] = useState('');
  const [toast, setToast] = useState('');
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [guideModal, setGuideModal] = useState<{
    exercise: ExerciseDef;
    tier?: ResistanceTier;
  } | null>(null);

  useEffect(() => {
    setPlansEditorDirty(tab === 'editor' && editorDirty);
    return () => {
      setPlansEditorDirty(false);
    };
  }, [tab, editorDirty, setPlansEditorDirty]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast('');
      toastTimerRef.current = null;
    }, 2400);
  };

  const days = plans?.cycle.days ?? ['D1', 'D2', 'D3', 'D4', 'D5'];

  useEffect(() => {
    if (selectedDayFilter !== 'ALL' && !days.includes(selectedDayFilter)) {
      setSelectedDayFilter('ALL');
    }
  }, [days, selectedDayFilter]);
  const weeks = useMemo(
    () => Array.from({ length: plans?.cycle.weeks ?? 4 }, (_, i) => i + 1),
    [plans?.cycle.weeks],
  );

  // 汇总课表中所有出现的主训动作及其所属训练日
  const planExerciseList = useMemo(() => {
    if (!plans) return [];
    const map = new Map<string, { ex: ExerciseDef; dayIds: string[] }>();
    for (const dayId of plans.cycle.days) {
      const sess = plans.sessions[dayId];
      if (!sess || sess.deletedAt) continue;
      for (const item of sess.exercises) {
        const ex = EXERCISE_MAP[item.exerciseId] ?? plans.customExercises[item.exerciseId];
        if (!ex) continue;
        const entry = map.get(ex.id);
        if (entry) {
          if (!entry.dayIds.includes(dayId)) entry.dayIds.push(dayId);
        } else {
          map.set(ex.id, { ex, dayIds: [dayId] });
        }
      }
    }
    return Array.from(map.values());
  }, [plans]);

  const filteredExercises = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return planExerciseList.filter(({ ex, dayIds }) => {
      if (selectedDayFilter !== 'ALL' && !dayIds.includes(selectedDayFilter)) return false;
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        (ex.enName?.toLowerCase().includes(q) ?? false) ||
        ex.targetTags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [planExerciseList, selectedDayFilter, searchQuery]);

  if (!plans || !state) return null;

  const queueState = deriveQueueState(plans.cycle, workouts, queueEvents, settlements);
  const currentCycle = queueState.status === 'ready' ? queueState.session.cycle : queueState.cycle;
  const dumbbellSteps = state.equipment.dumbbellStepsKg;

  const safeEditDay =
    days.includes(activeEditDay) &&
    plans.sessions[activeEditDay] &&
    !plans.sessions[activeEditDay].deletedAt
      ? activeEditDay
      : days[0] ?? 'D1';
  const safeMatrixWeek = Math.min(Math.max(1, matrixWeek), plans.cycle.weeks);

  const requestTabSwitch = (nextTab: PlansTab) => {
    if (nextTab === tab) return;
    if (tab === 'editor' && editorDirty) {
      setPendingLeave({ kind: 'tab', tab: nextTab });
    } else {
      setTab(nextTab);
    }
  };

  const requestDaySwitch = (nextDay: string) => {
    if (nextDay === safeEditDay) return;
    if (editorDirty) {
      setPendingLeave({ kind: 'day', day: nextDay });
    } else {
      setActiveEditDay(nextDay);
    }
  };

  const requestStartFromMatrix = (ref: SessionRef, isAdHoc: boolean) => {
    if (hasWorkoutDraft) {
      setPendingOverwriteStart({ ref, isAdHoc });
    } else {
      void startWorkout(ref, isAdHoc);
    }
  };

  const applyResistanceWithUndo = async (
    ex: ExerciseDef,
    nextPatch: { tier: ResistanceTier; weightKg?: number; repBonus: number },
    label: string,
  ) => {
    const prev = state.exerciseResistance[ex.id] ?? { tier: 1 as const, repBonus: 0 };
    const prevSnap = {
      tier: prev.tier,
      repBonus: prev.repBonus,
      ...(prev.weightKg !== undefined ? { weightKg: prev.weightKg } : {}),
    };
    await updateExerciseResistance(ex.id, nextPatch);
    registerActionUndo(label, async () => {
      await updateExerciseResistance(ex.id, prevSnap);
    });
  };

  const stepWeightForExercise = (currentKg: number | undefined, dir: -1 | 1): number =>
    stepDumbbellWeight(currentKg, dumbbellSteps, dir);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 pt-2 pb-6">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-2xl font-black tracking-tight">计划与调参</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            {plans.cycle.weeks} 周 × {days.length} 分化 · 常规参数即时生效 · 宽屏支持双栏编辑
          </p>
        </div>
      </header>

      {/* 顶部 4 分段导航 */}
      <SegmentedControl
        className="w-full"
        value={tab}
        options={[
          { value: 'resistance', label: '负重等级' },
          { value: 'editor', label: '单节编辑' },
          { value: 'matrix', label: '课表总览' },
          { value: 'advanced', label: '高级配置' },
        ]}
        onChange={requestTabSwitch}
      />

      {/* ════════════════ Tab 1: 负重与抗阻等级（极速调参） ════════════════ */}
      {tab === 'resistance' && (
        <div className="space-y-3">
          {/* 筛选条：按训练日 + 关键词 */}
          <div className="surface-card space-y-2.5 rounded-3xl p-3.5">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="筛选动作名称或目标肌群…"
                className="h-10 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] pr-3 pl-10 text-xs outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
              <button
                type="button"
                onClick={() => setSelectedDayFilter('ALL')}
                className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold ${
                  selectedDayFilter === 'ALL'
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                全部（{planExerciseList.length}）
              </button>
              {days.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDayFilter(d)}
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold ${
                    selectedDayFilter === d
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                  }`}
                >
                  {d} · {plans.sessions[d]?.name.split('（')[0] ?? d}
                </button>
              ))}
            </div>
          </div>

          {/* 动作负重/等级卡片网格（宽屏双列） */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {filteredExercises.map(({ ex, dayIds }) => {
              const res = state.exerciseResistance[ex.id] ?? { tier: 1 as const, repBonus: 0 };
              const maxTier = ex.maxTier ?? 4;
              const tierOv = ex.tierOverrides?.[res.tier];
              const effectiveLoadMode = tierOv?.loadMode ?? ex.loadMode;
              const canUseWeight = exerciseUsesWeightAtTier(ex, res.tier);
              const displayName = tierOv?.name ?? ex.name;
              const sortedSteps = [...dumbbellSteps].sort((a, b) => a - b);

              return (
                <div key={ex.id} className="surface-card space-y-3 rounded-3xl p-4">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setGuideModal({ exercise: ex, tier: res.tier })}
                      className="tap-scale shrink-0"
                    >
                      <ExerciseVisual
                        media={resolveExerciseMedia(ex, res.tier)}
                        name={displayName}
                        kind={ex.kind}
                        variant="thumb"
                        className="h-14 w-16"
                      />
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {dayIds.map((d) => (
                          <span
                            key={d}
                            className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--text-secondary)]"
                          >
                            {d}
                          </span>
                        ))}
                      </div>
                      <h3 className="mt-1 truncate text-sm font-black">{displayName}</h3>
                      <p className="truncate text-[11px] text-[var(--text-secondary)]">
                        {TIER_BRIEF[res.tier]}
                        {tierOv?.technique ? ` · ${tierOv.technique}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setGuideModal({ exercise: ex, tier: res.tier })}
                      aria-label="预览示范"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                  </div>

                  {/* 等级 L1..maxTier 直选 */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {([1, 2, 3, 4] as ResistanceTier[]).map((t) => {
                      const disabled = t > maxTier;
                      const active = res.tier === t;
                      return (
                        <button
                          key={t}
                          type="button"
                          disabled={disabled}
                          onClick={() => {
                            const latest: {
                              tier: ResistanceTier;
                              weightKg?: number;
                              repBonus: number;
                            } = useAppStore.getState().state?.exerciseResistance[ex.id] ?? {
                              tier: 1 as const,
                              repBonus: 0,
                            };
                            const nextUsesWeight = exerciseUsesWeightAtTier(ex, t);
                            const nextWeight = nextUsesWeight
                              ? (latest.weightKg ?? sortedSteps[0])
                              : latest.weightKg;
                            void applyResistanceWithUndo(
                              ex,
                              {
                                tier: t,
                                repBonus: latest.repBonus,
                                ...(nextWeight !== undefined ? { weightKg: nextWeight } : {}),
                              },
                              `${ex.name} → L${t}`,
                            );
                          }}
                          className={`tap-scale min-h-[38px] rounded-xl text-xs font-black transition-colors disabled:opacity-25 ${
                            active
                              ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                              : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                          }`}
                        >
                          L{t}
                        </button>
                      );
                    })}
                  </div>

                  {/* 重量步进 + 额外加次步进 */}
                  <div className="grid grid-cols-2 gap-2.5">
                    {canUseWeight ? (
                      <div className="flex items-center justify-between gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const latest: {
                              tier: ResistanceTier;
                              weightKg?: number;
                              repBonus: number;
                            } = useAppStore.getState().state?.exerciseResistance[ex.id] ?? {
                              tier: 1 as const,
                              repBonus: 0,
                            };
                            const nextKg = stepWeightForExercise(latest.weightKg, -1);
                            void applyResistanceWithUndo(
                              ex,
                              { tier: latest.tier, repBonus: latest.repBonus, weightKg: nextKg },
                              `${ex.name} 负重 → ${nextKg}kg`,
                            );
                          }}
                          className="tap-scale inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-card)]"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <div className="text-center">
                          <div className="tabular-nums font-mono text-sm font-black">
                            {res.weightKg !== undefined
                              ? `${res.weightKg} kg`
                              : `未设(${sortedSteps[0] ?? 5}kg)`}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            {effectiveLoadMode === 'pair' ? '单只重量' : '负重'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const latest: {
                              tier: ResistanceTier;
                              weightKg?: number;
                              repBonus: number;
                            } = useAppStore.getState().state?.exerciseResistance[ex.id] ?? {
                              tier: 1 as const,
                              repBonus: 0,
                            };
                            const nextKg =
                              latest.weightKg === undefined
                                ? (sortedSteps[0] ?? 5)
                                : stepWeightForExercise(latest.weightKg, 1);
                            void applyResistanceWithUndo(
                              ex,
                              { tier: latest.tier, repBonus: latest.repBonus, weightKg: nextKg },
                              `${ex.name} 负重 → ${nextKg}kg`,
                            );
                          }}
                          className="tap-scale inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-card)]"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-bold text-[var(--text-muted)]">
                        纯自重动作
                      </div>
                    )}

                    {/* repBonus 微调 */}
                    <div className="flex items-center justify-between gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1.5">
                      <button
                        type="button"
                        disabled={res.repBonus <= 0}
                        onClick={() =>
                          void applyResistanceWithUndo(
                            ex,
                            {
                              tier: res.tier,
                              repBonus: Math.max(0, res.repBonus - 1),
                              ...(res.weightKg !== undefined ? { weightKg: res.weightKg } : {}),
                            },
                            `${ex.name} 加次 → +${Math.max(0, res.repBonus - 1)}`,
                          )
                        }
                        className="tap-scale inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-card)] disabled:opacity-30"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <div className="text-center">
                        <div className="tabular-nums font-mono text-sm font-black text-[var(--timer)]">
                          +{res.repBonus} 次
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)]">周期加次</div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void applyResistanceWithUndo(
                            ex,
                            {
                              tier: res.tier,
                              repBonus: res.repBonus + 1,
                              ...(res.weightKg !== undefined ? { weightKg: res.weightKg } : {}),
                            },
                            `${ex.name} 加次 → +${res.repBonus + 1}`,
                          )
                        }
                        className="tap-scale inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-card)]"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ════════════════ Tab 2: 单节编辑（桌面宽屏双栏主从） ════════════════ */}
      {tab === 'editor' && (
        <SplitMasterDetail
          master={
            <div className="surface-card space-y-1.5 rounded-3xl p-3">
              <div className="px-2 pb-1 text-[11px] font-bold text-[var(--text-secondary)]">
                选择要编辑的训练日
              </div>
              {days.map((dayId) => {
                const sess = plans.sessions[dayId];
                const active = dayId === safeEditDay;
                return (
                  <button
                    key={dayId}
                    type="button"
                    onClick={() => requestDaySwitch(dayId)}
                    className={`tap-scale flex w-full items-center justify-between gap-2 rounded-2xl px-3.5 py-3 text-left transition-colors ${
                      active
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-black">{dayId}</div>
                      <div className="truncate text-xs font-bold opacity-90">
                        {sess?.name ?? dayId}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                        active ? 'bg-black/15' : 'bg-[var(--bg-card)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {sess?.exercises.length ?? 0} 项
                    </span>
                  </button>
                );
              })}
            </div>
          }
          detail={
            <SessionEditorPanel
              plans={plans}
              dayId={safeEditDay}
              onDirtyChange={setEditorDirty}
              onSaved={showToast}
              onPreview={(ex) => setGuideModal({ exercise: ex })}
            />
          }
        />
      )}

      {/* ════════════════ Tab 3: 课表总览矩阵（按周预览 + 跳课/开练） ════════════════ */}
      {tab === 'matrix' && (
        <div className="space-y-3">
          <SegmentedControl
            className="w-full"
            value={safeMatrixWeek}
            options={weeks.map((w) => ({
              value: w,
              label: `第 ${w} 周`,
              badge: plans.cycle.peakWeeks.includes(w) ? '峰值' : undefined,
            }))}
            onChange={setMatrixWeek}
          />

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {days.map((dayId) => {
              const sess = plans.sessions[dayId];
              if (!sess || sess.deletedAt) return null;
              const deload = isDeloadSession(plans.cycle, safeMatrixWeek, dayId);
              const isCurrentNext =
                queueState.status === 'ready' &&
                queueState.session.week === safeMatrixWeek &&
                queueState.session.day === dayId;

              return (
                <div
                  key={dayId}
                  className={`surface-card space-y-3 rounded-3xl p-4 ${
                    isCurrentNext ? 'ring-2 ring-[var(--accent)]' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-black text-[var(--accent)]">
                          W{safeMatrixWeek} · {dayId}
                        </span>
                        {deload && (
                          <span className="rounded bg-[var(--timer-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--timer)]">
                            减载
                          </span>
                        )}
                        {isCurrentNext && (
                          <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-black text-[var(--accent)]">
                            下一节
                          </span>
                        )}
                      </div>
                      <h3 className="mt-0.5 text-base font-black">{sess.name}</h3>
                    </div>

                    <div className="flex shrink-0 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          void jumpToSession({
                            cycle: currentCycle,
                            week: safeMatrixWeek,
                            day: dayId,
                          });
                          showToast(`已将队列设为 W${safeMatrixWeek} · ${dayId}`);
                        }}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-secondary)]"
                      >
                        设为下节
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          requestStartFromMatrix(
                            { cycle: currentCycle, week: safeMatrixWeek, day: dayId },
                            !isCurrentNext,
                          )
                        }
                        className="tap-scale inline-flex items-center gap-1 rounded-xl bg-[var(--accent)] px-3 py-1.5 text-[11px] font-black text-[var(--accent-fg)]"
                      >
                        <Play className="h-3 w-3 fill-current" />
                        <span>开练</span>
                      </button>
                    </div>
                  </div>

                  <ul className="divide-y divide-[var(--border-subtle)] text-xs">
                    {sess.exercises.map((item, idx) => {
                      const ex = EXERCISE_MAP[item.exerciseId] ?? plans.customExercises[item.exerciseId];
                      const presc = item.weeks[safeMatrixWeek];
                      if (!ex || !presc) return null;
                      const composed = composeExerciseTarget(
                        presc,
                        ex,
                        state.exerciseResistance[item.exerciseId],
                        plans.tierRules,
                        deload,
                      );
                      return (
                        <li key={`${item.exerciseId}-${idx}`} className="flex items-center justify-between gap-2 py-2">
                          <button
                            type="button"
                            onClick={() => setGuideModal({ exercise: ex, tier: composed.tier })}
                            className="flex min-w-0 items-center gap-2 text-left hover:text-[var(--accent)]"
                          >
                            <Dumbbell className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                            <span className="truncate font-bold">{composed.displayName}</span>
                          </button>
                          <span className="shrink-0 font-mono text-[11px] text-[var(--text-secondary)]">
                            {composed.weightKg !== undefined ? `${composed.weightKg}kg · ` : ''}
                            {composed.sets}×
                            {composed.measure === 'time'
                              ? `${composed.targetReps}s`
                              : composed.targetReps}
                            {composed.measure === 'time' ? '' : ` · ${composed.tempo}`}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ════════════════ Tab 4: 全量高级配置（可视化表单全保留） ════════════════ */}
      {tab === 'advanced' && (
        <div className="space-y-4">
          {/* 快速康复状态配置卡 */}
          <section className="surface-card space-y-3 rounded-3xl p-4">
            <div className="flex items-center gap-2">
              <Footprints className="h-5 w-5 text-[var(--rehab)]" />
              <h2 className="text-sm font-black">康复模块快捷状态</h2>
            </div>
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {Object.values(plans.rehabModules)
                .filter((m) => !m.deletedAt)
                .map((mod) => {
                  const rState = state.rehabStates[mod.id] ?? {
                    enabled: true,
                    stage: mod.stages[0]?.stage ?? 1,
                    useResistanceBand: false,
                    affectedSide: 'right' as const,
                  };
                  return (
                    <div
                      key={mod.id}
                      className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-extrabold">{mod.name}</div>
                          <div className="text-[11px] text-[var(--text-secondary)]">
                            {mod.schedule.type === 'daily'
                              ? '每日独立卡片'
                              : `每周目标 ${mod.schedule.target} 次`}
                          </div>
                        </div>
                        <ToggleSwitch
                          checked={rState.enabled}
                          onChange={(v) => void updateRehabState(mod.id, { enabled: v })}
                          label={`启用 ${mod.name}`}
                        />
                      </div>

                      {mod.stages.length > 1 && (
                        <SegmentedControl
                          size="sm"
                          className="w-full"
                          value={rState.stage}
                          options={mod.stages.map((st) => ({
                            value: st.stage,
                            label: `阶段 ${st.stage}`,
                          }))}
                          onChange={(st) =>
                            void updateRehabState(mod.id, { stage: st, clearSnooze: true })
                          }
                        />
                      )}

                      {(() => {
                        const hasBandItems = moduleHasBandCondition(mod);
                        if (!mod.sided && !hasBandItems) return null;
                        return (
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            {mod.sided && (
                              <SegmentedControl
                                size="sm"
                                value={rState.affectedSide ?? 'right'}
                                options={[
                                  {
                                    value: 'right',
                                    label: mod.id === 'right-ankle' ? '患侧：右脚' : '重点：右侧',
                                  },
                                  {
                                    value: 'left',
                                    label: mod.id === 'right-ankle' ? '患侧：左脚' : '重点：左侧',
                                  },
                                ]}
                                onChange={(side) =>
                                  void updateRehabState(mod.id, { affectedSide: side })
                                }
                              />
                            )}
                            {hasBandItems && (
                              <div className="flex items-center gap-2">
                                <span className="text-[11px] font-bold text-[var(--text-secondary)]">
                                  弹力带增强
                                </span>
                                <ToggleSwitch
                                  checked={rState.useResistanceBand}
                                  onChange={(v) =>
                                    void updateRehabState(mod.id, { useResistanceBand: v })
                                  }
                                  label="弹力带增强"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  );
                })}
            </div>
          </section>

          {/* 全量可视化编辑器组（桌面 2 列自适应） */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 px-1 text-xs font-extrabold text-[var(--text-secondary)]">
              <SlidersHorizontal className="h-4 w-4 text-[var(--accent)]" />
              <span>完整结构化可视化表单</span>
            </div>
            <FlowsEditorAccordion plans={plans} onSaved={showToast} />
            {Object.values(plans.rehabModules)
              .filter((m) => !m.deletedAt)
              .map((mod) => (
                <RehabModuleEditorAccordion key={mod.id} plans={plans} mod={mod} onSaved={showToast} />
              ))}
            <NewRehabModuleCard plans={plans} onSaved={showToast} />
            <CycleRulesAccordion
              plans={plans}
              onSaved={showToast}
              onSelectDay={(d) => {
                setActiveEditDay(d);
                setTab('editor');
              }}
            />
            <CustomExercisesAccordion
              plans={plans}
              onSaved={showToast}
              onPreview={(ex) => setGuideModal({ exercise: ex })}
            />
          </div>

          {/* 折叠兜底：高级 JSON 编辑器 */}
          <section className="surface-card overflow-hidden rounded-3xl">
            <button
              type="button"
              onClick={() => {
                if (!jsonOpen) {
                  setJsonText(canonicalizeJson(plans));
                  setJsonError('');
                }
                setJsonOpen((v) => !v);
              }}
              className="flex w-full items-center justify-between px-4 py-3.5 text-left text-xs font-extrabold text-[var(--text-secondary)]"
            >
              <span className="inline-flex items-center gap-2">
                <Code2 className="h-4 w-4" />
                <span>高级 JSON 原始计划查看 / 批量导入（Zod 严格校验）</span>
              </span>
              <span>{jsonOpen ? '收起' : '展开'}</span>
            </button>
            {jsonOpen && (
              <div className="space-y-3 border-t border-[var(--border-subtle)] p-4">
                <textarea
                  rows={12}
                  value={jsonText}
                  onChange={(e) => setJsonText(e.target.value)}
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 font-mono text-[11px] outline-none focus:border-[var(--accent)]"
                />
                {jsonError && (
                  <p className="rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
                    {jsonError}
                  </p>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const { changedCount } = await savePlansFromJson(jsonText);
                      setJsonError('');
                      showToast(`JSON 保存成功（更新 ${changedCount} 个单元）`);
                    } catch (err) {
                      setJsonError(err instanceof Error ? err.message : 'JSON 格式错误');
                    }
                  }}
                  className="tap-scale rounded-2xl bg-[var(--accent)] px-4 py-2 text-xs font-black text-[var(--accent-fg)]"
                >
                  校验并保存 JSON
                </button>
              </div>
            )}
          </section>
        </div>
      )}

      {/* 切日 / 切标签未保存拦截弹窗 */}
      {pendingLeave && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center"
          onClick={() => setPendingLeave(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-sm space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-black">当前训练日尚未保存</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              直接离开将丢弃 {safeEditDay} 的未保存修改，确认放弃吗？
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  if (pendingLeave.kind === 'day') {
                    setActiveEditDay(pendingLeave.day);
                  } else {
                    setTab(pendingLeave.tab);
                  }
                  setEditorDirty(false);
                  setPendingLeave(null);
                }}
                className="flex-1 rounded-2xl bg-[var(--danger)] py-2.5 text-xs font-black text-white"
              >
                放弃修改并离开
              </button>
              <button
                type="button"
                onClick={() => setPendingLeave(null)}
                className="flex-1 rounded-2xl bg-[var(--bg-elevated)] py-2.5 text-xs font-bold"
              >
                留在当前页
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 覆盖进行中草稿二次确认弹窗 */}
      {pendingOverwriteStart && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center"
          onClick={() => setPendingOverwriteStart(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-sm space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-black">当前有进行中的训练草稿</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              直接开始 W{pendingOverwriteStart.ref.week}·{pendingOverwriteStart.ref.day} 将覆盖当前未完成草稿。
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setPendingOverwriteStart(null);
                  resumeWorkout();
                }}
                className="min-h-[44px] w-full rounded-2xl bg-[var(--accent)] text-xs font-black text-[var(--accent-fg)]"
              >
                继续原草稿
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = pendingOverwriteStart;
                    setPendingOverwriteStart(null);
                    void startWorkout(target.ref, target.isAdHoc);
                  }}
                  className="flex-1 rounded-2xl bg-[var(--danger)] py-2.5 text-xs font-black text-white"
                >
                  覆盖开始新课
                </button>
                <button
                  type="button"
                  onClick={() => setPendingOverwriteStart(null)}
                  className="flex-1 rounded-2xl bg-[var(--bg-elevated)] py-2.5 text-xs font-bold"
                >
                  取消
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ExerciseGuideModal
        exercise={guideModal?.exercise ?? null}
        tier={guideModal?.tier}
        onClose={() => setGuideModal(null)}
      />

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(max(env(safe-area-inset-bottom,0px)-12px,6px)+4rem)] z-40 flex justify-center px-4">
          <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-2xl border border-[var(--accent)]/40 bg-[var(--bg-card)]/95 px-4 py-2.5 text-xs font-bold shadow-2xl backdrop-blur-xl">
            <Check className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>{toast}</span>
          </div>
        </div>
      )}
    </div>
  );
}
