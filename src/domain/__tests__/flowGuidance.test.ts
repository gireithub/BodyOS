import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../../catalog/exercises';
import { parseTempo } from '../compose';
import {
  estimateRemainingFlowSec,
  evaluateBreathPhase,
  getFlowStepCompletedSets,
  getWarmupCadence,
} from '../flowGuidance';
import type { DraftFlowStep } from '../../types/models';

describe('flowGuidance pure helpers', () => {
  it('provides valid tempo and Chinese phase labels for all 17 warmup exercises', () => {
    const warmups = EXERCISES.filter((e) => e.id.startsWith('wu-'));
    expect(warmups.length).toBe(17);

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
});
