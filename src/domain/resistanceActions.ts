import { exerciseUsesWeightAtTier, stepDumbbellWeight } from './compose';
import { useAppStore } from '../stores/useAppStore';
import type { ExerciseDef, ResistanceTier } from '../types/models';

export interface ResistancePatch {
  tier: ResistanceTier;
  weightKg?: number;
  repBonus: number;
}

/**
 * 统一的动作负重/档位更新 + 6 秒撤销注册（供 TodayPage 与 PlansPage 共用，避免重复逻辑）。
 */
export async function applyExerciseResistanceWithUndo(
  exercise: Pick<ExerciseDef, 'id' | 'name'>,
  next: ResistancePatch,
  undoLabel?: string,
): Promise<void> {
  const store = useAppStore.getState();
  const latestCur: ResistancePatch = store.state?.exerciseResistance[exercise.id] ?? {
    tier: 1 as ResistanceTier,
    repBonus: 0,
  };
  const prevSnap: ResistancePatch = {
    tier: latestCur.tier,
    repBonus: latestCur.repBonus,
    ...(latestCur.weightKg !== undefined ? { weightKg: latestCur.weightKg } : {}),
  };
  await store.updateExerciseResistance(exercise.id, next);
  useAppStore.getState().registerActionUndo(undoLabel ?? `已调整 ${exercise.name}`, async () => {
    await useAppStore.getState().updateExerciseResistance(exercise.id, prevSnap);
  });
}

export function computeNextTierPatch(
  exercise: ExerciseDef,
  nextTier: ResistanceTier,
  sortedDumbbellSteps: number[],
): ResistancePatch {
  const latest: ResistancePatch = useAppStore.getState().state?.exerciseResistance[exercise.id] ?? {
    tier: 1 as ResistanceTier,
    repBonus: 0,
  };
  const nextUsesWeight = exerciseUsesWeightAtTier(exercise, nextTier);
  const nextWeight = nextUsesWeight
    ? (latest.weightKg ?? sortedDumbbellSteps[0])
    : latest.weightKg;
  return {
    tier: nextTier,
    repBonus: latest.repBonus,
    ...(nextWeight !== undefined ? { weightKg: nextWeight } : {}),
  };
}

export function computeSteppedWeightPatch(
  exerciseId: string,
  dir: -1 | 1,
  sortedDumbbellSteps: number[],
): ResistancePatch {
  const latest: ResistancePatch = useAppStore.getState().state?.exerciseResistance[exerciseId] ?? {
    tier: 1 as ResistanceTier,
    repBonus: 0,
  };
  const nextKg =
    dir === 1 && latest.weightKg === undefined
      ? (sortedDumbbellSteps[0] ?? 5)
      : stepDumbbellWeight(latest.weightKg, sortedDumbbellSteps, dir);
  return {
    tier: latest.tier,
    repBonus: latest.repBonus,
    weightKg: nextKg,
  };
}
