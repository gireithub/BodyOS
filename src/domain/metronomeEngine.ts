import type { MetronomePhase } from '../core/audioController';
import type { LoadMode, RepUnit, TechniqueKind } from '../types/models';
import { parseTempo } from './compose';

export type MetronomeStatus = 'idle' | 'prep' | 'running' | 'switch-side' | 'paused' | 'done';
export type MetronomePauseOrigin = 'prep' | 'running' | 'switch-side';

export interface MetronomeSegment {
  phase: MetronomePhase;
  duration: number;
  label: string;
}

export interface MetronomeConfig {
  tempo: string;
  tempoStart: 'eccentric' | 'concentric';
  technique?: TechniqueKind;
  targetReps: number;
  repUnit: RepUnit;
  toFailure: boolean;
  switchSideSec: number;
  /** 可选倍速倍率（默认 1，热身/康复跟拍支持 0.75 | 1 | 1.25） */
  speed?: number;
  /** 可选自定义阶段中文标签（热身/康复动作专属提示词） */
  phaseLabels?: Partial<Record<MetronomePhase, string>>;
}

export type MetronomeEvent =
  | { type: 'prep-beat'; count: number }
  | { type: 'phase'; phase: MetronomePhase }
  | { type: 'rep-tick'; rep: number }
  | { type: 'last-reps'; remaining: number }
  | { type: 'switch-side' }
  | { type: 'target-reached'; rep: number }
  | { type: 'set-complete' };

export interface MetronomeEngineState {
  status: MetronomeStatus;
  pausedFrom: MetronomePauseOrigin | null;
  pausedRemainingMs: number;
  currentRep: number;
  side: 1 | 2;
  segIdx: number;
  phaseEndMs: number;
  lastSpokenSec: number;
  targetReached: boolean;
  phase: MetronomePhase | 'idle';
  phaseLabel: string;
  phaseSecLeft: number;
  prepSecLeft: number;
  switchSecLeft: number;
  segments: MetronomeSegment[];
}

export interface MetronomeTransition {
  state: MetronomeEngineState;
  events: MetronomeEvent[];
}

export const METRONOME_PREP_SEC = 3;

const PHASE_LABEL: Record<MetronomePhase, string> = {
  eccentric: '下放',
  pause: '停顿',
  concentric: '发力',
};

export function resolveSwitchSideSec(loadMode: LoadMode): number {
  return loadMode === 'bodyweight' ? 4 : 8;
}

export function buildTempoSegments(
  tempo: string,
  tempoStart: 'eccentric' | 'concentric',
  technique?: TechniqueKind,
  customLabels?: Partial<Record<MetronomePhase, string>>,
): MetronomeSegment[] {
  const labels: Record<MetronomePhase, string> = {
    eccentric: customLabels?.eccentric ?? PHASE_LABEL.eccentric,
    pause: customLabels?.pause ?? PHASE_LABEL.pause,
    concentric: customLabels?.concentric ?? PHASE_LABEL.concentric,
  };
  const [ecc, pause, conc] = parseTempo(tempo);
  let segments: MetronomeSegment[];
  if (tempoStart === 'eccentric') {
    segments = [
      ...(ecc > 0 ? [{ phase: 'eccentric' as const, duration: ecc, label: labels.eccentric }] : []),
      ...(pause > 0 ? [{ phase: 'pause' as const, duration: pause, label: labels.pause }] : []),
      ...(conc > 0 ? [{ phase: 'concentric' as const, duration: conc, label: labels.concentric }] : []),
    ];
  } else if (technique === 'bottom-pause-2s') {
    // 推举类 concentric 起手 + 底部停顿：推起 → 下放回底 → 底部停顿
    segments = [
      ...(conc > 0 ? [{ phase: 'concentric' as const, duration: conc, label: labels.concentric }] : []),
      ...(ecc > 0 ? [{ phase: 'eccentric' as const, duration: ecc, label: labels.eccentric }] : []),
      ...(pause > 0 ? [{ phase: 'pause' as const, duration: pause, label: labels.pause }] : []),
    ];
  } else {
    segments = [
      ...(conc > 0 ? [{ phase: 'concentric' as const, duration: conc, label: labels.concentric }] : []),
      ...(pause > 0 ? [{ phase: 'pause' as const, duration: pause, label: labels.pause }] : []),
      ...(ecc > 0 ? [{ phase: 'eccentric' as const, duration: ecc, label: labels.eccentric }] : []),
    ];
  }

  return segments.length > 0
    ? segments
    : [{ phase: 'eccentric', duration: 2, label: labels.eccentric }];
}

function resolveSpeed(speed?: number): number {
  return speed && Number.isFinite(speed) && speed > 0 ? speed : 1;
}

export function createIdleEngineState(
  config: Pick<
    MetronomeConfig,
    'tempo' | 'tempoStart' | 'technique' | 'switchSideSec' | 'phaseLabels'
  >,
): MetronomeEngineState {
  const segments = buildTempoSegments(
    config.tempo,
    config.tempoStart,
    config.technique,
    config.phaseLabels,
  );
  const switchSec = Math.max(1, config.switchSideSec);
  return {
    status: 'idle',
    pausedFrom: null,
    pausedRemainingMs: 0,
    currentRep: 0,
    side: 1,
    segIdx: 0,
    phaseEndMs: 0,
    lastSpokenSec: -1,
    targetReached: false,
    phase: 'idle',
    phaseLabel: '',
    phaseSecLeft: 0,
    prepSecLeft: METRONOME_PREP_SEC,
    switchSecLeft: switchSec,
    segments,
  };
}

function enterSegment(
  state: MetronomeEngineState,
  segIdx: number,
  nowMs: number,
  overrides?: Partial<MetronomeEngineState>,
  anchorMs?: number,
  speed = 1,
): MetronomeEngineState {
  const seg = state.segments[segIdx] ?? state.segments[0];
  const safeSpeed = resolveSpeed(speed);
  const durMs = Math.max(400, Math.round((seg.duration * 1000) / safeSpeed));
  // 保留子周期余量避免累积漂移；若后台唤醒已超出一整段则按 nowMs 对齐
  const candidateEnd = anchorMs !== undefined ? anchorMs + durMs : nowMs + durMs;
  const phaseEndMs = candidateEnd > nowMs + 50 ? candidateEnd : nowMs + durMs;
  return {
    ...state,
    ...overrides,
    status: 'running',
    pausedFrom: null,
    pausedRemainingMs: 0,
    segIdx,
    phaseEndMs,
    phase: seg.phase,
    phaseLabel: seg.label,
    phaseSecLeft: seg.duration,
  };
}

export function startMetronomeEngine(
  config: Pick<
    MetronomeConfig,
    'tempo' | 'tempoStart' | 'technique' | 'switchSideSec' | 'phaseLabels'
  >,
  nowMs: number,
): MetronomeTransition {
  const base = createIdleEngineState(config);
  return {
    state: {
      ...base,
      status: 'prep',
      phaseEndMs: nowMs + METRONOME_PREP_SEC * 1000,
      lastSpokenSec: METRONOME_PREP_SEC,
      prepSecLeft: METRONOME_PREP_SEC,
      phaseLabel: '预备开始',
    },
    events: [{ type: 'prep-beat', count: METRONOME_PREP_SEC }],
  };
}

/**
 * 动态调速时按比例重算当前阶段剩余时间，保持节奏无缝衔接不突跳。
 */
export function rescaleMetronomeSpeed(
  state: MetronomeEngineState,
  prevSpeed: number,
  nextSpeed: number,
  nowMs: number,
): MetronomeEngineState {
  const p = resolveSpeed(prevSpeed);
  const n = resolveSpeed(nextSpeed);
  if (p === n) return state;
  if (state.status === 'running') {
    const remMs = Math.max(100, state.phaseEndMs - nowMs);
    return {
      ...state,
      phaseEndMs: nowMs + Math.max(200, Math.round((remMs * p) / n)),
    };
  }
  if (state.status === 'paused' && state.pausedFrom === 'running') {
    return {
      ...state,
      pausedRemainingMs: Math.max(200, Math.round((state.pausedRemainingMs * p) / n)),
    };
  }
  return state;
}

export function pauseMetronomeEngine(
  state: MetronomeEngineState,
  nowMs: number,
): MetronomeEngineState {
  if (state.status !== 'prep' && state.status !== 'running' && state.status !== 'switch-side') {
    return state;
  }
  return {
    ...state,
    status: 'paused',
    pausedFrom: state.status,
    pausedRemainingMs: Math.max(200, state.phaseEndMs - nowMs),
  };
}

export function resumeMetronomeEngine(
  state: MetronomeEngineState,
  nowMs: number,
): MetronomeEngineState {
  if (state.status !== 'paused' || !state.pausedFrom) {
    return state;
  }
  return {
    ...state,
    status: state.pausedFrom,
    pausedFrom: null,
    phaseEndMs: nowMs + state.pausedRemainingMs,
    pausedRemainingMs: 0,
  };
}

export function skipMetronomeWait(
  state: MetronomeEngineState,
  nowMs: number,
  speed = 1,
): MetronomeTransition {
  const effectiveOrigin = state.status === 'paused' ? state.pausedFrom : state.status;
  if (effectiveOrigin === 'prep') {
    const next = enterSegment(
      state,
      0,
      nowMs,
      {
        prepSecLeft: 0,
        lastSpokenSec: -1,
      },
      undefined,
      speed,
    );
    return {
      state: next,
      events: [{ type: 'phase', phase: next.segments[0].phase }],
    };
  }
  if (effectiveOrigin === 'switch-side') {
    const next = enterSegment(
      state,
      0,
      nowMs,
      {
        side: 2,
        currentRep: 0,
        switchSecLeft: 0,
        lastSpokenSec: -1,
      },
      undefined,
      speed,
    );
    return {
      state: next,
      events: [{ type: 'phase', phase: next.segments[0].phase }],
    };
  }
  return { state, events: [] };
}

export function triggerManualSideSwitch(
  state: MetronomeEngineState,
  config: Pick<MetronomeConfig, 'switchSideSec'>,
  nowMs: number,
): MetronomeTransition {
  if (state.side !== 1 || (state.status !== 'running' && state.status !== 'paused')) {
    return { state, events: [] };
  }
  const switchSec = Math.max(1, config.switchSideSec);
  return {
    state: {
      ...state,
      status: 'switch-side',
      pausedFrom: null,
      pausedRemainingMs: 0,
      targetReached: false,
      phase: 'idle',
      phaseLabel: '换另一侧',
      phaseSecLeft: 0,
      switchSecLeft: switchSec,
      phaseEndMs: nowMs + switchSec * 1000,
      lastSpokenSec: switchSec + 1,
    },
    events: [{ type: 'switch-side' }],
  };
}

export function tickMetronomeEngine(
  state: MetronomeEngineState,
  config: MetronomeConfig,
  nowMs: number,
): MetronomeTransition {
  if (state.status !== 'prep' && state.status !== 'running' && state.status !== 'switch-side') {
    return { state, events: [] };
  }

  const speed = resolveSpeed(config.speed);

  if (state.status === 'prep') {
    const rem = Math.max(0, Math.ceil((state.phaseEndMs - nowMs) / 1000));
    if (rem <= 0) {
      const next = enterSegment(
        state,
        0,
        nowMs,
        {
          prepSecLeft: 0,
          lastSpokenSec: -1,
        },
        undefined,
        speed,
      );
      return {
        state: next,
        events: [{ type: 'phase', phase: next.segments[0].phase }],
      };
    }
    const events: MetronomeEvent[] = [];
    let lastSpokenSec = state.lastSpokenSec;
    if (rem < state.lastSpokenSec) {
      lastSpokenSec = rem;
      events.push({ type: 'prep-beat', count: rem });
    }
    if (rem === state.prepSecLeft && lastSpokenSec === state.lastSpokenSec) {
      return { state, events: [] };
    }
    return {
      state: { ...state, prepSecLeft: rem, lastSpokenSec },
      events,
    };
  }

  if (state.status === 'switch-side') {
    const rem = Math.max(0, Math.ceil((state.phaseEndMs - nowMs) / 1000));
    if (rem <= 0) {
      const next = enterSegment(
        state,
        0,
        nowMs,
        {
          side: 2,
          currentRep: 0,
          switchSecLeft: 0,
          lastSpokenSec: -1,
        },
        undefined,
        speed,
      );
      return {
        state: next,
        events: [{ type: 'phase', phase: next.segments[0].phase }],
      };
    }
    const events: MetronomeEvent[] = [];
    let lastSpokenSec = state.lastSpokenSec;
    if (rem <= 3 && rem < state.lastSpokenSec) {
      lastSpokenSec = rem;
      events.push({ type: 'prep-beat', count: rem });
    }
    if (rem === state.switchSecLeft && lastSpokenSec === state.lastSpokenSec) {
      return { state, events: [] };
    }
    return {
      state: { ...state, switchSecLeft: rem, lastSpokenSec },
      events,
    };
  }

  // status === 'running'
  const remMs = Math.max(0, state.phaseEndMs - nowMs);
  if (remMs > 0) {
    const curSeg = state.segments[state.segIdx];
    const rawSecLeft =
      speed === 1
        ? Math.max(1, Math.ceil(remMs / 1000))
        : Math.max(1, Math.ceil((remMs * speed - 0.5) / 1000));
    const secLeft = curSeg ? Math.min(curSeg.duration, rawSecLeft) : rawSecLeft;
    if (secLeft === state.phaseSecLeft) {
      return { state, events: [] };
    }
    return {
      state: { ...state, phaseSecLeft: secLeft },
      events: [],
    };
  }

  const nextSegIdx = state.segIdx + 1;
  if (nextSegIdx < state.segments.length) {
    const next = enterSegment(state, nextSegIdx, nowMs, undefined, state.phaseEndMs, speed);
    return {
      state: next,
      events: [{ type: 'phase', phase: next.segments[nextSegIdx].phase }],
    };
  }

  // 完成 1 次完整动作周期
  const nextRep = state.currentRep + 1;
  const safeTarget = Math.max(1, config.targetReps);
  const perSide = config.repUnit === 'per-side';

  if (perSide && state.side === 1 && nextRep >= safeTarget && !config.toFailure) {
    const switchSec = Math.max(1, config.switchSideSec);
    return {
      state: {
        ...state,
        status: 'switch-side',
        pausedFrom: null,
        pausedRemainingMs: 0,
        currentRep: nextRep,
        phase: 'idle',
        phaseLabel: '换另一侧',
        phaseSecLeft: 0,
        switchSecLeft: switchSec,
        phaseEndMs: nowMs + switchSec * 1000,
        lastSpokenSec: switchSec + 1,
      },
      events: [{ type: 'switch-side' }],
    };
  }

  if (nextRep >= safeTarget) {
    if (config.toFailure) {
      const events: MetronomeEvent[] = [];
      if (!state.targetReached) {
        events.push({ type: 'target-reached', rep: nextRep });
      } else {
        events.push({ type: 'rep-tick', rep: nextRep });
      }
      const next = enterSegment(
        state,
        0,
        nowMs,
        {
          currentRep: nextRep,
          targetReached: true,
        },
        state.phaseEndMs,
        speed,
      );
      events.push({ type: 'phase', phase: next.segments[0].phase });
      return { state: next, events };
    }

    return {
      state: {
        ...state,
        status: 'done',
        pausedFrom: null,
        pausedRemainingMs: 0,
        currentRep: nextRep,
        phase: 'idle',
        phaseLabel: '本组已做完',
        phaseSecLeft: 0,
        targetReached: true,
      },
      events: [{ type: 'set-complete' }],
    };
  }

  const events: MetronomeEvent[] = [];
  if (!config.toFailure && safeTarget >= 6 && safeTarget - nextRep === 3) {
    events.push({ type: 'last-reps', remaining: 3 });
  } else {
    events.push({ type: 'rep-tick', rep: nextRep });
  }
  const next = enterSegment(state, 0, nowMs, { currentRep: nextRep }, state.phaseEndMs, speed);
  events.push({ type: 'phase', phase: next.segments[0].phase });
  return { state: next, events };
}

export function getAlternatingSideLabel(
  repUnit: RepUnit,
  currentRep: number,
  status: MetronomeStatus,
): '左' | '右' | null {
  if (repUnit !== 'alternating') return null;
  if (status !== 'prep' && status !== 'running' && status !== 'paused') return null;
  return currentRep % 2 === 0 ? '左' : '右';
}

/**
 * 仅在同一动作已由用户手动启动过的情况下，组间休息结束自动 3-2-1 开跑；
 * 初次进入主训或切换至新动作时均停留在 idle 等待手动点开始。
 */
export function shouldAutoStartMetronome(
  armedExerciseKey: string | null,
  exerciseKey: string,
): boolean {
  return Boolean(armedExerciseKey && armedExerciseKey === exerciseKey);
}

/**
 * 将节拍器实时阶段映射为双格解剖图视觉高亮阶段（'idle' | 'start' | 'peak'）。
 * - prep 阶段高亮起始位（'start'）
 * - running 阶段与 useGuidedRepPacer 保持一致：起手阶段（tempoStart）指向目标位（'peak'），回程指向起始位（'start'）
 * - concentric 起手 + bottom-pause-2s 的停顿在底部起始位，映射为 'start'
 */
export function getMetronomeVisualPhase(
  status: MetronomeStatus,
  phase: MetronomePhase | 'idle',
  tempoStart: 'eccentric' | 'concentric',
  technique?: TechniqueKind,
): 'idle' | 'start' | 'peak' {
  if (status === 'prep') return 'start';
  if (status !== 'running') return 'idle';
  if (phase === 'pause') {
    if (tempoStart === 'concentric' && technique === 'bottom-pause-2s') {
      return 'start';
    }
    return 'peak';
  }
  if (phase === tempoStart) return 'peak';
  return 'start';
}
