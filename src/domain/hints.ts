import { compareClock } from '../sync/clock';
import type { LocalDate, PlansFileV3, RehabLog, WorkoutLog } from '../types/models';
import type { QueueState } from './queue';

export interface TodayHints {
  trainedToday: boolean;
  consecutiveLowerWarning: boolean;
  coreBeforeLowerHint: boolean;
  ankleRehabDoneToday: boolean;
}

export function computeTodayHints(
  today: LocalDate,
  queueState: QueueState,
  plans: PlansFileV3,
  workouts: WorkoutLog[],
  rehabLogs: RehabLog[],
): TodayHints {
  const validWorkouts = workouts.filter((w) => !w.deletedAt);
  const trainedToday = validWorkouts.some((w) => w.date === today);

  const sortedWorkouts = [...validWorkouts].sort((a, b) => compareClock(a, b));
  const lastWorkout = sortedWorkouts[sortedWorkouts.length - 1];

  const nextFocus =
    queueState.status === 'ready'
      ? plans.sessions[queueState.session.day]?.focus
      : undefined;
  const lastFocus = lastWorkout
    ? plans.sessions[lastWorkout.session.day]?.focus
    : undefined;

  const consecutiveLowerWarning = nextFocus === 'lower' && lastFocus === 'lower';
  const coreBeforeLowerHint = nextFocus === 'lower' && !trainedToday;

  const ankleRehabDoneToday = rehabLogs.some(
    (l) => !l.deletedAt && l.moduleId === 'right-ankle' && l.date === today,
  );

  return {
    trainedToday,
    consecutiveLowerWarning,
    coreBeforeLowerHint,
    ankleRehabDoneToday,
  };
}
