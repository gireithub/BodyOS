import { useCallback, useEffect, useRef, useState } from 'react';
import type { FlashTone } from '../components/runner/RunnerShell';
import {
  createIdleEngineState,
  getAlternatingSideLabel,
  getMetronomeVisualPhase,
  pauseMetronomeEngine,
  resumeMetronomeEngine,
  shouldAutoStartMetronome,
  skipMetronomeWait,
  startMetronomeEngine,
  tickMetronomeEngine,
  triggerManualSideSwitch,
  type MetronomeConfig,
  type MetronomeEngineState,
  type MetronomeEvent,
  type MetronomePauseOrigin,
  type MetronomeStatus,
} from '../domain/metronomeEngine';
import type { RepUnit, TechniqueKind } from '../types/models';
import type { AudioCuesApi, MetronomePhase } from './useAudioCues';

export interface UseTempoMetronomeOptions {
  metronomeOn: boolean;
  enabled: boolean;
  exerciseKey: string;
  setKey: string;
  tempo: string;
  tempoStart: 'eccentric' | 'concentric';
  technique?: TechniqueKind;
  targetReps: number;
  repUnit: RepUnit;
  toFailure: boolean;
  switchSideSec: number;
  audio: AudioCuesApi;
  onFlash?: (tone?: FlashTone) => void;
}

export interface MetronomeDisplay {
  status: MetronomeStatus;
  pausedFrom: MetronomePauseOrigin | null;
  active: boolean;
  armed: boolean;
  currentRep: number;
  targetReps: number;
  side: 1 | 2;
  phase: MetronomePhase | 'idle';
  visualPhase: 'idle' | 'start' | 'peak';
  phaseLabel: string;
  phaseSecLeft: number;
  prepSecLeft: number;
  switchSecLeft: number;
  targetReached: boolean;
  alternatingSide: '左' | '右' | null;
  start: () => void;
  stop: () => void;
  pause: () => void;
  resume: () => void;
  restart: () => void;
  skipWait: () => void;
  switchSideNow: () => void;
}

/**
 * 绝对时间戳防漂移主训计次节拍器：
 * - 支持目标计次、单侧换边缓冲（自重 4s / 负重 8s）、左右交替标注与力竭继续计数
 * - 进入主训或切换新动作时等待手动点开始；同一动作的组间休息结束后自动 3-2-1 开跑
 */
export function useTempoMetronome({
  metronomeOn,
  enabled,
  exerciseKey,
  setKey,
  tempo,
  tempoStart,
  technique,
  targetReps,
  repUnit,
  toFailure,
  switchSideSec,
  audio,
  onFlash,
}: UseTempoMetronomeOptions): MetronomeDisplay {
  const configRef = useRef<MetronomeConfig>({
    tempo,
    tempoStart,
    technique,
    targetReps,
    repUnit,
    toFailure,
    switchSideSec,
  });
  configRef.current = {
    tempo,
    tempoStart,
    technique,
    targetReps,
    repUnit,
    toFailure,
    switchSideSec,
  };

  const cbRef = useRef({ audio, onFlash });
  cbRef.current = { audio, onFlash };

  const [engineState, setEngineState] = useState<MetronomeEngineState>(() =>
    createIdleEngineState(configRef.current),
  );
  const [armed, setArmed] = useState(false);
  const stateRef = useRef<MetronomeEngineState>(engineState);
  const armedExerciseKeyRef = useRef<string | null>(null);
  const exerciseKeyRef = useRef(exerciseKey);
  exerciseKeyRef.current = exerciseKey;

  const dispatchEvents = useCallback((events: MetronomeEvent[]) => {
    const { audio: a, onFlash: flash } = cbRef.current;
    const hasBoundaryCue = events.some(
      (ev) => ev.type === 'rep-tick' || ev.type === 'last-reps' || ev.type === 'target-reached',
    );
    for (const e of events) {
      switch (e.type) {
        case 'prep-beat':
          a.playPrepBeat(e.count);
          break;
        case 'phase':
          a.playMetronomePhase(e.phase, hasBoundaryCue ? 0.12 : 0);
          break;
        case 'rep-tick':
          a.playRepTick();
          break;
        case 'last-reps':
          a.playLastRepsCue();
          break;
        case 'switch-side':
          a.playSwitchSide();
          flash?.('timer');
          break;
        case 'target-reached':
          a.playTargetReached();
          flash?.('accent');
          break;
        case 'set-complete':
          a.playSetComplete();
          flash?.('accent');
          break;
      }
    }
  }, []);

  const commitState = useCallback((next: MetronomeEngineState) => {
    stateRef.current = next;
    setEngineState(next);
  }, []);

  const start = useCallback(() => {
    cbRef.current.audio.unlock();
    armedExerciseKeyRef.current = exerciseKeyRef.current;
    setArmed(true);
    const { state, events } = startMetronomeEngine(configRef.current, Date.now());
    commitState(state);
    dispatchEvents(events);
  }, [commitState, dispatchEvents]);

  const stop = useCallback(() => {
    armedExerciseKeyRef.current = null;
    setArmed(false);
    cbRef.current.audio.cancelSpeech();
    commitState(createIdleEngineState(configRef.current));
  }, [commitState]);

  const restart = useCallback(() => {
    cbRef.current.audio.unlock();
    armedExerciseKeyRef.current = exerciseKeyRef.current;
    setArmed(true);
    const { state, events } = startMetronomeEngine(configRef.current, Date.now());
    commitState(state);
    dispatchEvents(events);
  }, [commitState, dispatchEvents]);

  const pause = useCallback(() => {
    const next = pauseMetronomeEngine(stateRef.current, Date.now());
    if (next !== stateRef.current) {
      commitState(next);
    }
  }, [commitState]);

  const resume = useCallback(() => {
    cbRef.current.audio.unlock();
    const next = resumeMetronomeEngine(stateRef.current, Date.now());
    if (next !== stateRef.current) {
      commitState(next);
    }
  }, [commitState]);

  const skipWait = useCallback(() => {
    cbRef.current.audio.unlock();
    const prevStatus = stateRef.current.status;
    const prevOrigin = stateRef.current.pausedFrom;
    const { state, events } = skipMetronomeWait(stateRef.current, Date.now());
    if (state !== stateRef.current) {
      commitState(state);
      const enteredRunning =
        state.status === 'running' &&
        (prevStatus === 'prep' ||
          prevStatus === 'switch-side' ||
          (prevStatus === 'paused' && (prevOrigin === 'prep' || prevOrigin === 'switch-side')));
      if (enteredRunning) {
        cbRef.current.audio.playStartCue();
      }
      dispatchEvents(events);
    }
  }, [commitState, dispatchEvents]);

  const switchSideNow = useCallback(() => {
    cbRef.current.audio.unlock();
    const { state, events } = triggerManualSideSwitch(
      stateRef.current,
      configRef.current,
      Date.now(),
    );
    if (state !== stateRef.current) {
      commitState(state);
      dispatchEvents(events);
    }
  }, [commitState, dispatchEvents]);

  // 关闭节拍器总开关时重置已武装动作；组休/无待做组期间仅回到 idle，保留同动作武装状态
  useEffect(() => {
    if (!metronomeOn) {
      armedExerciseKeyRef.current = null;
      setArmed(false);
      cbRef.current.audio.cancelSpeech();
      const idle = createIdleEngineState(configRef.current);
      commitState(idle);
      return;
    }
    if (armedExerciseKeyRef.current !== exerciseKey) {
      setArmed(false);
    }
    if (!enabled) {
      cbRef.current.audio.cancelSpeech();
      const idle = createIdleEngineState(configRef.current);
      commitState(idle);
      return;
    }
    if (shouldAutoStartMetronome(armedExerciseKeyRef.current, exerciseKey)) {
      setArmed(true);
      const { state, events } = startMetronomeEngine(configRef.current, Date.now());
      commitState(state);
      dispatchEvents(events);
      return;
    }
    const idle = createIdleEngineState(configRef.current);
    commitState(idle);
  }, [metronomeOn, enabled, exerciseKey, setKey, tempo, tempoStart, technique, commitState, dispatchEvents]);

  // 100ms 定时推进 + visibilitychange 切回前台立即同步
  useEffect(() => {
    if (
      engineState.status !== 'prep' &&
      engineState.status !== 'running' &&
      engineState.status !== 'switch-side'
    ) {
      return;
    }

    const tick = () => {
      const prevStatus = stateRef.current.status;
      const { state, events } = tickMetronomeEngine(
        stateRef.current,
        configRef.current,
        Date.now(),
      );
      if (state !== stateRef.current) {
        commitState(state);
      }
      if (
        state.status === 'running' &&
        (prevStatus === 'prep' || prevStatus === 'switch-side')
      ) {
        cbRef.current.audio.playStartCue();
      }
      if (events.length > 0) {
        dispatchEvents(events);
      }
    };

    const id = window.setInterval(tick, 100);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [engineState.status, commitState, dispatchEvents]);

  const alternatingSide = getAlternatingSideLabel(
    repUnit,
    engineState.currentRep,
    engineState.status,
  );
  const visualPhase = getMetronomeVisualPhase(
    engineState.status,
    engineState.phase,
    tempoStart,
    technique,
  );

  return {
    status: engineState.status,
    pausedFrom: engineState.pausedFrom,
    active:
      engineState.status === 'prep' ||
      engineState.status === 'running' ||
      engineState.status === 'switch-side',
    armed,
    currentRep: engineState.currentRep,
    targetReps,
    side: engineState.side,
    phase: engineState.phase,
    visualPhase,
    phaseLabel: engineState.phaseLabel,
    phaseSecLeft: engineState.phaseSecLeft,
    prepSecLeft: engineState.prepSecLeft,
    switchSecLeft: engineState.switchSecLeft,
    targetReached: engineState.targetReached,
    alternatingSide,
    start,
    stop,
    pause,
    resume,
    restart,
    skipWait,
    switchSideNow,
  };
}
