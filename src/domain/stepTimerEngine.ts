import {
  evaluateBreathPhase,
  shouldTriggerFiveSecondsCue,
  shouldTriggerHoldLastRepsCue,
} from './flowGuidance';

export type StepTimerStatus = 'idle' | 'prep' | 'running' | 'paused' | 'switch-side' | 'done';

export interface BreathGuideState {
  phase: 'inhale' | 'exhale';
  /** 当前呼吸阶段总时长（秒）：吸气 4s，呼气 6s，用于 CSS 线性动画 */
  phaseDurationSec: number;
  /** 每次进入新吸/呼阶段或暂停/切后台恢复时递增，用于重置纯 CSS 进度条动画 */
  cycleKey: number;
  /** 本次动画启动时当前呼吸阶段已走过的毫秒数（供 CSS 负 animationDelay 精准续接） */
  animOffsetMs: number;
  secLeft: number;
}

export interface StepTimerConfig {
  mode: 'timed' | 'hold';
  durationSec: number;
  holdSecPerRep: number;
  targetReps: number;
  perSide: boolean;
  enableBreathGuide: boolean;
}

export type StepTimerEvent =
  | { type: 'prep-beat'; count: number }
  | { type: 'start-cue' }
  | { type: 'five-seconds' }
  | { type: 'breath-cue'; phase: 'inhale' | 'exhale' }
  | { type: 'switch-side'; tone: 'timer' | 'rehab' }
  | { type: 'hold-phase'; phase: 'concentric' | 'eccentric' }
  | { type: 'last-reps' }
  | { type: 'complete' };

export interface StepTimerEngineState {
  status: StepTimerStatus;
  side: 1 | 2;
  phaseStartMs: number;
  phaseEndMs: number;
  lastTickMs: number;
  pausedAtMs: number;
  pausedRemainingMs: number;
  prepSecLeft: number;
  switchSecLeft: number;
  remainingSec: number;
  totalSec: number;
  lastSpokenPrep: number;
  lastBreathPhase: '' | 'inhale' | 'exhale';
  breathCycleKey: number;
  fiveSecCueFired: boolean;
  holdPhase: 'hold' | 'relax';
  holdRepsDone: number;
  holdSecLeft: number;
  breath: BreathGuideState | null;
}

export interface StepTimerTransition {
  state: StepTimerEngineState;
  events: StepTimerEvent[];
}

export const STEP_TIMER_PREP_SEC = 3;
export const STEP_TIMER_SWITCH_SIDE_SEC = 5;
export const STEP_TIMER_HOLD_RELAX_SEC = 2;

export function createIdleStepTimerState(config: StepTimerConfig): StepTimerEngineState {
  return {
    status: 'idle',
    side: 1,
    phaseStartMs: 0,
    phaseEndMs: 0,
    lastTickMs: 0,
    pausedAtMs: 0,
    pausedRemainingMs: 0,
    prepSecLeft: STEP_TIMER_PREP_SEC,
    switchSecLeft: STEP_TIMER_SWITCH_SIDE_SEC,
    remainingSec: config.durationSec,
    totalSec: config.durationSec,
    lastSpokenPrep: -1,
    lastBreathPhase: '',
    breathCycleKey: 0,
    fiveSecCueFired: false,
    holdPhase: 'hold',
    holdRepsDone: 0,
    holdSecLeft: config.holdSecPerRep,
    breath: null,
  };
}

export function startStepTimer(config: StepTimerConfig, nowMs: number): StepTimerTransition {
  const base = createIdleStepTimerState(config);
  return {
    state: {
      ...base,
      status: 'prep',
      phaseStartMs: nowMs,
      phaseEndMs: nowMs + STEP_TIMER_PREP_SEC * 1000,
      lastSpokenPrep: STEP_TIMER_PREP_SEC,
      prepSecLeft: STEP_TIMER_PREP_SEC,
    },
    events: [{ type: 'prep-beat', count: STEP_TIMER_PREP_SEC }],
  };
}

function enterRunning(
  state: StepTimerEngineState,
  config: StepTimerConfig,
  forSide: 1 | 2,
  nowMs: number,
): StepTimerTransition {
  if (config.mode === 'timed') {
    const nextCycleKey = state.breathCycleKey + 1;
    const initialBreath: BreathGuideState | null = config.enableBreathGuide
      ? {
          phase: 'inhale',
          phaseDurationSec: 4,
          cycleKey: nextCycleKey,
          animOffsetMs: 0,
          secLeft: 4,
        }
      : null;
    return {
      state: {
        ...state,
        status: 'running',
        side: forSide,
        phaseStartMs: nowMs,
        phaseEndMs: nowMs + config.durationSec * 1000,
        lastTickMs: nowMs,
        pausedAtMs: 0,
        pausedRemainingMs: 0,
        totalSec: config.durationSec,
        remainingSec: config.durationSec,
        // 预置首段呼吸为 'inhale'，避免刚进入 running 时与 playStartCue 同帧叠音
        lastBreathPhase: 'inhale',
        breathCycleKey: nextCycleKey,
        fiveSecCueFired: false,
        breath: initialBreath,
      },
      events: [{ type: 'start-cue' }],
    };
  }

  return {
    state: {
      ...state,
      status: 'running',
      side: forSide,
      phaseStartMs: nowMs,
      phaseEndMs: nowMs + config.holdSecPerRep * 1000,
      lastTickMs: nowMs,
      pausedAtMs: 0,
      pausedRemainingMs: 0,
      lastBreathPhase: '',
      fiveSecCueFired: false,
      holdPhase: 'hold',
      holdRepsDone: 0,
      holdSecLeft: config.holdSecPerRep,
      breath: null,
    },
    events: [{ type: 'start-cue' }],
  };
}

export function skipStepTimerWait(
  state: StepTimerEngineState,
  config: StepTimerConfig,
  nowMs: number,
): StepTimerTransition {
  if (state.status === 'prep') {
    return enterRunning(state, config, 1, nowMs);
  }
  if (state.status === 'switch-side') {
    return enterRunning(state, config, 2, nowMs);
  }
  return { state, events: [] };
}

export function pauseStepTimer(
  state: StepTimerEngineState,
  nowMs: number,
): StepTimerEngineState {
  if (state.status !== 'running') return state;
  return {
    ...state,
    status: 'paused',
    pausedAtMs: nowMs,
    pausedRemainingMs: Math.max(200, state.phaseEndMs - nowMs),
  };
}

function computeBreathOffsetMs(elapsedSec: number, phase: 'inhale' | 'exhale'): number {
  const cycleSec = 10;
  const inCycle = ((elapsedSec % cycleSec) + cycleSec) % cycleSec;
  if (phase === 'inhale') {
    return Math.min(4000, Math.max(0, Math.round(inCycle * 1000)));
  }
  return Math.min(6000, Math.max(0, Math.round((inCycle - 4) * 1000)));
}

export function resumeStepTimer(
  state: StepTimerEngineState,
  nowMs: number,
): StepTimerEngineState {
  if (state.status !== 'paused') return state;
  const shiftedPhaseStartMs =
    state.pausedAtMs > 0
      ? state.phaseStartMs + Math.max(0, nowMs - state.pausedAtMs)
      : state.phaseStartMs;

  let nextBreath = state.breath;
  let breathCycleKey = state.breathCycleKey;
  if (state.breath) {
    const elapsedSec = Math.max(0, (nowMs - shiftedPhaseStartMs) / 1000);
    const evalBreath = evaluateBreathPhase(elapsedSec, 4, 6);
    breathCycleKey += 1;
    nextBreath = {
      phase: evalBreath.phase,
      phaseDurationSec: evalBreath.phase === 'inhale' ? 4 : 6,
      cycleKey: breathCycleKey,
      animOffsetMs: computeBreathOffsetMs(elapsedSec, evalBreath.phase),
      secLeft: evalBreath.secLeft,
    };
  }

  return {
    ...state,
    status: 'running',
    phaseStartMs: shiftedPhaseStartMs,
    phaseEndMs: nowMs + state.pausedRemainingMs,
    lastTickMs: nowMs,
    pausedAtMs: 0,
    breathCycleKey,
    breath: nextBreath,
  };
}

export function adjustStepTimerSec(
  state: StepTimerEngineState,
  config: StepTimerConfig,
  deltaSec: number,
  nowMs: number,
): StepTimerEngineState {
  if (config.mode !== 'timed') return state;
  if (state.status !== 'running' && state.status !== 'paused') return state;

  const currentRemMs =
    state.status === 'running'
      ? Math.max(0, state.phaseEndMs - nowMs)
      : state.pausedRemainingMs;
  const nextRemMs =
    deltaSec < 0
      ? Math.max(1000, Math.min(currentRemMs, currentRemMs + deltaSec * 1000))
      : Math.max(5000, currentRemMs + deltaSec * 1000);
  const nextRemSec = Math.ceil(nextRemMs / 1000);
  const nextTotalSec = Math.max(state.totalSec, nextRemSec);
  const fiveSecCueFired = nextRemSec > 5 ? false : state.fiveSecCueFired;

  if (state.status === 'running') {
    return {
      ...state,
      phaseEndMs: nowMs + nextRemMs,
      totalSec: nextTotalSec,
      remainingSec: nextRemSec,
      fiveSecCueFired,
    };
  }

  return {
    ...state,
    pausedRemainingMs: nextRemMs,
    totalSec: nextTotalSec,
    remainingSec: nextRemSec,
    fiveSecCueFired,
  };
}

export function tickStepTimer(
  state: StepTimerEngineState,
  config: StepTimerConfig,
  nowMs: number,
): StepTimerTransition {
  if (state.status !== 'prep' && state.status !== 'running' && state.status !== 'switch-side') {
    return { state, events: [] };
  }

  if (state.status === 'prep') {
    const rem = Math.max(0, Math.ceil((state.phaseEndMs - nowMs) / 1000));
    if (rem <= 0) {
      return enterRunning(state, config, 1, nowMs);
    }
    const events: StepTimerEvent[] = [];
    let lastSpokenPrep = state.lastSpokenPrep;
    if (rem < state.lastSpokenPrep) {
      lastSpokenPrep = rem;
      events.push({ type: 'prep-beat', count: rem });
    }
    if (rem === state.prepSecLeft && lastSpokenPrep === state.lastSpokenPrep) {
      return { state, events: [] };
    }
    return {
      state: { ...state, prepSecLeft: rem, lastSpokenPrep },
      events,
    };
  }

  if (state.status === 'switch-side') {
    const rem = Math.max(0, Math.ceil((state.phaseEndMs - nowMs) / 1000));
    if (rem <= 0) {
      return enterRunning(state, config, 2, nowMs);
    }
    const events: StepTimerEvent[] = [];
    let lastSpokenPrep = state.lastSpokenPrep;
    if (rem <= 3 && rem < state.lastSpokenPrep) {
      lastSpokenPrep = rem;
      events.push({ type: 'prep-beat', count: rem });
    }
    if (rem === state.switchSecLeft && lastSpokenPrep === state.lastSpokenPrep) {
      return { state, events: [] };
    }
    return {
      state: { ...state, switchSecLeft: rem, lastSpokenPrep },
      events,
    };
  }

  // status === 'running'
  if (config.mode === 'timed') {
    const remMs = Math.max(0, state.phaseEndMs - nowMs);
    if (remMs <= 0) {
      if (config.perSide && state.side === 1) {
        return {
          state: {
            ...state,
            status: 'switch-side',
            phaseStartMs: nowMs,
            phaseEndMs: nowMs + STEP_TIMER_SWITCH_SIDE_SEC * 1000,
            lastSpokenPrep: STEP_TIMER_SWITCH_SIDE_SEC + 1,
            switchSecLeft: STEP_TIMER_SWITCH_SIDE_SEC,
            remainingSec: 0,
            breath: null,
          },
          events: [{ type: 'switch-side', tone: 'timer' }],
        };
      }
      return {
        state: {
          ...state,
          status: 'done',
          remainingSec: 0,
          breath: null,
        },
        events: [{ type: 'complete' }],
      };
    }

    const rem = Math.ceil(remMs / 1000);
    const events: StepTimerEvent[] = [];
    let fiveSecCueFired = state.fiveSecCueFired;
    const firedFiveSecNow = shouldTriggerFiveSecondsCue(state.totalSec, rem, fiveSecCueFired);
    if (firedFiveSecNow) {
      fiveSecCueFired = true;
      events.push({ type: 'five-seconds' });
    }

    let nextBreath = state.breath;
    let lastBreathPhase = state.lastBreathPhase;
    let breathCycleKey = state.breathCycleKey;
    let breathChanged = false;

    if (config.enableBreathGuide) {
      const elapsedSec = Math.max(0, (nowMs - state.phaseStartMs) / 1000);
      const evalBreath = evaluateBreathPhase(elapsedSec, 4, 6);
      const phaseSwitched = lastBreathPhase !== evalBreath.phase;
      const backgroundJumped = state.lastTickMs > 0 && nowMs - state.lastTickMs > 1500;
      if (phaseSwitched) {
        lastBreathPhase = evalBreath.phase;
        breathCycleKey += 1;
        if (!firedFiveSecNow) {
          events.push({ type: 'breath-cue', phase: evalBreath.phase });
        }
      } else if (backgroundJumped) {
        breathCycleKey += 1;
      }
      // 仅在呼吸相位、剩余秒数或后台大幅跳时变化时更新 breath 引用（1Hz 而非 8.3Hz，进度条交由 CSS 动画）
      if (
        !state.breath ||
        state.breath.phase !== evalBreath.phase ||
        state.breath.secLeft !== evalBreath.secLeft ||
        phaseSwitched ||
        backgroundJumped
      ) {
        const animOffsetMs =
          phaseSwitched || backgroundJumped || !state.breath
            ? computeBreathOffsetMs(elapsedSec, evalBreath.phase)
            : state.breath.animOffsetMs;
        nextBreath = {
          phase: evalBreath.phase,
          phaseDurationSec: evalBreath.phase === 'inhale' ? 4 : 6,
          cycleKey: breathCycleKey,
          animOffsetMs,
          secLeft: evalBreath.secLeft,
        };
        breathChanged = true;
      }
    } else if (state.breath !== null) {
      nextBreath = null;
      breathChanged = true;
    }

    if (
      rem === state.remainingSec &&
      fiveSecCueFired === state.fiveSecCueFired &&
      !breathChanged &&
      events.length === 0
    ) {
      return { state, events: [] };
    }

    return {
      state: {
        ...state,
        lastTickMs: nowMs,
        remainingSec: rem,
        fiveSecCueFired,
        lastBreathPhase,
        breathCycleKey,
        breath: nextBreath,
      },
      events,
    };
  }

  // Hold-Rep 模式（每次保持 holdSecPerRep 秒 + 放松 2 秒，自动累计次数）
  const remMs = Math.max(0, state.phaseEndMs - nowMs);
  if (remMs > 0) {
    const rem = Math.ceil(remMs / 1000);
    if (rem === state.holdSecLeft) {
      return { state, events: [] };
    }
    return {
      state: { ...state, holdSecLeft: rem },
      events: [],
    };
  }

  if (state.holdPhase === 'hold') {
    const nextDone = state.holdRepsDone + 1;
    if (nextDone >= config.targetReps) {
      if (config.perSide && state.side === 1) {
        return {
          state: {
            ...state,
            status: 'switch-side',
            holdRepsDone: nextDone,
            phaseStartMs: nowMs,
            phaseEndMs: nowMs + STEP_TIMER_SWITCH_SIDE_SEC * 1000,
            lastSpokenPrep: STEP_TIMER_SWITCH_SIDE_SEC + 1,
            switchSecLeft: STEP_TIMER_SWITCH_SIDE_SEC,
          },
          events: [{ type: 'switch-side', tone: 'rehab' }],
        };
      }
      return {
        state: {
          ...state,
          status: 'done',
          holdRepsDone: nextDone,
          holdSecLeft: 0,
        },
        events: [{ type: 'complete' }],
      };
    }

    const relaxDurMs = STEP_TIMER_HOLD_RELAX_SEC * 1000;
    const candidateEnd = state.phaseEndMs + relaxDurMs;
    const nextEndMs = candidateEnd > nowMs + 50 ? candidateEnd : nowMs + relaxDurMs;
    const events: StepTimerEvent[] = shouldTriggerHoldLastRepsCue(config.targetReps, nextDone)
      ? [{ type: 'last-reps' }]
      : [{ type: 'hold-phase', phase: 'eccentric' }];
    return {
      state: {
        ...state,
        holdRepsDone: nextDone,
        holdPhase: 'relax',
        phaseEndMs: nextEndMs,
        holdSecLeft: STEP_TIMER_HOLD_RELAX_SEC,
      },
      events,
    };
  }

  // holdPhase === 'relax' -> 进入下一轮 hold
  const holdDurMs = config.holdSecPerRep * 1000;
  const candidateEnd = state.phaseEndMs + holdDurMs;
  const nextEndMs = candidateEnd > nowMs + 50 ? candidateEnd : nowMs + holdDurMs;
  return {
    state: {
      ...state,
      holdPhase: 'hold',
      phaseEndMs: nextEndMs,
      holdSecLeft: config.holdSecPerRep,
    },
    events: [{ type: 'hold-phase', phase: 'concentric' }],
  };
}

export function getStepTimerVisualPhase(
  status: StepTimerStatus,
  mode: 'timed' | 'hold',
  holdPhase: 'hold' | 'relax',
): 'idle' | 'start' | 'peak' {
  if (status === 'running') {
    return mode === 'hold' ? (holdPhase === 'hold' ? 'peak' : 'start') : 'peak';
  }
  if (status === 'prep' || status === 'switch-side') {
    return 'start';
  }
  return 'idle';
}
