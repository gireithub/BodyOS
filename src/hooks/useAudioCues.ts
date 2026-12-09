import { useCallback, useEffect, useRef } from 'react';

interface AudioSessionLike {
  type: 'auto' | 'playback' | 'transient' | 'transient-solo' | 'ambient' | 'play-and-record';
}

export type MetronomePhase = 'eccentric' | 'pause' | 'concentric';

export function useAudioCues(enabled: boolean) {
  const ctxRef = useRef<AudioContext | null>(null);

  const ensureContext = useCallback((): AudioContext | null => {
    if (!enabled || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!ctxRef.current) {
      try {
        const nav = navigator as unknown as { audioSession?: AudioSessionLike };
        if (nav.audioSession) {
          nav.audioSession.type = 'ambient';
        }
      } catch {
        // Ignore if unsupported
      }
      ctxRef.current = new AudioCtx();
    }

    const ctx = ctxRef.current;
    // 兼容 iOS 特有的 'interrupted' 以及标准 'suspended' 状态
    const state = ctx.state as AudioContextState | 'interrupted';
    if (state === 'suspended' || state === 'interrupted') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  }, [enabled]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible' && ctxRef.current) {
        const state = ctxRef.current.state as AudioContextState | 'interrupted';
        if (state === 'suspended' || state === 'interrupted') {
          void ctxRef.current.resume().catch(() => {});
        }
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const beep = useCallback(
    (freq: number, durationSec: number, gainPeak = 0.2, offsetSec = 0, type: OscillatorType = 'sine') => {
      const ctx = ensureContext();
      if (!ctx) return;
      try {
        const now = ctx.currentTime + offsetSec;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + durationSec + 0.02);
      } catch {
        // Ignore synthesis error on restricted devices
      }
    },
    [ensureContext],
  );

  const unlock = useCallback(() => {
    ensureContext();
  }, [ensureContext]);

  const playCheck = useCallback(() => {
    beep(880, 0.09, 0.16);
  }, [beep]);

  const playRestDone = useCallback(() => {
    beep(880, 0.16, 0.24, 0, 'triangle');
    beep(1174.66, 0.26, 0.26, 0.18, 'triangle');
  }, [beep]);

  const playSwitchSide = useCallback(() => {
    beep(659.25, 0.14, 0.22, 0, 'triangle');
    beep(880, 0.18, 0.22, 0.16, 'triangle');
  }, [beep]);

  const playPrepBeat = useCallback(
    (count: number) => {
      beep(count === 1 ? 784 : 523.25, 0.11, 0.18);
    },
    [beep],
  );

  const playMetronomePhase = useCallback(
    (phase: MetronomePhase) => {
      if (phase === 'eccentric') {
        beep(392, 0.12, 0.18, 0, 'sine');
      } else if (phase === 'pause') {
        beep(523.25, 0.08, 0.14, 0, 'triangle');
      } else {
        beep(784, 0.13, 0.22, 0, 'triangle');
      }
    },
    [beep],
  );

  const playBreathCue = useCallback(
    (phase: 'inhale' | 'exhale') => {
      if (phase === 'inhale') {
        beep(329.63, 0.14, 0.08, 0, 'sine');
      } else {
        beep(261.63, 0.18, 0.08, 0, 'sine');
      }
    },
    [beep],
  );

  const playRepTick = useCallback(() => {
    beep(660, 0.06, 0.12, 0, 'sine');
  }, [beep]);

  return {
    unlock,
    playCheck,
    playRestDone,
    playSwitchSide,
    playPrepBeat,
    playMetronomePhase,
    playBreathCue,
    playRepTick,
  };
}
