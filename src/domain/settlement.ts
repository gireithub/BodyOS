import { compareClock } from '../sync/clock';
import {
  exerciseUsesWeightAtTier,
  getNextWeightStep,
  isDeloadSession,
} from './compose';
import type {
  ExerciseDef,
  PlansFile,
  ResistanceTier,
  SettlementDecision,
  StateFile,
  WorkoutExerciseLog,
  WorkoutLog,
  WorkoutSetLog,
} from '../types/models';

export function settlementRecordId(cycle: number): string {
  return `settlement-cycle-${cycle}`;
}

export function isSetPassed(set: WorkoutSetLog): boolean {
  if (!set.completed) return false;
  if (set.actualReps < set.targetReps) return false;
  if (set.targetWeightKg !== undefined) {
    if ((set.actualWeightKg ?? 0) < set.targetWeightKg) return false;
  }
  return true;
}

/**
 * 筛选当前周期内计入结算的非减载推进日志，并对同一 (cycle, week, day) 去重取最新 1 条。
 */
export function selectQualifyingWorkouts(
  cycleNum: number,
  plans: PlansFile,
  workouts: WorkoutLog[],
): WorkoutLog[] {
  const bySlot = new Map<string, WorkoutLog>();
  for (const w of workouts) {
    if (w.deletedAt) continue;
    if (w.session.cycle !== cycleNum) continue;
    if (!w.advancesQueue) continue;
    if (isDeloadSession(plans.cycle, w.session.week, w.session.day)) continue;

    const slotKey = `${w.session.week}:${w.session.day}`;
    const existing = bySlot.get(slotKey);
    if (!existing || compareClock(w, existing) > 0) {
      bySlot.set(slotKey, w);
    }
  }
  return Array.from(bySlot.values());
}

function getRequiredPeakWeeks(exerciseId: string, plans: PlansFile): number[] {
  const required: number[] = [];
  for (const week of plans.cycle.peakWeeks) {
    let hasNonDeload = false;
    for (const day of plans.cycle.days) {
      if (isDeloadSession(plans.cycle, week, day)) continue;
      const session = plans.sessions[day];
      if (!session || session.deletedAt) continue;
      const entry = session.exercises.find((e) => e.exerciseId === exerciseId);
      if (entry && entry.weeks[week]) {
        hasNonDeload = true;
        break;
      }
    }
    if (hasNonDeload) required.push(week);
  }
  return required;
}

function computeStats(entries: WorkoutExerciseLog[]): {
  passedSets: number;
  totalSets: number;
  passRate: number;
} {
  let passedSets = 0;
  let totalSets = 0;
  for (const ex of entries) {
    for (const s of ex.sets) {
      totalSets += 1;
      if (isSetPassed(s)) passedSets += 1;
    }
  }
  return {
    passedSets,
    totalSets,
    passRate: totalSets > 0 ? passedSets / totalSets : 0,
  };
}

function findLowestWeightedTier(
  exercise: ExerciseDef | undefined,
  maxTier: ResistanceTier,
): ResistanceTier {
  for (let t = 1; t <= maxTier; t += 1) {
    if (exerciseUsesWeightAtTier(exercise, t as ResistanceTier)) {
      return t as ResistanceTier;
    }
  }
  return 1;
}

/**
 * 周期结算纯函数（见 DESIGN.md 3.4）：
 * - 单组达标须满足 completed && actualReps >= targetReps && actualWeightKg >= targetWeightKg
 * - 同 (cycle, week, day) 推进记录去重取最新 1 条
 * - 动态检查 cycle.peakWeeks 中该动作存在非减载课次的周
 * - 中途手动调重/调级：仅统计与当前配置一致的日志，且默认维持（标注 manuallyAdjusted=true）
 * - 基于 maxTier 推荐升阶 / 升档回 L1 / repBonus += 2
 */
export function computeCycleSettlement(
  cycleNum: number,
  plans: PlansFile,
  state: StateFile,
  exercisesMap: Record<string, ExerciseDef>,
  workouts: WorkoutLog[],
): SettlementDecision[] {
  const qualifying = selectQualifyingWorkouts(cycleNum, plans, workouts);
  const passThreshold = plans.tierRules.passRate;

  // 收集当前周期课表中出现过的全部 exerciseId（保持课表顺序去重）
  const exerciseIds: string[] = [];
  const seen = new Set<string>();
  for (const day of plans.cycle.days) {
    const session = plans.sessions[day];
    if (!session || session.deletedAt) continue;
    for (const item of session.exercises) {
      if (!seen.has(item.exerciseId)) {
        seen.add(item.exerciseId);
        exerciseIds.push(item.exerciseId);
      }
    }
  }

  const decisions: SettlementDecision[] = [];

  const sortedStepsKg = [...state.equipment.dumbbellStepsKg].sort((a, b) => a - b);

  for (const exerciseId of exerciseIds) {
    const customEx = plans.customExercises[exerciseId];
    const exercise =
      exercisesMap[exerciseId] ?? (customEx && !customEx.deletedAt ? customEx : undefined);
    const currentState = state.exerciseResistance[exerciseId] ?? {
      tier: 1 as ResistanceTier,
      repBonus: 0,
    };
    const maxTier: ResistanceTier = exercise?.maxTier ?? 4;
    const currentTier: ResistanceTier = Math.min(currentState.tier, maxTier) as ResistanceTier;
    const usesWeight = exerciseUsesWeightAtTier(exercise, currentTier);
    const currentWeight = usesWeight ? currentState.weightKg : undefined;

    const allExLogs: Array<{ week: number; exLog: WorkoutExerciseLog }> = [];
    for (const w of qualifying) {
      for (const exLog of w.exercises) {
        if (exLog.exerciseId === exerciseId && !exLog.deload) {
          allExLogs.push({ week: w.session.week, exLog });
        }
      }
    }

    // 检查是否在本周期内中途手动改过等级或目标负重（双向比对含 undefined ↔ 有负重）
    const matchesCurrentConfig = (exLog: WorkoutExerciseLog): boolean => {
      if (exLog.tier !== currentTier) return false;
      const loggedTarget = exLog.sets.find((s) => s.targetWeightKg !== undefined)?.targetWeightKg;
      if (usesWeight) {
        if (loggedTarget !== currentWeight) {
          return false;
        }
      } else if (loggedTarget !== undefined) {
        return false;
      }
      return true;
    };

    const manuallyAdjusted = allExLogs.some(({ exLog }) => !matchesCurrentConfig(exLog));
    const consistentLogs = manuallyAdjusted
      ? allExLogs.filter(({ exLog }) => matchesCurrentConfig(exLog))
      : allExLogs;

    const overall = computeStats(consistentLogs.map((x) => x.exLog));

    // 动态峰值周检查
    const requiredPeakWeeks = getRequiredPeakWeeks(exerciseId, plans);
    let peakOk = true;
    for (const pw of requiredPeakWeeks) {
      const weekEntries = consistentLogs
        .filter((x) => x.week === pw)
        .map((x) => x.exLog);
      if (weekEntries.length === 0) {
        peakOk = false;
        break;
      }
      const weekStats = computeStats(weekEntries);
      if (weekStats.passRate < passThreshold) {
        peakOk = false;
        break;
      }
    }

    const from = {
      tier: currentTier,
      ...(currentState.weightKg !== undefined ? { weightKg: currentState.weightKg } : {}),
      repBonus: currentState.repBonus,
    };

    let to = { ...from };
    const passedAll =
      !manuallyAdjusted &&
      overall.totalSets > 0 &&
      overall.passRate >= passThreshold &&
      peakOk;

    if (passedAll) {
      if (currentTier < maxTier) {
        const nextTier = (currentTier + 1) as ResistanceTier;
        const nextUsesWeight = exerciseUsesWeightAtTier(exercise, nextTier);
        const nextWeight =
          nextUsesWeight && currentState.weightKg === undefined
            ? sortedStepsKg[0]
            : currentState.weightKg;
        to = {
          tier: nextTier,
          ...(nextWeight !== undefined ? { weightKg: nextWeight } : {}),
          repBonus: currentState.repBonus,
        };
      } else {
        // 已达 maxTier：有负重且未到器械上限 → 加一档并回到最低支持负重的阶梯（常规动作 L1，高阶才负重动作如 pullup-bw 留 L4）；否则 repBonus += 2
        const nextStep =
          usesWeight && currentWeight !== undefined
            ? getNextWeightStep(currentWeight, sortedStepsKg)
            : undefined;
        if (nextStep !== undefined) {
          const resetTier = findLowestWeightedTier(exercise, maxTier);
          to = {
            tier: resetTier,
            weightKg: nextStep,
            repBonus: 0,
          };
        } else {
          to = {
            tier: maxTier,
            ...(currentState.weightKg !== undefined ? { weightKg: currentState.weightKg } : {}),
            repBonus: currentState.repBonus + 2,
          };
        }
      }
    }

    decisions.push({
      exerciseId,
      passRate: Math.round(overall.passRate * 1000) / 1000,
      peakOk,
      ...(manuallyAdjusted ? { manuallyAdjusted: true } : {}),
      from,
      to,
      overridden: false,
    });
  }

  return decisions;
}
