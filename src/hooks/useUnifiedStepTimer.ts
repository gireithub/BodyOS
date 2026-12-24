import { useCallback, useEffect, useRef, useState } from 'react';
import {
  adjustStepTimerSec,
  createIdleStepTimerState,
  getStepTimerVisualPhase,
  pauseStepTimer,
  resumeStepTimer,
  skipStepTimerWait,
  startStepTimer,
  tickStepTimer,
  type BreathGuideState,
  type StepTimerConfig,
  type StepTimerEngineState,
  type StepTimerEvent,
  type StepTimerStatus,
} from '../domain/stepTimerEngine';
import type { AudioCuesApi } from './useAudioCues';

export type { BreathGuideState, StepTimerStatus };

export interface UnifiedStepTimerOptions {
  /** 切换步骤时重置 */
  stepKey: string;
  mode: 'timed' | 'hold';
  /** timed 模式下每侧/单次时长（秒） */
  durationSec?: number;
  /** hold 模式下每次保持秒数 */
  holdSecPerRep?: number;
  /** hold 模式下每组目标次数 */
  targetReps?: number;
  perSide: boolean;
  /** 是否开启 4-6 深呼吸提示（静态拉伸 / 减压呼吸） */
  enableBreathGuide?: boolean;
  breathAudioEnabled?: boolean;
  audio: AudioCuesApi;
  onFlash?: (tone?: 'accent' | 'timer' | 'rehab') => void;
  onComplete: () => void;
}

export interface UnifiedStepTimerApi {
  status: StepTimerStatus;
  side: 1 | 2;
  prepSecLeft: number;
  switchSecLeft: number;
  remainingSec: number;
  totalSec: number;
  // Hold mode fields
  holdPhase: 'hold' | 'relax';
  holdRepsDone: number;
  holdTargetReps: number;
  holdSecLeft: number;
  // Breath guide (1Hz 更新，进度条由 CSS 动画驱动)
  breath: BreathGuideState | null;
  // Visual CSS phase for Anatomy two-panel
  visualPhase: 'idle' | 'start' | 'peak';
  start: () => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  skipPrep: () => void;
  adjustSec: (delta: number) => void;
}

/**
 * 统一防漂移步骤计时引擎 Hook（基于纯状态机 stepTimerEngine）：
 * - 全部使用绝对时间戳驱动，且仅在显示秒数/相位变更时触发 React 重渲染（呼吸模式从 ~8.3fps 降至 1fps）
 * - 单一 isTicking 依赖，切相不销毁重建 interval
 */
export function useUnifiedStepTimer({
  stepKey,
  mode,
  durationSec = 30,
  holdSecPerRep = 5,
  targetReps = 10,
  perSide,
  enableBreathGuide = false,
  breathAudioEnabled = true,
  audio,
  onFlash,
  onComplete,
}: UnifiedStepTimerOptions): UnifiedStepTimerApi {
  const configRef = useRef<StepTimerConfig>({
    mode,
    durationSec,
    holdSecPerRep,
    targetReps,
    perSide,
    enableBreathGuide,
  });
  configRef.current = {
    mode,
    durationSec,
    holdSecPerRep,
    targetReps,
    perSide,
    enableBreathGuide,
  };

  const cbRef = useRef({
    breathAudioEnabled,
    audio,
    onFlash,
    onComplete,
  });
  cbRef.current = {
    breathAudioEnabled,
    audio,
    onFlash,
    onComplete,
  };

  const [engineState, setEngineState] = useState<StepTimerEngineState>(() =>
    createIdleStepTimerState(configRef.current),
  );
  const stateRef = useRef<StepTimerEngineState>(engineState);
  const stepKeyRef = useRef(stepKey);
  stepKeyRef.current = stepKey;
  const activeStepKeyRef = useRef<string | null>(null);
  const mountedRef = useRef(false);

  const commitState = useCallback((next: StepTimerEngineState) => {
    stateRef.current = next;
    setEngineState(next);
  }, []);

  const dispatchEvents = useCallback((events: StepTimerEvent[]) => {
    const { audio: a, onFlash: flash, onComplete: done, breathAudioEnabled: breathAudio } =
      cbRef.current;
    for (const ev of events) {
      switch (ev.type) {
        case 'prep-beat':
          a.playPrepBeat(ev.count);
          break;
        case 'start-cue':
          a.playStartCue();
          break;
        case 'five-seconds':
          a.playFiveSecondsCue();
          break;
        case 'breath-cue':
          if (breathAudio) a.playBreathCue(ev.phase);
          break;
        case 'switch-side':
          a.playSwitchSide();
          flash?.(ev.tone);
          break;
        case 'hold-phase':
          a.playMetronomePhase(ev.phase);
          break;
        case 'last-reps':
          a.playLastRepsCue();
          break;
        case 'complete':
          a.playSetComplete();
          flash?.('accent');
          done();
          break;
      }
    }
  }, []);

  const resetToIdle = useCallback(
    (preserveCompletion: boolean) => {
      const prevStatus = stateRef.current.status;
      activeStepKeyRef.current = null;
      if (prevStatus !== 'idle' && prevStatus !== 'done') {
        cbRef.current.audio.cancelSpeech(
          preserveCompletion ? { preserveCompletion: true } : undefined,
        );
      }
      if (prevStatus !== 'idle') {
        commitState(createIdleStepTimerState(configRef.current));
      }
    },
    [commitState],
  );

  const stop = useCallback(() => {
    resetToIdle(false);
  }, [resetToIdle]);

  const start = useCallback(() => {
    cbRef.current.audio.unlock();
    activeStepKeyRef.current = stepKeyRef.current;
    const { state, events } = startStepTimer(configRef.current, Date.now());
    commitState(state);
    dispatchEvents(events);
  }, [commitState, dispatchEvents]);

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    resetToIdle(true);
  }, [stepKey, durationSec, holdSecPerRep, resetToIdle]);

  const skipPrep = useCallback(() => {
    if (activeStepKeyRef.current !== stepKeyRef.current) return;
    cbRef.current.audio.unlock();
    const { state, events } = skipStepTimerWait(stateRef.current, configRef.current, Date.now());
    if (state !== stateRef.current) {
      commitState(state);
      dispatchEvents(events);
    }
  }, [commitState, dispatchEvents]);

  const pause = useCallback(() => {
    if (activeStepKeyRef.current !== stepKeyRef.current) return;
    cbRef.current.audio.cancelSpeech();
    const next = pauseStepTimer(stateRef.current, Date.now());
    if (next !== stateRef.current) {
      commitState(next);
    }
  }, [commitState]);

  const resume = useCallback(() => {
    if (activeStepKeyRef.current !== stepKeyRef.current) return;
    cbRef.current.audio.unlock();
    const next = resumeStepTimer(stateRef.current, Date.now());
    if (next !== stateRef.current) {
      commitState(next);
    }
  }, [commitState]);

  const adjustSec = useCallback(
    (delta: number) => {
      if (activeStepKeyRef.current !== stepKeyRef.current) return;
      const next = adjustStepTimerSec(stateRef.current, configRef.current, delta, Date.now());
      if (next !== stateRef.current) {
        commitState(next);
      }
    },
    [commitState],
  );

  const isTicking =
    engineState.status === 'prep' ||
    engineState.status === 'running' ||
    engineState.status === 'switch-side';

  useEffect(() => {
    if (!isTicking) return;

    const tick = () => {
      if (activeStepKeyRef.current !== stepKeyRef.current) return;
      const { state, events } = tickStepTimer(stateRef.current, configRef.current, Date.now());
      if (state !== stateRef.current) {
        commitState(state);
      }
      if (events.length > 0) {
        dispatchEvents(events);
      }
    };

    tick();
    const id = window.setInterval(tick, 120);
    const onVis = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [isTicking, commitState, dispatchEvents]);

  const visualPhase = getStepTimerVisualPhase(engineState.status, mode, engineState.holdPhase);

  return {
    status: engineState.status,
    side: engineState.side,
    prepSecLeft: engineState.prepSecLeft,
    switchSecLeft: engineState.switchSecLeft,
    remainingSec: engineState.remainingSec,
    totalSec: engineState.totalSec,
    holdPhase: engineState.holdPhase,
    holdRepsDone: engineState.holdRepsDone,
    holdTargetReps: targetReps,
    holdSecLeft: engineState.holdSecLeft,
    breath: engineState.breath,
    visualPhase,
    start,
    pause,
    resume,
    stop,
    skipPrep,
    adjustSec,
  };
}
