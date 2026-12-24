import { describe, expect, it } from 'vitest';
import {
  adjustStepTimerSec,
  createIdleStepTimerState,
  getStepTimerVisualPhase,
  pauseStepTimer,
  resumeStepTimer,
  skipStepTimerWait,
  startStepTimer,
  tickStepTimer,
  type StepTimerConfig,
  type StepTimerEngineState,
  type StepTimerEvent,
} from '../stepTimerEngine';

function advanceMs(
  state: StepTimerEngineState,
  config: StepTimerConfig,
  startMs: number,
  durationMs: number,
  stepMs = 100,
): { state: StepTimerEngineState; events: StepTimerEvent[]; nowMs: number } {
  let cur = state;
  let now = startMs;
  const events: StepTimerEvent[] = [];
  const end = startMs + durationMs;
  while (now < end) {
    now += stepMs;
    const res = tickStepTimer(cur, config, now);
    cur = res.state;
    if (res.events.length > 0) events.push(...res.events);
  }
  return { state: cur, events, nowMs: now };
}

describe('domain/stepTimerEngine', () => {
  it('timed mode with 4-6 breath guide: runs prep, emits 1Hz breath updates with cycleKey, five-seconds, and returns identical ref when unchanged', () => {
    const config: StepTimerConfig = {
      mode: 'timed',
      durationSec: 20,
      holdSecPerRep: 5,
      targetReps: 10,
      perSide: false,
      enableBreathGuide: true,
    };

    const t0 = 10_000;
    const started = startStepTimer(config, t0);
    expect(started.state.status).toBe('prep');
    expect(started.events).toEqual([{ type: 'prep-beat', count: 3 }]);

    // After 3s prep -> running with initial inhale (cycleKey 1) and start-cue (no duplicate breath-cue)
    const afterPrep = advanceMs(started.state, config, t0, 3000);
    expect(afterPrep.state.status).toBe('running');
    expect(afterPrep.state.breath).toEqual({
      phase: 'inhale',
      phaseDurationSec: 4,
      cycleKey: 1,
      animOffsetMs: 0,
      secLeft: 4,
    });
    expect(afterPrep.events).toEqual([
      { type: 'prep-beat', count: 2 },
      { type: 'prep-beat', count: 1 },
      { type: 'start-cue' },
    ]);

    // Sub-second tick (100ms later) must return identical state reference (1Hz updates, not 8.3fps)
    const tick100 = tickStepTimer(afterPrep.state, config, afterPrep.nowMs + 100);
    expect(tick100.state).toBe(afterPrep.state);
    expect(tick100.events).toEqual([]);

    // At 4s elapsed -> transitions to exhale (6s, cycleKey 2)
    const at4s = advanceMs(afterPrep.state, config, afterPrep.nowMs, 4000);
    expect(at4s.state.breath?.phase).toBe('exhale');
    expect(at4s.state.breath?.phaseDurationSec).toBe(6);
    expect(at4s.state.breath?.cycleKey).toBe(2);
    expect(at4s.events).toEqual([{ type: 'breath-cue', phase: 'exhale' }]);

    // Run remaining 16s -> five-seconds cue + complete
    const finished = advanceMs(at4s.state, config, at4s.nowMs, 16_000);
    expect(finished.state.status).toBe('done');
    expect(finished.state.remainingSec).toBe(0);
    expect(finished.state.breath).toBeNull();
    expect(finished.events.some((e) => e.type === 'five-seconds')).toBe(true);
    expect(finished.events.some((e) => e.type === 'complete')).toBe(true);
  });

  it('supports pause/resume and -10s/+10s adjust while running or paused', () => {
    const config: StepTimerConfig = {
      mode: 'timed',
      durationSec: 20,
      holdSecPerRep: 5,
      targetReps: 10,
      perSide: false,
      enableBreathGuide: false,
    };

    const t0 = 0;
    const s0 = skipStepTimerWait(startStepTimer(config, t0).state, config, t0).state;
    // Advance 16s -> 4s remaining (fiveSecCueFired = true)
    const at16 = advanceMs(s0, config, t0, 16_000);
    expect(at16.state.remainingSec).toBe(4);
    expect(at16.state.fiveSecCueFired).toBe(true);

    // +10s while running -> 14s remaining, fiveSecCueFired reset so it can fire again
    const added = adjustStepTimerSec(at16.state, config, 10, at16.nowMs);
    expect(added.remainingSec).toBe(14);
    expect(added.fiveSecCueFired).toBe(false);

    // Pause, -10s -> 4s remaining, wait 5s, resume -> still 4s remaining
    const paused = pauseStepTimer(added, at16.nowMs);
    const subbed = adjustStepTimerSec(paused, config, -10, at16.nowMs + 1000);
    expect(subbed.remainingSec).toBe(4);
    const resumed = resumeStepTimer(subbed, at16.nowMs + 5000);
    expect(resumed.status).toBe('running');
    expect(resumed.phaseEndMs - (at16.nowMs + 5000)).toBe(4000);
  });

  it('handles perSide timed mode with 5s switch-side buffer and visualPhase mapping', () => {
    const config: StepTimerConfig = {
      mode: 'timed',
      durationSec: 5,
      holdSecPerRep: 5,
      targetReps: 5,
      perSide: true,
      enableBreathGuide: false,
    };

    expect(getStepTimerVisualPhase('idle', 'timed', 'hold')).toBe('idle');
    expect(getStepTimerVisualPhase('prep', 'timed', 'hold')).toBe('start');
    expect(getStepTimerVisualPhase('running', 'timed', 'hold')).toBe('peak');

    const s0 = skipStepTimerWait(startStepTimer(config, 0).state, config, 0).state;
    const afterSide1 = advanceMs(s0, config, 0, 5000);
    expect(afterSide1.state.status).toBe('switch-side');
    expect(afterSide1.state.side).toBe(1);
    expect(afterSide1.events).toEqual([{ type: 'switch-side', tone: 'timer' }]);

    const afterSwitch = advanceMs(afterSide1.state, config, afterSide1.nowMs, 5000);
    expect(afterSwitch.state.status).toBe('running');
    expect(afterSwitch.state.side).toBe(2);

    const done = advanceMs(afterSwitch.state, config, afterSwitch.nowMs, 5000);
    expect(done.state.status).toBe('done');
    expect(done.events.some((e) => e.type === 'complete')).toBe(true);
  });

  it('hold-rep mode cycles hold/relax, emits last-reps at 3 remaining, and completes per-side cleanly', () => {
    const config: StepTimerConfig = {
      mode: 'hold',
      durationSec: 0,
      holdSecPerRep: 3,
      targetReps: 6,
      perSide: false,
      enableBreathGuide: false,
    };

    const idle = createIdleStepTimerState(config);
    expect(idle.holdSecLeft).toBe(3);

    const s0 = skipStepTimerWait(startStepTimer(config, 0).state, config, 0).state;
    expect(getStepTimerVisualPhase('running', 'hold', 'hold')).toBe('peak');
    expect(getStepTimerVisualPhase('running', 'hold', 'relax')).toBe('start');

    // 6 holds * 3s + 5 relaxes * 2s = 28s
    const afterAll = advanceMs(s0, config, 0, 28_000);
    expect(afterAll.state.status).toBe('done');
    expect(afterAll.state.holdRepsDone).toBe(6);
    expect(afterAll.events.filter((e) => e.type === 'last-reps')).toHaveLength(1);
    expect(afterAll.events.filter((e) => e.type === 'complete')).toHaveLength(1);
  });

  it('resyncs breath guide animOffsetMs and cycleKey after pause/resume and background tab jump', () => {
    const config: StepTimerConfig = {
      mode: 'timed',
      durationSec: 30,
      holdSecPerRep: 5,
      targetReps: 10,
      perSide: false,
      enableBreathGuide: true,
    };
    const t0 = 10_000;
    const running = skipStepTimerWait(startStepTimer(config, t0).state, config, t0).state;
    // Advance 6s -> 2s into exhale (4s inhale + 2s exhale)
    const at6s = advanceMs(running, config, t0, 6000);
    expect(at6s.state.breath?.phase).toBe('exhale');
    const keyBeforePause = at6s.state.breath!.cycleKey;

    // Pause for 5s then resume -> breath cycleKey increments and animOffsetMs is ~2000ms
    const paused = pauseStepTimer(at6s.state, at6s.nowMs);
    const resumed = resumeStepTimer(paused, at6s.nowMs + 5000);
    expect(resumed.breath?.phase).toBe('exhale');
    expect(resumed.breath?.cycleKey).toBe(keyBeforePause + 1);
    expect(resumed.breath?.animOffsetMs).toBe(2000);

    // Simulate background tab sleep of 2.5s within same exhale phase -> cycleKey increments & animOffsetMs advances
    const woken = tickStepTimer(resumed, config, at6s.nowMs + 5000 + 2500);
    expect(woken.state.breath?.phase).toBe('exhale');
    expect(woken.state.breath?.cycleKey).toBe(keyBeforePause + 2);
    expect(woken.state.breath?.animOffsetMs).toBe(4500);
  });
});
