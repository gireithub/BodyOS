import { compareClock } from '../sync/clock';
import type {
  CycleConfig,
  CycleSettlement,
  QueueEvent,
  SessionRef,
  Unit,
  WorkoutLog,
} from '../types/models';

export type QueueState =
  | { status: 'ready'; session: SessionRef }
  | { status: 'pending_settlement'; cycle: number };

export function listCycleSlots(
  cycle: Pick<CycleConfig, 'weeks' | 'days'>,
): Array<{ week: number; day: string }> {
  const slots: Array<{ week: number; day: string }> = [];
  for (let w = 1; w <= cycle.weeks; w++) {
    for (const day of cycle.days) {
      slots.push({ week: w, day });
    }
  }
  return slots;
}

function compareDayKey(a: string, b: string): number {
  const ma = /^D(\d+)$/i.exec(a.trim());
  const mb = /^D(\d+)$/i.exec(b.trim());
  if (ma && mb) {
    return Number.parseInt(ma[1], 10) - Number.parseInt(mb[1], 10);
  }
  return a < b ? -1 : a > b ? 1 : 0;
}

function advanceAfter(
  cycle: Pick<CycleConfig, 'weeks' | 'days'>,
  ref: SessionRef,
): QueueState {
  const slots = listCycleSlots(cycle);
  if (slots.length === 0) {
    return { status: 'pending_settlement', cycle: ref.cycle };
  }

  const exactIdx = slots.findIndex((s) => s.week === ref.week && s.day === ref.day);
  if (exactIdx !== -1) {
    const next = slots[exactIdx + 1];
    if (next) {
      return {
        status: 'ready',
        session: { cycle: ref.cycle, week: next.week, day: next.day },
      };
    }
    return { status: 'pending_settlement', cycle: ref.cycle };
  }

  // 若 ref 对应的 day 已被改表删除，先顺延至同一周的后续有效训练日，再顺延至下一周
  const sameWeekNext = slots.find(
    (s) => s.week === ref.week && compareDayKey(s.day, ref.day) > 0,
  );
  if (sameWeekNext) {
    return {
      status: 'ready',
      session: { cycle: ref.cycle, week: sameWeekNext.week, day: sameWeekNext.day },
    };
  }
  const nextValid = slots.find((s) => s.week > ref.week);
  if (nextValid) {
    return {
      status: 'ready',
      session: { cycle: ref.cycle, week: nextValid.week, day: nextValid.day },
    };
  }
  return { status: 'pending_settlement', cycle: ref.cycle };
}

function resolveValidSession(
  cycle: Pick<CycleConfig, 'weeks' | 'days'>,
  target: SessionRef,
): QueueState {
  const slots = listCycleSlots(cycle);
  if (slots.length === 0) {
    return { status: 'pending_settlement', cycle: target.cycle };
  }

  const exact = slots.find((s) => s.week === target.week && s.day === target.day);
  if (exact) {
    return { status: 'ready', session: target };
  }

  // 指针所在训练日已被删除时，先顺延至同一周后续有效日，再顺延至下一周
  const sameWeekNext = slots.find(
    (s) => s.week === target.week && compareDayKey(s.day, target.day) > 0,
  );
  if (sameWeekNext) {
    return {
      status: 'ready',
      session: { cycle: target.cycle, week: sameWeekNext.week, day: sameWeekNext.day },
    };
  }
  const nextValid = slots.find((s) => s.week > target.week);
  if (nextValid) {
    return {
      status: 'ready',
      session: { cycle: target.cycle, week: nextValid.week, day: nextValid.day },
    };
  }
  return { status: 'pending_settlement', cycle: target.cycle };
}

type DerivedCandidate = {
  clock: Pick<Unit, 'updatedAt' | 'updatedBy'>;
  resolve: () => QueueState;
};

/**
 * 课次指针完全由日志事件推导（见 DESIGN.md 3.6 & 6.4）：
 * 取最新事件（WorkoutLog.advancesQueue=true / QueueEvent jump / CycleSettlement）。
 */
export function deriveQueueState(
  cycle: Pick<CycleConfig, 'weeks' | 'days'>,
  workouts: WorkoutLog[],
  queueEvents: QueueEvent[],
  settlements: CycleSettlement[],
): QueueState {
  const candidates: DerivedCandidate[] = [];

  // 已结算的最大周期号：任何属于已结算周期（<= maxSettledCycle）的 WorkoutLog 不可重新打开旧周期
  let maxSettledCycle = 0;
  for (const st of settlements) {
    if (!st.deletedAt && st.cycle > maxSettledCycle) {
      maxSettledCycle = st.cycle;
    }
  }

  for (const w of workouts) {
    if (w.deletedAt || !w.advancesQueue) continue;
    if (w.session.cycle <= maxSettledCycle) continue;
    candidates.push({
      clock: { updatedAt: w.queueAt ?? w.endedAt, updatedBy: w.updatedBy },
      resolve: () => advanceAfter(cycle, w.session),
    });
  }

  for (const ev of queueEvents) {
    if (ev.deletedAt || ev.type !== 'jump') continue;
    candidates.push({
      clock: { updatedAt: ev.updatedAt, updatedBy: ev.updatedBy },
      resolve: () => resolveValidSession(cycle, ev.target),
    });
  }

  for (const st of settlements) {
    if (st.deletedAt) continue;
    candidates.push({
      clock: { updatedAt: st.updatedAt, updatedBy: st.updatedBy },
      resolve: () => {
        const firstDay = cycle.days[0];
        if (!firstDay || cycle.weeks < 1) {
          return { status: 'pending_settlement', cycle: st.cycle + 1 };
        }
        return {
          status: 'ready',
          session: { cycle: st.cycle + 1, week: 1, day: firstDay },
        };
      },
    });
  }

  if (candidates.length === 0) {
    const firstDay = cycle.days[0] ?? 'D1';
    return {
      status: 'ready',
      session: { cycle: 1, week: 1, day: firstDay },
    };
  }

  candidates.sort((a, b) => compareClock(a.clock, b.clock));
  return candidates[candidates.length - 1].resolve();
}
