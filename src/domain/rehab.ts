import { addDays } from '../sync/clock';
import type {
  DailyCheckInLog,
  LocalDate,
  PlansFileV3,
  RehabCriterion,
  RehabItem,
  RehabLog,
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
      if (typeof val !== 'number') return false;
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
export function evaluateRehabUpgrade(
  module: RehabModule,
  rehabState: Pick<RehabState, 'stage' | 'snoozedUntil'>,
  today: LocalDate,
  rehabLogs: RehabLog[],
  checkIns: DailyCheckInLog[],
): UpgradeEvaluation {
  const stageDef = module.stages.find((s) => s.stage === rehabState.stage);
  const nextStageDef = module.stages.find((s) => s.stage === rehabState.stage + 1);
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

  const snoozed = Boolean(rehabState.snoozedUntil && today < rehabState.snoozedUntil);
  const windowDates: LocalDate[] = [];
  for (let i = rule.windowDays - 1; i >= 0; i--) {
    windowDates.push(addDays(today, -i));
  }

  const checkInByDate = new Map<LocalDate, DailyCheckInLog>();
  for (const c of checkIns) {
    if (!c.deletedAt) checkInByDate.set(c.date, c);
  }

  const dailyLogsByDate = new Map<LocalDate, RehabLog[]>();
  for (const log of rehabLogs) {
    if (log.deletedAt || log.moduleId !== module.id) continue;
    if (log.mode !== 'daily' || log.stage !== rehabState.stage) continue;
    const arr = dailyLogsByDate.get(log.date) ?? [];
    arr.push(log);
    dailyLogsByDate.set(log.date, arr);
  }

  let passDays = 0;
  let recordedCheckInDays = 0;
  let blockedByPain = false;

  for (const d of windowDates) {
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

    const dayLogs = dailyLogsByDate.get(d) ?? [];
    const passedToday = dayLogs.some((l) => meetsCriteria(stageDef.criteria, l.assessment));
    if (passedToday) {
      passDays += 1;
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

  const meetsAll =
    !blockedByPain &&
    passDays >= rule.requiredPassDays &&
    recordedCheckInDays >= rule.minCheckInDays;

  return {
    eligible: meetsAll && !snoozed,
    snoozed,
    nextStage: nextStageDef.stage,
    passDays,
    requiredPassDays: rule.requiredPassDays,
    recordedCheckInDays,
    minCheckInDays: rule.minCheckInDays,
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
  plans: PlansFileV3,
): { completedDays: LocalDate[]; count: number; target: number; linkedWorkoutDoneToday: boolean } {
  const mod = plans.rehabModules[moduleId];
  const target = mod?.schedule.type === 'weekly' ? mod.schedule.target : 3;
  const monday = getMondayOfWeek(today);
  const sunday = addDays(monday, 6);

  const creditedDates = new Set<LocalDate>();
  let linkedWorkoutDoneToday = false;

  for (const log of rehabLogs) {
    if (log.deletedAt || log.moduleId !== moduleId) continue;
    if (log.mode === 'acute_relief') continue;
    if (log.date >= monday && log.date <= sunday) {
      creditedDates.add(log.date);
    }
  }

  for (const w of workouts) {
    if (w.deletedAt) continue;
    const sessionTpl = plans.sessions[w.session.day];
    if (!sessionTpl?.countsTowardRehabIds?.includes(moduleId)) continue;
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
): ResolvedRehabItem[] {
  const affectedLabel = affectedSide === 'right' ? '右脚' : '左脚';
  const otherLabel = affectedSide === 'right' ? '左脚' : '右脚';

  return items
    .filter((item) => {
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
