import { describe, expect, it } from 'vitest';
import { evaluatePosePhase } from '../poseTiming';

describe('evaluatePosePhase', () => {
  it('freezes cleanly at start (t=0) and end (t=1)', () => {
    const start = evaluatePosePhase(1234, {
      tempo: '3-1-1',
      freezeAt: 'start',
      phaseLabels: ['起始位A', '底部位B'],
    });
    expect(start.t).toBe(0);
    expect(start.stageLabel).toBe('起始位A');

    const end = evaluatePosePhase(1234, {
      tempo: '3-1-1',
      freezeAt: 'end',
      phaseLabels: ['起始位A', '底部位B'],
    });
    expect(end.t).toBe(1);
    expect(end.stageLabel).toBe('底部位B');
  });

  it('follows 3-1-1 tempo phases for eccentric-first exercises', () => {
    // 3s eccentric -> 1s bottom pause -> 1s concentric -> 0.6s top rest = 5600ms
    const midEcc = evaluatePosePhase(1500, { tempo: '3-1-1', tempoStart: 'eccentric' });
    expect(midEcc.t).toBeCloseTo(0.5, 2);
    expect(midEcc.stageLabel).toContain('慢离心下放');

    const inPause = evaluatePosePhase(3500, { tempo: '3-1-1', tempoStart: 'eccentric' });
    expect(inPause.t).toBe(1);
    expect(inPause.stageLabel).toContain('停顿');

    const midCon = evaluatePosePhase(4500, { tempo: '3-1-1', tempoStart: 'eccentric' });
    expect(midCon.t).toBeCloseTo(0.5, 2);
    expect(midCon.stageLabel).toContain('发力');
  });

  it('animates 1.5-rep technique through 0 -> 1 -> 0.5 -> 1 -> 0', () => {
    const opts = {
      tempo: '2-0-1',
      tempoStart: 'eccentric' as const,
      technique: '1.5-rep' as const,
    };
    const atBottom = evaluatePosePhase(2000, opts);
    expect(atBottom.t).toBe(1);

    // halfUp = 700ms (2000..2700), halfDown = 1100ms (2700..3800)
    const atHalf = evaluatePosePhase(2700, opts);
    expect(atHalf.t).toBeCloseTo(0.5, 2);

    const atSecondBottom = evaluatePosePhase(3800, opts);
    expect(atSecondBottom.t).toBeCloseTo(1, 2);
  });

  it('holds at t=1 during rehab holdSecPerRep phase', () => {
    // enter 800ms, hold visual min(5,4)=4000ms
    const holding = evaluatePosePhase(2500, { holdSecPerRep: 5 });
    expect(holding.t).toBe(1);
    expect(holding.stageLabel).toBe('保持 5s');
  });

  it('scales elapsed time by 0.5x in slow-motion mode', () => {
    const normal = evaluatePosePhase(1500, { tempo: '3-1-1', speed: 1 });
    const slow = evaluatePosePhase(3000, { tempo: '3-1-1', speed: 0.5 });
    expect(slow.t).toBeCloseTo(normal.t, 4);
  });
});
