import { composeExerciseTarget, isDeloadSession, snapWeightToStep } from './compose';
import type {
  ActiveSessionDraft,
  DraftFlowStep,
  DraftMainExercise,
  ExerciseDef,
  FlowItem,
  ISO,
  LocalDate,
  PlansFile,
  SessionRef,
  StateFile,
  WorkoutDraftPayload,
  WorkoutLog,
} from '../types/models';

export const WORKOUT_DRAFT_SLOT = 'workout';
export const DRAFT_TTL_MS = 12 * 60 * 60 * 1000;

function resolveFlowSteps(
  items: FlowItem[],
  prefix: string,
  isPrepended: boolean,
  exercisesMap: Record<string, ExerciseDef>,
  plans: PlansFile,
  state: StateFile,
): DraftFlowStep[] {
  const result: DraftFlowStep[] = [];
  items.forEach((item, idx) => {
    const customEx = plans.customExercises[item.exerciseId];
    const ex = exercisesMap[item.exerciseId] ?? (customEx && !customEx.deletedAt ? customEx : undefined);
    if (!ex) return;

    let warmupWeightKg: number | undefined;
    if (item.weightRatioOf) {
      const refWeight = state.exerciseResistance[item.weightRatioOf.exerciseId]?.weightKg;
      if (refWeight !== undefined) {
        warmupWeightKg = snapWeightToStep(
          refWeight * item.weightRatioOf.ratio,
          state.equipment.dumbbellStepsKg,
        );
      }
    }

    const perSide = Boolean(ex.perSide || ex.repUnit === 'per-side');
    result.push({
      id: `${prefix}-${idx}-${item.exerciseId}`,
      exerciseId: item.exerciseId,
      name: ex.name,
      sets: item.sets ?? 1,
      completedSets: 0,
      reps: item.reps,
      durationSec: item.durationSec,
      perSide,
      ...(ex.repUnit === 'alternating' && !perSide ? { alternating: true } : {}),
      warmupWeightKg,
      isPrepended,
      cues: ex.cues,
      completed: false,
    });
  });
  return result;
}

export function buildWorkoutDraft(
  sessionRef: SessionRef,
  isAdHoc: boolean,
  plans: PlansFile,
  state: StateFile,
  exercisesMap: Record<string, ExerciseDef>,
  nowMs: number = Date.now(),
): ActiveSessionDraft {
  const session = plans.sessions[sessionRef.day];
  if (!session || session.deletedAt) {
    throw new Error(`未找到训练日模板: ${sessionRef.day}`);
  }

  const startedAt: ISO = new Date(nowMs).toISOString();
  const expiresAt: ISO = new Date(nowMs + DRAFT_TTL_MS).toISOString();
  const deload = isDeloadSession(plans.cycle, sessionRef.week, sessionRef.day);

  // 1. 动态热身（含前置流）
  const rawWarmupFlow = plans.flows[session.warmupFlowId];
  const warmupFlow = rawWarmupFlow && !rawWarmupFlow.deletedAt ? rawWarmupFlow : undefined;
  const warmupItems: DraftFlowStep[] = [];
  if (warmupFlow) {
    for (const preId of warmupFlow.prependFlowIds ?? []) {
      const preFlow = plans.flows[preId];
      if (preFlow && !preFlow.deletedAt) {
        warmupItems.push(
          ...resolveFlowSteps(preFlow.items, `pre-${preId}`, true, exercisesMap, plans, state),
        );
      }
    }
    warmupItems.push(
      ...resolveFlowSteps(warmupFlow.items, 'wu', false, exercisesMap, plans, state),
    );
  }

  // 2. 主训动作与各组目标
  const mainExercises: DraftMainExercise[] = [];
  for (const item of session.exercises) {
    const customEx = plans.customExercises[item.exerciseId];
    const ex = exercisesMap[item.exerciseId] ?? (customEx && !customEx.deletedAt ? customEx : undefined);
    const presc = item.weeks[sessionRef.week];
    if (!ex || !presc) continue;
    const target = composeExerciseTarget(
      presc,
      ex,
      state.exerciseResistance[item.exerciseId],
      plans.tierRules,
      deload,
    );
    const sets = Array.from({ length: target.sets }, () => ({
      ...(target.weightKg !== undefined
        ? { targetWeightKg: target.weightKg, actualWeightKg: target.weightKg }
        : {}),
      targetReps: target.targetReps,
      actualReps: target.targetReps,
      tempo: target.tempo,
      ...(target.technique ? { technique: target.technique } : {}),
      restSec: target.restSec,
      completed: false,
    }));

    mainExercises.push({
      exerciseId: ex.id,
      displayName: target.displayName,
      tier: target.tier,
      loadMode: target.loadMode,
      repUnit: target.repUnit,
      measure: target.measure,
      tempoStart: ex.tempoStart ?? 'eccentric',
      toFailure: target.toFailure,
      deload: target.deload,
      ...(target.technique ? { technique: target.technique } : {}),
      cues: target.cues,
      targetTags: ex.targetTags,
      sets,
    });
  }

  // 3. 静态拉伸
  const rawStretchFlow = plans.flows[session.stretchFlowId];
  const stretchFlow = rawStretchFlow && !rawStretchFlow.deletedAt ? rawStretchFlow : undefined;
  const stretchItems = stretchFlow
    ? resolveFlowSteps(stretchFlow.items, 'st', false, exercisesMap, plans, state)
    : [];

  const payload: WorkoutDraftPayload = {
    session: sessionRef,
    sessionName: session.name,
    isAdHoc,
    phase: warmupItems.length > 0 ? 'warmup' : 'main',
    startedAt,
    prependSkippableIfRehabDoneId: warmupFlow?.prependSkippableIfRehabDoneId,
    anklePreSkipped: false,
    warmupItems,
    mainExercises,
    stretchItems,
    activeWarmupIdx: 0,
    activeExerciseIdx: 0,
    activeStretchIdx: 0,
    note: '',
  };

  return {
    slot: WORKOUT_DRAFT_SLOT,
    kind: 'workout',
    startedAt,
    updatedAt: startedAt,
    expiresAt,
    payload,
  };
}

export function summarizeDraftProgress(payload: WorkoutDraftPayload): {
  completedSets: number;
  totalSets: number;
  warmupDone: number;
  warmupTotal: number;
  stretchDone: number;
  stretchTotal: number;
  ratio: number;
  isUnderHalf: boolean;
} {
  let completedSets = 0;
  let totalSets = 0;
  for (const ex of payload.mainExercises) {
    for (const s of ex.sets) {
      totalSets += 1;
      if (s.completed) completedSets += 1;
    }
  }
  const warmupDone = payload.warmupItems.filter((i) => i.completed).length;
  const warmupTotal = payload.warmupItems.length;
  const stretchDone = payload.stretchItems.filter((i) => i.completed).length;
  const stretchTotal = payload.stretchItems.length;
  const ratio = totalSets > 0 ? completedSets / totalSets : 0;
  return {
    completedSets,
    totalSets,
    warmupDone,
    warmupTotal,
    stretchDone,
    stretchTotal,
    ratio,
    isUnderHalf: totalSets > 0 && ratio < 0.5,
  };
}

export function draftToWorkoutLog(
  payload: WorkoutDraftPayload,
  options: {
    id: string;
    date: LocalDate;
    endedAt: ISO;
    outcome: 'completed' | 'incomplete';
    advancesQueue: boolean;
    queueAt?: ISO;
    note?: string;
  },
): Omit<WorkoutLog, 'updatedAt' | 'updatedBy'> {
  const warmupDone =
    payload.warmupItems.length > 0 && payload.warmupItems.every((i) => i.completed);
  const stretchDone =
    payload.stretchItems.length > 0 && payload.stretchItems.every((i) => i.completed);
  const trimmedNote = (options.note ?? payload.note).trim();

  return {
    id: options.id,
    date: options.date,
    session: payload.session,
    advancesQueue: options.advancesQueue,
    ...(payload.isAdHoc ? { isAdHoc: true } : {}),
    ...(options.queueAt ? { queueAt: options.queueAt } : {}),
    outcome: options.outcome,
    startedAt: payload.startedAt,
    endedAt: options.endedAt,
    warmupDone,
    stretchDone,
    exercises: payload.mainExercises.map((ex) => ({
      exerciseId: ex.exerciseId,
      tier: ex.tier,
      variantName: ex.displayName,
      loadMode: ex.loadMode,
      repUnit: ex.repUnit,
      ...(ex.measure === 'time' ? { measure: 'time' as const } : {}),
      deload: ex.deload,
      sets: ex.sets.map((s) => ({
        ...(s.targetWeightKg !== undefined ? { targetWeightKg: s.targetWeightKg } : {}),
        ...(s.actualWeightKg !== undefined ? { actualWeightKg: s.actualWeightKg } : {}),
        targetReps: s.targetReps,
        actualReps: s.actualReps,
        tempo: s.tempo,
        ...(s.technique ? { technique: s.technique } : {}),
        restSec: s.restSec,
        completed: s.completed,
      })),
    })),
    ...(trimmedNote ? { note: trimmedNote } : {}),
  };
}

export interface WorkoutTodayProgress {
  log: WorkoutLog;
  completedSets: number;
  totalSets: number;
  remainingSets: number;
  remainingExercises: number;
  warmupDone: boolean;
  stretchDone: boolean;
  hasUnfinishedWork: boolean;
}

export function summarizeWorkoutLogProgress(
  log: WorkoutLog,
  plans: PlansFile,
): WorkoutTodayProgress {
  let completedSets = 0;
  let totalSets = 0;
  let remainingExercises = 0;

  for (const ex of log.exercises) {
    let exIncomplete = false;
    for (const s of ex.sets) {
      totalSets += 1;
      if (s.completed) completedSets += 1;
      else exIncomplete = true;
    }
    if (exIncomplete) remainingExercises += 1;
  }

  const remainingSets = Math.max(0, totalSets - completedSets);
  const sessionTpl = plans.sessions[log.session.day];
  const stretchFlow = sessionTpl ? plans.flows[sessionTpl.stretchFlowId] : undefined;
  const hasStretchFlow = Boolean(stretchFlow && stretchFlow.items.length > 0);
  const hasUnfinishedWork = remainingSets > 0 || (hasStretchFlow && !log.stretchDone);

  return {
    log,
    completedSets,
    totalSets,
    remainingSets,
    remainingExercises,
    warmupDone: log.warmupDone,
    stretchDone: log.stretchDone,
    hasUnfinishedWork,
  };
}

/**
 * 查找今日最新一条尚有未完成组数或拉伸的训练记录，支持回家一键继续补练并原地合并。
 */
export function findTodayResumableWorkout(
  today: LocalDate,
  workouts: WorkoutLog[],
  plans: PlansFile,
): WorkoutTodayProgress | null {
  const todayLogs = workouts
    .filter((w) => !w.deletedAt && w.date === today)
    .sort((a, b) => {
      if (a.updatedAt !== b.updatedAt) return a.updatedAt < b.updatedAt ? 1 : -1;
      return a.endedAt < b.endedAt ? 1 : a.endedAt > b.endedAt ? -1 : 0;
    });

  for (const log of todayLogs) {
    const prog = summarizeWorkoutLogProgress(log, plans);
    if (prog.hasUnfinishedWork) {
      return prog;
    }
  }
  return null;
}

/**
 * 从今日已打卡的 WorkoutLog 恢复草稿，保留已完成的组/重量/次数与热身拉伸状态，
 * 并自动定位到第一个未完成的动作（或拉伸阶段），提交时原地合并回原记录。
 */
export function buildWorkoutDraftFromLog(
  log: WorkoutLog,
  plans: PlansFile,
  state: StateFile,
  exercisesMap: Record<string, ExerciseDef>,
  nowMs: number = Date.now(),
  inferredIsAdHoc?: boolean,
): ActiveSessionDraft {
  const resolvedIsAdHoc = log.isAdHoc ?? inferredIsAdHoc ?? false;
  const baseDraft = buildWorkoutDraft(
    log.session,
    resolvedIsAdHoc,
    plans,
    state,
    exercisesMap,
    nowMs,
  );
  const payload = baseDraft.payload as WorkoutDraftPayload;

  const usedLogIdx = new Set<number>();
  const mainExercises: DraftMainExercise[] = payload.mainExercises.map((draftEx, idx) => {
    let matchedIdx = -1;
    if (
      idx < log.exercises.length &&
      !usedLogIdx.has(idx) &&
      log.exercises[idx].exerciseId === draftEx.exerciseId
    ) {
      matchedIdx = idx;
    } else {
      matchedIdx = log.exercises.findIndex(
        (le, i) => !usedLogIdx.has(i) && le.exerciseId === draftEx.exerciseId,
      );
    }

    if (matchedIdx === -1) return draftEx;
    usedLogIdx.add(matchedIdx);
    const savedEx = log.exercises[matchedIdx];

    // 保留原已记录组的目标/节奏/技术/等级快照，避免中途改计划使已打卡组失效
    const maxSets = Math.max(draftEx.sets.length, savedEx.sets.length);
    const sets = Array.from({ length: maxSets }, (_, sIdx) => {
      const savedSet = savedEx.sets[sIdx];
      const draftSet = draftEx.sets[sIdx];
      if (!savedSet) return draftSet;
      return {
        ...(savedSet.targetWeightKg !== undefined
          ? { targetWeightKg: savedSet.targetWeightKg }
          : {}),
        ...(savedSet.actualWeightKg !== undefined
          ? { actualWeightKg: savedSet.actualWeightKg }
          : {}),
        targetReps: savedSet.targetReps,
        actualReps: savedSet.actualReps,
        tempo: savedSet.tempo,
        ...(savedSet.technique
          ? { technique: savedSet.technique as DraftMainExercise['technique'] }
          : {}),
        restSec: savedSet.restSec,
        completed: savedSet.completed,
      };
    });

    return {
      ...draftEx,
      displayName: savedEx.variantName ?? draftEx.displayName,
      tier: savedEx.tier,
      loadMode: savedEx.loadMode,
      repUnit: savedEx.repUnit,
      ...(savedEx.measure ? { measure: savedEx.measure } : {}),
      deload: savedEx.deload,
      sets,
    };
  });

  // 保留原日志中已被移出当前模板的动作，防止补练保存时丢失历史已打卡动作
  log.exercises.forEach((savedEx, idx) => {
    if (usedLogIdx.has(idx)) return;
    const customEx = plans.customExercises[savedEx.exerciseId];
    const exDef = exercisesMap[savedEx.exerciseId] ?? customEx;
    mainExercises.push({
      exerciseId: savedEx.exerciseId,
      displayName: savedEx.variantName ?? exDef?.name ?? savedEx.exerciseId,
      tier: savedEx.tier,
      loadMode: savedEx.loadMode,
      repUnit: savedEx.repUnit,
      measure: savedEx.measure ?? exDef?.measure ?? 'reps',
      tempoStart: exDef?.tempoStart ?? 'eccentric',
      toFailure: Boolean(exDef?.toFailure) && !savedEx.deload,
      deload: savedEx.deload,
      cues: exDef?.cues ?? ['动作控制稳定', '全幅发力', '保持核心收紧'],
      targetTags: exDef?.targetTags ?? [],
      sets: savedEx.sets.map((s) => ({
        ...(s.targetWeightKg !== undefined ? { targetWeightKg: s.targetWeightKg } : {}),
        ...(s.actualWeightKg !== undefined ? { actualWeightKg: s.actualWeightKg } : {}),
        targetReps: s.targetReps,
        actualReps: s.actualReps,
        tempo: s.tempo,
        ...(s.technique ? { technique: s.technique as DraftMainExercise['technique'] } : {}),
        restSec: s.restSec,
        completed: s.completed,
      })),
    });
  });

  const warmupItems = log.warmupDone
    ? payload.warmupItems.map((it) => ({ ...it, completed: true, completedSets: it.sets }))
    : payload.warmupItems;

  const stretchItems = log.stretchDone
    ? payload.stretchItems.map((it) => ({ ...it, completed: true, completedSets: it.sets }))
    : payload.stretchItems;

  const firstIncompleteExIdx = mainExercises.findIndex((ex) => ex.sets.some((s) => !s.completed));
  let phase: 'warmup' | 'main' | 'stretch' = 'main';
  let activeExerciseIdx = 0;
  let activeStretchIdx = 0;

  if (firstIncompleteExIdx >= 0) {
    phase = 'main';
    activeExerciseIdx = firstIncompleteExIdx;
  } else if (stretchItems.length > 0 && !log.stretchDone) {
    phase = 'stretch';
    activeExerciseIdx = 0;
    activeStretchIdx = 0;
  } else {
    phase = 'main';
    activeExerciseIdx = 0;
  }

  const nextPayload: WorkoutDraftPayload = {
    ...payload,
    isAdHoc: resolvedIsAdHoc,
    startedAt: log.startedAt,
    phase,
    warmupItems,
    mainExercises,
    stretchItems,
    activeExerciseIdx,
    activeStretchIdx,
    note: log.note ?? '',
    editingLogId: log.id,
    editingLogDate: log.date,
    originalAdvancesQueue: log.advancesQueue,
    originalQueueAt: log.queueAt ?? log.endedAt,
  };

  return {
    ...baseDraft,
    startedAt: log.startedAt,
    payload: nextPayload,
  };
}
