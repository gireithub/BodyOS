import { addDays } from '../sync/clock';
import { getMondayOfWeek } from './rehab';
import type {
  DailyCheckInLog,
  EveningCheckIn,
  LocalDate,
  RehabLog,
  WorkoutLog,
} from '../types/models';

/**
 * 准确计算单次主训总容量（kg·次）：
 * - loadMode === 'pair' → 负重 × 2（双手各持 1 只哑铃）
 * - loadMode === 'single' → 负重 × 1
 * - loadMode === 'bodyweight' → 无哑铃负重时不计 kg 容量（若开启负重引体等带 actualWeightKg 则按 single 计）
 * - repUnit === 'per-side' → 次数 × 2（左右两侧）
 * - repUnit === 'alternating' | 'total' → 次数 × 1
 */
export function computeWorkoutVolume(log: WorkoutLog): {
  volumeKg: number;
  completedSets: number;
  totalReps: number;
} {
  let volumeKg = 0;
  let completedSets = 0;
  let totalReps = 0;

  for (const ex of log.exercises) {
    const loadMult = ex.loadMode === 'pair' ? 2 : 1;
    const repMult = ex.repUnit === 'per-side' ? 2 : 1;
    for (const s of ex.sets) {
      if (!s.completed) continue;
      completedSets += 1;
      const reps = s.actualReps * repMult;
      totalReps += reps;
      if (s.actualWeightKg !== undefined && s.actualWeightKg > 0) {
        volumeKg += s.actualWeightKg * loadMult * reps;
      }
    }
  }

  return {
    volumeKg: Math.round(volumeKg),
    completedSets,
    totalReps,
  };
}

export interface HeatmapCell {
  date: LocalDate;
  level: 0 | 1 | 2 | 3;
  hasWorkout: boolean;
  hasAnkle: boolean;
  hasCore: boolean;
  hasCustomRehab?: boolean;
  hasCheckIn: boolean;
}

export function buildActivityHeatmap(
  today: LocalDate,
  weeks: number,
  workouts: WorkoutLog[],
  rehabLogs: RehabLog[],
  checkIns: DailyCheckInLog[],
): HeatmapCell[] {
  const thisMonday = getMondayOfWeek(today);
  const startDate = addDays(thisMonday, -(weeks - 1) * 7);
  const totalDays = weeks * 7;

  const workoutDates = new Set(workouts.filter((w) => !w.deletedAt).map((w) => w.date));
  const ankleDates = new Set(
    rehabLogs
      .filter((r) => !r.deletedAt && r.moduleId === 'right-ankle')
      .map((r) => r.date),
  );
  const coreDates = new Set(
    rehabLogs
      .filter(
        (r) => !r.deletedAt && r.moduleId === 'core-back' && r.mode !== 'acute_relief',
      )
      .map((r) => r.date),
  );
  const customRehabDates = new Set(
    rehabLogs
      .filter(
        (r) =>
          !r.deletedAt &&
          r.moduleId !== 'right-ankle' &&
          r.moduleId !== 'core-back' &&
          r.mode !== 'acute_relief',
      )
      .map((r) => r.date),
  );
  const checkInDates = new Set(
    checkIns
      .filter((c) => !c.deletedAt && (c.morning || c.evening))
      .map((c) => c.date),
  );

  const cells: HeatmapCell[] = [];
  for (let i = 0; i < totalDays; i++) {
    const date = addDays(startDate, i);
    const hasWorkout = workoutDates.has(date);
    const hasAnkle = ankleDates.has(date);
    const hasCore = coreDates.has(date);
    const hasCustomRehab = customRehabDates.has(date);
    const hasCheckIn = checkInDates.has(date);

    let score = 0;
    if (hasWorkout) score += 2;
    if (hasAnkle) score += 1;
    if (hasCore) score += 1;
    if (hasCustomRehab) score += 1;
    if (score === 0 && hasCheckIn) score = 1;

    const level = (score === 0 ? 0 : score === 1 ? 1 : score === 2 ? 2 : 3) as 0 | 1 | 2 | 3;
    cells.push({
      date,
      level,
      hasWorkout,
      hasAnkle,
      hasCore,
      ...(hasCustomRehab ? { hasCustomRehab: true } : {}),
      hasCheckIn,
    });
  }
  return cells;
}

export type WalkingLoad = EveningCheckIn['walkingLoad'];

export interface LoadPainBucket {
  load: WalkingLoad;
  label: string;
  count: number;
  avgPain: number | null;
  sharpCount: number;
}

export interface PainPoint {
  date: LocalDate;
  pain: number;
  sharpPain: boolean;
  walkingLoad: WalkingLoad;
}

const LOAD_ORDER: Array<{ load: WalkingLoad; label: string }> = [
  { load: 'low', label: '少' },
  { load: 'medium', label: '中' },
  { load: 'high', label: '多' },
  { load: 'long', label: '长途' },
];

export function buildAnkleLoadPainSeries(
  today: LocalDate,
  checkIns: DailyCheckInLog[],
  windowDays = 28,
): { buckets: LoadPainBucket[]; points: PainPoint[] } {
  const cutoff = addDays(today, -(windowDays - 1));
  const points: PainPoint[] = [];

  for (const c of checkIns) {
    if (c.deletedAt || !c.evening) continue;
    if (c.date < cutoff || c.date > today) continue;
    points.push({
      date: c.date,
      pain: c.evening.anklePain,
      sharpPain: c.evening.sharpPain,
      walkingLoad: c.evening.walkingLoad,
    });
  }
  points.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  const buckets: LoadPainBucket[] = LOAD_ORDER.map(({ load, label }) => {
    const matched = points.filter((p) => p.walkingLoad === load);
    if (matched.length === 0) {
      return { load, label, count: 0, avgPain: null, sharpCount: 0 };
    }
    const sum = matched.reduce((acc, p) => acc + p.pain, 0);
    const sharpCount = matched.filter((p) => p.sharpPain).length;
    return {
      load,
      label,
      count: matched.length,
      avgPain: Math.round((sum / matched.length) * 10) / 10,
      sharpCount,
    };
  });

  return { buckets, points };
}
