import type {
  CycleConfig,
  DayKey,
  ExerciseDef,
  ExerciseResistanceState,
  LoadMode,
  Prescription,
  RepUnit,
  ResistanceTier,
  TechniqueKind,
  TierRules,
  Week,
} from '../types/models';

export interface ComposedExerciseTarget {
  exerciseId: string;
  displayName: string;
  sets: number;
  targetReps: number;
  measure: 'reps' | 'time';
  tempo: string;
  restSec: number;
  weightKg?: number;
  tier: ResistanceTier;
  loadMode: LoadMode;
  repUnit: RepUnit;
  technique?: TechniqueKind;
  cues: [string, string, string];
  deload: boolean;
  toFailure: boolean;
}

const VALID_TEMPO_RE = /^\d+-\d+-\d+$/;

export function isValidTempo(tempo: string | undefined): tempo is string {
  return typeof tempo === 'string' && VALID_TEMPO_RE.test(tempo.trim());
}

/**
 * 全站统一负重判定：
 * - 若当前阶 tierOverride 显式指定了 allowWeight（true/false），严格遵循；
 * - 否则按当前阶有效 loadMode !== 'bodyweight' 或基础 kind === 'dumbbell' 判定。
 */
export function exerciseUsesWeightAtTier(
  exercise: ExerciseDef | undefined,
  tier: ResistanceTier,
): boolean {
  if (!exercise) return false;
  const override = exercise.tierOverrides?.[tier];
  if (override?.allowWeight !== undefined) {
    return override.allowWeight;
  }
  const effectiveLoadMode = override?.loadMode ?? exercise.loadMode;
  return effectiveLoadMode !== 'bodyweight' || exercise.kind === 'dumbbell';
}

export function parseTempo(tempo: string): [number, number, number] {
  const parts = tempo.split('-').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n) || n < 0)) {
    return [2, 0, 1];
  }
  return [parts[0], parts[1], parts[2]];
}

/**
 * 比较两个节奏谁更慢（更难）：先比三段总秒数，再比离心（第一段）秒数。
 * 返回 > 0 表示 a 更慢；< 0 表示 b 更慢；0 表示相等。
 */
export function compareTempo(a: string, b: string): number {
  const [ae, ap, ac] = parseTempo(a);
  const [be, bp, bc] = parseTempo(b);
  const sumDiff = ae + ap + ac - (be + bp + bc);
  if (sumDiff !== 0) return sumDiff;
  return ae - be;
}

export function pickSlowerTempo(a: string, b: string): string {
  const validA = isValidTempo(a) ? a.trim() : null;
  const validB = isValidTempo(b) ? b.trim() : null;
  if (!validA && !validB) return '2-0-1';
  if (!validA) return validB!;
  if (!validB) return validA;
  return compareTempo(validA, validB) >= 0 ? validA : validB;
}

export function isDeloadSession(
  cycle: Pick<CycleConfig, 'deloadSessions'>,
  week: Week,
  day: DayKey,
): boolean {
  return cycle.deloadSessions.some((s) => s.week === week && s.day === day);
}

/**
 * 等级 × 波浪表纯函数合成规则（见 DESIGN.md 3.5）：
 * - 减载课忽略等级：2-0-1、波浪表组次与 90s 组休、保持 L1 基础形态，不加 repBonus，不叠特殊技术。
 * - 非减载课：节奏取波浪表与等级节奏中更慢者；组休取更短者；L3 技术仅在 L3 叠加，L4 切变式时不叠加 L3 技术。
 */
export function composeExerciseTarget(
  prescription: Prescription,
  exercise: ExerciseDef,
  resistance: Pick<ExerciseResistanceState, 'tier' | 'weightKg' | 'repBonus'> | undefined,
  tierRules: Pick<TierRules, 'tempo' | 'restCapSec'>,
  deload: boolean,
): ComposedExerciseTarget {
  const maxTier: ResistanceTier = exercise.maxTier ?? 4;
  const rawTier: ResistanceTier = resistance?.tier ?? 1;
  const effectiveTier: ResistanceTier = Math.min(rawTier, maxTier) as ResistanceTier;
  const measure: 'reps' | 'time' = exercise.measure === 'time' ? 'time' : 'reps';
  const baseReps =
    measure === 'time'
      ? (prescription.durationSec ?? prescription.reps ?? 30)
      : (prescription.reps ?? 10);

  if (deload) {
    const l1Override = exercise.tierOverrides?.[1];
    const usesWeight = exerciseUsesWeightAtTier(exercise, 1);
    return {
      exerciseId: exercise.id,
      displayName: l1Override?.name ?? exercise.name,
      sets: prescription.sets,
      targetReps: baseReps,
      measure,
      tempo: '2-0-1',
      restSec: Math.max(prescription.restSec, 90),
      weightKg: usesWeight ? resistance?.weightKg : undefined,
      tier: 1,
      loadMode: l1Override?.loadMode ?? exercise.loadMode,
      repUnit: l1Override?.repUnit ?? exercise.repUnit ?? 'total',
      technique: undefined,
      cues: l1Override?.cues ?? exercise.cues,
      deload: true,
      toFailure: false,
    };
  }

  const tierOverride = exercise.tierOverrides?.[effectiveTier];
  const waveTempo = prescription.tempo ?? '2-0-1';
  const tierTempo = tierRules.tempo[effectiveTier] ?? '2-0-1';
  const finalTempo = pickSlowerTempo(waveTempo, tierTempo);

  const restCap = tierRules.restCapSec[effectiveTier];
  const finalRestSec =
    restCap !== undefined ? Math.min(prescription.restSec, restCap) : prescription.restSec;

  // 读取当前阶自身的显式 technique（不继承上阶，内置动作仅 L3 配置故 L4 不叠加 L3 技术）
  const technique: TechniqueKind | undefined = tierOverride?.technique;

  const usesWeight = exerciseUsesWeightAtTier(exercise, effectiveTier);
  const repBonus = resistance?.repBonus ?? 0;

  return {
    exerciseId: exercise.id,
    displayName: tierOverride?.name ?? exercise.name,
    sets: prescription.sets,
    targetReps: baseReps + repBonus,
    measure,
    tempo: finalTempo,
    restSec: finalRestSec,
    weightKg: usesWeight ? resistance?.weightKg : undefined,
    tier: effectiveTier,
    loadMode: tierOverride?.loadMode ?? exercise.loadMode,
    repUnit: tierOverride?.repUnit ?? exercise.repUnit ?? 'total',
    technique,
    cues: tierOverride?.cues ?? exercise.cues,
    deload: false,
    toFailure: Boolean(exercise.toFailure),
  };
}

/**
 * 将目标重量（如热身 50% 目标重）匹配到器械档位列表中最接近的档位。
 * 距离相同时优先取较轻档位（热身更安全）。
 */
export function snapWeightToStep(targetKg: number, stepsKg: number[]): number | undefined {
  if (stepsKg.length === 0) return undefined;
  const sorted = [...stepsKg].sort((a, b) => a - b);
  let best = sorted[0];
  let bestDist = Math.abs(sorted[0] - targetKg);
  for (let i = 1; i < sorted.length; i++) {
    const dist = Math.abs(sorted[i] - targetKg);
    if (dist < bestDist) {
      best = sorted[i];
      bestDist = dist;
    }
  }
  return best;
}

export function getNextWeightStep(currentKg: number, stepsKg: number[]): number | undefined {
  const sorted = [...stepsKg].sort((a, b) => a - b);
  return sorted.find((s) => s > currentKg);
}

/**
 * 统一的哑铃档位步进函数：
 * - dir > 0：取严格大于 currentKg 的下一档（超出上限则停在上限）
 * - dir < 0：取严格小于 currentKg 的上一档（超出上限时先回落至上限，低于下限则停在下限）
 */
export function stepDumbbellWeight(
  currentKg: number | undefined,
  stepsKg: number[],
  dir: -1 | 1,
): number {
  const sorted =
    stepsKg.length > 0 ? [...stepsKg].sort((a, b) => a - b) : [2.5, 5, 7.5, 10, 11];
  if (currentKg === undefined || !Number.isFinite(currentKg)) {
    return sorted[0];
  }
  if (dir > 0) {
    const next = sorted.find((s) => s > currentKg);
    return next ?? sorted[sorted.length - 1];
  }
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (sorted[i] < currentKg) return sorted[i];
  }
  return sorted[0];
}
