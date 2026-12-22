import { describe, expect, it } from 'vitest';
import { createDefaultPlans } from '../../catalog/defaultPlans';
import { diffAndStampPlans } from '../../sync/merge';
import { migratePlans } from '../../sync/schemas';
import {
  addTrainingDayToPlans,
  applyCycleAndTierRulesEdit,
  deleteCustomExerciseFromPlans,
  deleteFlowFromPlans,
  deleteRehabModuleFromPlans,
  deleteTrainingDayFromPlans,
  findExerciseReferences,
  findFlowReferences,
  findRehabModuleReferences,
  upsertCustomExerciseInPlans,
  upsertFlowInPlans,
  upsertRehabModuleInPlans,
  upsertSessionInPlans,
} from '../planEditor';

describe('planEditor domain helpers', () => {
  it('expands weeks by copying last week prescription and prunes out-of-range peak/deload when shrinking', () => {
    const base = createDefaultPlans();
    const expanded = applyCycleAndTierRulesEdit(
      base,
      {
        weeks: 5,
        days: base.cycle.days,
        peakWeeks: [3, 5],
        deloadSessions: [{ week: 5, day: 'D5' }],
      },
      {
        tempo: { 1: '2-0-1', 2: '3-0-1', 3: '3-1-1', 4: '2-0-1' },
        restCapSec: { 1: undefined, 2: 75, 3: 60, 4: 75 },
        passRate: 0.85,
      },
    );

    expect(migratePlans(expanded).cycle.weeks).toBe(5);
    const d1Ex0 = expanded.sessions.D1.exercises[0];
    expect(d1Ex0.weeks[5]).toEqual(d1Ex0.weeks[4]);
    expect(expanded.tierRules.restCapSec[1]).toBeUndefined();
    expect(expanded.tierRules.restCapSec[2]).toBe(75);

    const shrunk = applyCycleAndTierRulesEdit(
      expanded,
      {
        weeks: 3,
        days: ['D1', 'D2', 'D3'],
        peakWeeks: [3, 5],
        deloadSessions: [
          { week: 3, day: 'D2' },
          { week: 5, day: 'D5' },
          { week: 3, day: 'D5' },
        ],
      },
      expanded.tierRules,
    );

    const validatedShrunk = migratePlans(shrunk);
    expect(validatedShrunk.cycle.peakWeeks).toEqual([3]);
    expect(validatedShrunk.cycle.deloadSessions).toEqual([{ week: 3, day: 'D2' }]);
    expect(validatedShrunk.sessions.D4).toBeUndefined();

    // CRDT tombstone check via diffAndStampPlans
    const { plans: stamped } = diffAndStampPlans(
      expanded,
      validatedShrunk,
      '2026-12-09T18:30:00.000Z',
      'dev-test',
    );
    expect(stamped.sessions.D4.deletedAt).toBe('2026-12-09T18:30:00.000Z');
  });

  it('adds and deletes training days with last-day guard and deload cleanup', () => {
    const base = createDefaultPlans();
    const { nextPlans, dayId } = addTrainingDayToPlans(base, {
      name: '核心弱项日',
      focus: 'lower',
    });
    expect(dayId).toBe('D6');
    expect(nextPlans.cycle.days).toContain('D6');
    expect(nextPlans.sessions.D6.name).toBe('核心弱项日');
    expect(() => migratePlans(nextPlans)).not.toThrow();

    const deleted = deleteTrainingDayFromPlans(nextPlans, 'D5');
    expect(deleted.cycle.days).not.toContain('D5');
    expect(deleted.cycle.deloadSessions.some((d) => d.day === 'D5')).toBe(false);
    expect(deleted.sessions.D5).toBeUndefined();

    // Guard deleting the last remaining day
    let singleDay = deleted;
    for (const d of ['D2', 'D3', 'D4', 'D6']) {
      singleDay = deleteTrainingDayFromPlans(singleDay, d);
    }
    expect(singleDay.cycle.days).toEqual(['D1']);
    expect(() => deleteTrainingDayFromPlans(singleDay, 'D1')).toThrow(/至少需要保留 1 个训练日/);
  });

  it('enforces reference guards before deleting flows, custom exercises, and rehab modules and tombstones once unreferenced', () => {
    let plans = createDefaultPlans();

    // 1. Flow reference guard
    expect(findFlowReferences(plans, 'warmup-d1').length).toBeGreaterThan(0);
    expect(() => deleteFlowFromPlans(plans, 'warmup-d1')).toThrow(/仍被引用/);

    plans = upsertFlowInPlans(plans, {
      id: 'warmup-custom',
      kind: 'warmup',
      items: [{ exerciseId: 'shoulder-circles', sets: 1, reps: 10 }],
    });
    expect(() => migratePlans(plans)).not.toThrow();
    const afterFlowDel = deleteFlowFromPlans(plans, 'warmup-custom');
    expect(afterFlowDel.flows['warmup-custom']).toBeUndefined();
    const { plans: stampedFlowDel } = diffAndStampPlans(
      plans,
      migratePlans(afterFlowDel),
      '2026-12-09T18:31:00.000Z',
      'dev-test',
    );
    expect(stampedFlowDel.flows['warmup-custom'].deletedAt).toBe('2026-12-09T18:31:00.000Z');

    // 2. Custom exercise reference guard + media preservation
    plans = upsertCustomExerciseInPlans(plans, {
      id: 'custom-arnold',
      name: '阿诺德推举',
      enName: '   ',
      videoQuery: '',
      kind: 'dumbbell',
      loadMode: 'pair',
      measure: 'reps',
      maxTier: 3,
      cues: ['核心收紧', '旋转推起', '慢放控制'],
      targetTags: ['肩前束', '肩中束'],
      media: {
        src: 'exercises/anatomy/kneeling-db-ohp.jpg',
        layout: 'two-panel',
        source: 'anatomy-illustrated',
      },
      tierOverrides: {
        2: {
          name: '慢速阿诺德推举',
          media: {
            src: 'exercises/anatomy/custom-arnold.jpg',
            layout: 'two-panel',
            source: 'anatomy-illustrated',
          },
        },
      },
    });
    expect(plans.customExercises['custom-arnold'].enName).toBeUndefined();
    expect(plans.customExercises['custom-arnold'].videoQuery).toBeUndefined();

    // Re-save without pose/media in payload -> existing pose/media must be preserved
    plans = upsertCustomExerciseInPlans(plans, {
      id: 'custom-arnold',
      name: '阿诺德推举 V2',
      kind: 'dumbbell',
      loadMode: 'pair',
      measure: 'reps',
      maxTier: 3,
      cues: ['核心收紧', '旋转推起', '慢放控制'],
      targetTags: ['肩前束'],
      tierOverrides: {
        2: {
          name: '慢速阿诺德推举 V2',
        },
      },
    });
    expect(plans.customExercises['custom-arnold'].media).toBeDefined();
    expect(plans.customExercises['custom-arnold'].tierOverrides?.[2]?.media).toBeDefined();

    // Attach to D1 -> deletion must be blocked
    const d1WithCustom = upsertSessionInPlans(plans, {
      ...plans.sessions.D1,
      exercises: [
        ...plans.sessions.D1.exercises,
        {
          exerciseId: 'custom-arnold',
          weeks: { 1: { sets: 3, reps: 10, restSec: 60, tempo: '2-0-1' } },
        },
      ],
    });
    expect(findExerciseReferences(d1WithCustom, 'custom-arnold').length).toBe(1);
    expect(() => deleteCustomExerciseFromPlans(d1WithCustom, 'custom-arnold')).toThrow(/仍被引用/);

    // Delete unreferenced custom exercise -> succeeds & tombstones
    const afterExDel = deleteCustomExerciseFromPlans(plans, 'custom-arnold');
    expect(afterExDel.customExercises['custom-arnold']).toBeUndefined();
    const { plans: stampedExDel } = diffAndStampPlans(
      plans,
      migratePlans(afterExDel),
      '2026-12-09T18:32:00.000Z',
      'dev-test',
    );
    expect(stampedExDel.customExercises['custom-arnold'].deletedAt).toBe(
      '2026-12-09T18:32:00.000Z',
    );

    // 3. Rehab module reference guard
    expect(findRehabModuleReferences(plans, 'core-back').length).toBeGreaterThan(0);
    expect(() => deleteRehabModuleFromPlans(plans, 'core-back')).toThrow(/仍被引用/);

    plans = upsertRehabModuleInPlans(plans, {
      id: 'rehab-shoulder',
      name: '肩袖稳定',
      schedule: { type: 'weekly', target: 3 },
      stages: [
        {
          stage: 1,
          title: '基础激活',
          summary: '轻载外旋',
          items: [
            { id: 'sh-1', exerciseId: 'shoulder-circles', sets: 2, reps: 12, restSec: 15 },
            { id: 'sh-2', exerciseId: 'rehab-short-foot', sets: 2, reps: 8, restSec: 0 },
          ],
          protectiveItems: ['sh-1', 'non-existent-id'],
          criteria: [{ id: 'c1', label: '无痛', type: 'boolean' }],
        },
      ],
    });
    expect(plans.rehabModules['rehab-shoulder'].stages[0].protectiveItems).toEqual(['sh-1']);
    expect(plans.rehabModules['rehab-shoulder'].stages[0].items[0].restSec).toBe(15);
    expect(plans.rehabModules['rehab-shoulder'].stages[0].items[1].restSec).toBe(0);
    expect(() => migratePlans(plans)).not.toThrow();

    const afterRehabDel = deleteRehabModuleFromPlans(plans, 'rehab-shoulder');
    expect(afterRehabDel.rehabModules['rehab-shoulder']).toBeUndefined();
    const { plans: stampedRehabDel } = diffAndStampPlans(
      plans,
      migratePlans(afterRehabDel),
      '2026-12-09T18:33:00.000Z',
      'dev-test',
    );
    expect(stampedRehabDel.rehabModules['rehab-shoulder'].deletedAt).toBe(
      '2026-12-09T18:33:00.000Z',
    );
  });
});
