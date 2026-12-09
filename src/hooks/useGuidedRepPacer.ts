import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseTempo } from '../domain/compose';
import type { WarmupCadence } from '../domain/flowGuidance';
import type { MetronomePhase } from './useAudioCues';

export type PacerStatus = 'idle' | 'prep' | 'running' | 'paused' | 'switch-side';
export type PacerSpeed = 0.75 | 1 | 1.25;

interface UseGuidedRepPacerOptions {
  /** 动作唯一键，切换动作时自动停止归零 */
  stepKey: string;
  targetReps: number;
  perSide: boolean;
  cadence: WarmupCadence;
  onSetComplete: () => void;
  playPrepBeat: (count: number) => void;
  playMetronomePhase: (phase: MetronomePhase) => void;
  playSwitchSide: () => void;
  playRestDone: () => void;
  playRepTick?: () => void;
}

export interface GuidedRepPacerState {
  status: PacerStatus;
  currentRep: number;
  targetReps: number;
  side: 1 | 2;
  phase: MetronomePhase | 'idle';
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

export function useGuidedRepPacer({
  stepKey,
  targetReps,
  perSide,
  cadence,
  onSetComplete,
  playPrepBeat,
  playMetronomePhase,
  playSwitchSide,
  playRestDone,
  playRepTick,
}: UseGuidedRepPacerOptions): GuidedRepPacerState {
  const [status, setStatus] = useState<PacerStatus>('idle');
  const [currentRep, setCurrentRep] = useState(0);
  const [side, setSide] = useState<1 | 2>(1);
  const [phase, setPhase] = useState<MetronomePhase | 'idle'>('idle');
  const [phaseLabel, setPhaseLabel] = useState('');
  const [phaseSecLeft, setPhaseSecLeft] = useState(0);
  const [prepSecLeft, setPrepSecLeft] = useState(3);
  const [switchSecLeft, setSwitchSecLeft] = useState(4);
  const [speed, setSpeed] = useState<PacerSpeed>(1);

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

  // 内部可变运行态，保证 pause/resume 精准续接且不触发多余 effect 重建
  const stateRef = useRef({
    status: 'idle' as PacerStatus,
    currentRep: 0,
    side: 1 as 1 | 2,
    segIdx: 0,
    segSecLeft: 0,
    prepLeft: 3,
    switchLeft: 4,
  });

  const callbacksRef = useRef({
    onSetComplete,
    playPrepBeat,
    playMetronomePhase,
    playSwitchSide,
    playRestDone,
    playRepTick,
    segments,
    targetReps,
    perSide,
  });
  callbacksRef.current = {
    onSetComplete,
    playPrepBeat,
    playMetronomePhase,
    playSwitchSide,
    playRestDone,
    playRepTick,
    segments,
    targetReps,
    perSide,
  };

  const stop = useCallback(() => {
    stateRef.current = {
      status: 'idle',
      currentRep: 0,
      side: 1,
      segIdx: 0,
      segSecLeft: 0,
      prepLeft: 3,
      switchLeft: 4,
    };
    setStatus('idle');
    setCurrentRep(0);
    setSide(1);
    setPhase('idle');
    setPhaseLabel('');
    setPhaseSecLeft(0);
    setPrepSecLeft(3);
    setSwitchSecLeft(4);
  }, []);

  // 切换动作时立刻停止并归零
  useEffect(() => {
    stop();
  }, [stepKey, stop]);

  const enterRunningFirstSeg = useCallback(() => {
    const first = callbacksRef.current.segments[0];
    stateRef.current.status = 'running';
    stateRef.current.segIdx = 0;
    stateRef.current.segSecLeft = first.duration;
    setStatus('running');
    setPhase(first.phase);
    setPhaseLabel(first.label);
    setPhaseSecLeft(first.duration);
    callbacksRef.current.playMetronomePhase(first.phase);
  }, []);

  const start = useCallback(() => {
    stateRef.current = {
      status: 'prep',
      currentRep: 0,
      side: 1,
      segIdx: 0,
      segSecLeft: 0,
      prepLeft: 3,
      switchLeft: 4,
    };
    setStatus('prep');
    setCurrentRep(0);
    setSide(1);
    setPhase('idle');
    setPhaseLabel('准备姿势');
    setPrepSecLeft(3);
    callbacksRef.current.playPrepBeat(3);
  }, []);

  const skipPrep = useCallback(() => {
    if (stateRef.current.status === 'prep' || stateRef.current.status === 'switch-side') {
      if (stateRef.current.status === 'switch-side') {
        stateRef.current.side = 2;
        stateRef.current.currentRep = 0;
        setSide(2);
        setCurrentRep(0);
      }
      enterRunningFirstSeg();
    }
  }, [enterRunningFirstSeg]);

  const pause = useCallback(() => {
    if (stateRef.current.status === 'running') {
      stateRef.current.status = 'paused';
      setStatus('paused');
    }
  }, []);

  const resume = useCallback(() => {
    if (stateRef.current.status === 'paused') {
      stateRef.current.status = 'running';
      setStatus('running');
    }
  }, []);

  useEffect(() => {
    if (status !== 'prep' && status !== 'running' && status !== 'switch-side') {
      return;
    }

    const tickMs = status === 'running' ? Math.round(1000 / speed) : 1000;
    const timer = window.setInterval(() => {
      const s = stateRef.current;
      const cb = callbacksRef.current;

      if (s.status === 'prep') {
        if (s.prepLeft > 1) {
          s.prepLeft -= 1;
          setPrepSecLeft(s.prepLeft);
          cb.playPrepBeat(s.prepLeft);
        } else {
          enterRunningFirstSeg();
        }
        return;
      }

      if (s.status === 'switch-side') {
        if (s.switchLeft > 1) {
          s.switchLeft -= 1;
          setSwitchSecLeft(s.switchLeft);
          cb.playPrepBeat(s.switchLeft);
        } else {
          s.side = 2;
          s.currentRep = 0;
          setSide(2);
          setCurrentRep(0);
          enterRunningFirstSeg();
        }
        return;
      }

      if (s.status === 'running') {
        if (s.segSecLeft > 1) {
          s.segSecLeft -= 1;
          setPhaseSecLeft(s.segSecLeft);
          return;
        }

        const nextSegIdx = s.segIdx + 1;
        if (nextSegIdx < cb.segments.length) {
          s.segIdx = nextSegIdx;
          const seg = cb.segments[nextSegIdx];
          s.segSecLeft = seg.duration;
          setPhase(seg.phase);
          setPhaseLabel(seg.label);
          setPhaseSecLeft(seg.duration);
          cb.playMetronomePhase(seg.phase);
          return;
        }

        // 完成 1 完整次
        s.currentRep += 1;
        setCurrentRep(s.currentRep);

        if (s.currentRep >= cb.targetReps) {
          if (cb.perSide && s.side === 1) {
            s.status = 'switch-side';
            s.switchLeft = 4;
            setStatus('switch-side');
            setSwitchSecLeft(4);
            setPhase('idle');
            setPhaseLabel('换另一侧准备');
            cb.playSwitchSide();
            return;
          }

          // 本组全部完成
          cb.playRestDone();
          stop();
          cb.onSetComplete();
          return;
        }

        // 进入下一次的第 1 个阶段
        cb.playRepTick?.();
        const first = cb.segments[0];
        s.segIdx = 0;
        s.segSecLeft = first.duration;
        setPhase(first.phase);
        setPhaseLabel(first.label);
        setPhaseSecLeft(first.duration);
        cb.playMetronomePhase(first.phase);
      }
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [status, speed, enterRunningFirstSeg, stop]);

  return {
    status,
    currentRep,
    targetReps,
    side,
    phase,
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
