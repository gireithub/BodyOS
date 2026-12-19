import { describe, expect, it } from 'vitest';
import { createDefaultPlans } from '../../catalog/defaultPlans';
import { deriveQueueState } from '../queue';
import type { CycleSettlement, QueueEvent, WorkoutLog } from '../../types/models';

const makeWorkout = (
  id: string,
  cycle: number,
  week: number,
  day: string,
  updatedAt: string,
  advancesQueue = true,
): WorkoutLog => ({
  id,
  date: '2026-12-09',
  updatedAt,
  updatedBy: 'dev-a',
  session: { cycle, week, day },
  advancesQueue,
  outcome: 'completed',
  startedAt: updatedAt,
  endedAt: updatedAt,
  warmupDone: true,
  stretchDone: true,
  exercises: [],
});

describe('domain/queue', () => {
  const { cycle } = createDefaultPlans();

  it('starts at cycle 1 W1D1 when no events exist', () => {
    expect(deriveQueueState(cycle, [], [], [])).toEqual({
      status: 'ready',
      session: { cycle: 1, week: 1, day: 'D1' },
    });
  });

  it('advances across days, ignores non-advancing workouts, and enters pending_settlement after W4D5', () => {
    const w1 = makeWorkout('w1', 1, 1, 'D1', '2026-12-09T10:00:00.000Z', true);
    const wExtra = makeWorkout('w2', 1, 1, 'D4', '2026-12-09T12:00:00.000Z', false);
    expect(deriveQueueState(cycle, [w1, wExtra], [], [])).toEqual({
      status: 'ready',
      session: { cycle: 1, week: 1, day: 'D2' },
    });

    const wLast = makeWorkout('wLast', 1, 4, 'D5', '2026-12-28T10:00:00.000Z', true);
    expect(deriveQueueState(cycle, [w1, wLast], [], [])).toEqual({
      status: 'pending_settlement',
      cycle: 1,
    });
  });

  it('respects latest timestamp among workout, jump event, and settlement', () => {
    const w1 = makeWorkout('w1', 1, 1, 'D3', '2026-12-09T10:00:00.000Z', true);
    const jump: QueueEvent = {
      id: 'q1',
      date: '2026-12-09',
      updatedAt: '2026-12-09T11:00:00.000Z',
      updatedBy: 'dev-b',
      type: 'jump',
      target: { cycle: 1, week: 2, day: 'D1' },
    };
    expect(deriveQueueState(cycle, [w1], [jump], [])).toEqual({
      status: 'ready',
      session: { cycle: 1, week: 2, day: 'D1' },
    });

    const settle: CycleSettlement = {
      id: 'settlement-cycle-1',
      date: '2026-12-30',
      updatedAt: '2026-12-30T10:00:00.000Z',
      updatedBy: 'dev-a',
      cycle: 1,
      decisions: [],
    };
    expect(deriveQueueState(cycle, [w1], [jump], [settle])).toEqual({
      status: 'ready',
      session: { cycle: 2, week: 1, day: 'D1' },
    });
  });

  it('auto-advances cleanly when a jump points to a deleted day/week', () => {
    const shorterCycle = { weeks: 3, days: ['D1', 'D2', 'D3'] };
    const jumpDeletedDay: QueueEvent = {
      id: 'q2',
      date: '2026-12-10',
      updatedAt: '2026-12-10T10:00:00.000Z',
      updatedBy: 'dev-a',
      type: 'jump',
      target: { cycle: 1, week: 1, day: 'D5' },
    };
    expect(deriveQueueState(shorterCycle, [], [jumpDeletedDay], [])).toEqual({
      status: 'ready',
      session: { cycle: 1, week: 2, day: 'D1' },
    });
  });

  it('does not rewind queue when editing an older workout note or resuming after settlement, and continues same week when a day is deleted', () => {
    const w1: WorkoutLog = {
      ...makeWorkout('w-edit-1', 1, 1, 'D1', '2026-12-01T10:00:00.000Z'),
      // Simulate editing W1D1 note days later (updatedAt bumped, endedAt stays original)
      updatedAt: '2026-12-20T10:00:00.000Z',
    };
    const w2 = makeWorkout('w-edit-2', 1, 1, 'D2', '2026-12-02T10:00:00.000Z');
    expect(deriveQueueState(cycle, [w1, w2], [], [])).toEqual({
      status: 'ready',
      session: { cycle: 1, week: 1, day: 'D3' },
    });

    // Resuming W4D5 after Cycle 1 settlement must NOT reopen Cycle 1
    const w4d5: WorkoutLog = {
      ...makeWorkout('w-edit-45', 1, 4, 'D5', '2026-12-25T10:00:00.000Z'),
      updatedAt: '2026-12-25T18:00:00.000Z',
      endedAt: '2026-12-25T18:00:00.000Z',
      queueAt: '2026-12-25T10:00:00.000Z',
    };
    const settle1: CycleSettlement = {
      id: 'settlement-cycle-1',
      date: '2026-12-25',
      updatedAt: '2026-12-25T12:00:00.000Z',
      updatedBy: 'dev-a',
      cycle: 1,
      decisions: [],
    };
    expect(deriveQueueState(cycle, [w4d5], [], [settle1])).toEqual({
      status: 'ready',
      session: { cycle: 2, week: 1, day: 'D1' },
    });

    // Deleting D2 after completing W1D2 continues with W1D3 instead of skipping to W2D1
    const cycleWithoutD2 = { weeks: 4, days: ['D1', 'D3', 'D4', 'D5'] };
    expect(deriveQueueState(cycleWithoutD2, [w2], [], [])).toEqual({
      status: 'ready',
      session: { cycle: 1, week: 1, day: 'D3' },
    });
  });
});
