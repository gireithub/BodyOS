import { describe, expect, it } from 'vitest';
import { EXERCISE_MAP } from '../../catalog/exercises';
import { createDefaultPlans } from '../../catalog/defaultPlans';
import {
  compareTempo,
  composeExerciseTarget,
  exerciseUsesWeightAtTier,
  snapWeightToStep,
  stepDumbbellWeight,
} from '../compose';

describe('domain/compose', () => {
  const plans = createDefaultPlans();
  const tierRules = plans.tierRules;

  it('compares tempos by total seconds first, then eccentric seconds', () => {
    expect(compareTempo('3-1-1', '2-0-1')).toBeGreaterThan(0);
    expect(compareTempo('3-2-1', '3-1-1')).toBeGreaterThan(0);
    expect(compareTempo('4-0-1', '3-1-1')).toBeGreaterThan(0);
  });

  it('applies L2 tempo and rest cap while keeping wave W4 tempo when wave is slower', () => {
    const bss = EXERCISE_MAP['bulgarian-split-squat'];
    const w1 = composeExerciseTarget(
      { sets: 4, reps: 8, tempo: '2-0-1', restSec: 90 },
      bss,
      { tier: 2, weightKg: 11, repBonus: 0 },
      tierRules,
      false,
    );
    expect(w1.tempo).toBe('3-1-1');
    expect(w1.restSec).toBe(75);
    expect(w1.repUnit).toBe('per-side');

    const w4 = composeExerciseTarget(
      { sets: 4, reps: 10, tempo: '3-2-1', restSec: 75 },
      bss,
      { tier: 2, weightKg: 11, repBonus: 0 },
      tierRules,
      false,
    );
    expect(w4.tempo).toBe('3-2-1');
  });

  it('applies L3 technique only at L3 and does NOT stack L3 technique at L4', () => {
    const bss = EXERCISE_MAP['bulgarian-split-squat'];
    const l3 = composeExerciseTarget(
      { sets: 4, reps: 8, tempo: '2-0-1', restSec: 90 },
      bss,
      { tier: 3, weightKg: 11, repBonus: 0 },
      tierRules,
      false,
    );
    expect(l3.technique).toBe('1.5-rep');
    expect(l3.tempo).toBe('4-2-1');
    expect(l3.restSec).toBe(60);

    const l4 = composeExerciseTarget(
      { sets: 4, reps: 8, tempo: '3-1-1', restSec: 90 },
      bss,
      { tier: 4, weightKg: 11, repBonus: 2 },
      tierRules,
      false,
    );
    expect(l4.displayName).toBe('赤字保加利亚分腿蹲');
    expect(l4.technique).toBeUndefined();
    expect(l4.tempo).toBe('3-1-1');
    expect(l4.restSec).toBe(75);
    expect(l4.targetReps).toBe(10);
  });

  it('deload ignores tier, repBonus, and technique', () => {
    const rdl = EXERCISE_MAP['b-stance-rdl'];
    const deload = composeExerciseTarget(
      { sets: 3, reps: 8, tempo: '2-0-1', restSec: 90 },
      rdl,
      { tier: 4, weightKg: 11, repBonus: 4 },
      tierRules,
      true,
    );
    expect(deload.deload).toBe(true);
    expect(deload.tier).toBe(1);
    expect(deload.displayName).toBe(rdl.name);
    expect(deload.targetReps).toBe(8);
    expect(deload.tempo).toBe('2-0-1');
    expect(deload.restSec).toBe(90);
    expect(deload.technique).toBeUndefined();
  });

  it('snaps warmup 50% weight to nearest dumbbell step (preferring lighter on tie)', () => {
    const steps = [2.5, 5, 7.5, 10, 11];
    expect(snapWeightToStep(11 * 0.5, steps)).toBe(5);
    expect(snapWeightToStep(6.25, steps)).toBe(5);
  });

  it('steps dumbbell weight smoothly without jumping to min or skipping intermediate steps', () => {
    const steps = [2.5, 5, 7.5, 10, 11];
    // Above max: "-" steps down to max, "+" stays at max
    expect(stepDumbbellWeight(15, steps, -1)).toBe(11);
    expect(stepDumbbellWeight(15, steps, 1)).toBe(11);
    // Below min: "+" steps up to min, "-" stays at min
    expect(stepDumbbellWeight(1, steps, 1)).toBe(2.5);
    expect(stepDumbbellWeight(1, steps, -1)).toBe(2.5);
    // Between steps: "+" moves to next higher step, "-" moves to next lower step
    expect(stepDumbbellWeight(6, steps, 1)).toBe(7.5);
    expect(stepDumbbellWeight(6, steps, -1)).toBe(5);
    // Exact step: moves to adjacent step
    expect(stepDumbbellWeight(5, steps, 1)).toBe(7.5);
    expect(stepDumbbellWeight(5, steps, -1)).toBe(2.5);
    // Undefined: defaults to first step
    expect(stepDumbbellWeight(undefined, steps, 1)).toBe(2.5);
  });

  it('forces toFailure=false on deload, supports measure=time, and respects allowWeight/technique overrides', () => {
    const latRaise = EXERCISE_MAP['db-lateral-raise'];
    const deloadLat = composeExerciseTarget(
      { sets: 3, reps: 12, tempo: '2-0-1', restSec: 90 },
      latRaise,
      { tier: 2, weightKg: 7.5, repBonus: 0 },
      tierRules,
      true,
    );
    expect(deloadLat.toFailure).toBe(false);

    const timedEx = {
      ...EXERCISE_MAP['core-side-plank'],
      tierOverrides: {
        2: { allowWeight: true, technique: 'peak-hold-2s' as const },
        3: { allowWeight: false },
      },
    };
    expect(exerciseUsesWeightAtTier(timedEx, 1)).toBe(false);
    expect(exerciseUsesWeightAtTier(timedEx, 2)).toBe(true);
    expect(exerciseUsesWeightAtTier(timedEx, 3)).toBe(false);

    const composedTimed = composeExerciseTarget(
      { sets: 3, durationSec: 45, tempo: '2-0-1', restSec: 60 },
      timedEx,
      { tier: 2, weightKg: 5, repBonus: 0 },
      tierRules,
      false,
    );
    expect(composedTimed.measure).toBe('time');
    expect(composedTimed.targetReps).toBe(45);
    expect(composedTimed.weightKg).toBe(5);
    expect(composedTimed.technique).toBe('peak-hold-2s');
  });
});
