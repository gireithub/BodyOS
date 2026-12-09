import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WORKOUT_DRAFT_SLOT } from '../../domain/workoutDraft';
import { db, ensureSeeded } from '../../storage/db';
import { useAppStore } from '../useAppStore';

describe('discardDraftUndo store actions', () => {
  beforeEach(async () => {
    await ensureSeeded(db);
    await db.activeSessions.clear();
    useAppStore.getState().clearDiscardedDraftUndo();
    await useAppStore.getState().reloadData();
    useAppStore.setState({ activeRehabSlot: null });
  });

  afterEach(() => {
    useAppStore.getState().clearDiscardedDraftUndo();
    vi.useRealTimers();
  });

  it('discards workout draft immediately and restores exact snapshot on undo', async () => {
    await useAppStore.getState().startWorkout({ cycle: 1, week: 1, day: 'D1' }, false);
    const beforeDraft = useAppStore
      .getState()
      .activeSessions.find((d) => d.slot === WORKOUT_DRAFT_SLOT);
    expect(beforeDraft).toBeDefined();

    await useAppStore.getState().discardWorkoutDraft();

    expect(useAppStore.getState().activeSessions).toHaveLength(0);
    expect(await db.activeSessions.toArray()).toHaveLength(0);

    const undo = useAppStore.getState().discardedDraftUndo;
    expect(undo).not.toBeNull();
    expect(undo?.draft).toEqual(beforeDraft);
    expect(undo?.label).toContain('W1·D1');

    await useAppStore.getState().restoreDiscardedDraft();

    expect(useAppStore.getState().discardedDraftUndo).toBeNull();
    expect(useAppStore.getState().activeSessions).toHaveLength(1);
    expect(useAppStore.getState().activeSessions[0]).toEqual(beforeDraft);
    expect(await db.activeSessions.get(WORKOUT_DRAFT_SLOT)).toEqual(beforeDraft);
  });

  it('discards a single rehab slot while keeping other slots intact and restores on undo', async () => {
    await useAppStore.getState().startRehab('right-ankle', 'daily');
    await useAppStore.getState().startRehab('core-back', 'core_strength');

    const ankleBefore = useAppStore
      .getState()
      .activeSessions.find((d) => d.slot === 'rehab:right-ankle');
    expect(ankleBefore).toBeDefined();

    await useAppStore.getState().discardRehabDraft('rehab:right-ankle');

    const remainingSlots = useAppStore
      .getState()
      .activeSessions.map((d) => d.slot)
      .sort();
    expect(remainingSlots).toEqual(['rehab:core-back']);
    expect(useAppStore.getState().discardedDraftUndo?.draft).toEqual(ankleBefore);

    await useAppStore.getState().restoreDiscardedDraft();

    expect(useAppStore.getState().discardedDraftUndo).toBeNull();
    const restoredSlots = useAppStore
      .getState()
      .activeSessions.map((d) => d.slot)
      .sort();
    expect(restoredSlots).toEqual(['rehab:core-back', 'rehab:right-ankle']);
    expect(await db.activeSessions.get('rehab:right-ankle')).toEqual(ankleBefore);
  });

  it('auto-clears undo after 5s and resets timer on consecutive discards', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(new Date('2026-12-09T10:00:00.000Z'));

    await useAppStore.getState().startRehab('right-ankle', 'daily');
    await useAppStore.getState().startRehab('core-back', 'core_strength');

    await useAppStore.getState().discardRehabDraft('rehab:right-ankle');
    expect(useAppStore.getState().discardedDraftUndo?.draft.slot).toBe('rehab:right-ankle');

    // Advance 3s and discard second draft
    vi.advanceTimersByTime(3000);
    await useAppStore.getState().discardRehabDraft('rehab:core-back');
    expect(useAppStore.getState().discardedDraftUndo?.draft.slot).toBe('rehab:core-back');

    // At t = 5s (2s after second discard), second undo must still be active
    vi.advanceTimersByTime(2000);
    expect(useAppStore.getState().discardedDraftUndo?.draft.slot).toBe('rehab:core-back');

    // At t = 8s (5s after second discard), second undo must auto-clear
    vi.advanceTimersByTime(3000);
    expect(useAppStore.getState().discardedDraftUndo).toBeNull();
  });

  it('clears pending undo when starting a new workout or rehab session', async () => {
    await useAppStore.getState().startWorkout({ cycle: 1, week: 1, day: 'D1' }, false);
    await useAppStore.getState().discardWorkoutDraft();
    expect(useAppStore.getState().discardedDraftUndo).not.toBeNull();

    await useAppStore.getState().startWorkout({ cycle: 1, week: 1, day: 'D2' }, false);
    expect(useAppStore.getState().discardedDraftUndo).toBeNull();

    await useAppStore.getState().discardWorkoutDraft();
    expect(useAppStore.getState().discardedDraftUndo).not.toBeNull();

    await useAppStore.getState().startRehab('right-ankle', 'daily');
    expect(useAppStore.getState().discardedDraftUndo).toBeNull();
  });
});
