import { describe, expect, it } from 'vitest';
import {
  buildTempoSegments,
  getAlternatingSideLabel,
  getMetronomeVisualPhase,
  pauseMetronomeEngine,
  rescaleMetronomeSpeed,
  resolveSwitchSideSec,
  resumeMetronomeEngine,
  shouldAutoStartMetronome,
  skipMetronomeWait,
  startMetronomeEngine,
  tickMetronomeEngine,
  triggerManualSideSwitch,
  type MetronomeConfig,
  type MetronomeEngineState,
  type MetronomeEvent,
} from '../metronomeEngine';

/** 推进给定毫秒数（按 100ms 步进模拟真实定时器），收集所有触发事件 */
function advanceMs(
  state: MetronomeEngineState,
  config: MetronomeConfig,
  startMs: number,
  durationMs: number,
): { state: MetronomeEngineState; events: MetronomeEvent[]; nowMs: number } {
  let cur = state;
  let now = startMs;
  const events: MetronomeEvent[] = [];
  const end = startMs + durationMs;
  while (now < end) {
    now += 100;
    const res = tickMetronomeEngine(cur, config, now);
    cur = res.state;
    if (res.events.length > 0) events.push(...res.events);
  }
  return { state: cur, events, nowMs: now };
}

describe('domain/metronomeEngine', () => {
  it('resolves switch-side buffer duration by loadMode (bodyweight 4s, weighted 8s)', () => {
    expect(resolveSwitchSideSec('bodyweight')).toBe(4);
    expect(resolveSwitchSideSec('single')).toBe(8);
    expect(resolveSwitchSideSec('pair')).toBe(8);
  });

  it('auto-starts only when the current exercise has already been manually armed', () => {
    expect(shouldAutoStartMetronome(null, '0-b-stance-rdl')).toBe(false);
    expect(shouldAutoStartMetronome('0-b-stance-rdl', '0-b-stance-rdl')).toBe(true);
    expect(shouldAutoStartMetronome('0-b-stance-rdl', '1-db-reverse-lunge')).toBe(false);
  });

  it('total mode: runs 3-2-1 prep, emits last-reps at 3 remaining (>=6 target), and stops at done', () => {
    const config: MetronomeConfig = {
      tempo: '2-0-1',
      tempoStart: 'eccentric',
      targetReps: 6,
      repUnit: 'total',
      toFailure: false,
      switchSideSec: 4,
    };

    const t0 = 10_000;
    const started = startMetronomeEngine(config, t0);
    expect(started.state.status).toBe('prep');
    expect(started.events).toEqual([{ type: 'prep-beat', count: 3 }]);

    // 3s prep -> enters rep 1 eccentric
    const afterPrep = advanceMs(started.state, config, t0, 3000);
    expect(afterPrep.state.status).toBe('running');
    expect(afterPrep.state.phase).toBe('eccentric');
    expect(afterPrep.events).toEqual([
      { type: 'prep-beat', count: 2 },
      { type: 'prep-beat', count: 1 },
      { type: 'phase', phase: 'eccentric' },
    ]);

    // 6 reps * 3s = 18s
    const afterAll = advanceMs(afterPrep.state, config, afterPrep.nowMs, 18_000);
    expect(afterAll.state.status).toBe('done');
    expect(afterAll.state.currentRep).toBe(6);
    expect(afterAll.events.filter((e) => e.type === 'last-reps')).toEqual([
      { type: 'last-reps', remaining: 3 },
    ]);
    expect(afterAll.events.filter((e) => e.type === 'set-complete')).toEqual([
      { type: 'set-complete' },
    ]);
  });

  it('does not emit last-reps for short sets (targetReps < 6)', () => {
    const config: MetronomeConfig = {
      tempo: '1-0-1',
      tempoStart: 'concentric',
      targetReps: 4,
      repUnit: 'total',
      toFailure: false,
      switchSideSec: 4,
    };
    const t0 = 0;
    const started = startMetronomeEngine(config, t0);
    const skipped = skipMetronomeWait(started.state, t0);
    const afterAll = advanceMs(skipped.state, config, t0, 8000);
    expect(afterAll.state.status).toBe('done');
    expect(afterAll.events.some((e) => e.type === 'last-reps')).toBe(false);
    expect(afterAll.events.some((e) => e.type === 'set-complete')).toBe(true);
  });

  it('per-side mode (bird-dog 4s bodyweight & bulgarian 8s weighted): switches side, counts down, and finishes side 2', () => {
    const bodyweightCfg: MetronomeConfig = {
      tempo: '2-0-1',
      tempoStart: 'concentric',
      targetReps: 2,
      repUnit: 'per-side',
      toFailure: false,
      switchSideSec: resolveSwitchSideSec('bodyweight'),
    };

    const t0 = 1000;
    const s0 = skipMetronomeWait(startMetronomeEngine(bodyweightCfg, t0).state, t0);
    // Side 1: 2 reps * 3s = 6s
    const afterSide1 = advanceMs(s0.state, bodyweightCfg, t0, 6000);
    expect(afterSide1.state.status).toBe('switch-side');
    expect(afterSide1.state.side).toBe(1);
    expect(afterSide1.state.switchSecLeft).toBe(4);
    expect(afterSide1.events.some((e) => e.type === 'switch-side')).toBe(true);

    // 4s switch buffer -> 3,2,1 prep beats then side 2 starts
    const afterSwitch = advanceMs(afterSide1.state, bodyweightCfg, afterSide1.nowMs, 4000);
    expect(afterSwitch.state.status).toBe('running');
    expect(afterSwitch.state.side).toBe(2);
    expect(afterSwitch.state.currentRep).toBe(0);
    expect(afterSwitch.events.filter((e) => e.type === 'prep-beat')).toEqual([
      { type: 'prep-beat', count: 3 },
      { type: 'prep-beat', count: 2 },
      { type: 'prep-beat', count: 1 },
    ]);

    // Side 2: 2 reps * 3s = 6s -> done
    const afterSide2 = advanceMs(afterSwitch.state, bodyweightCfg, afterSwitch.nowMs, 6000);
    expect(afterSide2.state.status).toBe('done');
    expect(afterSide2.state.side).toBe(2);
    expect(afterSide2.state.currentRep).toBe(2);
    expect(afterSide2.events.some((e) => e.type === 'set-complete')).toBe(true);

    // Weighted unilateral: 8s switch buffer + pause/resume + skipWait
    const weightedCfg: MetronomeConfig = {
      tempo: '2-0-1',
      tempoStart: 'eccentric',
      targetReps: 1,
      repUnit: 'per-side',
      toFailure: false,
      switchSideSec: resolveSwitchSideSec('pair'),
    };
    const w0 = skipMetronomeWait(startMetronomeEngine(weightedCfg, 0).state, 0);
    const wSwitch = advanceMs(w0.state, weightedCfg, 0, 3000);
    expect(wSwitch.state.status).toBe('switch-side');
    expect(wSwitch.state.switchSecLeft).toBe(8);

    // Advance 2s -> 6s left, pause for 5s, resume -> still 6s left
    const wMid = advanceMs(wSwitch.state, weightedCfg, wSwitch.nowMs, 2000);
    expect(wMid.state.switchSecLeft).toBe(6);
    const paused = pauseMetronomeEngine(wMid.state, wMid.nowMs);
    expect(paused.status).toBe('paused');
    expect(paused.pausedFrom).toBe('switch-side');

    const resumed = resumeMetronomeEngine(paused, wMid.nowMs + 5000);
    expect(resumed.status).toBe('switch-side');
    const afterSkip = skipMetronomeWait(resumed, wMid.nowMs + 5000);
    expect(afterSkip.state.status).toBe('running');
    expect(afterSkip.state.side).toBe(2);
    expect(afterSkip.state.currentRep).toBe(0);
  });

  it('alternating mode (archer-pushup): alternates 左/右 labels per rep and finishes without side-switch', () => {
    const config: MetronomeConfig = {
      tempo: '1-0-1',
      tempoStart: 'eccentric',
      targetReps: 4,
      repUnit: 'alternating',
      toFailure: false,
      switchSideSec: 4,
    };

    const s0 = skipMetronomeWait(startMetronomeEngine(config, 0).state, 0);
    expect(getAlternatingSideLabel(config.repUnit, s0.state.currentRep, s0.state.status)).toBe('左');

    const afterRep1 = advanceMs(s0.state, config, 0, 2000);
    expect(afterRep1.state.currentRep).toBe(1);
    expect(
      getAlternatingSideLabel(config.repUnit, afterRep1.state.currentRep, afterRep1.state.status),
    ).toBe('右');

    const afterAll = advanceMs(afterRep1.state, config, afterRep1.nowMs, 6000);
    expect(afterAll.state.status).toBe('done');
    expect(afterAll.events.some((e) => e.type === 'switch-side')).toBe(false);
    expect(
      getAlternatingSideLabel(config.repUnit, afterAll.state.currentRep, afterAll.state.status),
    ).toBeNull();
  });

  it('toFailure mode (db-lateral-raise): skips last-reps, emits target-reached once, and keeps counting up', () => {
    const config: MetronomeConfig = {
      tempo: '1-0-1',
      tempoStart: 'concentric',
      targetReps: 6,
      repUnit: 'total',
      toFailure: true,
      switchSideSec: 4,
    };

    const s0 = skipMetronomeWait(startMetronomeEngine(config, 0).state, 0);
    // Run 8 reps (16s): should reach 6 -> target-reached once -> continue to 8
    const after8 = advanceMs(s0.state, config, 0, 16_000);
    expect(after8.state.status).toBe('running');
    expect(after8.state.currentRep).toBe(8);
    expect(after8.state.targetReached).toBe(true);
    expect(after8.events.some((e) => e.type === 'last-reps')).toBe(false);
    expect(after8.events.some((e) => e.type === 'set-complete')).toBe(false);
    expect(after8.events.filter((e) => e.type === 'target-reached')).toEqual([
      { type: 'target-reached', rep: 6 },
    ]);
  });

  it('places bottom-pause-2s after eccentric for concentric-start exercises (kneeling-db-ohp) and handles per-side + toFailure symmetrically', () => {
    const ohpSegs = buildTempoSegments('4-2-1', 'concentric', 'bottom-pause-2s');
    expect(ohpSegs.map((s) => `${s.phase}:${s.duration}`)).toEqual([
      'concentric:1',
      'eccentric:4',
      'pause:2',
    ]);

    const config: MetronomeConfig = {
      tempo: '1-0-1',
      tempoStart: 'eccentric',
      targetReps: 3,
      repUnit: 'per-side',
      toFailure: true,
      switchSideSec: 4,
    };
    const s0 = skipMetronomeWait(startMetronomeEngine(config, 0).state, 0);
    const after5 = advanceMs(s0.state, config, 0, 10_000);
    expect(after5.state.side).toBe(1);
    expect(after5.state.status).toBe('running');
    expect(after5.state.currentRep).toBe(5);
    expect(after5.events.some((e) => e.type === 'switch-side')).toBe(false);
    expect(after5.events.filter((e) => e.type === 'target-reached')).toEqual([
      { type: 'target-reached', rep: 3 },
    ]);

    const switched = triggerManualSideSwitch(after5.state, config, after5.nowMs);
    expect(switched.state.status).toBe('switch-side');
    expect(switched.events).toEqual([{ type: 'switch-side' }]);
  });

  it('maps metronome status & phase to two-panel visualPhase accurately', () => {
    // Non-running states
    expect(getMetronomeVisualPhase('idle', 'idle', 'eccentric')).toBe('idle');
    expect(getMetronomeVisualPhase('paused', 'eccentric', 'eccentric')).toBe('idle');
    expect(getMetronomeVisualPhase('switch-side', 'idle', 'eccentric')).toBe('idle');
    expect(getMetronomeVisualPhase('done', 'idle', 'eccentric')).toBe('idle');
    expect(getMetronomeVisualPhase('prep', 'idle', 'eccentric')).toBe('start');
    expect(getMetronomeVisualPhase('prep', 'idle', 'concentric')).toBe('start');

    // Eccentric-start exercise (e.g. pushup, squat): eccentric & pause -> peak, concentric -> start
    expect(getMetronomeVisualPhase('running', 'eccentric', 'eccentric')).toBe('peak');
    expect(getMetronomeVisualPhase('running', 'pause', 'eccentric')).toBe('peak');
    expect(getMetronomeVisualPhase('running', 'concentric', 'eccentric')).toBe('start');

    // Concentric-start exercise (e.g. pullup, lateral raise): concentric & pause -> peak, eccentric -> start
    expect(getMetronomeVisualPhase('running', 'concentric', 'concentric')).toBe('peak');
    expect(getMetronomeVisualPhase('running', 'pause', 'concentric')).toBe('peak');
    expect(getMetronomeVisualPhase('running', 'eccentric', 'concentric')).toBe('start');

    // Concentric-start with bottom-pause-2s (e.g. kneeling-db-ohp): pause is at bottom/start
    expect(
      getMetronomeVisualPhase('running', 'pause', 'concentric', 'bottom-pause-2s'),
    ).toBe('start');
    expect(
      getMetronomeVisualPhase('running', 'concentric', 'concentric', 'bottom-pause-2s'),
    ).toBe('peak');
    expect(
      getMetronomeVisualPhase('running', 'eccentric', 'concentric', 'bottom-pause-2s'),
    ).toBe('start');
  });

  it('scales rep durations via speed multiplier, rescales smoothly mid-phase, and applies custom phaseLabels', () => {
    const fastCfg: MetronomeConfig = {
      tempo: '2-1-1',
      tempoStart: 'eccentric',
      targetReps: 2,
      repUnit: 'total',
      toFailure: false,
      switchSideSec: 4,
      speed: 1.25,
      phaseLabels: {
        eccentric: '慢落还原',
        pause: '顶峰停留',
        concentric: '慢起提踵',
      },
    };
    const segs = buildTempoSegments(
      fastCfg.tempo,
      fastCfg.tempoStart,
      undefined,
      fastCfg.phaseLabels,
    );
    expect(segs.map((s) => `${s.phase}:${s.label}:${s.duration}`)).toEqual([
      'eccentric:慢落还原:2',
      'pause:顶峰停留:1',
      'concentric:慢起提踵:1',
    ]);

    // Running at 1.25x finishes 2 reps (8 base sec / 1.25 = 6.4s)
    const fastStart = skipMetronomeWait(startMetronomeEngine(fastCfg, 0).state, 0, fastCfg.speed);
    const fastDone = advanceMs(fastStart.state, fastCfg, 0, 6500);
    expect(fastDone.state.status).toBe('done');
    expect(fastDone.state.currentRep).toBe(2);

    // Start at 1x (4s per rep: 2s ecc + 1s pause + 1s conc), advance 1s into 2s eccentric (50% done)
    const baseCfg: MetronomeConfig = {
      ...fastCfg,
      speed: 1,
    };
    const s0 = skipMetronomeWait(startMetronomeEngine(baseCfg, 0).state, 0);
    const mid = advanceMs(s0.state, baseCfg, 0, 1000);
    expect(mid.state.phase).toBe('eccentric');

    // Rescale to 0.75x (slower: 2 / 0.75 = 2.667s total; 50% remaining ~ 1333ms)
    const rescaled = rescaleMetronomeSpeed(mid.state, 1, 0.75, mid.nowMs);
    expect(rescaled.phaseEndMs - mid.nowMs).toBeCloseTo(1333, -1);
  });
});
