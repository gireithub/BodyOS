import { useMemo, useRef } from 'react';
import { audioController, type MetronomePhase } from '../core/audioController';

export type { MetronomePhase };

export interface AudioCuesApi {
  unlock: () => void;
  playCheck: () => void;
  playRestDone: () => void;
  playSetComplete: () => void;
  playTargetReached: () => void;
  playLastRepsCue: () => void;
  playSwitchSide: () => void;
  playPrepBeat: (count: number) => void;
  playMetronomePhase: (phase: MetronomePhase) => void;
  playBreathCue: (phase: 'inhale' | 'exhale') => void;
  playRepTick: () => void;
}

/**
 * 返回引用永久稳定的音频提示对象，绝不触发调用方 useEffect 重复重建。
 */
export function useAudioCues(enabled: boolean, voiceEnabled = true): AudioCuesApi {
  const enabledRef = useRef(enabled);
  const voiceEnabledRef = useRef(voiceEnabled);
  enabledRef.current = enabled;
  voiceEnabledRef.current = voiceEnabled;

  return useMemo<AudioCuesApi>(() => {
    const run = (fn: () => void) => {
      if (!enabledRef.current) return;
      fn();
    };
    const speak = (text: string) => {
      if (!enabledRef.current || !voiceEnabledRef.current) return;
      audioController.speak(text);
    };

    return {
      unlock: () => run(() => audioController.unlock()),
      playCheck: () => run(() => audioController.beep(880, 0.09, 0.16)),
      playRestDone: () =>
        run(() => {
          audioController.beep(880, 0.16, 0.24, 0, 'triangle');
          audioController.beep(1174.66, 0.26, 0.26, 0.18, 'triangle');
        }),
      playSetComplete: () =>
        run(() => {
          audioController.beep(880, 0.14, 0.22, 0, 'triangle');
          audioController.beep(1174.66, 0.16, 0.24, 0.14, 'triangle');
          audioController.beep(1318.51, 0.28, 0.26, 0.28, 'triangle');
          speak('本组完成');
        }),
      playTargetReached: () =>
        run(() => {
          audioController.beep(880, 0.12, 0.2, 0, 'triangle');
          audioController.beep(1174.66, 0.2, 0.22, 0.13, 'triangle');
          speak('已达标');
        }),
      playLastRepsCue: () =>
        run(() => {
          audioController.beep(740, 0.08, 0.15, 0, 'triangle');
          speak('最后 3 次');
        }),
      playSwitchSide: () =>
        run(() => {
          audioController.beep(659.25, 0.14, 0.22, 0, 'triangle');
          audioController.beep(880, 0.18, 0.22, 0.16, 'triangle');
          speak('换另一侧');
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
