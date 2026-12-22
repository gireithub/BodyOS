import type {
  DraftFlowStep,
  DraftMainExercise,
  RehabDraftStep,
  WorkoutDraftPayload,
} from '../types/models';
import { summarizeDraftProgress } from './workoutDraft';

export type CompletionSource = 'guided' | 'manual';

export type WarmupStepOutcome =
  | { kind: 'increment-set'; nextCompletedSets: number }
  | { kind: 'next-step'; nextIdx: number; autoStart: boolean }
  | { kind: 'enter-main' };

export type MainSetOutcome =
  | { kind: 'stay'; startRest: boolean; clearRest: boolean }
  | { kind: 'next-exercise'; nextIdx: number; startRest: true; clearRest: false }
  | { kind: 'enter-stretch'; startRest: false; clearRest: true };

export type StretchStepOutcome =
  | { kind: 'increment-set'; nextCompletedSets: number }
  | { kind: 'next-step'; nextIdx: number; autoStart: boolean }
  | { kind: 'open-finish-modal' }
  | { kind: 'auto-finish-workout' };

export type RehabStepOutcome =
  | { kind: 'stay' }
  | { kind: 'next-step'; nextIdx: number; autoStart: boolean }
  | { kind: 'open-finish-modal' }
  | { kind: 'auto-finish-rehab' };

/**
 * 仅向后查找下一个未完成项（i > currentIdx && !isDone(item)）。
 * 尊重用户前面主动跳过的动作，不会强制折回。
 */
export function findNextIncompleteIndex<T>(
  items: readonly T[],
  currentIdx: number,
  isDone: (item: T) => boolean,
): number {
  for (let i = Math.max(0, currentIdx + 1); i < items.length; i += 1) {
    if (!isDone(items[i])) return i;
  }
  return -1;
}

export function resolveWarmupStepOutcome(
  items: readonly DraftFlowStep[],
  currentIdx: number,
  _source: CompletionSource,
): WarmupStepOutcome {
  const current = items[currentIdx];
  if (!current) {
    return { kind: 'enter-main' };
  }
  const totalSets = Math.max(1, current.sets);
  const prevSets = current.completedSets ?? (current.completed ? totalSets : 0);
  if (totalSets > 1 && prevSets + 1 < totalSets) {
    return { kind: 'increment-set', nextCompletedSets: prevSets + 1 };
  }

  const nextIdx = findNextIncompleteIndex(items, currentIdx, (it) => it.completed);
  if (nextIdx >= 0) {
    return { kind: 'next-step', nextIdx, autoStart: false };
  }
  return { kind: 'enter-main' };
}

export function resolveMainSetCompletion(
  exercises: readonly DraftMainExercise[],
  exIdx: number,
  setIdx: number,
  nextCompleted: boolean,
  stretchCount: number,
): MainSetOutcome {
  if (!nextCompleted) {
    return { kind: 'stay', startRest: false, clearRest: true };
  }

  const current = exercises[exIdx];
  if (!current) {
    return { kind: 'stay', startRest: false, clearRest: false };
  }

  const allSetsDone =
    current.sets.length > 0 &&
    current.sets.every((s, j) => (j === setIdx ? true : s.completed));

  if (!allSetsDone) {
    return { kind: 'stay', startRest: true, clearRest: false };
  }

  const nextIdx = findNextIncompleteIndex(
    exercises,
    exIdx,
    (ex) => ex.sets.length > 0 && ex.sets.every((s) => s.completed),
  );
  if (nextIdx >= 0) {
    return { kind: 'next-exercise', nextIdx, startRest: true, clearRest: false };
  }

  if (stretchCount > 0) {
    return { kind: 'enter-stretch', startRest: false, clearRest: true };
  }

  return { kind: 'stay', startRest: false, clearRest: true };
}

export function resolveStretchStepOutcome(
  payload: WorkoutDraftPayload,
  currentIdx: number,
  _source: CompletionSource,
): StretchStepOutcome {
  const current = payload.stretchItems[currentIdx];
  if (current) {
    const totalSets = Math.max(1, current.sets);
    const prevSets = current.completedSets ?? (current.completed ? totalSets : 0);
    if (totalSets > 1 && prevSets + 1 < totalSets) {
      return { kind: 'increment-set', nextCompletedSets: prevSets + 1 };
    }
  }

  const nextIdx = findNextIncompleteIndex(
    payload.stretchItems,
    currentIdx,
    (it) => it.completed,
  );
  if (nextIdx >= 0) {
    return { kind: 'next-step', nextIdx, autoStart: false };
  }

  const progress = summarizeDraftProgress(payload);
  const allStretchDone = payload.stretchItems.every((it, idx) =>
    idx === currentIdx ? true : it.completed,
  );
  const allMainDone = progress.totalSets > 0 && progress.completedSets >= progress.totalSets;
  if (!payload.isAdHoc && allMainDone && allStretchDone) {
    return { kind: 'auto-finish-workout' };
  }
  return { kind: 'open-finish-modal' };
}

export function resolveRehabStepOutcome(
  steps: readonly RehabDraftStep[],
  currentIdx: number,
  nextCompletedSets: number,
  hasCriteria: boolean,
  _source: CompletionSource,
): RehabStepOutcome {
  const current = steps[currentIdx];
  if (!current || nextCompletedSets < current.sets) {
    return { kind: 'stay' };
  }

  const nextIdx = findNextIncompleteIndex(
    steps,
    currentIdx,
    (s) => s.completedSets >= s.sets,
  );
  if (nextIdx >= 0) {
    return { kind: 'next-step', nextIdx, autoStart: false };
  }

  const allStepsDone = steps.every((s, idx) =>
    idx === currentIdx ? nextCompletedSets >= s.sets : s.completedSets >= s.sets,
  );
  if (hasCriteria || !allStepsDone) {
    return { kind: 'open-finish-modal' };
  }
  return { kind: 'auto-finish-rehab' };
}

/**
 * 判定完成一组康复动作后是否需要自动启动组间休息倒计时：
 * - 护腰急救（acute）或 restSec <= 0 时不触发
 * - 仅在同动作组间（stay）或切到下一项（next-step）时触发
 * - 全部完成（open-finish-modal / auto-finish-rehab）时不触发
 */
export function shouldStartRehabRest(
  outcome: RehabStepOutcome,
  restSec: number,
  acute: boolean,
): boolean {
  if (acute || restSec <= 0) return false;
  return outcome.kind === 'stay' || outcome.kind === 'next-step';
}
