import { useMemo, useRef } from 'react';
import { audioController, type MetronomePhase } from '../core/audioController';

export type { MetronomePhase };

export interface AudioCuesApi {
  unlock: () => void;
  playCheck: () => void;
  playRestDone: () => void;
  playSwitchSide: () => void;
  playPrepBeat: (count: number) => void;
  playMetronomePhase: (phase: MetronomePhase) => void;
  playBreathCue: (phase: 'inhale' | 'exhale') => void;
  playRepTick: () => void;
}

/**
 * 返回引用永久稳定的音频提示对象，绝不触发调用方 useEffect 重复重建。
 */
export function useAudioCues(enabled: boolean): AudioCuesApi {
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  return useMemo<AudioCuesApi>(() => {
    const run = (fn: () => void) => {
      if (!enabledRef.current) return;
      fn();
    };

    return {
      unlock: () => run(() => audioController.unlock()),
      playCheck: () => run(() => audioController.beep(880, 0.09, 0.16)),
      playRestDone: () =>
        run(() => {
          audioController.beep(880, 0.16, 0.24, 0, 'triangle');
          audioController.beep(1174.66, 0.26, 0.26, 0.18, 'triangle');
        }),
      playSwitchSide: () =>
        run(() => {
          audioController.beep(659.25, 0.14, 0.22, 0, 'triangle');
          audioController.beep(880, 0.18, 0.22, 0.16, 'triangle');
        }),
      playPrepBeat: (count: number) =>
        run(() => {
          audioController.beep(count === 1 ? 784 : 523.25, 0.11, 0.18);
        }),
      playMetronomePhase: (phase: MetronomePhase) =>
        run(() => {
          if (phase === 'eccentric') {
            audioController.beep(392, 0.12, 0.18, 0, 'sine');
          } else if (phase === 'pause') {
            audioController.beep(523.25, 0.08, 0.14, 0, 'triangle');
          } else {
            audioController.beep(784, 0.13, 0.22, 0, 'triangle');
          }
        }),
      playBreathCue: (phase: 'inhale' | 'exhale') =>
        run(() => {
          if (phase === 'inhale') {
            audioController.beep(329.63, 0.14, 0.08, 0, 'sine');
          } else {
            audioController.beep(261.63, 0.18, 0.08, 0, 'sine');
          }
        }),
      playRepTick: () => run(() => audioController.beep(660, 0.06, 0.12, 0, 'sine')),
    };
  }, []);
}
