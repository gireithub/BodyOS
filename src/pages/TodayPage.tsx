import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Dumbbell,
  Flame,
  Footprints,
  Info,
  Play,
  RotateCcw,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { EXERCISE_MAP } from '../catalog/exercises';
import { CheckInCard } from '../components/CheckInCard';
import { ExerciseVisual } from '../components/ExerciseVisual';
import { LazyExerciseGuideModal as ExerciseGuideModal } from '../components/LazyExerciseGuideModal';
import { TodayRehabColumn } from '../components/today/RehabModuleCards';
import {
  ConfirmDiscardDraftModal,
  OverwriteAdHocModal,
  QuickTweakModal,
  SwitchSessionModal,
  type DiscardDraftTarget,
} from '../components/today/TodayModals';
import { composeExerciseTarget, isDeloadSession } from '../domain/compose';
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
import { useAppStore } from '../stores/useAppStore';
import type {
  ExerciseDef,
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

  const [switchModalOpen, setSwitchModalOpen] = useState(false);
  const [pendingOverwriteAdHoc, setPendingOverwriteAdHoc] = useState<SessionRef | null>(null);
  const [guideModal, setGuideModal] = useState<{
    exercise: ExerciseDef;
    tier?: ResistanceTier;
  } | null>(null);
  const [quickTweakEx, setQuickTweakEx] = useState<ExerciseDef | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState<DiscardDraftTarget>(null);

  const today = useLocalToday();

  const queueState = useMemo(
    () => (plans ? deriveQueueState(plans.cycle, workouts, queueEvents, settlements) : null),
    [plans, workouts, queueEvents, settlements],
  );

  const hints = useMemo(
    () =>
      plans && queueState
        ? computeTodayHints(today, queueState, plans, workouts, rehabLogs)
        : null,
    [today, queueState, plans, workouts, rehabLogs],
  );

  const redLight = useMemo(() => evaluateAnkleRedLight(today, checkIns), [today, checkIns]);

  const workoutDraftRow = activeSessions.find((d) => d.slot === WORKOUT_DRAFT_SLOT);
  const workoutDraft = workoutDraftRow?.payload as WorkoutDraftPayload | undefined;
  const draftProgress = useMemo(
    () => (workoutDraft ? summarizeDraftProgress(workoutDraft) : null),
    [workoutDraft],
  );

  const resumableWorkout = useMemo(
    () => (plans ? findTodayResumableWorkout(today, workouts, plans) : null),
    [today, workouts, plans],
  );

  const ankleModule = plans?.rehabModules['right-ankle'];
  const ankleState = state?.rehabStates['right-ankle'];
  const coreModule = plans?.rehabModules['core-back'];
  const coreState = state?.rehabStates['core-back'];

  const ankleStreak = useMemo(
    () => computeRehabStreak('right-ankle', today, rehabLogs),
    [today, rehabLogs],
  );
  const ankleTodayProg = useMemo(
    () =>
      ankleModule && ankleState
        ? findTodayRehabProgress('right-ankle', ankleModule, ankleState, today, rehabLogs)
        : null,
    [ankleModule, ankleState, today, rehabLogs],
  );
  const ankleUpgrade = useMemo(
    () =>
      ankleModule && ankleState
        ? evaluateRehabUpgrade(ankleModule, ankleState, today, rehabLogs, checkIns)
        : null,
    [ankleModule, ankleState, today, rehabLogs, checkIns],
  );

  const coreProgress = useMemo(
    () =>
      plans
        ? computeWeeklyRehabProgress('core-back', today, rehabLogs, workouts, plans)
        : { count: 0, target: 3 },
    [today, rehabLogs, workouts, plans],
  );
  const coreTodayProg = useMemo(
    () =>
      coreModule && coreState
        ? findTodayRehabProgress('core-back', coreModule, coreState, today, rehabLogs)
        : null,
    [coreModule, coreState, today, rehabLogs],
  );

  const currentSession =
    plans && queueState?.status === 'ready' ? plans.sessions[queueState.session.day] : null;
  const deload =
    plans && queueState?.status === 'ready'
      ? isDeloadSession(plans.cycle, queueState.session.week, queueState.session.day)
      : false;

  const composedExercises = useMemo(() => {
    if (!plans || !state || !queueState || queueState.status !== 'ready' || !currentSession) {
      return [];
    }
    return currentSession.exercises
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
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [plans, state, queueState, currentSession, deload]);

  if (!plans || !state || !queueState || !hints) return null;

  const resumableMatchesCurrentQueue = Boolean(
    resumableWorkout &&
      !resumableWorkout.log.advancesQueue &&
      queueState.status === 'ready' &&
      resumableWorkout.log.session.cycle === queueState.session.cycle &&
      resumableWorkout.log.session.week === queueState.session.week &&
      resumableWorkout.log.session.day === queueState.session.day,
  );

  const ankleDoneToday = hints.ankleRehabDoneToday;
  const affectedLabel = ankleState?.affectedSide === 'left' ? '左脚' : '右脚';
  const currentCycle =
    queueState.status === 'ready' ? queueState.session.cycle : queueState.cycle;
  const totalSlotsInCycle = plans.cycle.weeks * plans.cycle.days.length;
  const completedInCycle =
    queueState.status === 'pending_settlement'
      ? totalSlotsInCycle
      : (queueState.session.week - 1) * plans.cycle.days.length +
        Math.max(0, plans.cycle.days.indexOf(queueState.session.day));
  const cyclePct =
    totalSlotsInCycle > 0
      ? Math.min(100, Math.round((completedInCycle / totalSlotsInCycle) * 100))
      : 0;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 pt-2 pb-6">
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

      {/* 顶部 3 枚指标卡 */}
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
            <span className="text-[11px] font-bold text-[var(--text-secondary)]">
              {affectedLabel}连续
            </span>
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
                        {target.weightKg !== undefined ? `${target.weightKg}kg` : '自重'} · L
                        {target.tier}
                      </span>
                      <SlidersHorizontal className="h-3 w-3 text-[var(--text-muted)]" />
                    </button>
                  </div>
                ))}
              </div>
            )}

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

          <CheckInCard />
        </div>

        {/* 右栏（5/12）：康复模块 + 久坐护腰急救 */}
        <TodayRehabColumn
          today={today}
          plans={plans}
          state={state}
          workouts={workouts}
          rehabLogs={rehabLogs}
          checkIns={checkIns}
          activeSessions={activeSessions}
          redLight={redLight}
          ankleStreak={ankleStreak}
          ankleDoneToday={ankleDoneToday}
          ankleTodayProg={ankleTodayProg}
          ankleUpgrade={ankleUpgrade}
          coreProgress={coreProgress}
          coreTodayProg={coreTodayProg}
          coreBeforeLowerHint={hints.coreBeforeLowerHint}
          affectedLabel={affectedLabel}
          onStartRehab={(id, mode) => void startRehab(id, mode)}
          onContinueRehabLog={(logId) => void continueRehabLog(logId)}
          onResumeRehab={resumeRehab}
          onConfirmUpgrade={(id, stage) => void confirmRehabUpgrade(id, stage)}
          onSnoozeUpgrade={(id, days) => void snoozeRehabUpgrade(id, days)}
          onRequestDiscard={setConfirmDiscard}
          onStartAcuteDriving={() => void startAcuteDriving()}
        />
      </div>

      <SwitchSessionModal
        open={switchModalOpen}
        plans={plans}
        currentCycle={currentCycle}
        hasActiveWorkoutDraft={Boolean(workoutDraft)}
        onClose={() => setSwitchModalOpen(false)}
        onJump={(ref) => void jumpToSession(ref)}
        onStartAdHoc={(ref) => void startWorkout(ref, true)}
        onRequestOverwrite={setPendingOverwriteAdHoc}
      />

      <QuickTweakModal
        exercise={quickTweakEx}
        state={state}
        dumbbellSteps={state.equipment.dumbbellStepsKg}
        onClose={() => setQuickTweakEx(null)}
      />

      <OverwriteAdHocModal
        target={pendingOverwriteAdHoc}
        onClose={() => setPendingOverwriteAdHoc(null)}
        onResumeCurrent={resumeWorkout}
        onConfirmOverwrite={(ref) => void startWorkout(ref, true)}
      />

      <ConfirmDiscardDraftModal
        target={confirmDiscard}
        onClose={() => setConfirmDiscard(null)}
        onConfirm={(target) => {
          if (target.kind === 'workout') void discardWorkoutDraft();
          else void discardRehabDraft(target.slot);
        }}
      />

      <ExerciseGuideModal
        exercise={guideModal?.exercise ?? null}
        tier={guideModal?.tier}
        onClose={() => setGuideModal(null)}
      />
    </div>
  );
}
