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

  it('advances to next incomplete warmup step with autoStart=true for guided and false for manual', () => {
    const items = [
      makeFlowStep({ id: 'wu-1', sets: 1 }),
      makeFlowStep({ id: 'wu-2', sets: 1, completed: true }),
      makeFlowStep({ id: 'wu-3', sets: 1, completed: false }),
    ];
    expect(resolveWarmupStepOutcome(items, 0, 'guided')).toEqual({
      kind: 'next-step',
      nextIdx: 2,
      autoStart: true,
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
  it('advances to next incomplete stretch with autoStart=true for guided and false for manual', () => {
    const payload = makeWorkoutPayload();
    expect(resolveStretchStepOutcome(payload, 0, 'guided')).toEqual({
      kind: 'next-step',
      nextIdx: 1,
      autoStart: true,
    });
    expect(resolveStretchStepOutcome(payload, 0, 'manual')).toEqual({
      kind: 'next-step',
      nextIdx: 1,
      autoStart: false,
    });
  });

  it('auto-finishes workout on last stretch for regular session with >=50% main sets done', () => {
    const payload = makeWorkoutPayload({
      mainExercises: [makeMainEx('ex-1', [true, true, false, false])], // exactly 50%
      stretchItems: [
        makeFlowStep({ id: 'st-1', completed: false }), // skipped earlier
        makeFlowStep({ id: 'st-2', completed: false }),
      ],
    });
    expect(resolveStretchStepOutcome(payload, 1, 'guided')).toEqual({
      kind: 'auto-finish-workout',
    });
    expect(resolveStretchStepOutcome(payload, 1, 'manual')).toEqual({
      kind: 'auto-finish-workout',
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

  it('advances to next incomplete step when final set completes (autoStart only for guided)', () => {
    const steps = [
      makeRehabStep({ itemId: 'r-1', sets: 2, completedSets: 1 }),
      makeRehabStep({ itemId: 'r-2', sets: 2, completedSets: 2 }),
      makeRehabStep({ itemId: 'r-3', sets: 2, completedSets: 0 }),
    ];
    expect(resolveRehabStepOutcome(steps, 0, 2, false, 'guided')).toEqual({
      kind: 'next-step',
      nextIdx: 2,
      autoStart: true,
    });
    expect(resolveRehabStepOutcome(steps, 0, 2, false, 'manual')).toEqual({
      kind: 'next-step',
      nextIdx: 2,
      autoStart: false,
    });
  });

  it('auto-finishes rehab when last step completes without upgrade criteria', () => {
    const steps = [
      makeRehabStep({ itemId: 'r-1', sets: 2, completedSets: 0 }), // skipped earlier
      makeRehabStep({ itemId: 'r-2', sets: 2, completedSets: 1 }),
    ];
    expect(resolveRehabStepOutcome(steps, 1, 2, false, 'guided')).toEqual({
      kind: 'auto-finish-rehab',
    });
  });

  it('opens finish modal when last step completes with upgrade criteria', () => {
    const steps = [makeRehabStep({ itemId: 'r-1', sets: 1, completedSets: 0 })];
    expect(resolveRehabStepOutcome(steps, 0, 1, true, 'guided')).toEqual({
      kind: 'open-finish-modal',
    });
  });
});
