import { describe, expect, it } from 'vitest';
import { createDefaultPlans, createDefaultState } from '../../catalog/defaultPlans';
import { EXERCISE_MAP } from '../../catalog/exercises';
import {
  buildWorkoutDraft,
  buildWorkoutDraftFromLog,
  DRAFT_TTL_MS,
  draftToWorkoutLog,
  findTodayResumableWorkout,
  summarizeDraftProgress,
  summarizeWorkoutLogProgress,
  WORKOUT_DRAFT_SLOT,
} from '../workoutDraft';
import type { WorkoutDraftPayload, WorkoutLog } from '../../types/models';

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
    expect(payload.warmupItems.filter((i) => i.isPrepended).length).toBe(3);

    const birdDog = payload.mainExercises.find((e) => e.exerciseId === 'bird-dog');
    const crossCrunch = payload.mainExercises.find((e) => e.exerciseId === 'dead-bug-cross-crunch');
    expect(birdDog?.repUnit).toBe('per-side');
    expect(crossCrunch?.repUnit).toBe('per-side');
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
    payload.warmupItems.forEach((w) => {
      w.completed = true;
    });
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

  it('finds today resumable workout and restores completed sets, warmup/stretch, and jump index', () => {
    const draft = buildWorkoutDraft(
      { cycle: 1, week: 1, day: 'D1' },
      false,
      plans,
      state,
      EXERCISE_MAP,
    );
    const payload = draft.payload as WorkoutDraftPayload;
    payload.warmupItems.forEach((w) => {
      w.completed = true;
    });
    // Complete all sets of exercise 0 and 1st set of exercise 1
    payload.mainExercises[0].sets.forEach((s) => {
      s.completed = true;
      s.actualReps = 12;
    });
    payload.mainExercises[1].sets[0].completed = true;
    payload.mainExercises[1].sets[0].actualWeightKg = 10;

    const savedLog: WorkoutLog = {
      ...draftToWorkoutLog(payload, {
        id: 'w-office-1',
        date: '2026-12-15',
        endedAt: '2026-12-15T04:30:00.000Z',
        outcome: 'incomplete',
        advancesQueue: false,
        note: '办公室先练前两项',
      }),
      updatedAt: '2026-12-15T04:30:00.000Z',
      updatedBy: 'dev-a',
    };

    const summary = summarizeWorkoutLogProgress(savedLog, plans);
    expect(summary.hasUnfinishedWork).toBe(true);
    expect(summary.completedSets).toBe(payload.mainExercises[0].sets.length + 1);
    expect(summary.remainingSets).toBe(summary.totalSets - summary.completedSets);

    const found = findTodayResumableWorkout('2026-12-15', [savedLog], plans);
    expect(found?.log.id).toBe('w-office-1');

    const resumed = buildWorkoutDraftFromLog(savedLog, plans, state, EXERCISE_MAP);
    const resumedPayload = resumed.payload as WorkoutDraftPayload;
    expect(resumedPayload.editingLogId).toBe('w-office-1');
    expect(resumedPayload.editingLogDate).toBe('2026-12-15');
    expect(resumedPayload.originalAdvancesQueue).toBe(false);
    expect(resumedPayload.phase).toBe('main');
    expect(resumedPayload.activeExerciseIdx).toBe(1);
    expect(resumedPayload.mainExercises[0].sets.every((s) => s.completed)).toBe(true);
    expect(resumedPayload.mainExercises[1].sets[0].completed).toBe(true);
    expect(resumedPayload.mainExercises[1].sets[0].actualWeightKg).toBe(10);
    expect(resumedPayload.warmupItems.every((w) => w.completed)).toBe(true);

    // If all main sets are done but stretch is not done, jumps straight to stretch phase
    const stretchOnlyLog: WorkoutLog = {
      ...savedLog,
      id: 'w-stretch-left',
      exercises: savedLog.exercises.map((ex) => ({
        ...ex,
        sets: ex.sets.map((s) => ({ ...s, completed: true })),
      })),
      stretchDone: false,
    };
    const stretchDraft = buildWorkoutDraftFromLog(stretchOnlyLog, plans, state, EXERCISE_MAP);
    expect((stretchDraft.payload as WorkoutDraftPayload).phase).toBe('stretch');
  });

  it('preserves isAdHoc flag and logged set targets when resuming an ad-hoc workout after plan changes', () => {
    const draft = buildWorkoutDraft(
      { cycle: 1, week: 1, day: 'D1' },
      true,
      plans,
      state,
      EXERCISE_MAP,
    );
    const payload = draft.payload as WorkoutDraftPayload;
    // Partial warmup (1 item only) must NOT mark warmupDone=true
    payload.warmupItems[0].completed = true;
    payload.mainExercises[2].sets[0].completed = true;
    const savedLog: WorkoutLog = {
      ...draftToWorkoutLog(payload, {
        id: 'w-adhoc-1',
        date: '2026-12-16',
        endedAt: '2026-12-16T05:00:00.000Z',
        outcome: 'incomplete',
        advancesQueue: false,
      }),
      updatedAt: '2026-12-16T05:00:00.000Z',
      updatedBy: 'dev-a',
    };
    expect(savedLog.isAdHoc).toBe(true);
    expect(savedLog.warmupDone).toBe(false);

    // Modify state weight mid-day before resuming
    const modifiedState = {
      ...state,
      exerciseResistance: {
        ...state.exerciseResistance,
        'kneeling-db-ohp': {
          ...state.exerciseResistance['kneeling-db-ohp'],
          weightKg: 15,
          tier: 2 as const,
        },
      },
    };
    const resumed = buildWorkoutDraftFromLog(savedLog, plans, modifiedState, EXERCISE_MAP);
    const resumedPayload = resumed.payload as WorkoutDraftPayload;
    expect(resumedPayload.isAdHoc).toBe(true);
    const ohp = resumedPayload.mainExercises.find((e) => e.exerciseId === 'kneeling-db-ohp')!;
    // Preserves logged targetWeightKg (11) & tier (1) instead of overwriting with 15 / L2
    expect(ohp.tier).toBe(1);
    expect(ohp.sets[0].targetWeightKg).toBe(11);
  });
});
