import { describe, expect, it } from 'vitest';
import { createDefaultPlans } from '../../catalog/defaultPlans';
import { EXERCISE_MAP, EXERCISES } from '../../catalog/exercises';
import { parseTempo } from '../compose';
import {
  estimateRemainingFlowSec,
  evaluateBreathPhase,
  getDefaultRehabRestSec,
  getFlowStepCompletedSets,
  getRehabRepGuidance,
  getWarmupCadence,
  hasExplicitRehabRepGuidance,
  shouldTriggerFiveSecondsCue,
  shouldTriggerHoldLastRepsCue,
} from '../flowGuidance';
import type { DraftFlowStep } from '../../types/models';

describe('flowGuidance pure helpers', () => {
  it('provides valid tempo and Chinese phase labels for all 24 warmup exercises', () => {
    const warmups = EXERCISES.filter((e) => e.id.startsWith('wu-'));
    expect(warmups.length).toBe(24);

    for (const wu of warmups) {
      const c = getWarmupCadence(wu.id);
      const [ecc, pause, conc] = parseTempo(c.tempo);
      expect(ecc + pause + conc, `invalid tempo for ${wu.id}`).toBeGreaterThan(0);
      expect(c.phaseLabels.eccentric.length).toBeGreaterThan(0);
      expect(c.phaseLabels.pause.length).toBeGreaterThan(0);
      expect(c.phaseLabels.concentric.length).toBeGreaterThan(0);
    }
  });

  it('evaluates 4-6 breathing phase accurately across cycles', () => {
    const t0 = evaluateBreathPhase(0, 4, 6);
    expect(t0.phase).toBe('inhale');
    expect(t0.secLeft).toBe(4);
    expect(t0.progress).toBe(0);

    const t3 = evaluateBreathPhase(3, 4, 6);
    expect(t3.phase).toBe('inhale');
    expect(t3.secLeft).toBe(1);

    const t4 = evaluateBreathPhase(4, 4, 6);
    expect(t4.phase).toBe('exhale');
    expect(t4.secLeft).toBe(6);
    expect(t4.progress).toBe(1);

    const t9 = evaluateBreathPhase(9, 4, 6);
    expect(t9.phase).toBe('exhale');
    expect(t9.secLeft).toBe(1);

    // Loops back cleanly at 10s
    const t10 = evaluateBreathPhase(10, 4, 6);
    expect(t10.phase).toBe('inhale');
    expect(t10.secLeft).toBe(4);
  });

  it('estimates remaining flow seconds and handles legacy drafts without completedSets', () => {
    const steps: DraftFlowStep[] = [
      {
        id: 's1',
        exerciseId: 'st-doorway-pec',
        name: '门框胸大肌拉伸',
        sets: 1,
        durationSec: 40,
        perSide: true,
        isPrepended: false,
        cues: ['a', 'b', 'c'],
        completed: false,
      },
      {
        id: 's2',
        exerciseId: 'st-child-pose',
        name: '婴儿式',
        sets: 1,
        durationSec: 45,
        perSide: false,
        isPrepended: false,
        cues: ['a', 'b', 'c'],
        completed: true,
      },
    ];

    expect(getFlowStepCompletedSets(steps[0])).toBe(0);
    expect(getFlowStepCompletedSets(steps[1])).toBe(1);
    // Only s1 remains: 40 * 2 + 5 = 85s
    expect(estimateRemainingFlowSec(steps)).toBe(85);
  });

  it('provides explicit paced or free-pace guidance for built-in pure-rep rehab/core/acute exercises', () => {
    const pacedIds = [
      'rehab-ankle-circles',
      'rehab-slow-calf-raise-straight',
      'rehab-slow-calf-raise-bent',
      'rehab-band-eversion',
      'rehab-band-inversion',
      'rehab-eccentric-straight-raise',
      'rehab-eccentric-bent-raise',
      'rehab-weighted-bent-raise',
      'rehab-sock-calf-raise',
      'rehab-toe-piano',
      'rehab-sebt-reach',
      'bird-dog',
      'dead-bug-cross-crunch',
      'acute-standing-cat-cow',
      'acute-cat-cow',
      // 历史旧 ID 兼容
      'rehab-slow-calf-raise',
      'rehab-eccentric-step-raise',
    ];

    for (const id of pacedIds) {
      const g = getRehabRepGuidance(id);
      expect(g.kind, `${id} should be paced`).toBe('paced');
      if (g.kind === 'paced') {
        const [ecc, pause, conc] = parseTempo(g.cadence.tempo);
        expect(ecc + pause + conc, `invalid tempo for ${id}`).toBeGreaterThan(0);
        expect(g.cadence.phaseLabels.eccentric.length).toBeGreaterThan(0);
        expect(g.cadence.phaseLabels.pause.length).toBeGreaterThan(0);
        expect(g.cadence.phaseLabels.concentric.length).toBeGreaterThan(0);
      }
    }

    // Verify key biomechanical tempo directions
    const calfRaise = getRehabRepGuidance('rehab-slow-calf-raise-straight');
    expect(calfRaise.kind).toBe('paced');
    if (calfRaise.kind === 'paced') {
      expect(calfRaise.cadence.tempo).toBe('3-1-3');
      expect(calfRaise.cadence.tempoStart).toBe('concentric');
    }

    const bandEversion = getRehabRepGuidance('rehab-band-eversion');
    expect(bandEversion.kind).toBe('paced');
    if (bandEversion.kind === 'paced') {
      expect(bandEversion.cadence.tempo).toBe('3-1-1');
      expect(bandEversion.cadence.tempoStart).toBe('concentric');
    }

    const eccentricStep = getRehabRepGuidance('rehab-eccentric-bent-raise');
    expect(eccentricStep.kind).toBe('paced');
    if (eccentricStep.kind === 'paced') {
      expect(eccentricStep.cadence.tempo).toBe('4-1-1');
      expect(eccentricStep.cadence.tempoStart).toBe('concentric');
    }

    const ankleCircles = getRehabRepGuidance('rehab-ankle-circles');
    expect(ankleCircles.kind).toBe('paced');
    if (ankleCircles.kind === 'paced') {
      expect(ankleCircles.cadence.tempo).toBe('2-0-2');
      expect(ankleCircles.note?.length ?? 0).toBeGreaterThan(0);
    }

    // Verify free-pace exercises
    for (const id of ['rehab-heel-walk', 'rehab-toe-walk', 'rehab-heel-toe-walk', 'rehab-hop-and-stick']) {
      const g = getRehabRepGuidance(id);
      expect(g.kind, `${id} should be free-pace`).toBe('free');
      if (g.kind === 'free') {
        expect(g.reason.length).toBeGreaterThan(0);
      }
    }
  });

  it('explicitly covers every pure-rep item in default rehab modules and acute flow', () => {
    const plans = createDefaultPlans();
    const repExerciseIds = new Set<string>();

    for (const mod of Object.values(plans.rehabModules)) {
      const allItems = [
        ...(mod.minimalItems ?? []),
        ...(mod.quickItems ?? []),
        ...mod.stages.flatMap((st) => st.items),
      ];
      for (const item of allItems) {
        const ex = EXERCISE_MAP[item.exerciseId];
        if (!item.durationSec && item.reps && !ex?.holdSecPerRep) {
          repExerciseIds.add(item.exerciseId);
        }
      }
    }

    for (const item of plans.flows['acute-driving']?.items ?? []) {
      const ex = EXERCISE_MAP[item.exerciseId];
      if (!item.durationSec && item.reps && !ex?.holdSecPerRep) {
        repExerciseIds.add(item.exerciseId);
      }
    }

    expect(repExerciseIds.size).toBeGreaterThan(0);
    for (const id of repExerciseIds) {
      expect(hasExplicitRehabRepGuidance(id), `missing explicit rehab guidance for ${id}`).toBe(
        true,
      );
    }
  });

  it('falls back to generic 2-1-2 cadence for custom rep-based rehab exercises', () => {
    const defaultCustom = getRehabRepGuidance('custom-my-ankle-drill');
    expect(defaultCustom.kind).toBe('paced');
    if (defaultCustom.kind === 'paced') {
      expect(defaultCustom.cadence.tempo).toBe('2-1-2');
      expect(defaultCustom.cadence.tempoStart).toBe('concentric');
    }

    const eccentricCustom = getRehabRepGuidance('custom-my-eccentric-drill', 'eccentric');
    expect(eccentricCustom.kind).toBe('paced');
    if (eccentricCustom.kind === 'paced') {
      expect(eccentricCustom.cadence.tempo).toBe('2-1-2');
      expect(eccentricCustom.cadence.tempoStart).toBe('eccentric');
    }
  });

  it('triggers five-seconds voice cue only once when timed exercise >= 10s enters last 5s', () => {
    expect(shouldTriggerFiveSecondsCue(30, 6, false)).toBe(false);
    expect(shouldTriggerFiveSecondsCue(30, 5, false)).toBe(true);
    expect(shouldTriggerFiveSecondsCue(30, 4, false)).toBe(true);
    expect(shouldTriggerFiveSecondsCue(30, 5, true)).toBe(false);
    expect(shouldTriggerFiveSecondsCue(30, 0, false)).toBe(false);
    expect(shouldTriggerFiveSecondsCue(9, 5, false)).toBe(false);
    expect(shouldTriggerFiveSecondsCue(10, 5, false)).toBe(true);
  });

  it('triggers three-more voice cue for hold-rep exercises with target >= 6 when 3 reps remain', () => {
    expect(shouldTriggerHoldLastRepsCue(10, 6)).toBe(false);
    expect(shouldTriggerHoldLastRepsCue(10, 7)).toBe(true);
    expect(shouldTriggerHoldLastRepsCue(10, 8)).toBe(false);
    expect(shouldTriggerHoldLastRepsCue(8, 5)).toBe(true);
    expect(shouldTriggerHoldLastRepsCue(6, 3)).toBe(true);
    expect(shouldTriggerHoldLastRepsCue(5, 2)).toBe(false);
  });

  it('assigns graded default rehab rest durations (15s / 30s / 45s) with 30s fallback for custom items', () => {
    for (const id of [
      'rehab-short-foot',
      'rehab-ankle-circles',
      'rehab-toe-piano',
      'rehab-heel-walk',
      'rehab-toe-walk',
      'rehab-heel-toe-walk',
    ]) {
      expect(getDefaultRehabRestSec(id), `${id} should default to 15s`).toBe(15);
    }

    for (const id of [
      'rehab-eccentric-bent-raise',
      'rehab-eccentric-straight-raise',
      'rehab-eccentric-step-raise',
      'rehab-weighted-bent-raise',
      'rehab-hop-and-stick',
    ]) {
      expect(getDefaultRehabRestSec(id), `${id} should default to 45s`).toBe(45);
    }

    for (const id of [
      'rehab-wall-eversion',
      'rehab-band-eversion',
      'rehab-band-inversion',
      'rehab-slow-calf-raise-bent',
      'rehab-sls-eyes-open',
      'rehab-sebt-reach',
      'rehab-sls-headturn',
      'rehab-sls-eyes-closed',
      'rehab-towel-sls',
      'rehab-sock-calf-raise',
      'bird-dog',
      'dead-bug-cross-crunch',
      'core-side-plank',
      'core-glute-bridge',
      'custom-user-rehab-drill',
    ]) {
      expect(getDefaultRehabRestSec(id), `${id} should default to 30s`).toBe(30);
    }
  });
});
