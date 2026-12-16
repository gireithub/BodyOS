import { describe, expect, it } from 'vitest';
import { createDefaultPlans, createDefaultState } from '../defaultPlans';
import { EXERCISE_MAP, EXERCISES } from '../exercises';
import { isSeedUnit } from '../../sync/clock';
import { migratePlans, migrateState } from '../../sync/schemas';

describe('catalog & default templates integrity', () => {
  it('all exercise IDs are unique', () => {
    const ids = EXERCISES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('excludes legacy combined exercise IDs from active EXERCISES while preserving EXERCISE_MAP fallback', () => {
    const legacyCombinedIds = [
      'wu-wrist-scapula',
      'wu-wall-slides-ext-rot',
      'wu-cat-cow-twist',
      'wu-deadhang-scap-pullup',
      'wu-ankle-shortfoot-raise',
      'wu-bw-bulgarian-hinge',
      'wu-single-glute-lunge',
      'wu-shoulder-circles',
      'st-quick-arms',
      'st-calf-gastroc-soleus',
      'st-quad-hip-flexor',
      'rehab-slow-calf-raise',
      'rehab-eccentric-step-raise',
      'rehab-heel-toe-walk',
      'rehab-sls-headturn-closed',
    ];
    const activeIds = new Set(EXERCISES.map((e) => e.id));
    for (const id of legacyCombinedIds) {
      expect(activeIds.has(id), `legacy combined id ${id} should not be in EXERCISES`).toBe(false);
      const legacy = EXERCISE_MAP[id];
      expect(legacy, `legacy id ${id} missing from EXERCISE_MAP`).toBeDefined();
      expect(legacy.media?.src).toBeTruthy();
      expect(legacy.cues).toHaveLength(3);
    }
  });

  it('defaultPlans passes Zod schema validation and all referenced exercises exist', () => {
    const plans = createDefaultPlans();
    expect(() => migratePlans(plans)).not.toThrow();

    for (const session of Object.values(plans.sessions)) {
      expect(plans.flows[session.warmupFlowId]).toBeDefined();
      expect(plans.flows[session.stretchFlowId]).toBeDefined();
      for (const item of session.exercises) {
        expect(EXERCISE_MAP[item.exerciseId], `missing ${item.exerciseId}`).toBeDefined();
      }
    }

    for (const flow of Object.values(plans.flows)) {
      for (const item of flow.items) {
        expect(EXERCISE_MAP[item.exerciseId], `missing ${item.exerciseId}`).toBeDefined();
      }
      for (const preId of flow.prependFlowIds ?? []) {
        expect(plans.flows[preId], `missing prepend flow ${preId}`).toBeDefined();
      }
    }

    for (const mod of Object.values(plans.rehabModules)) {
      for (const item of mod.minimalItems ?? []) {
        expect(EXERCISE_MAP[item.exerciseId], `missing ${item.exerciseId}`).toBeDefined();
      }
      for (const item of mod.quickItems ?? []) {
        expect(EXERCISE_MAP[item.exerciseId], `missing ${item.exerciseId}`).toBeDefined();
      }
      for (const stage of mod.stages) {
        const itemIds = new Set(stage.items.map((i) => i.id));
        expect(itemIds.size).toBe(stage.items.length);
        for (const item of stage.items) {
          expect(EXERCISE_MAP[item.exerciseId], `missing ${item.exerciseId}`).toBeDefined();
        }
        for (const pid of stage.protectiveItems ?? []) {
          expect(itemIds.has(pid), `protective item ${pid} not in stage ${stage.stage}`).toBe(true);
        }
      }
    }
  });

  it('defaultState passes Zod validation, has empty profile, and every unit is epoch-zero seed', () => {
    const state = createDefaultState();
    expect(() => migrateState(state)).not.toThrow();
    expect(state.profile.heightCm).toBeUndefined();
    expect(state.profile.bodyWeightKg).toBeUndefined();

    expect(isSeedUnit(state.profile)).toBe(true);
    expect(isSeedUnit(state.equipment)).toBe(true);
    expect(isSeedUnit(state.syncedPrefs)).toBe(true);
    for (const unit of Object.values(state.exerciseResistance)) {
      expect(isSeedUnit(unit)).toBe(true);
    }
    for (const unit of Object.values(state.rehabStates)) {
      expect(isSeedUnit(unit)).toBe(true);
    }
  });

  it('keeps bird-dog and dead-bug-cross-crunch as per-side across main and rehab, while archer-pushup stays alternating', () => {
    expect(EXERCISE_MAP['bird-dog'].repUnit).toBe('per-side');
    expect(EXERCISE_MAP['bird-dog'].perSide).toBe(true);
    expect(EXERCISE_MAP['dead-bug-cross-crunch'].repUnit).toBe('per-side');
    expect(EXERCISE_MAP['dead-bug-cross-crunch'].perSide).toBe(true);
    expect(EXERCISE_MAP['archer-pushup'].repUnit).toBe('alternating');
    expect(EXERCISE_MAP['archer-pushup'].perSide).toBeFalsy();
  });
});
