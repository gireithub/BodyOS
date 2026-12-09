import { describe, expect, it } from 'vitest';
import { createDefaultPlans, createDefaultState } from '../../catalog/defaultPlans';
import { EXERCISE_MAP } from '../../catalog/exercises';
import {
  buildWorkoutDraft,
  DRAFT_TTL_MS,
  draftToWorkoutLog,
  summarizeDraftProgress,
  WORKOUT_DRAFT_SLOT,
} from '../workoutDraft';
import type { WorkoutDraftPayload } from '../../types/models';

describe('domain/workoutDraft', () => {
  const plans = createDefaultPlans();
  const state = createDefaultState();

  it('builds Day 1 draft with 50% warmup auto-snapped to dumbbell step and 12h expiry', () => {
    const now = Date.parse('2026-12-09T10:00:00.000Z');
    const draft = buildWorkoutDraft(
      { cycle: 1, week: 1, day: 'D1' },
      false,
      plans,
      state,
      EXERCISE_MAP,
      now,
    );

    expect(draft.slot).toBe(WORKOUT_DRAFT_SLOT);
    expect(Date.parse(draft.expiresAt)).toBe(now + DRAFT_TTL_MS);

    const payload = draft.payload as WorkoutDraftPayload;
    const ohpWarmup = payload.warmupItems.find((i) => i.exerciseId === 'wu-kneeling-ohp-light');
    expect(ohpWarmup?.warmupWeightKg).toBe(7.5); // 11 * 0.5 = 5.5 -> snaps to min step 7.5 kg
    expect(payload.mainExercises.length).toBe(5);
    expect(payload.stretchItems.length).toBe(4);
  });

  it('prepends ankle pre-activation for Day 3 with skippable rehab metadata', () => {
    const draft = buildWorkoutDraft(
      { cycle: 1, week: 1, day: 'D3' },
      false,
      plans,
      state,
      EXERCISE_MAP,
    );
    const payload = draft.payload as WorkoutDraftPayload;
    expect(payload.prependSkippableIfRehabDoneId).toBe('right-ankle');
    expect(payload.warmupItems.filter((i) => i.isPrepended).length).toBe(2);
  });

  it('summarizes <50% completion and converts draft to WorkoutLog snapshot cleanly', () => {
    const draft = buildWorkoutDraft(
      { cycle: 1, week: 1, day: 'D1' },
      false,
      plans,
      state,
      EXERCISE_MAP,
    );
    const payload = draft.payload as WorkoutDraftPayload;
    payload.warmupItems[0].completed = true;
    payload.mainExercises[0].sets[0].completed = true;

    const prog = summarizeDraftProgress(payload);
    expect(prog.completedSets).toBe(1);
    expect(prog.totalSets).toBe(18);
    expect(prog.isUnderHalf).toBe(true);

    const log = draftToWorkoutLog(payload, {
      id: 'w-test-1',
      date: '2026-12-09',
      endedAt: '2026-12-09T11:00:00.000Z',
      outcome: 'incomplete',
      advancesQueue: false,
      note: '临时有事中断',
    });

    expect(log.warmupDone).toBe(true);
    expect(log.stretchDone).toBe(false);
    expect(log.outcome).toBe('incomplete');
    expect(log.advancesQueue).toBe(false);
    expect(log.note).toBe('临时有事中断');
    expect(log.exercises[0].loadMode).toBe('bodyweight');
  });
});
