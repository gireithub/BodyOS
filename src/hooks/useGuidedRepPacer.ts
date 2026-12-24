import { useCallback, useEffect, useRef, useState } from 'react';
import { audioController } from '../core/audioController';
import type { WarmupCadence } from '../domain/flowGuidance';
import {
  createIdleEngineState,
  getMetronomeVisualPhase,
  METRONOME_PREP_SEC,
  pauseMetronomeEngine,
  rescaleMetronomeSpeed,
  resumeMetronomeEngine,
  skipMetronomeWait,
  startMetronomeEngine,
  tickMetronomeEngine,
  type MetronomeConfig,
  type MetronomeEngineState,
  type MetronomeEvent,
} from '../domain/metronomeEngine';
import type { MetronomePhase } from './useAudioCues';

export type PacerStatus = 'idle' | 'prep' | 'running' | 'paused' | 'switch-side';
export type PacerSpeed = 0.75 | 1 | 1.25;

interface UseGuidedRepPacerOptions {
  stepKey: string;
  targetReps: number;
  perSide: boolean;
  cadence: WarmupCadence;
  onSetComplete: () => void;
  playPrepBeat: (count: number) => void;
  playStartCue?: () => void;
  playMetronomePhase: (phase: MetronomePhase, offsetSec?: number) => void;
  playSwitchSide: () => void;
  playRestDone: () => void;
  playSetComplete?: () => void;
  playLastRepsCue?: () => void;
  playRepTick?: () => void;
}

export interface GuidedRepPacerState {
  status: PacerStatus;
  currentRep: number;
  targetReps: number;
  side: 1 | 2;
  phase: MetronomePhase | 'idle';
  visualPhase: 'idle' | 'start' | 'peak';
  phaseLabel: string;
  phaseSecLeft: number;
  prepSecLeft: number;
  switchSecLeft: number;
  speed: PacerSpeed;
  start: () => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  skipPrep: () => void;
  setSpeed: (s: PacerSpeed) => void;
}

const SWITCH_SEC = 4;

/**
 * 绝对时间戳防漂移热身/康复跟练计次器（统一构建在纯状态机 metronomeEngine 之上）：
 * - 切后台/低电量模式不漂移，零 setTimeout 泄漏
 * - 内置 3-2-1 预备、单侧 4 秒换边缓冲、偏慢/标准/偏快三档调速与暂停续接
 * - 消除 prep/switch-side 进入 running 时的双音叠音
 */
export function useGuidedRepPacer({
  stepKey,
  targetReps,
  perSide,
  cadence,
  onSetComplete,
  playPrepBeat,
  playStartCue,
  playMetronomePhase,
  playSwitchSide,
  playRestDone,
  playSetComplete,
  playLastRepsCue,
  playRepTick,
}: UseGuidedRepPacerOptions): GuidedRepPacerState {
  const [speed, setSpeedState] = useState<PacerSpeed>(1);
  const speedRef = useRef<PacerSpeed>(1);

  const buildConfig = (spd: PacerSpeed): MetronomeConfig => ({
    tempo: cadence.tempo,
    tempoStart: cadence.tempoStart,
    targetReps,
    repUnit: perSide ? 'per-side' : 'total',
    toFailure: false,
    switchSideSec: SWITCH_SEC,
    speed: spd,
    phaseLabels: cadence.phaseLabels,
  });

  const configRef = useRef<MetronomeConfig>(buildConfig(1));
  configRef.current = buildConfig(speedRef.current);

  const cbRef = useRef({
    onSetComplete,
    playPrepBeat,
    playStartCue,
    playMetronomePhase,
    playSwitchSide,
    playRestDone,
    playSetComplete,
    playLastRepsCue,
    playRepTick,
  });
  cbRef.current = {
    onSetComplete,
    playPrepBeat,
    playStartCue,
    playMetronomePhase,
    playSwitchSide,
    playRestDone,
    playSetComplete,
    playLastRepsCue,
    playRepTick,
  };

  const [engineState, setEngineState] = useState<MetronomeEngineState>(() =>
    createIdleEngineState(configRef.current),
  );
  const stateRef = useRef<MetronomeEngineState>(engineState);
  const stepKeyRef = useRef(stepKey);
  stepKeyRef.current = stepKey;
  const activeStepKeyRef = useRef<string | null>(null);
  const mountedRef = useRef(false);

  const commitState = useCallback((next: MetronomeEngineState) => {
    stateRef.current = next;
    setEngineState(next);
  }, []);

  const resetToIdle = useCallback(
    (preserveCompletion: boolean) => {
      const prevStatus = stateRef.current.status;
      activeStepKeyRef.current = null;
      if (prevStatus !== 'idle' && prevStatus !== 'done') {
        audioController.cancelSpeech(
          preserveCompletion ? { preserveCompletion: true } : undefined,
        );
      }
      if (prevStatus !== 'idle') {
        commitState(createIdleEngineState(configRef.current));
      }
    },
    [commitState],
  );

  const stop = useCallback(() => {
    resetToIdle(false);
  }, [resetToIdle]);

  const dispatchEvents = useCallback(
    (events: MetronomeEvent[], options?: { suppressPhaseBeep?: boolean }) => {
      const cb = cbRef.current;
      const hasBoundaryCue = events.some(
        (ev) => ev.type === 'rep-tick' || ev.type === 'last-reps',
      );
      for (const e of events) {
        switch (e.type) {
          case 'prep-beat':
            cb.playPrepBeat(e.count);
            break;
          case 'phase':
            if (!options?.suppressPhaseBeep) {
              cb.playMetronomePhase(e.phase, hasBoundaryCue ? 0.12 : 0);
            }
            break;
          case 'rep-tick':
            cb.playRepTick?.();
            break;
          case 'last-reps':
            cb.playLastRepsCue?.();
            break;
          case 'switch-side':
            cb.playSwitchSide();
            break;
          case 'set-complete':
            if (cb.playSetComplete) {
              cb.playSetComplete();
            } else {
              cb.playRestDone();
            }
            commitState(createIdleEngineState(configRef.current));
            cb.onSetComplete();
            break;
        }
      }
    },
    [commitState],
  );

  const start = useCallback(() => {
    audioController.unlock();
    activeStepKeyRef.current = stepKeyRef.current;
    const { state, events } = startMetronomeEngine(configRef.current, Date.now());
    commitState(state);
    dispatchEvents(events);
  }, [commitState, dispatchEvents]);

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    resetToIdle(true);
  }, [stepKey, resetToIdle]);

  const skipPrep = useCallback(() => {
    if (activeStepKeyRef.current !== stepKeyRef.current) return;
    audioController.unlock();
    const prevStatus = stateRef.current.status;
    const prevOrigin = stateRef.current.pausedFrom;
    const { state, events } = skipMetronomeWait(stateRef.current, Date.now(), speedRef.current);
    if (state !== stateRef.current) {
      commitState(state);
      const enteredRunning =
        state.status === 'running' &&
        (prevStatus === 'prep' ||
          prevStatus === 'switch-side' ||
          (prevStatus === 'paused' && (prevOrigin === 'prep' || prevOrigin === 'switch-side')));
      if (enteredRunning) {
        cbRef.current.playStartCue?.();
      }
      dispatchEvents(events, {
        suppressPhaseBeep: enteredRunning && Boolean(cbRef.current.playStartCue),
      });
    }
  }, [commitState, dispatchEvents]);

  const pause = useCallback(() => {
    if (activeStepKeyRef.current !== stepKeyRef.current) return;
    if (stateRef.current.status !== 'running') return;
    audioController.cancelSpeech();
    const next = pauseMetronomeEngine(stateRef.current, Date.now());
    if (next !== stateRef.current) {
      commitState(next);
    }
  }, [commitState]);

  const resume = useCallback(() => {
    if (activeStepKeyRef.current !== stepKeyRef.current) return;
    if (stateRef.current.status !== 'paused') return;
    audioController.unlock();
    const next = resumeMetronomeEngine(stateRef.current, Date.now());
    if (next !== stateRef.current) {
      commitState(next);
    }
  }, [commitState]);

  const setSpeed = useCallback(
    (nextSpeed: PacerSpeed) => {
      const prevSpeed = speedRef.current;
      speedRef.current = nextSpeed;
      configRef.current = { ...configRef.current, speed: nextSpeed };
      setSpeedState(nextSpeed);
      if (prevSpeed !== nextSpeed) {
        const rescaled = rescaleMetronomeSpeed(stateRef.current, prevSpeed, nextSpeed, Date.now());
        if (rescaled !== stateRef.current) {
          commitState(rescaled);
        }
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
      const prevStatus = stateRef.current.status;
      const { state, events } = tickMetronomeEngine(
        stateRef.current,
        configRef.current,
        Date.now(),
      );
      if (state !== stateRef.current) {
        commitState(state);
      }
      const enteredRunning =
        state.status === 'running' &&
        (prevStatus === 'prep' || prevStatus === 'switch-side');
      if (enteredRunning) {
        cbRef.current.playStartCue?.();
      }
      if (events.length > 0) {
        dispatchEvents(events, {
          suppressPhaseBeep: enteredRunning && Boolean(cbRef.current.playStartCue),
        });
      }
    };

    tick();
    const id = window.setInterval(tick, 100);
    const onVis = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [isTicking, commitState, dispatchEvents]);

  const mappedStatus: PacerStatus =
    engineState.status === 'done' ? 'idle' : engineState.status;

  const visualPhase = getMetronomeVisualPhase(
    engineState.status,
    engineState.phase,
    cadence.tempoStart,
  );

  return {
    status: mappedStatus,
    currentRep: engineState.currentRep,
    targetReps,
    side: engineState.side,
    phase: engineState.phase,
    visualPhase,
    phaseLabel: engineState.phaseLabel,
    phaseSecLeft: engineState.phaseSecLeft,
    prepSecLeft: engineState.status === 'idle' ? METRONOME_PREP_SEC : engineState.prepSecLeft,
    switchSecLeft: engineState.switchSecLeft,
    speed,
    start,
    pause,
    resume,
    stop,
    skipPrep,
    setSpeed,
  };
}
