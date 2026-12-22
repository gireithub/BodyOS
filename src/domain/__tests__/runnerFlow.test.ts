import { describe, expect, it } from 'vitest';
import type {
  DraftFlowStep,
  DraftMainExercise,
  RehabDraftStep,
  WorkoutDraftPayload,
} from '../../types/models';
import {
  findNextIncompleteIndex,
  resolveMainSetCompletion,
  resolveRehabStepOutcome,
  resolveStretchStepOutcome,
  resolveWarmupStepOutcome,
  shouldStartRehabRest,
} from '../runnerFlow';

function makeFlowStep(overrides: Partial<DraftFlowStep> = {}): DraftFlowStep {
  return {
    id: 'step-1',
    exerciseId: 'wu-open-book',
    name: '热身动作',
    sets: 1,
    completedSets: 0,
    reps: 10,
    perSide: false,
    isPrepended: false,
    cues: ['a', 'b', 'c'],
    completed: false,
    ...overrides,
  };
}

function makeMainEx(
  id: string,
  setsDone: boolean[],
): DraftMainExercise {
  return {
    exerciseId: id,
    displayName: id,
    tier: 1,
    loadMode: 'bodyweight',
    repUnit: 'total',
    tempoStart: 'eccentric',
    toFailure: false,
    deload: false,
    cues: ['a', 'b', 'c'],
    targetTags: [],
    sets: setsDone.map((completed) => ({
      targetReps: 10,
      actualReps: 10,
      tempo: '2-0-1',
      restSec: 90,
      completed,
    })),
  };
}

function makeWorkoutPayload(
  overrides: Partial<WorkoutDraftPayload> = {},
): WorkoutDraftPayload {
  return {
    session: { cycle: 1, week: 1, day: 'D1' },
    sessionName: '上肢推',
    isAdHoc: false,
    phase: 'stretch',
    startedAt: '2026-12-15T00:00:00.000Z',
    anklePreSkipped: false,
    warmupItems: [makeFlowStep({ id: 'wu-1', completed: true })],
    mainExercises: [makeMainEx('ex-1', [true, true, true])],
    stretchItems: [
      makeFlowStep({ id: 'st-1', durationSec: 30, reps: undefined }),
      makeFlowStep({ id: 'st-2', durationSec: 30, reps: undefined }),
    ],
    activeWarmupIdx: 0,
    activeExerciseIdx: 0,
    activeStretchIdx: 0,
    note: '',
    ...overrides,
  };
}

function makeRehabStep(overrides: Partial<RehabDraftStep> = {}): RehabDraftStep {
  return {
    itemId: 'r-1',
    exerciseId: 'rehab-short-foot',
    name: '短足训练',
    sets: 3,
    reps: 10,
    perSide: false,
    cues: ['a', 'b', 'c'],
    targetTags: [],
    completedSets: 0,
    ...overrides,
  };
}

describe('findNextIncompleteIndex', () => {
  it('finds next incomplete item strictly after currentIdx', () => {
    const items = [
      { done: false },
      { done: true },
      { done: false },
      { done: false },
    ];
    expect(findNextIncompleteIndex(items, 0, (i) => i.done)).toBe(2);
    expect(findNextIncompleteIndex(items, 2, (i) => i.done)).toBe(3);
  });

  it('returns -1 when nothing incomplete after currentIdx even if earlier items were skipped', () => {
    const items = [{ done: false }, { done: true }, { done: true }];
    expect(findNextIncompleteIndex(items, 1, (i) => i.done)).toBe(-1);
    expect(findNextIncompleteIndex(items, 2, (i) => i.done)).toBe(-1);
  });
});

describe('resolveWarmupStepOutcome', () => {
  it('increments set and stays when multi-set warmup has remaining sets', () => {
    const items = [
      makeFlowStep({ id: 'wu-1', sets: 3, completedSets: 0 }),
      makeFlowStep({ id: 'wu-2', sets: 1 }),
    ];
    expect(resolveWarmupStepOutcome(items, 0, 'guided')).toEqual({
      kind: 'increment-set',
      nextCompletedSets: 1,
    });
    expect(resolveWarmupStepOutcome(items, 0, 'manual')).toEqual({
      kind: 'increment-set',
      nextCompletedSets: 1,
    });
  });

  it('advances to next incomplete warmup step with autoStart=false for both guided and manual', () => {
    const items = [
      makeFlowStep({ id: 'wu-1', sets: 1 }),
      makeFlowStep({ id: 'wu-2', sets: 1, completed: true }),
      makeFlowStep({ id: 'wu-3', sets: 1, completed: false }),
    ];
    expect(resolveWarmupStepOutcome(items, 0, 'guided')).toEqual({
      kind: 'next-step',
      nextIdx: 2,
      autoStart: false,
    });
    expect(resolveWarmupStepOutcome(items, 0, 'manual')).toEqual({
      kind: 'next-step',
      nextIdx: 2,
      autoStart: false,
    });
  });

  it('enters main phase when last warmup item completes even if earlier item was skipped', () => {
    const items = [
      makeFlowStep({ id: 'wu-1', completed: false }),
      makeFlowStep({ id: 'wu-2', completed: false }),
    ];
    expect(resolveWarmupStepOutcome(items, 1, 'guided')).toEqual({
      kind: 'enter-main',
    });
    expect(resolveWarmupStepOutcome(items, 1, 'manual')).toEqual({
      kind: 'enter-main',
    });
  });
});

describe('resolveMainSetCompletion', () => {
  it('stays and clears rest when unchecking a set', () => {
    const exs = [makeMainEx('ex-1', [true, true]), makeMainEx('ex-2', [false, false])];
    expect(resolveMainSetCompletion(exs, 0, 1, false, 3)).toEqual({
      kind: 'stay',
      startRest: false,
      clearRest: true,
    });
  });

  it('stays and starts rest when completing a non-last set', () => {
    const exs = [makeMainEx('ex-1', [false, false]), makeMainEx('ex-2', [false, false])];
    expect(resolveMainSetCompletion(exs, 0, 0, true, 3)).toEqual({
      kind: 'stay',
      startRest: true,
      clearRest: false,
    });
  });

  it('immediately switches to next incomplete exercise while keeping rest timer on last set', () => {
    const exs = [
      makeMainEx('ex-1', [true, false]),
      makeMainEx('ex-2', [true, true]),
      makeMainEx('ex-3', [false, false]),
    ];
    expect(resolveMainSetCompletion(exs, 0, 1, true, 3)).toEqual({
      kind: 'next-exercise',
      nextIdx: 2,
      startRest: true,
      clearRest: false,
    });
  });

  it('enters stretch and clears rest when completing last set of last incomplete exercise', () => {
    const exs = [
      makeMainEx('ex-1', [false, false]), // skipped earlier
      makeMainEx('ex-2', [true, false]),
    ];
    expect(resolveMainSetCompletion(exs, 1, 1, true, 2)).toEqual({
      kind: 'enter-stretch',
      startRest: false,
      clearRest: true,
    });
  });

  it('stays and clears rest when last main exercise completes but session has 0 stretches', () => {
    const exs = [makeMainEx('ex-1', [true, false])];
    expect(resolveMainSetCompletion(exs, 0, 1, true, 0)).toEqual({
      kind: 'stay',
      startRest: false,
      clearRest: true,
    });
  });
});

describe('resolveStretchStepOutcome', () => {
  it('advances to next incomplete stretch with autoStart=false for both guided and manual', () => {
    const payload = makeWorkoutPayload();
    expect(resolveStretchStepOutcome(payload, 0, 'guided')).toEqual({
      kind: 'next-step',
      nextIdx: 1,
      autoStart: false,
    });
    expect(resolveStretchStepOutcome(payload, 0, 'manual')).toEqual({
      kind: 'next-step',
      nextIdx: 1,
      autoStart: false,
    });
  });

  it('increments set for multi-set stretch and auto-finishes only when 100% main sets and stretches are done', () => {
    const multiSetPayload = makeWorkoutPayload({
      mainExercises: [makeMainEx('ex-1', [true, true])],
      stretchItems: [makeFlowStep({ id: 'st-1', sets: 2, completedSets: 0, completed: false })],
    });
    expect(resolveStretchStepOutcome(multiSetPayload, 0, 'guided')).toEqual({
      kind: 'increment-set',
      nextCompletedSets: 1,
    });

    // 100% main sets + all earlier stretches completed -> auto-finish
    const fullPayload = makeWorkoutPayload({
      mainExercises: [makeMainEx('ex-1', [true, true, true, true])],
      stretchItems: [
        makeFlowStep({ id: 'st-1', completed: true }),
        makeFlowStep({ id: 'st-2', completed: false }),
      ],
    });
    expect(resolveStretchStepOutcome(fullPayload, 1, 'guided')).toEqual({
      kind: 'auto-finish-workout',
    });
    expect(resolveStretchStepOutcome(fullPayload, 1, 'manual')).toEqual({
      kind: 'auto-finish-workout',
    });

    // Partial main sets (50%) -> open finish modal instead of silently auto-finishing
    const partialPayload = makeWorkoutPayload({
      mainExercises: [makeMainEx('ex-1', [true, true, false, false])],
      stretchItems: [
        makeFlowStep({ id: 'st-1', completed: true }),
        makeFlowStep({ id: 'st-2', completed: false }),
      ],
    });
    expect(resolveStretchStepOutcome(partialPayload, 1, 'guided')).toEqual({
      kind: 'open-finish-modal',
    });
  });

  it('opens finish modal on last stretch when main sets < 50%', () => {
    const payload = makeWorkoutPayload({
      mainExercises: [makeMainEx('ex-1', [true, false, false])],
    });
    expect(resolveStretchStepOutcome(payload, 1, 'guided')).toEqual({
      kind: 'open-finish-modal',
    });
  });

  it('opens finish modal on last stretch when workout is ad-hoc even at 100% completion', () => {
    const payload = makeWorkoutPayload({
      isAdHoc: true,
      mainExercises: [makeMainEx('ex-1', [true, true, true])],
    });
    expect(resolveStretchStepOutcome(payload, 1, 'guided')).toEqual({
      kind: 'open-finish-modal',
    });
  });
});

describe('resolveRehabStepOutcome', () => {
  it('stays between sets of a multi-set rehab step for both guided and manual', () => {
    const steps = [makeRehabStep({ itemId: 'r-1', sets: 3, completedSets: 0 }), makeRehabStep({ itemId: 'r-2', sets: 2 })];
    expect(resolveRehabStepOutcome(steps, 0, 1, false, 'guided')).toEqual({ kind: 'stay' });
    expect(resolveRehabStepOutcome(steps, 0, 2, false, 'manual')).toEqual({ kind: 'stay' });
  });

  it('advances to next incomplete step when final set completes with autoStart=false for both guided and manual', () => {
    const steps = [
      makeRehabStep({ itemId: 'r-1', sets: 2, completedSets: 1 }),
      makeRehabStep({ itemId: 'r-2', sets: 2, completedSets: 2 }),
      makeRehabStep({ itemId: 'r-3', sets: 2, completedSets: 0 }),
    ];
    expect(resolveRehabStepOutcome(steps, 0, 2, false, 'guided')).toEqual({
      kind: 'next-step',
      nextIdx: 2,
      autoStart: false,
    });
    expect(resolveRehabStepOutcome(steps, 0, 2, false, 'manual')).toEqual({
      kind: 'next-step',
      nextIdx: 2,
      autoStart: false,
    });
  });

  it('auto-finishes rehab when all steps complete without upgrade criteria, and opens modal if earlier steps were skipped', () => {
    const allDoneSteps = [
      makeRehabStep({ itemId: 'r-1', sets: 2, completedSets: 2 }),
      makeRehabStep({ itemId: 'r-2', sets: 2, completedSets: 1 }),
    ];
    expect(resolveRehabStepOutcome(allDoneSteps, 1, 2, false, 'guided')).toEqual({
      kind: 'auto-finish-rehab',
    });

    const skippedSteps = [
      makeRehabStep({ itemId: 'r-1', sets: 2, completedSets: 0 }),
      makeRehabStep({ itemId: 'r-2', sets: 2, completedSets: 1 }),
    ];
    expect(resolveRehabStepOutcome(skippedSteps, 1, 2, false, 'guided')).toEqual({
      kind: 'open-finish-modal',
    });
  });

  it('opens finish modal when last step completes with upgrade criteria', () => {
    const steps = [makeRehabStep({ itemId: 'r-1', sets: 1, completedSets: 0 })];
    expect(resolveRehabStepOutcome(steps, 0, 1, true, 'guided')).toEqual({
      kind: 'open-finish-modal',
    });
  });

  it('starts rehab rest on stay and next-step only when non-acute and restSec > 0', () => {
    expect(shouldStartRehabRest({ kind: 'stay' }, 30, false)).toBe(true);
    expect(shouldStartRehabRest({ kind: 'next-step', nextIdx: 1, autoStart: false }, 15, false)).toBe(true);
    expect(shouldStartRehabRest({ kind: 'open-finish-modal' }, 30, false)).toBe(false);
    expect(shouldStartRehabRest({ kind: 'auto-finish-rehab' }, 30, false)).toBe(false);
    expect(shouldStartRehabRest({ kind: 'stay' }, 0, false)).toBe(false);
    expect(shouldStartRehabRest({ kind: 'next-step', nextIdx: 1, autoStart: false }, 0, false)).toBe(false);
    expect(shouldStartRehabRest({ kind: 'stay' }, 30, true)).toBe(false);
    expect(shouldStartRehabRest({ kind: 'next-step', nextIdx: 1, autoStart: false }, 30, true)).toBe(false);
  });
});
