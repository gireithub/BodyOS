import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { audioController } from '../core/audioController';
import { parseTempo } from '../domain/compose';
import type { WarmupCadence } from '../domain/flowGuidance';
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
  playMetronomePhase: (phase: MetronomePhase) => void;
  playSwitchSide: () => void;
  playRestDone: () => void;
  playSetComplete?: (nextStepName?: string) => void;
  playLastRepsCue?: () => void;
  playRepTick?: () => void;
  autoStart?: boolean;
  onAutoStartConsumed?: () => void;
  nextStepName?: string;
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

const PREP_SEC = 3;
const SWITCH_SEC = 4;

/**
 * 绝对时间戳防漂移热身跟练计次器：
 * - 切后台/低电量模式不漂移
 * - 内置 3-2-1 预备、单侧 4 秒换边缓冲、偏慢/标准/偏快三档调速与暂停续接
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
  autoStart = false,
  onAutoStartConsumed,
  nextStepName,
}: UseGuidedRepPacerOptions): GuidedRepPacerState {
  const [status, setStatus] = useState<PacerStatus>('idle');
  const [currentRep, setCurrentRep] = useState(0);
  const [side, setSide] = useState<1 | 2>(1);
  const [phase, setPhase] = useState<MetronomePhase | 'idle'>('idle');
  const [phaseLabel, setPhaseLabel] = useState('');
  const [phaseSecLeft, setPhaseSecLeft] = useState(0);
  const [prepSecLeft, setPrepSecLeft] = useState(PREP_SEC);
  const [switchSecLeft, setSwitchSecLeft] = useState(SWITCH_SEC);
  const [speed, setSpeedState] = useState<PacerSpeed>(1);

  const segments = useMemo(() => {
    const [ecc, pause, conc] = parseTempo(cadence.tempo);
    const list: Array<{ phase: MetronomePhase; duration: number; label: string }> =
      cadence.tempoStart === 'eccentric'
        ? [
            ...(ecc > 0 ? [{ phase: 'eccentric' as const, duration: ecc, label: cadence.phaseLabels.eccentric }] : []),
            ...(pause > 0 ? [{ phase: 'pause' as const, duration: pause, label: cadence.phaseLabels.pause }] : []),
            ...(conc > 0 ? [{ phase: 'concentric' as const, duration: conc, label: cadence.phaseLabels.concentric }] : []),
          ]
        : [
            ...(conc > 0 ? [{ phase: 'concentric' as const, duration: conc, label: cadence.phaseLabels.concentric }] : []),
            ...(pause > 0 ? [{ phase: 'pause' as const, duration: pause, label: cadence.phaseLabels.pause }] : []),
            ...(ecc > 0 ? [{ phase: 'eccentric' as const, duration: ecc, label: cadence.phaseLabels.eccentric }] : []),
          ];
    return list.length > 0
      ? list
      : [{ phase: 'eccentric' as const, duration: 2, label: cadence.phaseLabels.eccentric }];
  }, [cadence]);

  const ref = useRef({
    status: 'idle' as PacerStatus,
    currentRep: 0,
    side: 1 as 1 | 2,
    segIdx: 0,
    phaseEndMs: 0,
    pausedRemainingMs: 0,
    lastSpokenSec: -1,
    speed: 1 as PacerSpeed,
  });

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
    segments,
    targetReps,
    perSide,
    autoStart,
    onAutoStartConsumed,
    nextStepName,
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
    segments,
    targetReps,
    perSide,
    autoStart,
    onAutoStartConsumed,
    nextStepName,
  };

  const stop = useCallback(() => {
    ref.current = {
      status: 'idle',
      currentRep: 0,
      side: 1,
      segIdx: 0,
      phaseEndMs: 0,
      pausedRemainingMs: 0,
      lastSpokenSec: -1,
      speed: ref.current.speed,
    };
    setStatus('idle');
    setCurrentRep(0);
    setSide(1);
    setPhase('idle');
    setPhaseLabel('');
    setPhaseSecLeft(0);
    setPrepSecLeft(PREP_SEC);
    setSwitchSecLeft(SWITCH_SEC);
  }, []);

  const enterSeg = useCallback((segIdx: number, anchorMs?: number, phaseOffsetSec = 0) => {
    const seg = cbRef.current.segments[segIdx];
    const durMs = Math.max(400, Math.round((seg.duration * 1000) / ref.current.speed));
    const now = Date.now();
    const candidateEnd = anchorMs !== undefined ? anchorMs + durMs : now + durMs;
    ref.current.status = 'running';
    ref.current.segIdx = segIdx;
    ref.current.phaseEndMs = candidateEnd > now + 50 ? candidateEnd : now + durMs;
    setStatus('running');
    setPhase(seg.phase);
    setPhaseLabel(seg.label);
    setPhaseSecLeft(seg.duration);
    if (phaseOffsetSec > 0) {
      // 避免与刚触发的 rep-tick / last-reps 语音/音调在同帧重叠
      window.setTimeout(() => {
        if (ref.current.status === 'running' && ref.current.segIdx === segIdx) {
          cbRef.current.playMetronomePhase(seg.phase);
        }
      }, Math.round(phaseOffsetSec * 1000));
    } else {
      cbRef.current.playMetronomePhase(seg.phase);
    }
  }, []);

  const start = useCallback(() => {
    audioController.unlock();
    const now = Date.now();
    ref.current = {
      ...ref.current,
      status: 'prep',
      currentRep: 0,
      side: 1,
      segIdx: 0,
      phaseEndMs: now + PREP_SEC * 1000,
      pausedRemainingMs: 0,
      lastSpokenSec: PREP_SEC,
    };
    setStatus('prep');
    setCurrentRep(0);
    setSide(1);
    setPhase('idle');
    setPhaseLabel('准备姿势');
    setPrepSecLeft(PREP_SEC);
    cbRef.current.playPrepBeat(PREP_SEC);
  }, []);

  useEffect(() => {
    stop();
    if (!cbRef.current.autoStart) return;
    cbRef.current.onAutoStartConsumed?.();
    const timer = window.setTimeout(() => {
      start();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [stepKey, stop, start]);

  const skipPrep = useCallback(() => {
    audioController.unlock();
    if (ref.current.status === 'prep') {
      cbRef.current.playStartCue?.();
      enterSeg(0);
    } else if (ref.current.status === 'switch-side') {
      ref.current.side = 2;
      ref.current.currentRep = 0;
      setSide(2);
      setCurrentRep(0);
      cbRef.current.playStartCue?.();
      enterSeg(0);
    }
  }, [enterSeg]);

  const pause = useCallback(() => {
    if (ref.current.status !== 'running') return;
    audioController.cancelSpeech();
    ref.current.pausedRemainingMs = Math.max(200, ref.current.phaseEndMs - Date.now());
    ref.current.status = 'paused';
    setStatus('paused');
  }, []);

  const resume = useCallback(() => {
    if (ref.current.status !== 'paused') return;
    audioController.unlock();
    ref.current.phaseEndMs = Date.now() + ref.current.pausedRemainingMs;
    ref.current.status = 'running';
    setStatus('running');
  }, []);

  const setSpeed = useCallback((next: PacerSpeed) => {
    const prevSpeed = ref.current.speed;
    if (prevSpeed !== next) {
      const now = Date.now();
      if (ref.current.status === 'running') {
        const remMs = Math.max(100, ref.current.phaseEndMs - now);
        ref.current.phaseEndMs = now + Math.max(200, Math.round((remMs * prevSpeed) / next));
      } else if (ref.current.status === 'paused') {
        ref.current.pausedRemainingMs = Math.max(
          200,
          Math.round((ref.current.pausedRemainingMs * prevSpeed) / next),
        );
      }
    }
    ref.current.speed = next;
    setSpeedState(next);
  }, []);

  useEffect(() => {
    if (status !== 'prep' && status !== 'running' && status !== 'switch-side') return;

    const tick = () => {
      const now = Date.now();
      const s = ref.current;
      const cb = cbRef.current;

      if (s.status === 'prep') {
        const rem = Math.max(0, Math.ceil((s.phaseEndMs - now) / 1000));
        setPrepSecLeft(rem);
        if (rem > 0 && rem < s.lastSpokenSec) {
          s.lastSpokenSec = rem;
          cb.playPrepBeat(rem);
        } else if (rem <= 0) {
          cb.playStartCue?.();
          enterSeg(0);
        }
        return;
      }

      if (s.status === 'switch-side') {
        const rem = Math.max(0, Math.ceil((s.phaseEndMs - now) / 1000));
        setSwitchSecLeft(rem);
        if (rem > 0 && rem <= 3 && rem < s.lastSpokenSec) {
          s.lastSpokenSec = rem;
          cb.playPrepBeat(rem);
        } else if (rem <= 0) {
          s.side = 2;
          s.currentRep = 0;
          setSide(2);
          setCurrentRep(0);
          cb.playStartCue?.();
          enterSeg(0);
        }
        return;
      }

      if (s.status !== 'running') return;

      const curSeg = cb.segments[s.segIdx];
      const remMs = Math.max(0, s.phaseEndMs - now);
      const rawSecLeft = Math.max(1, Math.ceil((remMs * s.speed - 0.5) / 1000));
      const secLeft = curSeg ? Math.min(curSeg.duration, rawSecLeft) : rawSecLeft;
      setPhaseSecLeft(secLeft);

      if (remMs <= 0) {
        const prevEnd = s.phaseEndMs;
        const nextSegIdx = s.segIdx + 1;
        if (nextSegIdx < cb.segments.length) {
          enterSeg(nextSegIdx, prevEnd);
          return;
        }

        const nextRep = s.currentRep + 1;
        s.currentRep = nextRep;
        setCurrentRep(nextRep);

        if (nextRep >= cb.targetReps) {
          if (cb.perSide && s.side === 1) {
            s.status = 'switch-side';
            s.phaseEndMs = now + SWITCH_SEC * 1000;
            s.lastSpokenSec = SWITCH_SEC + 1;
            setStatus('switch-side');
            setSwitchSecLeft(SWITCH_SEC);
            setPhase('idle');
            setPhaseLabel('换另一侧');
            cb.playSwitchSide();
            return;
          }
          if (cb.playSetComplete) {
            cb.playSetComplete(cb.nextStepName);
          } else {
            cb.playRestDone();
          }
          stop();
          cb.onSetComplete();
          return;
        }

        if (cb.targetReps >= 6 && cb.targetReps - nextRep === 3 && cb.playLastRepsCue) {
          cb.playLastRepsCue();
        } else {
          cb.playRepTick?.();
        }
        enterSeg(0, prevEnd, 0.12);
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
  }, [status, enterSeg, stop]);

  const visualPhase: 'idle' | 'start' | 'peak' =
    status === 'running'
      ? phase === 'pause' || phase === cadence.tempoStart
        ? 'peak'
        : 'start'
      : status === 'prep'
        ? 'start'
        : 'idle';

  return {
    status,
    currentRep,
    targetReps,
    side,
    phase,
    visualPhase,
    phaseLabel,
    phaseSecLeft,
    prepSecLeft,
    switchSecLeft,
    speed,
    start,
    pause,
    resume,
    stop,
    skipPrep,
    setSpeed,
  };
}
