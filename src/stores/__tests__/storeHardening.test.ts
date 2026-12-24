import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WORKOUT_DRAFT_SLOT } from '../../domain/workoutDraft';
import { db, ensureSeeded } from '../../storage/db';
import type { RehabDraftPayload, WorkoutDraftPayload } from '../../types/models';
import { useAppStore } from '../useAppStore';

describe('stores/useAppStore hardening (tiered drafts, atomic tx, incremental reload, storageError)', () => {
  beforeEach(async () => {
    await ensureSeeded(db);
    await db.activeSessions.clear();
    await db.settlements.clear();
    await db.rehabLogs.clear();
    useAppStore.getState().clearStorageError();
    useAppStore.getState().clearDiscardedDraftUndo();
    await useAppStore.getState().reloadData();
    useAppStore.setState({ activeRehabSlot: null });
  });

  afterEach(async () => {
    await useAppStore.getState().flushPendingDraftWrites();
    useAppStore.getState().clearStorageError();
    vi.restoreAllMocks();
  });

  it('coalesces debounced workout draft writes and flushes immediately on flushPendingDraftWrites', async () => {
    await useAppStore.getState().startWorkout({ cycle: 1, week: 1, day: 'D1' }, false);
    const putSpy = vi.spyOn(db.activeSessions, 'put');

    // Three rapid navigation updates with debounce: true (NOT awaited sequentially!)
    void useAppStore
      .getState()
      .updateWorkoutDraft((prev) => ({ ...prev, activeExerciseIdx: 1 }), { debounce: true });
    void useAppStore
      .getState()
      .updateWorkoutDraft((prev) => ({ ...prev, activeExerciseIdx: 2 }), { debounce: true });
    void useAppStore
      .getState()
      .updateWorkoutDraft((prev) => ({ ...prev, activeExerciseIdx: 3 }), { debounce: true });

    // In-memory state updates immediately to 3 without hitting DB yet
    const memDraft = useAppStore
      .getState()
      .activeSessions.find((d) => d.slot === WORKOUT_DRAFT_SLOT);
    expect((memDraft?.payload as WorkoutDraftPayload).activeExerciseIdx).toBe(3);
    expect(putSpy).not.toHaveBeenCalled();

    // Flushing persists the single coalesced snapshot to IndexedDB immediately
    await useAppStore.getState().flushPendingDraftWrites();
    expect(putSpy).toHaveBeenCalledTimes(1);
    const dbDraft = await db.activeSessions.get(WORKOUT_DRAFT_SLOT);
    expect((dbDraft?.payload as WorkoutDraftPayload).activeExerciseIdx).toBe(3);
  });

  it('prevents concurrent updateWorkoutDraft during finishWorkout or discardWorkoutDraft from resurrecting a ghost draft', async () => {
    await useAppStore.getState().startWorkout({ cycle: 1, week: 1, day: 'D1' }, false);

    // Trigger finishWorkout and concurrently fire updateWorkoutDraft (e.g. rest timer expiring)
    const finishPromise = useAppStore.getState().finishWorkout({
      outcome: 'completed',
      advancesQueue: true,
      note: 'done',
    });
    await useAppStore.getState().updateWorkoutDraft((prev) => ({
      ...prev,
      restTimer: undefined,
    }));
    await finishPromise;

    expect(await db.activeSessions.get(WORKOUT_DRAFT_SLOT)).toBeUndefined();
    expect(
      useAppStore.getState().activeSessions.find((d) => d.slot === WORKOUT_DRAFT_SLOT),
    ).toBeUndefined();

    // Same guard for discardWorkoutDraft
    await useAppStore.getState().startWorkout({ cycle: 1, week: 1, day: 'D1' }, false);
    const discardPromise = useAppStore.getState().discardWorkoutDraft();
    await useAppStore.getState().updateWorkoutDraft((prev) => ({
      ...prev,
      activeExerciseIdx: 2,
    }));
    await discardPromise;

    expect(await db.activeSessions.get(WORKOUT_DRAFT_SLOT)).toBeUndefined();
  });

  it('resetLocalData cancels pending debounced drafts so they never resurrect after wipe', async () => {
    await useAppStore.getState().startWorkout({ cycle: 1, week: 1, day: 'D1' }, false);
    void useAppStore
      .getState()
      .updateWorkoutDraft((prev) => ({ ...prev, activeExerciseIdx: 2 }), { debounce: true });

    await useAppStore.getState().resetLocalData();
    // Wait longer than DRAFT_DEBOUNCE_MS (200ms)
    await new Promise((r) => setTimeout(r, 260));

    expect(await db.activeSessions.get(WORKOUT_DRAFT_SLOT)).toBeUndefined();
    expect(useAppStore.getState().activeSessions).toHaveLength(0);
  });

  it('keeps plans/state/workouts references stable when reloadPaths receives empty or unrelated paths', async () => {
    const before = useAppStore.getState();
    const plansRef = before.plans;
    const stateRef = before.state;
    const workoutsRef = before.workouts;

    // Empty paths should NOT replace plans/state/workouts object references
    await useAppStore.getState().reloadPaths([]);
    const afterEmpty = useAppStore.getState();
    expect(afterEmpty.plans).toBe(plansRef);
    expect(afterEmpty.state).toBe(stateRef);
    expect(afterEmpty.workouts).toBe(workoutsRef);

    // Reloading only state.json must NOT replace plans or workouts references
    await useAppStore.getState().reloadPaths(['state.json']);
    const afterStateOnly = useAppStore.getState();
    expect(afterStateOnly.plans).toBe(plansRef);
    expect(afterStateOnly.workouts).toBe(workoutsRef);
  });

  it('commits submitCycleSettlement atomically (settlement log + all resistance adjustments in one tx)', async () => {
    await useAppStore.getState().submitCycleSettlement(
      1,
      [
        {
          exerciseId: 'weighted-pullup',
          passRate: 1,
          peakOk: true,
          from: { tier: 1, weightKg: 5, repBonus: 0 },
          to: { tier: 2, weightKg: 7.5, repBonus: 0 },
          overridden: false,
        },
        {
          exerciseId: 'db-lateral-raise',
          passRate: 0.9,
          peakOk: true,
          from: { tier: 1, weightKg: 5, repBonus: 0 },
          to: { tier: 1, weightKg: 5, repBonus: 2 },
          overridden: false,
        },
      ],
    );

    const st = useAppStore.getState();
    expect(st.settlements.some((s) => s.cycle === 1 && s.decisions.length === 2)).toBe(true);
    expect(st.state?.exerciseResistance['weighted-pullup'].tier).toBe(2);
    expect(st.state?.exerciseResistance['weighted-pullup'].weightKg).toBe(7.5);
    expect(st.state?.exerciseResistance['db-lateral-raise'].repBonus).toBe(2);
  });

  it('serializes continueRehabLog cleanly through the draft write queue', async () => {
    // Complete a partial rehab session first
    await useAppStore.getState().startRehab('right-ankle', 'daily');
    await useAppStore.getState().updateRehabDraft('rehab:right-ankle', (prev) => ({
      ...prev,
      steps: prev.steps.map((s, idx) => (idx === 0 ? { ...s, completedSets: s.sets } : s)),
    }));
    await useAppStore.getState().finishRehab('rehab:right-ankle', {});

    const savedLog = useAppStore.getState().rehabLogs.find((r) => r.moduleId === 'right-ankle');
    expect(savedLog).toBeDefined();

    await useAppStore.getState().continueRehabLog(savedLog!.id);
    const resumed = useAppStore
      .getState()
      .activeSessions.find((d) => d.slot === 'rehab:right-ankle');
    expect(resumed).toBeDefined();
    expect((resumed!.payload as RehabDraftPayload).editingLogId).toBe(savedLog!.id);
    const persisted = await db.activeSessions.get('rehab:right-ankle');
    expect((persisted?.payload as RehabDraftPayload).editingLogId).toBe(savedLog!.id);
  });

  it('surfaces storageError on DB failure and clears it via clearStorageError', () => {
    const quotaErr = new DOMException('Quota exceeded', 'QuotaExceededError');
    useAppStore.getState().reportStorageError(quotaErr, '保存训练草稿');

    const quotaMsg = useAppStore.getState().storageError;
    expect(quotaMsg).toBeTruthy();
    expect(quotaMsg).toContain('存储空间');

    useAppStore.getState().reportStorageError(new Error('IO failure'), '保存训练草稿');
    const genericMsg = useAppStore.getState().storageError;
    expect(genericMsg).toContain('保存训练草稿');
    expect(genericMsg).toContain('IO failure');

    useAppStore.getState().clearStorageError();
    expect(useAppStore.getState().storageError).toBeNull();
  });
});
