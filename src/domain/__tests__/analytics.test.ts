import { describe, expect, it } from 'vitest';
import {
  buildActivityHeatmap,
  buildAnkleLoadPainSeries,
  computeWorkoutVolume,
} from '../analytics';
import type { DailyCheckInLog, RehabLog, WorkoutLog } from '../../types/models';

describe('domain/analytics', () => {
  it('computes workout volume accurately across pair/single loadMode and per-side/total repUnit', () => {
    const log: WorkoutLog = {
      id: 'w1',
      date: '2026-12-09',
      updatedAt: '2026-12-09T19:00:00.000Z',
      updatedBy: 'dev-a',
      session: { cycle: 1, week: 1, day: 'D3' },
      advancesQueue: true,
      outcome: 'completed',
      startedAt: '2026-12-09T18:00:00.000Z',
      endedAt: '2026-12-09T19:00:00.000Z',
      warmupDone: true,
      stretchDone: true,
      exercises: [
        {
          // 保加利亚分腿蹲：双手一对 11kg (×2=22kg) × 每侧 8 次 (×2=16次) = 352 kg/组
          exerciseId: 'bulgarian-split-squat',
          tier: 1,
          loadMode: 'pair',
          repUnit: 'per-side',
          deload: false,
          sets: [
            { targetWeightKg: 11, actualWeightKg: 11, targetReps: 8, actualReps: 8, tempo: '2-0-1', restSec: 90, completed: true },
            { targetWeightKg: 11, actualWeightKg: 11, targetReps: 8, actualReps: 8, tempo: '2-0-1', restSec: 90, completed: false },
          ],
        },
        {
          // 单臂支撑划船：单只 11kg (×1) × 每侧 10 次 (×2=20次) = 220 kg/组
          exerciseId: 'one-arm-supported-row',
          tier: 1,
          loadMode: 'single',
          repUnit: 'per-side',
          deload: false,
          sets: [
            { targetWeightKg: 11, actualWeightKg: 11, targetReps: 10, actualReps: 10, tempo: '2-0-1', restSec: 90, completed: true },
          ],
        },
      ],
    };

    const res = computeWorkoutVolume(log);
    expect(res.completedSets).toBe(2);
    expect(res.totalReps).toBe(36);
    expect(res.volumeKg).toBe(352 + 220);
  });

  it('builds 12-week Monday-aligned activity heatmap and groups ankle pain by walking load', () => {
    const checkIns: DailyCheckInLog[] = [
      {
        id: 'checkin-2026-12-08',
        date: '2026-12-08',
        updatedAt: '2026-12-08T21:00:00.000Z',
        updatedBy: 'dev-a',
        evening: {
          anklePain: 2,
          sharpPain: false,
          walkingLoad: 'long',
          updatedAt: '2026-12-08T21:00:00.000Z',
          updatedBy: 'dev-a',
        },
      },
      {
        id: 'checkin-2026-12-09',
        date: '2026-12-09',
        updatedAt: '2026-12-09T21:00:00.000Z',
        updatedBy: 'dev-a',
        evening: {
          anklePain: 4,
          sharpPain: true,
          walkingLoad: 'long',
          updatedAt: '2026-12-09T21:00:00.000Z',
          updatedBy: 'dev-a',
        },
      },
    ];
    const rehabs: RehabLog[] = [
      {
        id: 'r1',
        date: '2026-12-09',
        updatedAt: '2026-12-09T20:00:00.000Z',
        updatedBy: 'dev-a',
        moduleId: 'right-ankle',
        mode: 'daily',
        stage: 1,
        completedItemIds: [],
      },
    ];

    const cells = buildActivityHeatmap('2026-12-09', 12, [], rehabs, checkIns);
    expect(cells.length).toBe(84);
    const dec9 = cells.find((c) => c.date === '2026-12-09');
    expect(dec9?.hasAnkle).toBe(true);
    expect(dec9?.hasCheckIn).toBe(true);

    const series = buildAnkleLoadPainSeries('2026-12-09', checkIns, 28);
    const longBucket = series.buckets.find((b) => b.load === 'long');
    expect(longBucket?.count).toBe(2);
    expect(longBucket?.avgPain).toBe(3);
    expect(longBucket?.sharpCount).toBe(1);
  });
});
