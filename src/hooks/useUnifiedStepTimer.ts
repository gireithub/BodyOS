import { useCallback, useEffect, useRef, useState } from 'react';
import {
  shouldTriggerFiveSecondsCue,
  shouldTriggerHoldLastRepsCue,
} from '../domain/flowGuidance';
import type { AudioCuesApi } from './useAudioCues';

export type StepTimerStatus = 'idle' | 'prep' | 'running' | 'paused' | 'switch-side' | 'done';

export interface BreathGuideState {
  phase: 'inhale' | 'exhale';
  progressPct: number;
  secLeft: number;
}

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
  /** 切换至新 stepKey 后是否自动进入 3 秒预备并开始计时 */
  autoStart?: boolean;
  onAutoStartConsumed?: () => void;
  /** 本项完成后若自动切到下一项，合并播报下一项名称 */
  nextStepName?: string;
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
  // Breath guide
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

const PREP_SEC = 3;
const SWITCH_SIDE_SEC = 5;
const HOLD_RELAX_SEC = 2;

/**
 * 统一防漂移步骤计时引擎（供静态拉伸、计时康复、保持类康复、长途开车急救共用）：
 * - 全部使用绝对时间戳驱动，彻底修复旧版 RehabRunner 保持计时的 1 秒死循环 Bug
 * - 统一提供 3-2-1 摆姿预备、暂停/继续、-10s/+10s 微调、单侧 5 秒换边缓冲、4-6 深呼吸引导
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
  autoStart = false,
  onAutoStartConsumed,
  nextStepName,
}: UnifiedStepTimerOptions): UnifiedStepTimerApi {
  const [status, setStatus] = useState<StepTimerStatus>('idle');
  const [side, setSide] = useState<1 | 2>(1);
  const [prepSecLeft, setPrepSecLeft] = useState(PREP_SEC);
  const [switchSecLeft, setSwitchSecLeft] = useState(SWITCH_SIDE_SEC);
  const [remainingSec, setRemainingSec] = useState(durationSec);
  const [totalSec, setTotalSec] = useState(durationSec);

  const [holdPhase, setHoldPhase] = useState<'hold' | 'relax'>('hold');
  const [holdRepsDone, setHoldRepsDone] = useState(0);
  const [holdSecLeft, setHoldSecLeft] = useState(holdSecPerRep);
  const [breath, setBreath] = useState<BreathGuideState | null>(null);

  const optsRef = useRef({
    mode,
    durationSec,
    holdSecPerRep,
    targetReps,
    perSide,
    enableBreathGuide,
    breathAudioEnabled,
    audio,
    onFlash,
    onComplete,
    autoStart,
    onAutoStartConsumed,
    nextStepName,
  });
  optsRef.current = {
    mode,
    durationSec,
    holdSecPerRep,
    targetReps,
    perSide,
    enableBreathGuide,
    breathAudioEnabled,
    audio,
    onFlash,
    onComplete,
    autoStart,
    onAutoStartConsumed,
    nextStepName,
  };

  // 所有计时基准使用绝对时间戳（毫秒）
  const engineRef = useRef({
    status: 'idle' as StepTimerStatus,
    side: 1 as 1 | 2,
    phaseEndMs: 0,
    phaseStartMs: 0,
    pausedAtMs: 0,
    pausedRemainingMs: 0,
    totalSec: durationSec,
    lastSpokenPrep: -1,
    lastBreathPhase: '' as '' | 'inhale' | 'exhale',
    fiveSecCueFired: false,
    // hold mode
    holdPhase: 'hold' as 'hold' | 'relax',
    holdRepsDone: 0,
  });

  const stop = useCallback(() => {
    const dur = optsRef.current.durationSec;
    engineRef.current = {
      status: 'idle',
      side: 1,
      phaseEndMs: 0,
      phaseStartMs: 0,
      pausedAtMs: 0,
      pausedRemainingMs: 0,
      totalSec: dur,
      lastSpokenPrep: -1,
      lastBreathPhase: '',
      fiveSecCueFired: false,
      holdPhase: 'hold',
      holdRepsDone: 0,
    };
    setStatus('idle');
    setSide(1);
    setPrepSecLeft(PREP_SEC);
    setSwitchSecLeft(SWITCH_SIDE_SEC);
    setRemainingSec(dur);
    setTotalSec(dur);
    setHoldPhase('hold');
    setHoldRepsDone(0);
    setHoldSecLeft(optsRef.current.holdSecPerRep);
    setBreath(null);
  }, []);

  const enterRunning = useCallback((forSide: 1 | 2) => {
    const now = Date.now();
    const { mode: m, durationSec: dur, holdSecPerRep: holdSec, audio: a } = optsRef.current;
    engineRef.current.status = 'running';
    engineRef.current.side = forSide;
    engineRef.current.phaseStartMs = now;
    engineRef.current.lastBreathPhase = '';
    engineRef.current.fiveSecCueFired = false;
    setSide(forSide);
    setStatus('running');

    if (m === 'timed') {
      engineRef.current.totalSec = dur;
      engineRef.current.phaseEndMs = now + dur * 1000;
      // 预置首段呼吸为 'inhale'，避免刚进入 running 时与 playBreathCue('inhale') 同帧重叠
      engineRef.current.lastBreathPhase = 'inhale';
      setTotalSec(dur);
      setRemainingSec(dur);
      a.playStartCue();
    } else {
      engineRef.current.holdPhase = 'hold';
      engineRef.current.holdRepsDone = 0;
      engineRef.current.phaseEndMs = now + holdSec * 1000;
      setHoldPhase('hold');
      setHoldRepsDone(0);
      setHoldSecLeft(holdSec);
      a.playStartCue();
    }
  }, []);

  const start = useCallback(() => {
    const now = Date.now();
    optsRef.current.audio.unlock();
    engineRef.current = {
      ...engineRef.current,
      status: 'prep',
      side: 1,
      phaseStartMs: now,
      phaseEndMs: now + PREP_SEC * 1000,
      pausedRemainingMs: 0,
      lastSpokenPrep: PREP_SEC,
      lastBreathPhase: '',
      fiveSecCueFired: false,
      holdPhase: 'hold',
      holdRepsDone: 0,
    };
    setStatus('prep');
    setSide(1);
    setPrepSecLeft(PREP_SEC);
    optsRef.current.audio.playPrepBeat(PREP_SEC);
  }, []);

  useEffect(() => {
    stop();
    if (!optsRef.current.autoStart) return;
    optsRef.current.onAutoStartConsumed?.();
    const timer = window.setTimeout(() => {
      start();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [stepKey, durationSec, holdSecPerRep, stop, start]);

  const skipPrep = useCallback(() => {
    const st = engineRef.current.status;
    if (st === 'prep') {
      enterRunning(1);
    } else if (st === 'switch-side') {
      enterRunning(2);
    }
  }, [enterRunning]);

  const pause = useCallback(() => {
    if (engineRef.current.status !== 'running') return;
    const now = Date.now();
    const remMs = Math.max(200, engineRef.current.phaseEndMs - now);
    engineRef.current.pausedAtMs = now;
    engineRef.current.pausedRemainingMs = remMs;
    engineRef.current.status = 'paused';
    setStatus('paused');
  }, []);

  const resume = useCallback(() => {
    if (engineRef.current.status !== 'paused') return;
    const now = Date.now();
    optsRef.current.audio.unlock();
    if (engineRef.current.pausedAtMs > 0) {
      engineRef.current.phaseStartMs += Math.max(0, now - engineRef.current.pausedAtMs);
      engineRef.current.pausedAtMs = 0;
    }
    engineRef.current.phaseEndMs = now + engineRef.current.pausedRemainingMs;
    engineRef.current.status = 'running';
    setStatus('running');
  }, []);

  const adjustSec = useCallback((delta: number) => {
    if (optsRef.current.mode !== 'timed') return;
    const st = engineRef.current.status;
    if (st === 'running') {
      const now = Date.now();
      const currentRemMs = Math.max(0, engineRef.current.phaseEndMs - now);
      const nextRemMs =
        delta < 0
          ? Math.max(1000, Math.min(currentRemMs, currentRemMs + delta * 1000))
          : Math.max(5000, currentRemMs + delta * 1000);
      engineRef.current.phaseEndMs = now + nextRemMs;
      const nextRemSec = Math.ceil(nextRemMs / 1000);
      if (nextRemSec > engineRef.current.totalSec) {
        engineRef.current.totalSec = nextRemSec;
        setTotalSec(nextRemSec);
      }
      if (nextRemSec > 5) {
        engineRef.current.fiveSecCueFired = false;
      }
      setRemainingSec(nextRemSec);
    } else if (st === 'paused') {
      const currentRemMs = engineRef.current.pausedRemainingMs;
      const nextRemMs =
        delta < 0
          ? Math.max(1000, Math.min(currentRemMs, currentRemMs + delta * 1000))
          : Math.max(5000, currentRemMs + delta * 1000);
      engineRef.current.pausedRemainingMs = nextRemMs;
      const nextRemSec = Math.ceil(nextRemMs / 1000);
      if (nextRemSec > engineRef.current.totalSec) {
        engineRef.current.totalSec = nextRemSec;
        setTotalSec(nextRemSec);
      }
      if (nextRemSec > 5) {
        engineRef.current.fiveSecCueFired = false;
      }
      setRemainingSec(nextRemSec);
    }
  }, []);

  useEffect(() => {
    if (status !== 'prep' && status !== 'running' && status !== 'switch-side') {
      return;
    }

    const tick = () => {
      const now = Date.now();
      const eng = engineRef.current;
      const opts = optsRef.current;

      if (eng.status === 'prep') {
        const rem = Math.max(0, Math.ceil((eng.phaseEndMs - now) / 1000));
        setPrepSecLeft(rem);
        if (rem > 0 && rem < eng.lastSpokenPrep) {
          eng.lastSpokenPrep = rem;
          opts.audio.playPrepBeat(rem);
        } else if (rem <= 0) {
          enterRunning(1);
        }
        return;
      }

      if (eng.status === 'switch-side') {
        const rem = Math.max(0, Math.ceil((eng.phaseEndMs - now) / 1000));
        setSwitchSecLeft(rem);
        if (rem > 0 && rem <= 3 && rem < eng.lastSpokenPrep) {
          eng.lastSpokenPrep = rem;
          opts.audio.playPrepBeat(rem);
        } else if (rem <= 0) {
          enterRunning(2);
        }
        return;
      }

      if (eng.status !== 'running') return;

      if (opts.mode === 'timed') {
        const remMs = Math.max(0, eng.phaseEndMs - now);
        const rem = Math.ceil(remMs / 1000);
        setRemainingSec(rem);

        const firedFiveSecNow = shouldTriggerFiveSecondsCue(
          eng.totalSec,
          rem,
          eng.fiveSecCueFired,
        );
        if (firedFiveSecNow) {
          eng.fiveSecCueFired = true;
          opts.audio.playFiveSecondsCue();
        }

        // 4-6 深呼吸引导
        if (opts.enableBreathGuide && remMs > 0) {
          const elapsedInRun = Math.max(0, (now - eng.phaseStartMs) / 1000);
          const cyclePos = elapsedInRun % 10;
          const isInhale = cyclePos < 4;
          const bPhase: 'inhale' | 'exhale' = isInhale ? 'inhale' : 'exhale';
          const progressPct = isInhale ? (cyclePos / 4) * 100 : ((cyclePos - 4) / 6) * 100;
          const secLeft = isInhale ? Math.ceil(4 - cyclePos) : Math.ceil(10 - cyclePos);
          setBreath({ phase: bPhase, progressPct, secLeft });
          if (eng.lastBreathPhase !== bPhase) {
            eng.lastBreathPhase = bPhase;
            if (opts.breathAudioEnabled && !firedFiveSecNow) {
              opts.audio.playBreathCue(bPhase);
            }
          }
        } else {
          setBreath(null);
        }

        if (remMs <= 0) {
          if (opts.perSide && eng.side === 1) {
            eng.status = 'switch-side';
            eng.phaseStartMs = now;
            eng.phaseEndMs = now + SWITCH_SIDE_SEC * 1000;
            eng.lastSpokenPrep = SWITCH_SIDE_SEC + 1;
            setStatus('switch-side');
            setSwitchSecLeft(SWITCH_SIDE_SEC);
            setBreath(null);
            opts.audio.playSwitchSide();
            opts.onFlash?.('timer');
          } else {
            eng.status = 'done';
            setStatus('done');
            setBreath(null);
            opts.audio.playSetComplete(opts.nextStepName);
            opts.onFlash?.('accent');
            opts.onComplete();
          }
        }
        return;
      }

      // Hold-Rep 模式（每次保持 holdSecPerRep 秒 + 放松 2 秒，自动累计次数）
      const remMs = Math.max(0, eng.phaseEndMs - now);
      const rem = Math.ceil(remMs / 1000);
      setHoldSecLeft(rem);

      if (remMs <= 0) {
        if (eng.holdPhase === 'hold') {
          const nextDone = eng.holdRepsDone + 1;
          eng.holdRepsDone = nextDone;
          setHoldRepsDone(nextDone);

          if (nextDone >= opts.targetReps) {
            if (opts.perSide && eng.side === 1) {
              eng.status = 'switch-side';
              eng.phaseStartMs = now;
              eng.phaseEndMs = now + SWITCH_SIDE_SEC * 1000;
              eng.lastSpokenPrep = SWITCH_SIDE_SEC + 1;
              setStatus('switch-side');
              setSwitchSecLeft(SWITCH_SIDE_SEC);
              opts.audio.playSwitchSide();
              opts.onFlash?.('rehab');
            } else {
              eng.status = 'done';
              setStatus('done');
              opts.audio.playSetComplete(opts.nextStepName);
              opts.onFlash?.('accent');
              opts.onComplete();
            }
          } else {
            const prevEnd = eng.phaseEndMs;
            const relaxDurMs = HOLD_RELAX_SEC * 1000;
            eng.holdPhase = 'relax';
            eng.phaseEndMs = prevEnd + relaxDurMs > now + 50 ? prevEnd + relaxDurMs : now + relaxDurMs;
            setHoldPhase('relax');
            setHoldSecLeft(HOLD_RELAX_SEC);
            if (shouldTriggerHoldLastRepsCue(opts.targetReps, nextDone)) {
              opts.audio.playLastRepsCue();
            } else {
              opts.audio.playMetronomePhase('eccentric');
            }
          }
        } else {
          const prevEnd = eng.phaseEndMs;
          const holdDurMs = opts.holdSecPerRep * 1000;
          eng.holdPhase = 'hold';
          eng.phaseEndMs = prevEnd + holdDurMs > now + 50 ? prevEnd + holdDurMs : now + holdDurMs;
          setHoldPhase('hold');
          setHoldSecLeft(opts.holdSecPerRep);
          opts.audio.playMetronomePhase('concentric');
        }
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
  }, [status, enterRunning]);

  const visualPhase: 'idle' | 'start' | 'peak' =
    status === 'running'
      ? mode === 'hold'
        ? holdPhase === 'hold'
          ? 'peak'
          : 'start'
        : 'peak'
      : status === 'prep' || status === 'switch-side'
        ? 'start'
        : 'idle';

  return {
    status,
    side,
    prepSecLeft,
    switchSecLeft,
    remainingSec,
    totalSec,
    holdPhase,
    holdRepsDone,
    holdTargetReps: targetReps,
    holdSecLeft,
    breath,
    visualPhase,
    start,
    pause,
    resume,
    stop,
    skipPrep,
    adjustSec,
  };
}
