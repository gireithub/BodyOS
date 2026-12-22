import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { VOICE_CUE_IDS } from '../../core/audioController';
import { getDefaultRehabRestSec } from '../../domain/flowGuidance';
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

  it('keeps bird-dog and dead-bug-cross-crunch as per-side across main and rehab, while archer-pushup and reverse-lunge use alternating', () => {
    expect(EXERCISE_MAP['bird-dog'].repUnit).toBe('per-side');
    expect(EXERCISE_MAP['bird-dog'].perSide).toBe(true);
    expect(EXERCISE_MAP['dead-bug-cross-crunch'].repUnit).toBe('per-side');
    expect(EXERCISE_MAP['dead-bug-cross-crunch'].perSide).toBe(true);
    expect(EXERCISE_MAP['archer-pushup'].repUnit).toBe('alternating');
    expect(EXERCISE_MAP['archer-pushup'].perSide).toBeFalsy();
    expect(EXERCISE_MAP['db-reverse-lunge'].repUnit).toBe('alternating');
    expect(EXERCISE_MAP['db-reverse-lunge'].perSide).toBeFalsy();
    expect(EXERCISE_MAP['wu-bw-reverse-lunge'].repUnit).toBe('alternating');
    expect(EXERCISE_MAP['wu-bw-reverse-lunge'].perSide).toBeFalsy();
  });

  it('groups D5 7.5kg dumbbell exercises together, doubles reverse-lunge alternating reps, and simplifies redundant flows', () => {
    const plans = createDefaultPlans();
    const d5Ids = plans.sessions.D5.exercises.map((e) => e.exerciseId);
    const curlIdx = d5Ids.indexOf('db-bicep-curl');
    const latIdx = d5Ids.indexOf('db-lateral-raise');
    const skullIdx = d5Ids.indexOf('floor-db-skullcrusher');
    expect(curlIdx).toBeGreaterThan(-1);
    expect(latIdx).toBe(curlIdx + 1);
    expect(skullIdx).toBe(latIdx + 1);

    const lunge = plans.sessions.D5.exercises.find((e) => e.exerciseId === 'db-reverse-lunge');
    expect(lunge?.weeks[1].reps).toBe(18);
    expect(lunge?.weeks[2].reps).toBe(20);
    expect(lunge?.weeks[3].reps).toBe(20);
    expect(lunge?.weeks[4].reps).toBe(16);

    const wuLunge = plans.flows['warmup-d5'].items.find((i) => i.exerciseId === 'wu-bw-reverse-lunge');
    expect(wuLunge?.reps).toBe(12);

    // Simplified calf & front-thigh stretches in D3 & D5
    expect(plans.flows['stretch-d3'].items.map((i) => i.exerciseId)).not.toContain('st-calf-gastroc');
    expect(plans.flows['stretch-d3'].items.map((i) => i.exerciseId)).not.toContain('st-standing-quad');
    expect(plans.flows['stretch-d5'].items.map((i) => i.exerciseId)).not.toContain('st-calf-gastroc');
    expect(plans.flows['stretch-d5'].items.map((i) => i.exerciseId)).not.toContain('st-standing-quad');
    expect(plans.flows['stretch-d3'].items).toHaveLength(5);
    expect(plans.flows['stretch-d5'].items).toHaveLength(7);
  });

  it('provides non-empty enName for 100% of built-in exercises, legacy exercises, and named tier overrides', () => {
    for (const ex of EXERCISES) {
      expect(ex.enName?.trim(), `active exercise ${ex.id} missing enName`).toBeTruthy();
      if (ex.tierOverrides) {
        for (const [tier, ov] of Object.entries(ex.tierOverrides)) {
          if (ov?.name) {
            expect(
              ov.enName?.trim(),
              `named tier override ${ex.id} L${tier} (${ov.name}) missing enName`,
            ).toBeTruthy();
          }
        }
      }
    }

    for (const ex of Object.values(EXERCISE_MAP)) {
      expect(ex.enName?.trim(), `EXERCISE_MAP entry ${ex.id} missing enName`).toBeTruthy();
    }
  });

  it('ships non-empty offline voice .m4a files for every VOICE_CUE_IDS entry', () => {
    const voiceDir = path.resolve(process.cwd(), 'public/audio/voice');
    for (const cueId of VOICE_CUE_IDS) {
      const filePath = path.join(voiceDir, `${cueId}.m4a`);
      expect(fs.existsSync(filePath), `missing offline voice file ${filePath}`).toBe(true);
      const stat = fs.statSync(filePath);
      expect(stat.size, `empty offline voice file ${filePath}`).toBeGreaterThan(0);
    }
  });

  it('configures explicit graded restSec matching getDefaultRehabRestSec on every default rehab item', () => {
    const plans = createDefaultPlans();
    expect(() => migratePlans(plans)).not.toThrow();

    for (const mod of Object.values(plans.rehabModules)) {
      const allItems = [
        ...(mod.minimalItems ?? []),
        ...(mod.quickItems ?? []),
        ...mod.stages.flatMap((st) => st.items),
      ];
      expect(allItems.length).toBeGreaterThan(0);
      for (const item of allItems) {
        const expected = getDefaultRehabRestSec(item.exerciseId);
        expect(item.restSec, `${mod.id}/${item.id} (${item.exerciseId}) restSec mismatch`).toBe(
          expected,
        );
        expect(item.restSec).toBeGreaterThan(0);
      }
    }
  });
});
