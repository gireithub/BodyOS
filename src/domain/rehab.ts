import { addDays } from '../sync/clock';
import type {
  DailyCheckInLog,
  LocalDate,
  PlansFile,
  RehabCriterion,
  RehabItem,
  RehabLog,
  RehabMode,
  RehabModule,
  RehabState,
  WorkoutLog,
} from '../types/models';

export interface RedLightResult {
  active: boolean;
  reasons: string[];
}

/**
 * 脚踝红灯判定（见 DESIGN.md 5.3）：
 * 1. 最近一次晚间记录（今天或昨天）痛感 > 3；
 * 2. 最近一次晚间记录（今天或昨天）标记了锐痛；
 * 3. 今天早间晨僵为「更差」。
 */
export function evaluateAnkleRedLight(
  today: LocalDate,
  checkIns: DailyCheckInLog[],
): RedLightResult {
  const yesterday = addDays(today, -1);
  const byDate = new Map<LocalDate, DailyCheckInLog>();
  for (const c of checkIns) {
    if (!c.deletedAt) byDate.set(c.date, c);
  }

  const reasons: string[] = [];
  const todayLog = byDate.get(today);
  const yesterdayLog = byDate.get(yesterday);

  if (todayLog?.morning?.stiffness === 'worse') {
    reasons.push('今早晨僵较昨日加重');
  }

  const latestEvening = todayLog?.evening ?? yesterdayLog?.evening;
  if (latestEvening) {
    if (latestEvening.anklePain > 3) {
      reasons.push(`晚间脚踝痛感 ${latestEvening.anklePain}/10（>3）`);
    }
    if (latestEvening.sharpPain) {
      reasons.push('晚间记录到锐痛');
    }
  }

  return { active: reasons.length > 0, reasons };
}

function meetsCriteria(
  criteria: RehabCriterion[],
  assessment: Record<string, boolean | number> | undefined,
): boolean {
  if (criteria.length === 0) return true;
  if (!assessment) return false;
  for (const c of criteria) {
    const val = assessment[c.id];
    if (c.type === 'boolean') {
      if (val !== true) return false;
    } else if (c.type === 'number') {
      if (typeof val !== 'number' || !Number.isFinite(val)) return false;
      if (c.threshold !== undefined && val < c.threshold) return false;
    }
  }
  return true;
}

export interface UpgradeEvaluation {
  eligible: boolean;
  snoozed: boolean;
  nextStage?: number;
  passDays: number;
  requiredPassDays: number;
  recordedCheckInDays: number;
  minCheckInDays: number;
  blockedByPain: boolean;
}

/**
 * 脚踝阶段升级评估（7 天滑动窗口，见 DESIGN.md 5.1）：
 * - 最近 windowDays 个自然日内至少 requiredPassDays 天完整版（mode==='daily'）自评达标
 * - 窗口内无红灯、无锐痛、所有已填次日晚间痛感均 <= maxPainNextDay
 * - 至少有 minCheckInDays 天填过晚间记录
 * - 若在 snoozedUntil 静默期内，eligible 为 false 且 snoozed 为 true
 */
function rehabLogHasCompletedWork(log: RehabLog): boolean {
  if (log.completedItemIds.length > 0) return true;
  if (log.itemSets) {
    return Object.values(log.itemSets).some((n) => typeof n === 'number' && n > 0);
  }
  return false;
}

export function evaluateRehabUpgrade(
  module: RehabModule,
  rehabState: Pick<RehabState, 'stage' | 'snoozedUntil'>,
  today: LocalDate,
  rehabLogs: RehabLog[],
  checkIns: DailyCheckInLog[],
): UpgradeEvaluation {
  const sortedStages = [...module.stages].sort((a, b) => a.stage - b.stage);
  const stageDef = sortedStages.find((s) => s.stage === rehabState.stage);
  const nextStageDef = sortedStages.find((s) => s.stage > rehabState.stage);
  const rule = stageDef?.upgradeRule;

  if (!stageDef || !nextStageDef || !rule) {
    return {
      eligible: false,
      snoozed: false,
      passDays: 0,
      requiredPassDays: 0,
      recordedCheckInDays: 0,
      minCheckInDays: 0,
      blockedByPain: false,
    };
  }

  const isAnkleModule = module.id === 'right-ankle';
  const snoozed = Boolean(rehabState.snoozedUntil && today < rehabState.snoozedUntil);
  const windowDates: LocalDate[] = [];
  for (let i = rule.windowDays - 1; i >= 0; i--) {
    windowDates.push(addDays(today, -i));
  }

  const checkInByDate = new Map<LocalDate, DailyCheckInLog>();
  for (const c of checkIns) {
    if (!c.deletedAt) checkInByDate.set(c.date, c);
  }

  const qualifyingLogsByDate = new Map<LocalDate, RehabLog[]>();
  for (const log of rehabLogs) {
    if (log.deletedAt || log.moduleId !== module.id) continue;
    if (log.mode !== 'daily' && log.mode !== 'core_strength') continue;
    if (log.stage !== rehabState.stage) continue;
    const arr = qualifyingLogsByDate.get(log.date) ?? [];
    arr.push(log);
    qualifyingLogsByDate.set(log.date, arr);
  }

  const meetsItemCompletion = (log: RehabLog): boolean => {
    const expected = resolveRehabItems(
      stageDef.items,
      log.usedResistanceBand ?? false,
      'right',
      { moduleId: module.id },
    );
    if (expected.length === 0) return rehabLogHasCompletedWork(log);
    const minNeeded = Math.max(1, Math.ceil(expected.length * 0.5));
    const expectedIds = new Set(expected.map((it) => it.id));
    const doneCount = log.completedItemIds.filter((id) => expectedIds.has(id)).length;
    return doneCount >= minNeeded || log.completedItemIds.length >= minNeeded;
  };

  let passDays = 0;
  let recordedCheckInDays = 0;
  let blockedByPain = false;

  for (const d of windowDates) {
    if (isAnkleModule) {
      const ci = checkInByDate.get(d);
      if (ci?.morning?.stiffness === 'worse') {
        blockedByPain = true;
      }
      if (ci?.evening) {
        recordedCheckInDays += 1;
        if (ci.evening.sharpPain || ci.evening.anklePain > 3) {
          blockedByPain = true;
        }
      }
    }

    const dayLogs = qualifyingLogsByDate.get(d) ?? [];
    const passedToday = dayLogs.some(
      (l) => meetsCriteria(stageDef.criteria, l.assessment) && meetsItemCompletion(l),
    );
    if (passedToday) {
      passDays += 1;
      if (isAnkleModule) {
        const nextDayCi = checkInByDate.get(addDays(d, 1));
        if (nextDayCi?.evening) {
          if (
            nextDayCi.evening.sharpPain ||
            nextDayCi.evening.anklePain > rule.maxPainNextDay
          ) {
            blockedByPain = true;
          }
        }
      }
    }
  }

  const requiredCheckIns = isAnkleModule ? rule.minCheckInDays : 0;
  const meetsAll =
    !blockedByPain &&
    passDays >= rule.requiredPassDays &&
    recordedCheckInDays >= requiredCheckIns;

  return {
    eligible: meetsAll && !snoozed,
    snoozed,
    nextStage: nextStageDef.stage,
    passDays,
    requiredPassDays: rule.requiredPassDays,
    recordedCheckInDays,
    minCheckInDays: requiredCheckIns,
    blockedByPain,
  };
}

/**
 * 计算每日康复连续打卡天数（daily / protective / minimal 均不断签）。
 */
export function computeRehabStreak(
  moduleId: string,
  today: LocalDate,
  rehabLogs: RehabLog[],
): number {
  const doneDates = new Set<LocalDate>();
  for (const l of rehabLogs) {
    if (l.deletedAt || l.moduleId !== moduleId) continue;
    if (!rehabLogHasCompletedWork(l)) continue;
    if (l.mode === 'daily' || l.mode === 'protective' || l.mode === 'minimal') {
      doneDates.add(l.date);
    }
  }

  let streak = 0;
  let cursor = doneDates.has(today) ? today : addDays(today, -1);
  while (doneDates.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function getMondayOfWeek(localDate: LocalDate): LocalDate {
  const [y, m, d] = localDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dow = dt.getDay(); // 0=Sun, 1=Mon..6=Sat
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  return addDays(localDate, diffToMonday);
}

/**
 * 计算周目标康复进度（周一起始、同日最多计 1 次，关联主训日自动计入）。
 */
export function computeWeeklyRehabProgress(
  moduleId: string,
  today: LocalDate,
  rehabLogs: RehabLog[],
  workouts: WorkoutLog[],
  plans: PlansFile,
): { completedDays: LocalDate[]; count: number; target: number; linkedWorkoutDoneToday: boolean } {
  const mod = plans.rehabModules[moduleId];
  const target = mod?.schedule.type === 'weekly' ? mod.schedule.target : 3;
  const monday = getMondayOfWeek(today);
  const sunday = addDays(monday, 6);

  const creditedDates = new Set<LocalDate>();
  let linkedWorkoutDoneToday = false;

  const modExerciseIds = new Set<string>([
    ...(mod?.stages.flatMap((s) => s.items.map((i) => i.exerciseId)) ?? []),
    ...(mod?.quickItems?.map((i) => i.exerciseId) ?? []),
    ...(mod?.minimalItems?.map((i) => i.exerciseId) ?? []),
  ]);

  const workoutQualifiesForRehab = (w: WorkoutLog): boolean => {
    if (w.outcome === 'completed') return true;
    let totalSets = 0;
    let completedSets = 0;
    let completedLinkedEx = false;
    for (const ex of w.exercises) {
      for (const s of ex.sets) {
        totalSets += 1;
        if (s.completed) {
          completedSets += 1;
          if (modExerciseIds.has(ex.exerciseId)) {
            completedLinkedEx = true;
          }
        }
      }
    }
    if (completedLinkedEx) return true;
    return totalSets > 0 && completedSets / totalSets >= 0.5;
  };

  for (const log of rehabLogs) {
    if (log.deletedAt || log.moduleId !== moduleId) continue;
    if (log.mode === 'acute_relief') continue;
    if (!rehabLogHasCompletedWork(log)) continue;
    if (log.date >= monday && log.date <= sunday) {
      creditedDates.add(log.date);
    }
  }

  for (const w of workouts) {
    if (w.deletedAt) continue;
    const sessionTpl = plans.sessions[w.session.day];
    if (!sessionTpl?.countsTowardRehabIds?.includes(moduleId)) continue;
    if (!workoutQualifiesForRehab(w)) continue;
    if (w.date >= monday && w.date <= sunday) {
      creditedDates.add(w.date);
    }
    if (w.date === today) {
      linkedWorkoutDoneToday = true;
    }
  }

  const completedDays = Array.from(creditedDates).sort();
  return {
    completedDays,
    count: completedDays.length,
    target,
    linkedWorkoutDoneToday,
  };
}

export interface ResolvedRehabItem extends RehabItem {
  sideLabel?: string;
}

export function resolveRehabItems(
  items: RehabItem[],
  useResistanceBand: boolean,
  affectedSide: 'right' | 'left' = 'right',
  options?: { moduleId?: string; ignoreBandCondition?: boolean },
): ResolvedRehabItem[] {
  const isAnkle = !options?.moduleId || options.moduleId === 'right-ankle';
  const affectedLabel = isAnkle
    ? affectedSide === 'right'
      ? '右脚'
      : '左脚'
    : affectedSide === 'right'
      ? '右侧'
      : '左侧';
  const otherLabel = isAnkle
    ? affectedSide === 'right'
      ? '左脚'
      : '右脚'
    : affectedSide === 'right'
      ? '左侧'
      : '右侧';

  return items
    .filter((item) => {
      if (options?.ignoreBandCondition) return true;
      const cond = item.bandCondition ?? 'always';
      if (cond === 'with-band') return useResistanceBand;
      if (cond === 'without-band') return !useResistanceBand;
      return true;
    })
    .map((item) => {
      let sideLabel: string | undefined;
      if (item.side === 'affected') sideLabel = affectedLabel;
      else if (item.side === 'other') sideLabel = otherLabel;
      else if (item.side === 'both') sideLabel = '双侧';
      return { ...item, sideLabel };
    });
}

export function moduleHasBandCondition(mod: RehabModule): boolean {
  const allItems = [
    ...(mod.minimalItems ?? []),
    ...(mod.quickItems ?? []),
    ...mod.stages.flatMap((st) => st.items),
  ];
  return allItems.some(
    (it) => it.bandCondition === 'with-band' || it.bandCondition === 'without-band',
  );
}

export function resolveRehabModeItems(
  mod: RehabModule,
  rState: Pick<RehabState, 'stage' | 'useResistanceBand' | 'affectedSide'>,
  mode: RehabMode,
): ResolvedRehabItem[] {
  const stageDef = mod.stages.find((s) => s.stage === rState.stage) ?? mod.stages[0];
  let rawItems = stageDef?.items ?? [];
  if (mode === 'protective' && stageDef?.protectiveItems?.length) {
    const allowed = new Set(stageDef.protectiveItems);
    rawItems = stageDef.items.filter((i) => allowed.has(i.id));
  } else if (mode === 'minimal' && mod.minimalItems?.length) {
    rawItems = mod.minimalItems;
  } else if (mode === 'core_quick' && mod.quickItems?.length) {
    rawItems = mod.quickItems;
  }

  return resolveRehabItems(rawItems, rState.useResistanceBand, rState.affectedSide ?? 'right', {
    moduleId: mod.id,
    ignoreBandCondition: mode === 'protective',
  });
}

export interface RehabTodayProgress {
  log: RehabLog;
  totalItems: number;
  completedItems: number;
  remainingItems: number;
  totalSets: number;
  completedSets: number;
  remainingSets: number;
  firstIncompleteIdx: number;
  itemCompletedSets: Record<string, number>;
}

/**
 * 查找指定康复模块今日最新的一条有效打卡记录，并计算其精确的每项/每组完成进度。
 * 用于今日页展示「已打卡 · 剩 X 项可补练」以及回家一键续练。
 */
export function findTodayRehabProgress(
  moduleId: string,
  mod: RehabModule,
  rState: Pick<RehabState, 'stage' | 'useResistanceBand' | 'affectedSide'>,
  today: LocalDate,
  rehabLogs: RehabLog[],
): RehabTodayProgress | null {
  const candidates = rehabLogs
    .filter(
      (r) =>
        !r.deletedAt &&
        r.moduleId === moduleId &&
        r.date === today &&
        r.mode !== 'acute_relief',
    )
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));

  const log = candidates[0];
  if (!log) return null;

  const items = resolveRehabModeItems(
    mod,
    {
      stage: log.stage ?? rState.stage,
      useResistanceBand: rState.useResistanceBand,
      affectedSide: rState.affectedSide,
    },
    log.mode,
  );

  const itemCompletedSets: Record<string, number> = {};
  let completedItems = 0;
  let totalSets = 0;
  let completedSets = 0;
  let firstIncompleteIdx = -1;

  items.forEach((item, idx) => {
    const done = log.itemSets
      ? Math.min(item.sets, Math.max(0, log.itemSets[item.id] ?? 0))
      : log.completedItemIds.includes(item.id)
        ? item.sets
        : 0;
    itemCompletedSets[item.id] = done;
    totalSets += item.sets;
    completedSets += done;
    if (done >= item.sets) {
      completedItems += 1;
    } else if (firstIncompleteIdx === -1) {
      firstIncompleteIdx = idx;
    }
  });

  const totalItems = items.length;
  return {
    log,
    totalItems,
    completedItems,
    remainingItems: Math.max(0, totalItems - completedItems),
    totalSets,
    completedSets,
    remainingSets: Math.max(0, totalSets - completedSets),
    firstIncompleteIdx,
    itemCompletedSets,
  };
}
