import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Car,
  Dumbbell,
  Footprints,
  Play,
  Shuffle,
  ShieldCheck,
} from 'lucide-react';
import { EXERCISE_MAP } from '../catalog/exercises';
import { CheckInCard } from '../components/CheckInCard';
import { composeExerciseTarget, isDeloadSession } from '../domain/compose';
import { computeTodayHints } from '../domain/hints';
import { deriveQueueState } from '../domain/queue';
import {
  computeRehabStreak,
  computeWeeklyRehabProgress,
  evaluateAnkleRedLight,
  evaluateRehabUpgrade,
} from '../domain/rehab';
import { summarizeDraftProgress, WORKOUT_DRAFT_SLOT } from '../domain/workoutDraft';
import { navigateTo } from '../router';
import { useAppStore } from '../stores/useAppStore';
import { toLocalDate } from '../sync/clock';
import type { WorkoutDraftPayload } from '../types/models';

export function TodayPage() {
  const {
    plans,
    state,
    workouts,
    rehabLogs,
    checkIns,
    queueEvents,
    settlements,
    activeSessions,
    discardedDraftUndo,
    startWorkout,
    resumeWorkout,
    discardWorkoutDraft,
    restoreDiscardedDraft,
    jumpToSession,
    startRehab,
    resumeRehab,
    discardRehabDraft,
    startAcuteDriving,
    confirmRehabUpgrade,
    snoozeRehabUpgrade,
  } = useAppStore();

  const [switchModalOpen, setSwitchModalOpen] = useState(false);

  if (!plans || !state) return null;

  const today = toLocalDate();
  const queueState = deriveQueueState(plans.cycle, workouts, queueEvents, settlements);
  const hints = computeTodayHints(today, queueState, plans, workouts, rehabLogs);
  const redLight = evaluateAnkleRedLight(today, checkIns);

  const workoutDraftRow = activeSessions.find((d) => d.slot === WORKOUT_DRAFT_SLOT);
  const workoutDraft = workoutDraftRow?.payload as WorkoutDraftPayload | undefined;
  const draftProgress = workoutDraft ? summarizeDraftProgress(workoutDraft) : null;

  const ankleModule = plans.rehabModules['right-ankle'];
  const ankleState = state.rehabStates['right-ankle'];
  const ankleStreak = computeRehabStreak('right-ankle', today, rehabLogs);
  const ankleUpgrade =
    ankleModule && ankleState
      ? evaluateRehabUpgrade(ankleModule, ankleState, today, rehabLogs, checkIns)
      : null;

  const coreProgress = computeWeeklyRehabProgress('core-back', today, rehabLogs, workouts, plans);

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
            return composeExerciseTarget(
              presc,
              ex,
              state.exerciseResistance[item.exerciseId],
              plans.tierRules,
              deload,
            );
          })
          .filter((x): x is NonNullable<typeof x> => x !== null)
      : [];

  const ankleDraft = activeSessions.find((d) => d.slot === 'rehab:right-ankle');
  const coreDraft = activeSessions.find((d) => d.slot === 'rehab:core-back');
  const ankleDoneToday = hints.ankleRehabDoneToday;

  const affectedLabel = ankleState?.affectedSide === 'left' ? '左脚' : '右脚';
  const currentCycle =
    queueState.status === 'ready' ? queueState.session.cycle : queueState.cycle;
  const weeks = Array.from({ length: plans.cycle.weeks }, (_, i) => i + 1);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-1.5 pb-3">
      <header className="flex items-baseline justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">今日</h1>
          <p className="text-xs text-[var(--text-secondary)]">{today} · 离线优先实时陪练</p>
        </div>
        {queueState.status === 'ready' && (
          <button
            type="button"
            onClick={() => setSwitchModalOpen(true)}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <Shuffle className="h-3.5 w-3.5" />
            <span>切换课次</span>
          </button>
        )}
      </header>

      {/* 今日主训卡片 */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            {queueState.status === 'pending_settlement' ? (
              <Award className="h-5 w-5 text-[var(--accent)]" />
            ) : (
              <Dumbbell className="h-5 w-5 text-[var(--accent)]" />
            )}
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                {workoutDraft
                  ? `进行中草稿 · W${workoutDraft.session.week} · ${workoutDraft.session.day}`
                  : queueState.status === 'ready'
                    ? `周期 ${queueState.session.cycle} · W${queueState.session.week} · ${queueState.session.day}${deload ? '（减载）' : ''}`
                    : `周期 ${queueState.cycle} 全部课次已完成`}
              </p>
              <h2 className="text-lg font-bold">
                {workoutDraft
                  ? workoutDraft.sessionName
                  : queueState.status === 'ready'
                    ? currentSession?.name ?? queueState.session.day
                    : `第 ${queueState.cycle} 周期结算`}
              </h2>
            </div>
          </div>
        </div>

        {(hints.trainedToday ||
          hints.consecutiveLowerWarning ||
          (redLight.active && currentSession?.focus === 'lower')) && (
          <div className="mt-3 flex flex-col gap-1.5 text-xs">
            {hints.trainedToday && (
              <div className="rounded-xl bg-[var(--bg-card-elevated)] px-3 py-2 text-[var(--text-secondary)]">
                今天已完成主训，建议休息。
              </div>
            )}
            {hints.consecutiveLowerWarning && (
              <div className="rounded-xl bg-amber-500/10 px-3 py-2 text-amber-300">
                上一节是下肢日，可先做上肢课避免连续下肢疲劳。
              </div>
            )}
            {redLight.active && currentSession?.focus === 'lower' && (
              <div className="flex items-center gap-1.5 rounded-xl bg-red-500/10 px-3 py-2 text-red-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>脚踝处于红灯保护期，下肢训练请注意控制幅度与痛感。</span>
              </div>
            )}
          </div>
        )}

        {!workoutDraft && composedExercises.length > 0 && (
          <ul className="mt-3 divide-y divide-[var(--border-subtle)] text-sm">
            {composedExercises.map((item) => {
              const repLabel =
                item.repUnit === 'per-side'
                  ? `每侧 ${item.targetReps}`
                  : item.repUnit === 'alternating'
                    ? `交替 ${item.targetReps}`
                    : `${item.toFailure ? '≥' : ''}${item.targetReps}`;
              return (
                <li key={item.exerciseId} className="flex items-center justify-between py-2">
                  <div>
                    <span className="font-medium">{item.displayName}</span>
                    <span className="ml-2 rounded bg-[var(--bg-card-elevated)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                      L{item.tier}
                    </span>
                  </div>
                  <span className="text-xs text-[var(--text-secondary)]">
                    {item.weightKg !== undefined ? `${item.weightKg}kg · ` : ''}
                    {item.sets}×{repLabel} · {item.tempo} · 休{item.restSec}s
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-4">
          {workoutDraft && draftProgress ? (
            <div className="flex items-stretch gap-2">
              <button
                type="button"
                onClick={resumeWorkout}
                className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-3 py-3.5 text-sm font-extrabold text-[var(--accent-fg)]"
              >
                <Play className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  继续训练（已完成 {draftProgress.completedSets}/{draftProgress.totalSets} 组）
                </span>
              </button>
              <button
                type="button"
                onClick={() => void discardWorkoutDraft()}
                className="shrink-0 whitespace-nowrap rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-3.5 text-xs font-medium text-red-500 hover:border-red-500/40 hover:bg-red-500/10 dark:text-red-400"
              >
                放弃草稿
              </button>
            </div>
          ) : queueState.status === 'pending_settlement' ? (
            <button
              type="button"
              onClick={() => navigateTo('settlement')}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] py-3.5 text-sm font-extrabold text-[var(--accent-fg)]"
            >
              <span>进入周期结算</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startWorkout(queueState.session, false)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] py-3.5 text-sm font-extrabold text-[var(--accent-fg)]"
            >
              <Play className="h-4 w-4" />
              <span>开始今日训练（热身 → 主训 → 拉伸）</span>
            </button>
          )}
        </div>
      </section>

      {/* 每日脚踝康复卡片 */}
      {ankleState?.enabled !== false && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Footprints className="h-5 w-5 text-[var(--accent)]" />
              <div>
                <h2 className="font-bold">
                  {affectedLabel}脚踝康复（每日）{ankleDoneToday ? ' ✓' : ''}
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  阶段 {ankleState?.stage ?? 1} · 连续 {ankleStreak} 天
                  {ankleState?.useResistanceBand ? ' · 弹力带开' : ''}
                </p>
              </div>
            </div>
            {!ankleDraft && (
              <button
                type="button"
                onClick={() => void startRehab('right-ankle', 'minimal')}
                className="shrink-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                2 分钟保底版
              </button>
            )}
          </div>

          {redLight.active && (
            <p className="mt-2.5 rounded-xl bg-red-500/10 px-3 py-2 text-xs text-red-300">
              今日保护降阶：{redLight.reasons.join('；')}
            </p>
          )}

          {ankleUpgrade?.eligible && ankleUpgrade.nextStage && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-3 py-2 text-xs">
              <span className="font-medium text-[var(--accent)]">
                近 7 天已达标 {ankleUpgrade.passDays}/{ankleUpgrade.requiredPassDays} 天，建议升入阶段{' '}
                {ankleUpgrade.nextStage}
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => void confirmRehabUpgrade('right-ankle', ankleUpgrade.nextStage!)}
                  className="rounded-lg bg-[var(--accent)] px-2.5 py-1 font-bold text-[var(--accent-fg)]"
                >
                  确认升阶
                </button>
                <button
                  type="button"
                  onClick={() => void snoozeRehabUpgrade('right-ankle', 7)}
                  className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-[var(--text-secondary)]"
                >
                  暂缓 7 天
                </button>
              </div>
            </div>
          )}

          <div className="mt-3 flex gap-2">
            {ankleDraft ? (
              <>
                <button
                  type="button"
                  onClick={() => resumeRehab('right-ankle')}
                  className="flex-1 rounded-xl bg-[var(--accent)] py-2.5 text-xs font-extrabold text-[var(--accent-fg)]"
                >
                  继续脚踝康复
                </button>
                <button
                  type="button"
                  onClick={() => void discardRehabDraft('rehab:right-ankle')}
                  className="shrink-0 whitespace-nowrap rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2.5 text-xs font-medium text-red-500 hover:border-red-500/40 hover:bg-red-500/10 dark:text-red-400"
                >
                  放弃草稿
                </button>
              </>
            ) : redLight.active ? (
              <>
                <button
                  type="button"
                  onClick={() => void startRehab('right-ankle', 'protective')}
                  className="flex-1 rounded-xl bg-red-500/80 py-2.5 text-xs font-extrabold text-white"
                >
                  开始保护降阶版（推荐）
                </button>
                <button
                  type="button"
                  onClick={() => void startRehab('right-ankle', 'daily')}
                  className="rounded-xl border border-[var(--border-subtle)] px-3 py-2.5 text-xs font-medium text-[var(--text-secondary)]"
                >
                  完整版
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void startRehab('right-ankle', 'daily')}
                className="flex-1 rounded-xl bg-[var(--bg-card-elevated)] py-2.5 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--accent)]"
              >
                {ankleDoneToday ? '今日已完成 · 再练一次' : '开始今日脚踝康复（8~12 分钟）'}
              </button>
            )}
          </div>
        </section>
      )}

      {/* 核心护腰周目标卡片 + 开车急救 */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {state.rehabStates['core-back']?.enabled !== false && (
          <section className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
            <div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-[var(--accent)]" />
                  <h2 className="font-bold">核心护腰强化</h2>
                </div>
                <span className="text-sm font-bold text-[var(--accent)]">
                  {coreProgress.count}/{coreProgress.target}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                {hints.coreBeforeLowerHint
                  ? '今日若计划练下肢，建议主训后再做；若今日休息可直接打卡。'
                  : coreProgress.linkedWorkoutDoneToday
                    ? '今日已完成下肢+核心主训，优先推荐补做「侧桥 + 臀桥」精简版。'
                    : '周目标弹性打卡，每次约 5~6 分钟，无断签压力。'}
              </p>
            </div>
            <div className="mt-3 flex gap-2">
              {coreDraft ? (
                <>
                  <button
                    type="button"
                    onClick={() => resumeRehab('core-back')}
                    className="flex-1 rounded-xl bg-[var(--accent)] py-2 text-xs font-extrabold text-[var(--accent-fg)]"
                  >
                    继续核心护腰
                  </button>
                  <button
                    type="button"
                    onClick={() => void discardRehabDraft('rehab:core-back')}
                    className="shrink-0 whitespace-nowrap rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2 text-xs font-medium text-red-500 hover:border-red-500/40 hover:bg-red-500/10 dark:text-red-400"
                  >
                    放弃草稿
                  </button>
                </>
              ) : coreProgress.linkedWorkoutDoneToday ? (
                <>
                  <button
                    type="button"
                    onClick={() => void startRehab('core-back', 'core_quick')}
                    className="flex-1 rounded-xl bg-[var(--accent)] py-2 text-xs font-extrabold text-[var(--accent-fg)]"
                  >
                    侧桥+臀桥精简版
                  </button>
                  <button
                    type="button"
                    onClick={() => void startRehab('core-back', 'core_strength')}
                    className="rounded-xl border border-[var(--border-subtle)] px-2.5 py-2 text-xs text-[var(--text-secondary)]"
                  >
                    完整版
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => void startRehab('core-back', 'core_strength')}
                    className="flex-1 rounded-xl bg-[var(--bg-card-elevated)] py-2 text-xs font-bold"
                  >
                    开始完整版
                  </button>
                  <button
                    type="button"
                    onClick={() => void startRehab('core-back', 'core_quick')}
                    className="rounded-xl border border-[var(--border-subtle)] px-2.5 py-2 text-xs text-[var(--text-secondary)]"
                  >
                    精简版
                  </button>
                </>
              )}
            </div>
          </section>
        )}

        <section className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
          <div>
            <div className="flex items-center gap-2">
              <Car className="h-5 w-5 text-[var(--accent)]" />
              <h2 className="font-bold">长途开车 5 分钟急救</h2>
            </div>
            <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
              全程站姿无垫：麦肯基后仰 → 弓步髂腰肌 → 扶膝猫牛 → 扶车 4 字臀肌 → 扶车脊柱牵引呼吸，随时拉起不占草稿槽。
            </p>
          </div>
          <button
            type="button"
            onClick={startAcuteDriving}
            className="mt-3 w-full rounded-xl bg-[var(--bg-card-elevated)] py-2 text-xs font-bold text-[var(--accent)]"
          >
            立即开始 5 分钟舒缓流
          </button>
        </section>
      </div>

      {/* 其他自定义康复模块卡片 */}
      {(() => {
        const extraRehabMods = Object.values(plans.rehabModules).filter(
          (m) =>
            !m.deletedAt &&
            m.id !== 'right-ankle' &&
            m.id !== 'core-back' &&
            state.rehabStates[m.id]?.enabled !== false,
        );
        if (extraRehabMods.length === 0) return null;
        return (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {extraRehabMods.map((mod) => {
              const rState = state.rehabStates[mod.id] ?? {
                enabled: true,
                stage: mod.stages[0]?.stage ?? 1,
                useResistanceBand: false,
              };
              const draft = activeSessions.find((d) => d.slot === `rehab:${mod.id}`);
              const streak =
                mod.schedule.type === 'daily'
                  ? computeRehabStreak(mod.id, today, rehabLogs)
                  : null;
              const weeklyProg =
                mod.schedule.type === 'weekly'
                  ? computeWeeklyRehabProgress(mod.id, today, rehabLogs, workouts, plans)
                  : null;
              const doneToday = rehabLogs.some(
                (r) => !r.deletedAt && r.moduleId === mod.id && r.date === today,
              );
              return (
                <section
                  key={mod.id}
                  className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="h-5 w-5 text-[var(--accent)]" />
                        <h2 className="font-bold">{mod.name}</h2>
                      </div>
                      <span className="text-xs font-bold text-[var(--accent)]">
                        {mod.schedule.type === 'weekly' && weeklyProg
                          ? `${weeklyProg.count}/${weeklyProg.target}`
                          : `阶段 ${rState.stage}${streak ? ` · 连续 ${streak} 天` : ''}`}
                      </span>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {draft ? (
                      <>
                        <button
                          type="button"
                          onClick={() => resumeRehab(mod.id)}
                          className="flex-1 rounded-xl bg-[var(--accent)] py-2 text-xs font-extrabold text-[var(--accent-fg)]"
                        >
                          继续{mod.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => void discardRehabDraft(`rehab:${mod.id}`)}
                          className="shrink-0 whitespace-nowrap rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2 text-xs font-medium text-red-500 hover:border-red-500/40 hover:bg-red-500/10 dark:text-red-400"
                        >
                          放弃草稿
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => void startRehab(mod.id, 'daily')}
                          className="flex-1 rounded-xl bg-[var(--bg-card-elevated)] py-2 text-xs font-bold"
                        >
                          {doneToday ? '今日已完成 · 再练一次' : `开始${mod.name}`}
                        </button>
                        {mod.quickItems && mod.quickItems.length > 0 && (
                          <button
                            type="button"
                            onClick={() => void startRehab(mod.id, 'core_quick')}
                            className="rounded-xl border border-[var(--border-subtle)] px-2.5 py-2 text-xs text-[var(--text-secondary)]"
                          >
                            快捷版
                          </button>
                        )}
                        {mod.minimalItems && mod.minimalItems.length > 0 && (
                          <button
                            type="button"
                            onClick={() => void startRehab(mod.id, 'minimal')}
                            className="rounded-xl border border-[var(--border-subtle)] px-2.5 py-2 text-xs text-[var(--text-secondary)]"
                          >
                            2 分钟保底
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        );
      })()}

      {/* 10 秒两段式每日微日志 */}
      <CheckInCard />

      {/* 临时切课 / 跳课弹窗 */}
      {switchModalOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/75 p-4 sm:items-center">
          <div className="max-h-[82dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl">
            <h3 className="text-lg font-extrabold">临时切课 / 跳课</h3>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              「临时补练」默认不推进当前队列；「设为下一节」会直接移动队列指针。
            </p>

            <div className="mt-4 space-y-3">
              {weeks.map((w) => (
                <div key={w}>
                  <div className="mb-1.5 text-xs font-bold text-[var(--text-secondary)]">
                    第 {w} 周
                  </div>
                  <div className="space-y-1.5">
                    {plans.cycle.days.map((d) => {
                      const s = plans.sessions[d];
                      const isCurrent =
                        queueState.status === 'ready' &&
                        queueState.session.week === w &&
                        queueState.session.day === d;
                      return (
                        <div
                          key={`${w}-${d}`}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                            isCurrent
                              ? 'border-[var(--accent)] bg-[var(--accent)]/10'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-page)]'
                          }`}
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-bold">
                              W{w}·{d}
                            </span>{' '}
                            <span className="text-[var(--text-secondary)]">{s?.name}</span>
                          </div>
                          <div className="flex shrink-0 gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSwitchModalOpen(false);
                                void startWorkout({ cycle: currentCycle, week: w, day: d }, !isCurrent);
                              }}
                              className="rounded-lg bg-[var(--accent)] px-2.5 py-1 font-bold text-[var(--accent-fg)]"
                            >
                              {isCurrent ? '开练' : '临时练'}
                            </button>
                            {!isCurrent && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSwitchModalOpen(false);
                                  void jumpToSession({ cycle: currentCycle, week: w, day: d });
                                }}
                                className="rounded-lg border border-[var(--border-subtle)] px-2 py-1 text-[var(--text-secondary)]"
                              >
                                跳到此课
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setSwitchModalOpen(false)}
              className="mt-4 w-full rounded-xl border border-[var(--border-subtle)] py-2.5 text-sm font-medium text-[var(--text-secondary)]"
            >
              关闭
            </button>
          </div>
        </div>
      )}

      {/* 放弃草稿 5 秒撤销提示条 */}
      {discardedDraftUndo && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 bottom-[calc(max(env(safe-area-inset-bottom,0px)-12px,4px)+3.5rem)] z-30 flex justify-center px-4"
        >
          <div className="pointer-events-auto flex w-full max-w-md items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-elevated)]/95 px-4 py-3 text-xs shadow-2xl backdrop-blur">
            <span className="min-w-0 truncate text-[var(--text-primary)]">
              已放弃「{discardedDraftUndo.label}」草稿
            </span>
            <button
              type="button"
              onClick={() => void restoreDiscardedDraft()}
              className="shrink-0 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-extrabold text-[var(--accent-fg)]"
            >
              撤销
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
