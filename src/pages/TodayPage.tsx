import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  Dumbbell,
  Flame,
  Footprints,
  HeartPulse,
  Info,
  Minus,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { EXERCISE_MAP } from '../catalog/exercises';
import { CheckInCard } from '../components/CheckInCard';
import { ExerciseGuideModal } from '../components/ExerciseGuideModal';
import { ExerciseVisual } from '../components/ExerciseVisual';
import {
  composeExerciseTarget,
  exerciseUsesWeightAtTier,
  isDeloadSession,
  stepDumbbellWeight,
} from '../domain/compose';
import { computeTodayHints } from '../domain/hints';
import { deriveQueueState } from '../domain/queue';
import {
  computeRehabStreak,
  computeWeeklyRehabProgress,
  evaluateAnkleRedLight,
  evaluateRehabUpgrade,
  findTodayRehabProgress,
} from '../domain/rehab';
import { resolveExerciseMedia } from '../domain/videoLinks';
import {
  findTodayResumableWorkout,
  summarizeDraftProgress,
  WORKOUT_DRAFT_SLOT,
} from '../domain/workoutDraft';
import { useLocalToday } from '../hooks/useLocalToday';
import { navigateTo } from '../router';
import {
  ACUTE_DRAFT_SLOT,
  ACUTE_RELIEF_TITLE,
  resolveAcuteReliefFlow,
  useAppStore,
} from '../stores/useAppStore';
import type {
  ExerciseDef,
  RehabDraftPayload,
  ResistanceTier,
  SessionRef,
  WorkoutDraftPayload,
} from '../types/models';

export function TodayPage() {
  const plans = useAppStore((s) => s.plans);
  const state = useAppStore((s) => s.state);
  const workouts = useAppStore((s) => s.workouts);
  const rehabLogs = useAppStore((s) => s.rehabLogs);
  const checkIns = useAppStore((s) => s.checkIns);
  const queueEvents = useAppStore((s) => s.queueEvents);
  const settlements = useAppStore((s) => s.settlements);
  const activeSessions = useAppStore((s) => s.activeSessions);
  const discardedDraftUndo = useAppStore((s) => s.discardedDraftUndo);
  const startWorkout = useAppStore((s) => s.startWorkout);
  const continueWorkoutLog = useAppStore((s) => s.continueWorkoutLog);
  const resumeWorkout = useAppStore((s) => s.resumeWorkout);
  const discardWorkoutDraft = useAppStore((s) => s.discardWorkoutDraft);
  const restoreDiscardedDraft = useAppStore((s) => s.restoreDiscardedDraft);
  const clearDiscardedDraftUndo = useAppStore((s) => s.clearDiscardedDraftUndo);
  const jumpToSession = useAppStore((s) => s.jumpToSession);
  const startRehab = useAppStore((s) => s.startRehab);
  const continueRehabLog = useAppStore((s) => s.continueRehabLog);
  const resumeRehab = useAppStore((s) => s.resumeRehab);
  const discardRehabDraft = useAppStore((s) => s.discardRehabDraft);
  const startAcuteDriving = useAppStore((s) => s.startAcuteDriving);
  const confirmRehabUpgrade = useAppStore((s) => s.confirmRehabUpgrade);
  const snoozeRehabUpgrade = useAppStore((s) => s.snoozeRehabUpgrade);
  const updateExerciseResistance = useAppStore((s) => s.updateExerciseResistance);
  const registerActionUndo = useAppStore((s) => s.registerActionUndo);

  const [switchModalOpen, setSwitchModalOpen] = useState(false);
  const [pendingOverwriteAdHoc, setPendingOverwriteAdHoc] = useState<SessionRef | null>(null);
  const [guideModal, setGuideModal] = useState<{
    exercise: ExerciseDef;
    tier?: ResistanceTier;
  } | null>(null);
  const [quickTweakEx, setQuickTweakEx] = useState<ExerciseDef | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState<
    null | { kind: 'workout' } | { kind: 'rehab'; slot: string; label: string }
  >(null);

  const today = useLocalToday();
  if (!plans || !state) return null;
  const queueState = deriveQueueState(plans.cycle, workouts, queueEvents, settlements);
  const hints = computeTodayHints(today, queueState, plans, workouts, rehabLogs);
  const redLight = evaluateAnkleRedLight(today, checkIns);

  const workoutDraftRow = activeSessions.find((d) => d.slot === WORKOUT_DRAFT_SLOT);
  const workoutDraft = workoutDraftRow?.payload as WorkoutDraftPayload | undefined;
  const draftProgress = workoutDraft ? summarizeDraftProgress(workoutDraft) : null;
  const resumableWorkout = findTodayResumableWorkout(today, workouts, plans);
  const resumableMatchesCurrentQueue = Boolean(
    resumableWorkout &&
      !resumableWorkout.log.advancesQueue &&
      queueState.status === 'ready' &&
      resumableWorkout.log.session.cycle === queueState.session.cycle &&
      resumableWorkout.log.session.week === queueState.session.week &&
      resumableWorkout.log.session.day === queueState.session.day,
  );

  const ankleModule = plans.rehabModules['right-ankle'];
  const ankleState = state.rehabStates['right-ankle'];
  const ankleStreak = computeRehabStreak('right-ankle', today, rehabLogs);
  const ankleTodayProg =
    ankleModule && ankleState
      ? findTodayRehabProgress('right-ankle', ankleModule, ankleState, today, rehabLogs)
      : null;
  const ankleUpgrade =
    ankleModule && ankleState
      ? evaluateRehabUpgrade(ankleModule, ankleState, today, rehabLogs, checkIns)
      : null;

  const coreModule = plans.rehabModules['core-back'];
  const coreState = state.rehabStates['core-back'];
  const coreProgress = computeWeeklyRehabProgress('core-back', today, rehabLogs, workouts, plans);
  const coreTodayProg =
    coreModule && coreState
      ? findTodayRehabProgress('core-back', coreModule, coreState, today, rehabLogs)
      : null;

  const acuteDraftRow = activeSessions.find((d) => d.slot === ACUTE_DRAFT_SLOT);
  const acuteDraft = acuteDraftRow?.payload as RehabDraftPayload | undefined;
  const hasActiveAcuteDraft = Boolean(acuteDraft && acuteDraft.steps.length > 0);
  const acuteDraftDoneCount = acuteDraft
    ? acuteDraft.steps.filter((s) => s.completedSets >= s.sets).length
    : 0;
  const acuteDoneTodayCount = rehabLogs.filter(
    (r) => !r.deletedAt && r.mode === 'acute_relief' && r.date === today,
  ).length;
  const acuteStepCount = resolveAcuteReliefFlow(plans)?.items.length ?? 5;

  const currentSession =
    queueState.status === 'ready' ? plans.sessions[queueState.session.day] : null;
  const deload =
    queueState.status === 'ready'
      ? isDeloadSession(plans.cycle, queueState.session.week, queueState.session.day)
      : false;

  const composedExercises =
    queueState.status === 'ready' && currentSession
      ? currentSession.exercises
          .map((item) => {
            const ex = EXERCISE_MAP[item.exerciseId] ?? plans.customExercises[item.exerciseId];
            const presc = item.weeks[queueState.session.week];
            if (!ex || !presc) return null;
            return {
              ex,
              target: composeExerciseTarget(
                presc,
                ex,
                state.exerciseResistance[item.exerciseId],
                plans.tierRules,
                deload,
              ),
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null)
      : [];

  const ankleDraft = activeSessions.find((d) => d.slot === 'rehab:right-ankle');
  const coreDraft = activeSessions.find((d) => d.slot === 'rehab:core-back');
  const ankleDoneToday = hints.ankleRehabDoneToday;
  const coreDoneToday = rehabLogs.some(
    (r) =>
      !r.deletedAt &&
      r.moduleId === 'core-back' &&
      (r.mode === 'core_strength' || r.mode === 'core_quick') &&
      r.date === today,
  );
  const linkedWorkoutDoneToday = workouts.some((w) => {
    if (w.deletedAt || w.date !== today) return false;
    const sess = plans.sessions[w.session.day];
    return Boolean(sess?.countsTowardRehabIds?.includes('core-back'));
  });

  const affectedLabel = ankleState?.affectedSide === 'left' ? '左脚' : '右脚';
  const currentCycle =
    queueState.status === 'ready' ? queueState.session.cycle : queueState.cycle;
  const weeks = Array.from({ length: plans.cycle.weeks }, (_, i) => i + 1);
  const totalSlotsInCycle = plans.cycle.weeks * plans.cycle.days.length;
  const completedInCycle =
    queueState.status === 'pending_settlement'
      ? totalSlotsInCycle
      : (queueState.session.week - 1) * plans.cycle.days.length +
        Math.max(0, plans.cycle.days.indexOf(queueState.session.day));
  const cyclePct =
    totalSlotsInCycle > 0 ? Math.min(100, Math.round((completedInCycle / totalSlotsInCycle) * 100)) : 0;

  const dumbbellSteps = state.equipment.dumbbellStepsKg;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 pt-2 pb-6">
      {/* 顶部仪表盘标题栏 */}
      <header className="flex items-center justify-between gap-2">
        <div>
          <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
            {today} · BODYOS
          </p>
          <h1 className="text-2xl font-black tracking-tight">今日仪表盘</h1>
        </div>
        {queueState.status === 'ready' && (
          <button
            type="button"
            onClick={() => setSwitchModalOpen(true)}
            className="tap-scale inline-flex h-10 items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 text-xs font-bold text-[var(--text-primary)]"
          >
            <Shuffle className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>切换课次</span>
          </button>
        )}
      </header>

      {/* 顶部 3 枚 Apple Fitness 风格 KPI 环/指标卡 */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="surface-card rounded-3xl p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-[var(--text-secondary)]">周期进度</span>
            <Flame className="h-4 w-4 text-[var(--accent)]" />
          </div>
          <div className="tabular-nums mt-1.5 text-xl font-black text-[var(--accent)]">
            {cyclePct}%
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
            <div
              className="h-full rounded-full bg-[var(--accent)]"
              style={{ width: `${cyclePct}%` }}
            />
          </div>
        </div>

        <div className="surface-card rounded-3xl p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-[var(--text-secondary)]">{affectedLabel}连续</span>
            <Footprints className="h-4 w-4 text-[var(--rehab)]" />
          </div>
          <div className="tabular-nums mt-1.5 text-xl font-black text-[var(--rehab)]">
            {ankleStreak} 天
          </div>
          <div className="mt-1 text-[10px] font-semibold text-[var(--text-secondary)]">
            {ankleDoneToday ? '今日已打卡 ✓' : `阶段 ${ankleState?.stage ?? 1} 待练`}
          </div>
        </div>

        <div className="surface-card rounded-3xl p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-[var(--text-secondary)]">核心周目标</span>
            <ShieldCheck className="h-4 w-4 text-[var(--core)]" />
          </div>
          <div className="tabular-nums mt-1.5 text-xl font-black text-[var(--core)]">
            {coreProgress.count}/{coreProgress.target}
          </div>
          <div className="mt-1 text-[10px] font-semibold text-[var(--text-secondary)]">
            {coreProgress.count >= coreProgress.target ? '本周已达标 ✓' : '本周弹性打卡'}
          </div>
        </div>
      </div>

      {/* 撤销刚刚放弃的草稿 */}
      {discardedDraftUndo && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--rehab)]/40 bg-[var(--rehab-soft)] px-4 py-2.5 text-xs">
          <span className="truncate font-bold text-[var(--rehab)]">
            已放弃「{discardedDraftUndo.label}」草稿
          </span>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => void restoreDiscardedDraft()}
              className="inline-flex items-center gap-1 rounded-xl bg-[var(--rehab)] px-3 py-1 font-black text-[var(--rehab-fg)]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>撤回恢复</span>
            </button>
            <button
              type="button"
              onClick={clearDiscardedDraftUndo}
              className="text-[var(--text-secondary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* 主体两栏响应式仪表盘 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
        {/* 左栏（7/12）：今日主训英雄卡 + 每日微日志 */}
        <div className="space-y-4 lg:col-span-7">
          <section className="surface-card space-y-4 rounded-3xl p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
                  {queueState.status === 'pending_settlement' ? (
                    <Award className="h-6 w-6" />
                  ) : (
                    <Dumbbell className="h-6 w-6" />
                  )}
                </div>
                <div>
                  <p className="text-xs font-bold text-[var(--text-secondary)]">
                    {workoutDraft
                      ? `进行中草稿 · W${workoutDraft.session.week} · ${workoutDraft.session.day}`
                      : queueState.status === 'ready'
                        ? `周期 ${queueState.session.cycle} · W${queueState.session.week} · ${queueState.session.day}${deload ? '（减载）' : ''}`
                        : `周期 ${queueState.cycle} 全部课次已完成`}
                  </p>
                  <h2 className="text-xl font-black tracking-tight">
                    {workoutDraft
                      ? workoutDraft.sessionName
                      : queueState.status === 'ready'
                        ? currentSession?.name ?? queueState.session.day
                        : '周期结算就绪'}
                  </h2>
                </div>
              </div>
              {deload && !workoutDraft && (
                <span className="rounded-xl bg-[var(--timer-soft)] px-2.5 py-1 text-[11px] font-black text-[var(--timer)]">
                  减载恢复日
                </span>
              )}
            </div>

            {/* 轻提示区 */}
            {(hints.trainedToday ||
              (!workoutDraft && resumableWorkout && !resumableMatchesCurrentQueue) ||
              hints.consecutiveLowerWarning ||
              (redLight.active && currentSession?.focus === 'lower')) && (
              <div className="space-y-1.5 text-xs">
                {!workoutDraft && resumableWorkout && !resumableMatchesCurrentQueue ? (
                  <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-3.5 py-2.5">
                    <span className="font-semibold text-[var(--accent)]">
                      今日 W{resumableWorkout.log.session.week}·{resumableWorkout.log.session.day}{' '}
                      已打卡（{resumableWorkout.completedSets}/{resumableWorkout.totalSets} 组），尚余{' '}
                      {resumableWorkout.remainingSets > 0
                        ? `${resumableWorkout.remainingSets} 组`
                        : '拉伸'}
                      未完成
                    </span>
                    <button
                      type="button"
                      onClick={() => void continueWorkoutLog(resumableWorkout.log.id)}
                      className="tap-scale shrink-0 rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-black text-[var(--accent-fg)]"
                    >
                      继续补练
                    </button>
                  </div>
                ) : (
                  hints.trainedToday && (
                    <div className="rounded-2xl bg-[var(--accent-soft)] px-3.5 py-2 font-semibold text-[var(--accent)]">
                      今日已完成过主训，建议好好休息与拉伸恢复。
                    </div>
                  )
                )}
                {hints.consecutiveLowerWarning && (
                  <div className="rounded-2xl bg-[var(--rehab-soft)] px-3.5 py-2 font-semibold text-[var(--rehab)]">
                    上一节是下肢日，若腿部酸痛可点右上角「切换课次」先做上肢课。
                  </div>
                )}
                {redLight.active && currentSession?.focus === 'lower' && (
                  <div className="flex items-center gap-2 rounded-2xl bg-[var(--danger-soft)] px-3.5 py-2 font-semibold text-[var(--danger)]">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>脚踝红灯保护期：下肢动作注意控制幅度和落脚稳定，避免爆发冲击。</span>
                  </div>
                )}
              </div>
            )}

            {/* 主训动作预览清单（可点图解预览 + 原地快调重量/等级！） */}
            {!workoutDraft && queueState.status === 'ready' && composedExercises.length > 0 && (
              <div className="divide-y divide-[var(--border-subtle)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3">
                {composedExercises.map(({ ex, target }, idx) => (
                  <div
                    key={`${ex.id}-${idx}`}
                    className="flex items-center justify-between gap-2 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => setGuideModal({ exercise: ex, tier: target.tier })}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <ExerciseVisual
                        media={resolveExerciseMedia(ex, target.tier)}
                        name={target.displayName}
                        kind={ex.kind}
                        variant="thumb"
                        className="h-10 w-12 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-extrabold text-[var(--text-primary)]">
                            {target.displayName}
                          </span>
                          <Info className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {target.sets} ×{' '}
                          {target.measure === 'time'
                            ? `${target.targetReps}s`
                            : target.toFailure
                              ? `≥${target.targetReps}`
                              : target.targetReps}
                          {target.measure === 'time' ? ' · 计时' : ` · 节奏 ${target.tempo}`}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setQuickTweakEx(ex)}
                      className="tap-scale inline-flex shrink-0 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 font-mono text-[11px] font-extrabold text-[var(--accent)]"
                    >
                      <span>
                        {target.weightKg !== undefined ? `${target.weightKg}kg` : '自重'} · L{target.tier}
                      </span>
                      <SlidersHorizontal className="h-3 w-3 text-[var(--text-muted)]" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* 行动按钮区 */}
            {workoutDraft && draftProgress ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between rounded-2xl bg-[var(--bg-page)] px-3.5 py-2.5 text-xs">
                  <span className="font-bold text-[var(--text-secondary)]">草稿进度</span>
                  <span className="tabular-nums font-mono font-black text-[var(--accent)]">
                    已完成 {draftProgress.completedSets}/{draftProgress.totalSets} 组
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={resumeWorkout}
                    className="tap-scale inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-4 text-sm font-black text-[var(--accent-fg)] shadow-lg"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>继续训练</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDiscard({ kind: 'workout' })}
                    aria-label="放弃训练草稿"
                    className="tap-scale inline-flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-2xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] text-[var(--danger)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : queueState.status === 'pending_settlement' ? (
              <button
                type="button"
                onClick={() => navigateTo('settlement')}
                className="tap-scale inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] text-sm font-black text-[var(--accent-fg)] shadow-lg"
              >
                <Award className="h-5 w-5" />
                <span>进入第 {queueState.cycle} 周期结算</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : resumableWorkout && resumableMatchesCurrentQueue ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between rounded-2xl bg-[var(--accent-soft)] px-3.5 py-2.5 text-xs">
                  <span className="font-bold text-[var(--accent)]">今日已先打卡 · 待补练</span>
                  <span className="tabular-nums font-mono font-black text-[var(--accent)]">
                    已完成 {resumableWorkout.completedSets}/{resumableWorkout.totalSets} 组
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void continueWorkoutLog(resumableWorkout.log.id)}
                  className="tap-scale inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] text-sm font-black text-[var(--accent-fg)] shadow-lg"
                >
                  <Play className="h-5 w-5 fill-current" />
                  <span>
                    继续补练本节（
                    {resumableWorkout.remainingSets > 0
                      ? `剩余 ${resumableWorkout.remainingSets} 组`
                      : '补做拉伸'}
                    ）
                  </span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void startWorkout(queueState.session, false)}
                className="tap-scale inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] text-sm font-black text-[var(--accent-fg)] shadow-lg"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>开始今日训练（热身 → 主训 → 拉伸）</span>
              </button>
            )}
          </section>

          {/* 两段式 10 秒身体微日志 */}
          <CheckInCard />
        </div>

        {/* 右栏（5/12）：每日脚踝康复 + 核心周目标 + 久坐护腰急救 */}
        <div className="space-y-4 lg:col-span-5">
          {/* 每日脚踝康复卡片 */}
          {ankleModule && ankleState?.enabled && (
            <section className="surface-card space-y-3 rounded-3xl p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--rehab-soft)] text-[var(--rehab)]">
                    <Footprints className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-sm font-black">{affectedLabel}脚踝每日康复</h3>
                      <span className="rounded-lg bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                        阶段 {ankleState.stage}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {ankleTodayProg && ankleTodayProg.remainingItems > 0
                        ? `今日已打卡 ✓（${ankleTodayProg.completedItems}/${ankleTodayProg.totalItems} 项，剩 ${ankleTodayProg.remainingItems} 项可补练）· 连续 ${ankleStreak} 天`
                        : ankleDoneToday
                          ? `今日已完成 ✓${ankleTodayProg ? `（${ankleTodayProg.totalItems}/${ankleTodayProg.totalItems} 项）` : ''} · 已连续 ${ankleStreak} 天`
                          : `8~12 分钟 · 已连续 ${ankleStreak} 天`}
                    </p>
                  </div>
                </div>
                {ankleDoneToday && <CheckCircle2 className="h-5 w-5 text-[var(--accent)]" />}
              </div>

              {redLight.active && (
                <div className="rounded-2xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] p-3 text-xs">
                  <p className="font-bold text-[var(--danger)]">
                    今日触发红灯保护（{redLight.reasons.join(' / ')}）
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    建议改做柔和保护降阶版，暂停离心与跳跃动作，同样计入连续打卡。
                  </p>
                </div>
              )}

              {ankleUpgrade?.eligible && ankleUpgrade.nextStage && (
                <div className="space-y-2 rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] p-3 text-xs">
                  <p className="font-black text-[var(--accent)]">
                    🎉 7 天窗口达标！建议升入阶段 {ankleUpgrade.nextStage}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void confirmRehabUpgrade('right-ankle', ankleUpgrade.nextStage!)}
                      className="rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-black text-[var(--accent-fg)]"
                    >
                      确认升级
                    </button>
                    <button
                      type="button"
                      onClick={() => void snoozeRehabUpgrade('right-ankle', 7)}
                      className="rounded-xl bg-[var(--bg-card)] px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)]"
                    >
                      暂缓 7 天
                    </button>
                  </div>
                </div>
              )}

              {ankleDraft ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => resumeRehab('right-ankle')}
                    className="tap-scale min-h-[46px] flex-1 rounded-2xl bg-[var(--rehab)] text-xs font-black text-[var(--rehab-fg)]"
                  >
                    继续脚踝康复
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmDiscard({
                        kind: 'rehab',
                        slot: 'rehab:right-ankle',
                        label: `${affectedLabel}脚踝康复`,
                      })
                    }
                    className="tap-scale inline-flex h-[46px] w-[46px] items-center justify-center rounded-2xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] text-[var(--danger)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ) : ankleTodayProg && ankleTodayProg.remainingItems > 0 ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void continueRehabLog(ankleTodayProg.log.id)}
                    className="tap-scale min-h-[46px] rounded-2xl bg-[var(--rehab)] px-3 text-xs font-black text-[var(--rehab-fg)]"
                  >
                    继续补练剩余（{ankleTodayProg.remainingItems} 项）
                  </button>
                  <button
                    type="button"
                    onClick={() => void startRehab('right-ankle', 'minimal')}
                    className="tap-scale min-h-[46px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-bold text-[var(--text-primary)]"
                  >
                    2 分钟忙碌保底
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void startRehab('right-ankle', redLight.active ? 'protective' : 'daily')
                    }
                    className="tap-scale min-h-[46px] rounded-2xl bg-[var(--rehab)] px-3 text-xs font-black text-[var(--rehab-fg)]"
                  >
                    {redLight.active ? '开始保护降阶版' : '开始每日完整版'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void startRehab('right-ankle', 'minimal')}
                    className="tap-scale min-h-[46px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-bold text-[var(--text-primary)]"
                  >
                    2 分钟忙碌保底
                  </button>
                </div>
              )}
            </section>
          )}

          {/* 核心护腰强化周目标卡片 */}
          {coreModule && coreState?.enabled && (
            <section className="surface-card space-y-3 rounded-3xl p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--core-soft)] text-[var(--core)]">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black">{coreModule.name}</h3>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {coreTodayProg && coreTodayProg.remainingItems > 0
                        ? `今日已打卡 ✓（${coreTodayProg.completedItems}/${coreTodayProg.totalItems} 项，剩 ${coreTodayProg.remainingItems} 项可补练）· 本周 ${coreProgress.count}/${coreProgress.target} 次`
                        : `本周 ${coreProgress.count}/${coreProgress.target} 次 · 约 8~10 分钟`}
                    </p>
                  </div>
                </div>
                {coreDoneToday && <CheckCircle2 className="h-5 w-5 text-[var(--accent)]" />}
              </div>

              {hints.coreBeforeLowerHint && (
                <p className="rounded-2xl bg-[var(--bg-page)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
                  今日若计划练下肢，建议主训后再做；若今日休息可直接打卡。
                </p>
              )}

              {coreDraft ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => resumeRehab('core-back')}
                    className="tap-scale min-h-[46px] flex-1 rounded-2xl bg-[var(--core)] text-xs font-black text-white"
                  >
                    继续核心护腰
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmDiscard({
                        kind: 'rehab',
                        slot: 'rehab:core-back',
                        label: coreModule.name,
                      })
                    }
                    className="tap-scale inline-flex h-[46px] w-[46px] items-center justify-center rounded-2xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] text-[var(--danger)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ) : coreTodayProg && coreTodayProg.remainingItems > 0 ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void continueRehabLog(coreTodayProg.log.id)}
                    className="tap-scale min-h-[46px] rounded-2xl bg-[var(--core)] px-3 text-xs font-black text-white"
                  >
                    继续补练剩余（{coreTodayProg.remainingItems} 项）
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void startRehab(
                        'core-back',
                        linkedWorkoutDoneToday ? 'core_strength' : 'core_quick',
                      )
                    }
                    className="tap-scale min-h-[46px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-bold"
                  >
                    {linkedWorkoutDoneToday ? '重练完整版' : '精简版（侧桥+臀桥）'}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void startRehab(
                        'core-back',
                        linkedWorkoutDoneToday ? 'core_quick' : 'core_strength',
                      )
                    }
                    className="tap-scale min-h-[46px] rounded-2xl bg-[var(--core)] px-3 text-xs font-black text-white"
                  >
                    {linkedWorkoutDoneToday ? '补做侧桥+臀桥' : '开始完整版'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void startRehab(
                        'core-back',
                        linkedWorkoutDoneToday ? 'core_strength' : 'core_quick',
                      )
                    }
                    className="tap-scale min-h-[46px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-bold"
                  >
                    {linkedWorkoutDoneToday ? '仍做完整版' : '精简版（侧桥+臀桥）'}
                  </button>
                </div>
              )}
            </section>
          )}

          {/* 自定义康复模块动态卡片（除脚踝与核心外的任意新建启用模块） */}
          {Object.values(plans.rehabModules)
            .filter(
              (m) =>
                !m.deletedAt &&
                m.id !== 'right-ankle' &&
                m.id !== 'core-back' &&
                state.rehabStates[m.id]?.enabled,
            )
            .map((mod) => {
              const rState = state.rehabStates[mod.id];
              const slot = `rehab:${mod.id}`;
              const modDraft = activeSessions.find((d) => d.slot === slot);
              const isDaily = mod.schedule.type === 'daily';
              const streak = isDaily ? computeRehabStreak(mod.id, today, rehabLogs) : 0;
              const weekly = !isDaily
                ? computeWeeklyRehabProgress(mod.id, today, rehabLogs, workouts, plans)
                : null;
              const doneToday = rehabLogs.some(
                (r) => !r.deletedAt && r.moduleId === mod.id && r.date === today,
              );
              const modTodayProg = rState
                ? findTodayRehabProgress(mod.id, mod, rState, today, rehabLogs)
                : null;
              const modUpgrade = rState
                ? evaluateRehabUpgrade(mod, rState, today, rehabLogs, checkIns)
                : null;

              return (
                <section key={mod.id} className="surface-card space-y-3 rounded-3xl p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--rehab-soft)] text-[var(--rehab)]">
                        <Footprints className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-sm font-black">{mod.name}</h3>
                          <span className="rounded-lg bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                            阶段 {rState?.stage ?? 1}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {modTodayProg && modTodayProg.remainingItems > 0
                            ? `今日已打卡 ✓（${modTodayProg.completedItems}/${modTodayProg.totalItems} 项，剩 ${modTodayProg.remainingItems} 项可补练）`
                            : isDaily
                              ? doneToday
                                ? `今日已完成 ✓${modTodayProg ? `（${modTodayProg.totalItems}/${modTodayProg.totalItems} 项）` : ''} · 已连续 ${streak} 天`
                                : `每日打卡 · 已连续 ${streak} 天`
                              : `本周 ${weekly?.count ?? 0}/${weekly?.target ?? 3} 次`}
                        </p>
                      </div>
                    </div>
                    {doneToday && <CheckCircle2 className="h-5 w-5 text-[var(--accent)]" />}
                  </div>

                  {modUpgrade?.eligible && modUpgrade.nextStage !== undefined && (
                    <div className="rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] p-3 text-xs">
                      <div className="font-bold text-[var(--accent)]">
                        已达升阶条件（近窗达标 {modUpgrade.passDays}/{modUpgrade.requiredPassDays} 天），建议升入阶段 {modUpgrade.nextStage}
                      </div>
                      <div className="mt-2 flex gap-2">
                        <button
                          type="button"
                          onClick={() => void confirmRehabUpgrade(mod.id, modUpgrade.nextStage!)}
                          className="tap-scale rounded-xl bg-[var(--accent)] px-3 py-1.5 font-black text-[var(--accent-fg)]"
                        >
                          确认升入阶段 {modUpgrade.nextStage}
                        </button>
                        <button
                          type="button"
                          onClick={() => void snoozeRehabUpgrade(mod.id, 7)}
                          className="tap-scale rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 font-semibold text-[var(--text-secondary)]"
                        >
                          暂缓 7 天
                        </button>
                      </div>
                    </div>
                  )}

                  {modDraft ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => resumeRehab(mod.id)}
                        className="tap-scale min-h-[46px] flex-1 rounded-2xl bg-[var(--rehab)] text-xs font-black text-[var(--rehab-fg)]"
                      >
                        继续 {mod.name}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDiscard({ kind: 'rehab', slot, label: mod.name })
                        }
                        className="tap-scale inline-flex h-[46px] w-[46px] items-center justify-center rounded-2xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] text-[var(--danger)]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ) : modTodayProg && modTodayProg.remainingItems > 0 ? (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => void continueRehabLog(modTodayProg.log.id)}
                        className="tap-scale min-h-[46px] rounded-2xl bg-[var(--rehab)] px-3 text-xs font-black text-[var(--rehab-fg)]"
                      >
                        继续补练剩余（{modTodayProg.remainingItems} 项）
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void startRehab(mod.id, isDaily ? 'daily' : 'core_strength')
                        }
                        className="tap-scale min-h-[46px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-bold text-[var(--text-primary)]"
                      >
                        重新开始
                      </button>
                    </div>
                  ) : (
                    <div
                      className={`grid gap-2 ${
                        mod.minimalItems && mod.minimalItems.length > 0 ? 'grid-cols-2' : 'grid-cols-1'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          void startRehab(mod.id, isDaily ? 'daily' : 'core_strength')
                        }
                        className="tap-scale min-h-[46px] rounded-2xl bg-[var(--rehab)] px-3 text-xs font-black text-[var(--rehab-fg)]"
                      >
                        开始练习
                      </button>
                      {mod.minimalItems && mod.minimalItems.length > 0 && (
                        <button
                          type="button"
                          onClick={() => void startRehab(mod.id, 'minimal')}
                          className="tap-scale min-h-[46px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-bold text-[var(--text-primary)]"
                        >
                          保底版
                        </button>
                      )}
                    </div>
                  )}
                </section>
              );
            })}

          {/* 久坐护腰急救一键入口 */}
          <button
            type="button"
            onClick={() => void startAcuteDriving()}
            className="surface-card tap-scale flex w-full items-center justify-between gap-3 rounded-3xl p-4 text-left hover:border-[var(--timer)]/50"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--timer-soft)] text-[var(--timer)]">
                <HeartPulse className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-black">{ACUTE_RELIEF_TITLE}</span>
                  {hasActiveAcuteDraft && (
                    <span className="rounded-full bg-[var(--timer-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--timer)]">
                      进行中
                    </span>
                  )}
                  {acuteDoneTodayCount > 0 && (
                    <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent)]">
                      今日已做 {acuteDoneTodayCount} 次
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {hasActiveAcuteDraft
                    ? `进行中 · 已完成 ${acuteDraftDoneCount}/${acuteDraft!.steps.length} 项 · 点击继续`
                    : `约 5 分钟 · 全程站姿无需垫子 · ${acuteStepCount} 动作倒计时舒缓流`}
                </p>
              </div>
            </div>
            <ArrowRight className="h-5 w-5 shrink-0 text-[var(--timer)]" />
          </button>
        </div>
      </div>

      {/* 临时切课弹窗 */}
      {switchModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center"
          onClick={() => setSwitchModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="max-h-[85dvh] w-full max-w-md space-y-3 overflow-y-auto rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black">临时切换 / 跳转课次</h3>
              <button
                type="button"
                onClick={() => setSwitchModalOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-elevated)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              「临时开练」默认不推进队列；「跳到此节」会更新弹性队列指针。
            </p>
            <div className="space-y-3">
              {weeks.map((w) => (
                <div key={w} className="space-y-1.5">
                  <div className="text-xs font-bold text-[var(--text-secondary)]">第 {w} 周</div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {plans.cycle.days.map((d) => {
                      const sess = plans.sessions[d];
                      if (!sess || sess.deletedAt) return null;
                      return (
                        <div
                          key={`${w}-${d}`}
                          className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--bg-page)] px-3 py-2 text-xs"
                        >
                          <span className="truncate font-bold">
                            W{w}·{d} {sess.name}
                          </span>
                          <div className="flex shrink-0 gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                void jumpToSession({ cycle: currentCycle, week: w, day: d });
                                setSwitchModalOpen(false);
                              }}
                              className="rounded-xl border border-[var(--border-subtle)] px-2.5 py-1 font-bold text-[var(--text-secondary)]"
                            >
                              设为下节
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSwitchModalOpen(false);
                                if (workoutDraft) {
                                  setPendingOverwriteAdHoc({ cycle: currentCycle, week: w, day: d });
                                } else {
                                  void startWorkout({ cycle: currentCycle, week: w, day: d }, true);
                                }
                              }}
                              className="rounded-xl bg-[var(--accent)] px-2.5 py-1 font-black text-[var(--accent-fg)]"
                            >
                              临时开练
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 今日页原地快调重量/等级弹窗 */}
      {quickTweakEx && (() => {
        const cur = state.exerciseResistance[quickTweakEx.id] ?? { tier: 1 as const, repBonus: 0 };
        const maxTier = quickTweakEx.maxTier ?? 4;
        const canWeight = exerciseUsesWeightAtTier(quickTweakEx, cur.tier);
        const sortedSteps = [...dumbbellSteps].sort((a, b) => a - b);

        const apply = async (next: { tier: ResistanceTier; weightKg?: number; repBonus: number }) => {
          const latestCur: { tier: ResistanceTier; weightKg?: number; repBonus: number } =
            useAppStore.getState().state?.exerciseResistance[quickTweakEx.id] ?? {
              tier: 1 as const,
              repBonus: 0,
            };
          const prevSnap = {
            tier: latestCur.tier,
            repBonus: latestCur.repBonus,
            ...(latestCur.weightKg !== undefined ? { weightKg: latestCur.weightKg } : {}),
          };
          await updateExerciseResistance(quickTweakEx.id, next);
          registerActionUndo(`已调整 ${quickTweakEx.name}`, async () => {
            await updateExerciseResistance(quickTweakEx.id, prevSnap);
          });
        };

        return (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center"
            onClick={() => setQuickTweakEx(null)}
            role="dialog"
            aria-modal="true"
          >
            <div
              className="w-full max-w-sm space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-black">快调 · {quickTweakEx.name}</h3>
                <button
                  type="button"
                  onClick={() => setQuickTweakEx(null)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-elevated)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-bold text-[var(--text-secondary)]">抗阻等级</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {([1, 2, 3, 4] as ResistanceTier[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      disabled={t > maxTier}
                      onClick={() => {
                        const latest: { tier: ResistanceTier; weightKg?: number; repBonus: number } =
                          useAppStore.getState().state?.exerciseResistance[quickTweakEx.id] ?? {
                            tier: 1 as const,
                            repBonus: 0,
                          };
                        const nextUsesWeight = exerciseUsesWeightAtTier(quickTweakEx, t);
                        const nextWeight = nextUsesWeight
                          ? (latest.weightKg ?? sortedSteps[0])
                          : latest.weightKg;
                        void apply({
                          tier: t,
                          repBonus: latest.repBonus,
                          ...(nextWeight !== undefined ? { weightKg: nextWeight } : {}),
                        });
                      }}
                      className={`min-h-[42px] rounded-xl text-xs font-black disabled:opacity-25 ${
                        cur.tier === t
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'bg-[var(--bg-page)] text-[var(--text-secondary)]'
                      }`}
                    >
                      L{t}
                    </button>
                  ))}
                </div>
              </div>

              {canWeight && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[var(--text-secondary)]">固定负重（kg）</div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const latest: { tier: ResistanceTier; weightKg?: number; repBonus: number } =
                          useAppStore.getState().state?.exerciseResistance[quickTweakEx.id] ?? {
                            tier: 1 as const,
                            repBonus: 0,
                          };
                        const nextKg = stepDumbbellWeight(latest.weightKg, sortedSteps, -1);
                        void apply({ tier: latest.tier, repBonus: latest.repBonus, weightKg: nextKg });
                      }}
                      className="inline-flex h-11 w-12 items-center justify-center rounded-2xl bg-[var(--bg-page)]"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <div className="tabular-nums flex-1 text-center font-mono text-xl font-black">
                      {cur.weightKg !== undefined ? `${cur.weightKg} kg` : `未设（起 ${sortedSteps[0] ?? 5} kg）`}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const latest: { tier: ResistanceTier; weightKg?: number; repBonus: number } =
                          useAppStore.getState().state?.exerciseResistance[quickTweakEx.id] ?? {
                            tier: 1 as const,
                            repBonus: 0,
                          };
                        const baseKg = latest.weightKg ?? sortedSteps[0];
                        const nextKg =
                          latest.weightKg === undefined
                            ? (sortedSteps[0] ?? 5)
                            : stepDumbbellWeight(baseKg, sortedSteps, 1);
                        void apply({ tier: latest.tier, repBonus: latest.repBonus, weightKg: nextKg });
                      }}
                      className="inline-flex h-11 w-12 items-center justify-center rounded-2xl bg-[var(--bg-page)]"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
                    {dumbbellSteps.map((step) => (
                      <button
                        key={step}
                        type="button"
                        onClick={() => void apply({ tier: cur.tier, repBonus: cur.repBonus, weightKg: step })}
                        className={`shrink-0 rounded-xl px-3 py-1.5 font-mono text-xs font-bold ${
                          cur.weightKg === step
                            ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                            : 'bg-[var(--bg-page)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {step}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setQuickTweakEx(null)}
                className="min-h-[46px] w-full rounded-2xl bg-[var(--accent)] text-xs font-black text-[var(--accent-fg)]"
              >
                完成
              </button>
            </div>
          </div>
        );
      })()}

      {/* 临时开练覆盖草稿二次确认弹窗 */}
      {pendingOverwriteAdHoc && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center"
          onClick={() => setPendingOverwriteAdHoc(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-sm space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-black">当前有进行中的训练草稿</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              直接临时开练 W{pendingOverwriteAdHoc.week}·{pendingOverwriteAdHoc.day} 将覆盖当前未完成草稿。
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setPendingOverwriteAdHoc(null);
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
                    const target = pendingOverwriteAdHoc;
                    setPendingOverwriteAdHoc(null);
                    void startWorkout(target, true);
                  }}
                  className="flex-1 rounded-2xl bg-[var(--danger)] py-2.5 text-xs font-black text-white"
                >
                  覆盖并临时开练
                </button>
                <button
                  type="button"
                  onClick={() => setPendingOverwriteAdHoc(null)}
                  className="flex-1 rounded-2xl bg-[var(--bg-elevated)] py-2.5 text-xs font-bold"
                >
                  取消
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 放弃草稿二次确认弹窗 */}
      {confirmDiscard && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center"
          onClick={() => setConfirmDiscard(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-sm space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-black">确认放弃进行中的草稿？</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              {confirmDiscard.kind === 'workout'
                ? '本次已打勾的主训组次将不会保存（放弃后 5 秒内仍可点击顶部撤销条恢复）。'
                : `「${confirmDiscard.label}」未保存进度将被清除（5 秒内可撤销恢复）。`}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  if (confirmDiscard.kind === 'workout') void discardWorkoutDraft();
                  else void discardRehabDraft(confirmDiscard.slot);
                  setConfirmDiscard(null);
                }}
                className="flex-1 rounded-2xl bg-[var(--danger)] py-2.5 text-xs font-black text-white"
              >
                确认放弃
              </button>
              <button
                type="button"
                onClick={() => setConfirmDiscard(null)}
                className="flex-1 rounded-2xl bg-[var(--bg-elevated)] py-2.5 text-xs font-bold"
              >
                保留草稿
              </button>
            </div>
          </div>
        </div>
      )}

      <ExerciseGuideModal
        exercise={guideModal?.exercise ?? null}
        tier={guideModal?.tier}
        onClose={() => setGuideModal(null)}
      />
    </div>
  );
}
