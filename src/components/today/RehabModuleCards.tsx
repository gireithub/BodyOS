import { useMemo } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Footprints,
  HeartPulse,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  computeRehabStreak,
  computeWeeklyRehabProgress,
  evaluateRehabUpgrade,
  findTodayRehabProgress,
  type RedLightResult,
  type RehabTodayProgress,
  type UpgradeEvaluation,
} from '../../domain/rehab';
import {
  ACUTE_DRAFT_SLOT,
  ACUTE_RELIEF_TITLE,
  resolveAcuteReliefFlow,
} from '../../stores/useAppStore';
import type {
  ActiveSessionDraft,
  DailyCheckInLog,
  LocalDate,
  PlansFile,
  RehabDraftPayload,
  RehabLog,
  RehabMode,
  StateFile,
  WorkoutLog,
} from '../../types/models';
import type { DiscardDraftTarget } from './TodayModals';

export interface RehabColumnProps {
  today: LocalDate;
  plans: PlansFile;
  state: StateFile;
  workouts: WorkoutLog[];
  rehabLogs: RehabLog[];
  checkIns: DailyCheckInLog[];
  activeSessions: ActiveSessionDraft[];
  redLight: RedLightResult;
  ankleStreak: number;
  ankleDoneToday: boolean;
  ankleTodayProg: RehabTodayProgress | null;
  ankleUpgrade: UpgradeEvaluation | null;
  coreProgress: { count: number; target: number };
  coreTodayProg: RehabTodayProgress | null;
  coreBeforeLowerHint: boolean;
  affectedLabel: string;
  onStartRehab: (moduleId: string, mode: RehabMode) => void;
  onContinueRehabLog: (logId: string) => void;
  onResumeRehab: (moduleId: string) => void;
  onConfirmUpgrade: (moduleId: string, nextStage: number) => void;
  onSnoozeUpgrade: (moduleId: string, days?: number) => void;
  onRequestDiscard: (target: NonNullable<DiscardDraftTarget>) => void;
  onStartAcuteDriving: () => void;
}

export function TodayRehabColumn({
  today,
  plans,
  state,
  workouts,
  rehabLogs,
  checkIns,
  activeSessions,
  redLight,
  ankleStreak,
  ankleDoneToday,
  ankleTodayProg,
  ankleUpgrade,
  coreProgress,
  coreTodayProg,
  coreBeforeLowerHint,
  affectedLabel,
  onStartRehab,
  onContinueRehabLog,
  onResumeRehab,
  onConfirmUpgrade,
  onSnoozeUpgrade,
  onRequestDiscard,
  onStartAcuteDriving,
}: RehabColumnProps) {
  const ankleModule = plans.rehabModules['right-ankle'];
  const ankleState = state.rehabStates['right-ankle'];
  const coreModule = plans.rehabModules['core-back'];
  const coreState = state.rehabStates['core-back'];

  const ankleDraft = activeSessions.find((d) => d.slot === 'rehab:right-ankle');
  const coreDraft = activeSessions.find((d) => d.slot === 'rehab:core-back');
  const acuteDraftRow = activeSessions.find((d) => d.slot === ACUTE_DRAFT_SLOT);
  const acuteDraft = acuteDraftRow?.payload as RehabDraftPayload | undefined;
  const hasActiveAcuteDraft = Boolean(acuteDraft && acuteDraft.steps.length > 0);
  const acuteDraftDoneCount = acuteDraft
    ? acuteDraft.steps.filter((s) => s.completedSets >= s.sets).length
    : 0;

  const { coreDoneToday, linkedWorkoutDoneToday, acuteDoneTodayCount, acuteStepCount } = useMemo(() => {
    const coreDone = rehabLogs.some(
      (r) =>
        !r.deletedAt &&
        r.moduleId === 'core-back' &&
        (r.mode === 'core_strength' || r.mode === 'core_quick') &&
        r.date === today,
    );
    const linkedDone = workouts.some((w) => {
      if (w.deletedAt || w.date !== today) return false;
      const sess = plans.sessions[w.session.day];
      return Boolean(sess?.countsTowardRehabIds?.includes('core-back'));
    });
    const acuteCount = rehabLogs.filter(
      (r) => !r.deletedAt && r.mode === 'acute_relief' && r.date === today,
    ).length;
    const stepCount = resolveAcuteReliefFlow(plans)?.items.length ?? 5;
    return {
      coreDoneToday: coreDone,
      linkedWorkoutDoneToday: linkedDone,
      acuteDoneTodayCount: acuteCount,
      acuteStepCount: stepCount,
    };
  }, [plans, rehabLogs, today, workouts]);

  const customRehabCards = useMemo(
    () =>
      Object.values(plans.rehabModules)
        .filter(
          (m) =>
            !m.deletedAt &&
            m.id !== 'right-ankle' &&
            m.id !== 'core-back' &&
            state.rehabStates[m.id]?.enabled,
        )
        .map((mod) => {
          const rState = state.rehabStates[mod.id];
          const isDaily = mod.schedule.type === 'daily';
          return {
            mod,
            rState,
            slot: `rehab:${mod.id}`,
            isDaily,
            streak: isDaily ? computeRehabStreak(mod.id, today, rehabLogs) : 0,
            weekly: !isDaily
              ? computeWeeklyRehabProgress(mod.id, today, rehabLogs, workouts, plans)
              : null,
            doneToday: rehabLogs.some(
              (r) => !r.deletedAt && r.moduleId === mod.id && r.date === today,
            ),
            todayProg: rState ? findTodayRehabProgress(mod.id, mod, rState, today, rehabLogs) : null,
            upgrade: rState ? evaluateRehabUpgrade(mod, rState, today, rehabLogs, checkIns) : null,
          };
        }),
    [plans, state.rehabStates, today, rehabLogs, workouts, checkIns],
  );

  return (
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
                  onClick={() => onConfirmUpgrade('right-ankle', ankleUpgrade.nextStage!)}
                  className="rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-black text-[var(--accent-fg)]"
                >
                  确认升级
                </button>
                <button
                  type="button"
                  onClick={() => onSnoozeUpgrade('right-ankle', 7)}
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
                onClick={() => onResumeRehab('right-ankle')}
                className="tap-scale min-h-[46px] flex-1 rounded-2xl bg-[var(--rehab)] text-xs font-black text-[var(--rehab-fg)]"
              >
                继续脚踝康复
              </button>
              <button
                type="button"
                onClick={() =>
                  onRequestDiscard({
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
                onClick={() => onContinueRehabLog(ankleTodayProg.log.id)}
                className="tap-scale min-h-[46px] rounded-2xl bg-[var(--rehab)] px-3 text-xs font-black text-[var(--rehab-fg)]"
              >
                继续补练剩余（{ankleTodayProg.remainingItems} 项）
              </button>
              <button
                type="button"
                onClick={() => onStartRehab('right-ankle', 'minimal')}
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
                  onStartRehab('right-ankle', redLight.active ? 'protective' : 'daily')
                }
                className="tap-scale min-h-[46px] rounded-2xl bg-[var(--rehab)] px-3 text-xs font-black text-[var(--rehab-fg)]"
              >
                {redLight.active ? '开始保护降阶版' : '开始每日完整版'}
              </button>
              <button
                type="button"
                onClick={() => onStartRehab('right-ankle', 'minimal')}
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

          {coreBeforeLowerHint && (
            <p className="rounded-2xl bg-[var(--bg-page)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
              今日若计划练下肢，建议主训后再做；若今日休息可直接打卡。
            </p>
          )}

          {coreDraft ? (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onResumeRehab('core-back')}
                className="tap-scale min-h-[46px] flex-1 rounded-2xl bg-[var(--core)] text-xs font-black text-white"
              >
                继续核心护腰
              </button>
              <button
                type="button"
                onClick={() =>
                  onRequestDiscard({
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
                onClick={() => onContinueRehabLog(coreTodayProg.log.id)}
                className="tap-scale min-h-[46px] rounded-2xl bg-[var(--core)] px-3 text-xs font-black text-white"
              >
                继续补练剩余（{coreTodayProg.remainingItems} 项）
              </button>
              <button
                type="button"
                onClick={() =>
                  onStartRehab(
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
                  onStartRehab(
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
                  onStartRehab(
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

      {/* 自定义康复模块动态卡片 */}
      {customRehabCards.map(({ mod, rState, slot, isDaily, streak, weekly, doneToday, todayProg, upgrade }) => {
        const modDraft = activeSessions.find((d) => d.slot === slot);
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
                    {todayProg && todayProg.remainingItems > 0
                      ? `今日已打卡 ✓（${todayProg.completedItems}/${todayProg.totalItems} 项，剩 ${todayProg.remainingItems} 项可补练）`
                      : isDaily
                        ? doneToday
                          ? `今日已完成 ✓${todayProg ? `（${todayProg.totalItems}/${todayProg.totalItems} 项）` : ''} · 已连续 ${streak} 天`
                          : `每日打卡 · 已连续 ${streak} 天`
                        : `本周 ${weekly?.count ?? 0}/${weekly?.target ?? 3} 次`}
                  </p>
                </div>
              </div>
              {doneToday && <CheckCircle2 className="h-5 w-5 text-[var(--accent)]" />}
            </div>

            {upgrade?.eligible && upgrade.nextStage !== undefined && (
              <div className="rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] p-3 text-xs">
                <div className="font-bold text-[var(--accent)]">
                  已达升阶条件（近窗达标 {upgrade.passDays}/{upgrade.requiredPassDays} 天），建议升入阶段{' '}
                  {upgrade.nextStage}
                </div>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => onConfirmUpgrade(mod.id, upgrade.nextStage!)}
                    className="tap-scale rounded-xl bg-[var(--accent)] px-3 py-1.5 font-black text-[var(--accent-fg)]"
                  >
                    确认升入阶段 {upgrade.nextStage}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSnoozeUpgrade(mod.id, 7)}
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
                  onClick={() => onResumeRehab(mod.id)}
                  className="tap-scale min-h-[46px] flex-1 rounded-2xl bg-[var(--rehab)] text-xs font-black text-[var(--rehab-fg)]"
                >
                  继续 {mod.name}
                </button>
                <button
                  type="button"
                  onClick={() => onRequestDiscard({ kind: 'rehab', slot, label: mod.name })}
                  className="tap-scale inline-flex h-[46px] w-[46px] items-center justify-center rounded-2xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] text-[var(--danger)]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ) : todayProg && todayProg.remainingItems > 0 ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onContinueRehabLog(todayProg.log.id)}
                  className="tap-scale min-h-[46px] rounded-2xl bg-[var(--rehab)] px-3 text-xs font-black text-[var(--rehab-fg)]"
                >
                  继续补练剩余（{todayProg.remainingItems} 项）
                </button>
                <button
                  type="button"
                  onClick={() => onStartRehab(mod.id, isDaily ? 'daily' : 'core_strength')}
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
                  onClick={() => onStartRehab(mod.id, isDaily ? 'daily' : 'core_strength')}
                  className="tap-scale min-h-[46px] rounded-2xl bg-[var(--rehab)] px-3 text-xs font-black text-[var(--rehab-fg)]"
                >
                  开始练习
                </button>
                {mod.minimalItems && mod.minimalItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onStartRehab(mod.id, 'minimal')}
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
        onClick={onStartAcuteDriving}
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
  );
}
