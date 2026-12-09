import { describe, expect, it } from 'vitest';
import { createDefaultPlans } from '../../catalog/defaultPlans';
import {
  computeRehabStreak,
  computeWeeklyRehabProgress,
  evaluateAnkleRedLight,
  evaluateRehabUpgrade,
  resolveRehabItems,
} from '../rehab';
import type { DailyCheckInLog, RehabLog, WorkoutLog } from '../../types/models';

const mkCheckIn = (
  date: string,
  evening?: { anklePain: number; sharpPain: boolean },
  stiffness?: 'better' | 'same' | 'worse',
): DailyCheckInLog => ({
  id: `checkin-${date}`,
  date,
  updatedAt: `${date}T21:00:00.000Z`,
  updatedBy: 'dev-a',
  ...(stiffness
    ? {
        morning: {
          stiffness,
          updatedAt: `${date}T08:00:00.000Z`,
          updatedBy: 'dev-a',
        },
      }
    : {}),
  ...(evening
    ? {
        evening: {
          anklePain: evening.anklePain,
          sharpPain: evening.sharpPain,
          walkingLoad: 'medium',
          updatedAt: `${date}T21:00:00.000Z`,
          updatedBy: 'dev-a',
        },
      }
    : {}),
});

const mkAnkleLog = (
  date: string,
  mode: RehabLog['mode'],
  passed = true,
): RehabLog => ({
  id: `rehab-${date}-${mode}`,
  date,
  updatedAt: `${date}T20:00:00.000Z`,
  updatedBy: 'dev-a',
  moduleId: 'right-ankle',
  mode,
  stage: 1,
  completedItemIds: [],
  assessment: mode === 'daily' ? { 'sls-30s-steady': passed } : undefined,
});

describe('domain/rehab', () => {
  const plans = createDefaultPlans();
  const ankleMod = plans.rehabModules['right-ankle'];

  it('triggers red light on pain > 3, sharpPain, or morning worse', () => {
    expect(
      evaluateAnkleRedLight('2026-12-09', [mkCheckIn('2026-12-08', { anklePain: 4, sharpPain: false })])
        .active,
    ).toBe(true);
    expect(
      evaluateAnkleRedLight('2026-12-09', [mkCheckIn('2026-12-09', { anklePain: 1, sharpPain: true })])
        .active,
    ).toBe(true);
    expect(
      evaluateAnkleRedLight('2026-12-09', [mkCheckIn('2026-12-09', undefined, 'worse')]).active,
    ).toBe(true);
    expect(
      evaluateAnkleRedLight('2026-12-09', [mkCheckIn('2026-12-08', { anklePain: 2, sharpPain: false })])
        .active,
    ).toBe(false);
  });

  it('evaluates 7-day rolling window upgrade allowing 1-2 busy/minimal days and respects snoozedUntil', () => {
    const logs = [
      mkAnkleLog('2026-12-03', 'daily', true),
      mkAnkleLog('2026-12-04', 'minimal'),
      mkAnkleLog('2026-12-05', 'daily', true),
      mkAnkleLog('2026-12-06', 'daily', true),
      mkAnkleLog('2026-12-07', 'daily', true),
      mkAnkleLog('2026-12-09', 'daily', true),
    ];
    const checkIns = [
      mkCheckIn('2026-12-04', { anklePain: 1, sharpPain: false }),
      mkCheckIn('2026-12-06', { anklePain: 2, sharpPain: false }),
      mkCheckIn('2026-12-08', { anklePain: 1, sharpPain: false }),
    ];

    const res = evaluateRehabUpgrade(ankleMod, { stage: 1 }, '2026-12-09', logs, checkIns);
    expect(res.eligible).toBe(true);
    expect(res.nextStage).toBe(2);
    expect(res.passDays).toBe(5);

    const snoozedRes = evaluateRehabUpgrade(
      ankleMod,
      { stage: 1, snoozedUntil: '2026-12-16' },
      '2026-12-09',
      logs,
      checkIns,
    );
    expect(snoozedRes.eligible).toBe(false);
    expect(snoozedRes.snoozed).toBe(true);

    // Streak keeps going through minimal days
    expect(computeRehabStreak('right-ankle', '2026-12-07', logs)).toBe(5);
  });

  it('credits linked Day 3 workout toward weekly core goal with same-day cap of 1', () => {
    const d3Workout: WorkoutLog = {
      id: 'w-d3',
      date: '2026-12-09', // Wednesday
      updatedAt: '2026-12-09T19:00:00.000Z',
      updatedBy: 'dev-a',
      session: { cycle: 1, week: 1, day: 'D3' },
      advancesQueue: true,
      outcome: 'completed',
      startedAt: '2026-12-09T18:00:00.000Z',
      endedAt: '2026-12-09T19:00:00.000Z',
      warmupDone: true,
      stretchDone: true,
      exercises: [],
    };
    const sameDayQuick: RehabLog = {
      id: 'r-core-1',
      date: '2026-12-09',
      updatedAt: '2026-12-09T20:00:00.000Z',
      updatedBy: 'dev-a',
      moduleId: 'core-back',
      mode: 'core_quick',
      completedItemIds: [],
    };
    const nextDayFull: RehabLog = {
      id: 'r-core-2',
      date: '2026-12-10',
      updatedAt: '2026-12-10T20:00:00.000Z',
      updatedBy: 'dev-a',
      moduleId: 'core-back',
      mode: 'core_strength',
      completedItemIds: [],
    };

    const prog = computeWeeklyRehabProgress(
      'core-back',
      '2026-12-10',
      [sameDayQuick, nextDayFull],
      [d3Workout],
      plans,
    );
    expect(prog.count).toBe(2);
    expect(prog.target).toBe(3);
  });

  it('filters rehab items by bandCondition and maps affectedSide', () => {
    const stage1 = ankleMod.stages[0].items;
    const withoutBand = resolveRehabItems(stage1, false, 'left');
    expect(withoutBand.some((i) => i.id === 's1-wall-eversion')).toBe(true);
    expect(withoutBand.some((i) => i.id === 's1-band-eversion')).toBe(false);
    expect(withoutBand.find((i) => i.id === 's1-sls-affected')?.sideLabel).toBe('左脚');
    expect(withoutBand.find((i) => i.id === 's1-sls-other')?.sideLabel).toBe('右脚');

    const withBand = resolveRehabItems(stage1, true, 'right');
    expect(withBand.some((i) => i.id === 's1-wall-eversion')).toBe(false);
    expect(withBand.some((i) => i.id === 's1-band-eversion')).toBe(true);
    expect(withBand.some((i) => i.id === 's1-band-inversion')).toBe(true);
  });
});
