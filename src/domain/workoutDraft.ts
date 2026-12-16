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
    const ex = exercisesMap[item.exerciseId] ?? plans.customExercises[item.exerciseId];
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

    result.push({
      id: `${prefix}-${idx}-${item.exerciseId}`,
      exerciseId: item.exerciseId,
      name: ex.name,
      sets: item.sets ?? 1,
      completedSets: 0,
      reps: item.reps,
      durationSec: item.durationSec,
      perSide: Boolean(ex.perSide || ex.repUnit === 'per-side'),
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
  if (!session) {
    throw new Error(`未找到训练日模板: ${sessionRef.day}`);
  }

  const startedAt: ISO = new Date(nowMs).toISOString();
  const expiresAt: ISO = new Date(nowMs + DRAFT_TTL_MS).toISOString();
  const deload = isDeloadSession(plans.cycle, sessionRef.week, sessionRef.day);

  // 1. 动态热身（含前置流）
  const warmupFlow = plans.flows[session.warmupFlowId];
  const warmupItems: DraftFlowStep[] = [];
  if (warmupFlow) {
    for (const preId of warmupFlow.prependFlowIds ?? []) {
      const preFlow = plans.flows[preId];
      if (preFlow) {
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
    const ex = exercisesMap[item.exerciseId] ?? plans.customExercises[item.exerciseId];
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
  const stretchFlow = plans.flows[session.stretchFlowId];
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
    note?: string;
  },
): Omit<WorkoutLog, 'updatedAt' | 'updatedBy'> {
  const warmupDone = payload.warmupItems.some((i) => i.completed);
  const stretchDone = payload.stretchItems.some((i) => i.completed);
  const trimmedNote = (options.note ?? payload.note).trim();

  return {
    id: options.id,
    date: options.date,
    session: payload.session,
    advancesQueue: options.advancesQueue,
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
): ActiveSessionDraft {
  const baseDraft = buildWorkoutDraft(log.session, false, plans, state, exercisesMap, nowMs);
  const payload = baseDraft.payload as WorkoutDraftPayload;

  const usedLogIdx = new Set<number>();
  const mainExercises = payload.mainExercises.map((draftEx, idx) => {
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

    const sets = draftEx.sets.map((draftSet, sIdx) => {
      const savedSet = savedEx.sets[sIdx];
      if (!savedSet) return draftSet;
      return {
        ...draftSet,
        ...(savedSet.actualWeightKg !== undefined
          ? { actualWeightKg: savedSet.actualWeightKg }
          : {}),
        actualReps: savedSet.actualReps,
        completed: savedSet.completed,
      };
    });

    return {
      ...draftEx,
      sets,
    };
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
  };

  return {
    ...baseDraft,
    startedAt: log.startedAt,
    payload: nextPayload,
  };
}
