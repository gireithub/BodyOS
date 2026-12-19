import { describe, expect, it } from 'vitest';
import { createDefaultPlans, createDefaultState } from '../../catalog/defaultPlans';
import { EXERCISE_MAP } from '../../catalog/exercises';
import { computeCycleSettlement, settlementRecordId } from '../settlement';
import type { WorkoutLog } from '../../types/models';

function buildFullCycleWorkouts(
  exerciseId: string,
  day: string,
  opts: {
    tier?: 1 | 2 | 3 | 4;
    targetWeightKg?: number;
    actualWeightKg?: number;
    actualRepsDelta?: number;
  } = {},
): WorkoutLog[] {
  const { tier = 1, targetWeightKg, actualWeightKg = targetWeightKg, actualRepsDelta = 0 } = opts;
  return [1, 2, 3, 4].map((week) => ({
    id: `w-${week}-${day}`,
    date: `2026-12-0${week}`,
    updatedAt: `2026-12-0${week}T10:00:00.000Z`,
    updatedBy: 'dev-a',
    session: { cycle: 1, week, day },
    advancesQueue: true,
    outcome: 'completed',
    startedAt: `2026-12-0${week}T09:00:00.000Z`,
    endedAt: `2026-12-0${week}T10:00:00.000Z`,
    warmupDone: true,
    stretchDone: true,
    exercises: [
      {
        exerciseId,
        tier,
        loadMode: 'pair',
        repUnit: 'total',
        deload: false,
        sets: [
          {
            targetWeightKg,
            actualWeightKg,
            targetReps: 10,
            actualReps: 10 + actualRepsDelta,
            tempo: '2-0-1',
            restSec: 90,
            completed: true,
          },
          {
            targetWeightKg,
            actualWeightKg,
            targetReps: 10,
            actualReps: 10 + actualRepsDelta,
            tempo: '2-0-1',
            restSec: 90,
            completed: true,
          },
        ],
      },
    ],
  }));
}

describe('domain/settlement', () => {
  it('generates deterministic settlement ID', () => {
    expect(settlementRecordId(3)).toBe('settlement-cycle-3');
  });

  it('fails sets when actualWeightKg is lower than targetWeightKg', () => {
    const plans = createDefaultPlans();
    const state = createDefaultState();
    const logs = buildFullCycleWorkouts('kneeling-db-ohp', 'D1', {
      targetWeightKg: 11,
      actualWeightKg: 7.5,
    });
    const decisions = computeCycleSettlement(1, plans, state, EXERCISE_MAP, logs);
    const ohp = decisions.find((d) => d.exerciseId === 'kneeling-db-ohp')!;
    expect(ohp.passRate).toBe(0);
    expect(ohp.to.tier).toBe(1);
  });

  it('promotes maxTier=3 weighted exercise to next dumbbell step and resets to L1', () => {
    const plans = createDefaultPlans();
    const state = createDefaultState();
    state.exerciseResistance['weighted-pullup'].tier = 3;
    state.exerciseResistance['weighted-pullup'].weightKg = 7.5;

    const logs = buildFullCycleWorkouts('weighted-pullup', 'D2', {
      tier: 3,
      targetWeightKg: 7.5,
      actualWeightKg: 7.5,
    });
    const decisions = computeCycleSettlement(1, plans, state, EXERCISE_MAP, logs);
    const pullup = decisions.find((d) => d.exerciseId === 'weighted-pullup')!;
    expect(pullup.passRate).toBe(1);
    expect(pullup.peakOk).toBe(true);
    expect(pullup.to).toEqual({ tier: 1, weightKg: 8, repBonus: 0 });
  });

  it('adds repBonus +2 when already at maxTier and at equipment max weight', () => {
    const plans = createDefaultPlans();
    const state = createDefaultState();
    state.exerciseResistance['db-hammer-curl'].tier = 3;
    state.exerciseResistance['db-hammer-curl'].weightKg = 11;

    const logs = buildFullCycleWorkouts('db-hammer-curl', 'D2', {
      tier: 3,
      targetWeightKg: 11,
      actualWeightKg: 11,
    });
    const decisions = computeCycleSettlement(1, plans, state, EXERCISE_MAP, logs);
    const curl = decisions.find((d) => d.exerciseId === 'db-hammer-curl')!;
    expect(curl.to).toEqual({ tier: 3, weightKg: 11, repBonus: 2 });
  });

  it('guards mid-cycle manual tier/weight adjustment and defaults to maintain', () => {
    const plans = createDefaultPlans();
    const state = createDefaultState();
    state.exerciseResistance['kneeling-db-ohp'].tier = 2;

    const logs = buildFullCycleWorkouts('kneeling-db-ohp', 'D1', {
      tier: 1,
      targetWeightKg: 11,
      actualWeightKg: 11,
    });
    // W3 & W4 done at tier 2 after mid-cycle manual bump
    logs[2].exercises[0].tier = 2;
    logs[3].exercises[0].tier = 2;

    const decisions = computeCycleSettlement(1, plans, state, EXERCISE_MAP, logs);
    const ohp = decisions.find((d) => d.exerciseId === 'kneeling-db-ohp')!;
    expect(ohp.manuallyAdjusted).toBe(true);
    expect(ohp.to.tier).toBe(2);
  });

  it('keeps pullup-bw at L4 (lowest weighted tier) when bumping weight at maxTier instead of regressing to unweighted L1', () => {
    const plans = createDefaultPlans();
    const state = createDefaultState();
    state.exerciseResistance['pullup-bw'] = {
      ...state.exerciseResistance['pullup-bw'],
      tier: 4,
      weightKg: 7.5,
      repBonus: 0,
    };

    const logs = buildFullCycleWorkouts('pullup-bw', 'D4', {
      tier: 4,
      targetWeightKg: 7.5,
      actualWeightKg: 7.5,
    });
    const decisions = computeCycleSettlement(1, plans, state, EXERCISE_MAP, logs);
    const pullupBw = decisions.find((d) => d.exerciseId === 'pullup-bw')!;
    expect(pullupBw.passRate).toBe(1);
    expect(pullupBw.to).toEqual({ tier: 4, weightKg: 8, repBonus: 0 });
  });
});
