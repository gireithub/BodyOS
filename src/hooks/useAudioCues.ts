import { useEffect, useMemo, useRef } from 'react';
import {
  audioController,
  type MetronomePhase,
  type VoiceCueId,
} from '../core/audioController';

export type { MetronomePhase, VoiceCueId };

export interface AudioCuesApi {
  unlock: () => void;
  cancelSpeech: (options?: { preserveCompletion?: boolean }) => void;
  playCheck: () => void;
  playStartCue: () => void;
  playRestDone: () => void;
  playSetComplete: () => void;
  playTargetReached: () => void;
  playLastRepsCue: () => void;
  playFiveSecondsCue: () => void;
  playSwitchSide: () => void;
  playPrepBeat: (count: number) => void;
  playMetronomePhase: (phase: MetronomePhase, offsetSec?: number) => void;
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

  useEffect(() => {
    if (!enabled || !voiceEnabled) {
      audioController.cancelSpeech();
    }
  }, [enabled, voiceEnabled]);

  return useMemo<AudioCuesApi>(() => {
    const run = (fn: () => void) => {
      if (!enabledRef.current) return;
      fn();
    };
    const voice = (cueId: VoiceCueId, offsetSec = 0) => {
      if (!enabledRef.current || !voiceEnabledRef.current) return;
      audioController.playVoiceCue(cueId, offsetSec);
    };

    return {
      // 无条件解锁 AudioContext 并预加载离线英语语音，确保静音起步后解除静音也能立即发声
      unlock: () => audioController.unlock(),
      cancelSpeech: (options) => audioController.cancelSpeech(options),
      playCheck: () => run(() => audioController.beep(880, 0.09, 0.16)),
      playStartCue: () =>
        run(() => {
          audioController.beep(880, 0.1, 0.18, 0, 'triangle');
          voice('start', 0.05);
        }),
      playRestDone: () =>
        run(() => {
          audioController.beep(880, 0.16, 0.24, 0, 'triangle');
          audioController.beep(1174.66, 0.26, 0.26, 0.18, 'triangle');
          voice('rest-over', 0.25);
        }),
      playSetComplete: () =>
        run(() => {
          audioController.beep(880, 0.14, 0.22, 0, 'triangle');
          audioController.beep(1174.66, 0.16, 0.24, 0.14, 'triangle');
          audioController.beep(1318.51, 0.28, 0.26, 0.28, 'triangle');
          voice('done', 0.24);
        }),
      playTargetReached: () =>
        run(() => {
          audioController.beep(880, 0.12, 0.2, 0, 'triangle');
          audioController.beep(1174.66, 0.2, 0.22, 0.13, 'triangle');
          voice('target-reached', 0.18);
        }),
      playLastRepsCue: () =>
        run(() => {
          audioController.beep(740, 0.08, 0.15, 0, 'triangle');
          voice('three-more', 0.06);
        }),
      playFiveSecondsCue: () =>
        run(() => {
          audioController.beep(740, 0.08, 0.15, 0, 'triangle');
          voice('five-seconds', 0.06);
        }),
      playSwitchSide: () =>
        run(() => {
          audioController.beep(659.25, 0.14, 0.22, 0, 'triangle');
          audioController.beep(880, 0.18, 0.22, 0.16, 'triangle');
          voice('switch-side', 0.18);
        }),
      playPrepBeat: (count: number) =>
        run(() => {
          audioController.beep(count === 1 ? 784 : 523.25, 0.11, 0.18);
        }),
      playMetronomePhase: (phase: MetronomePhase, offsetSec = 0) =>
        run(() => {
          if (phase === 'eccentric') {
            audioController.beep(392, 0.12, 0.18, offsetSec, 'sine');
          } else if (phase === 'pause') {
            audioController.beep(523.25, 0.08, 0.14, offsetSec, 'triangle');
          } else {
            audioController.beep(784, 0.13, 0.22, offsetSec, 'triangle');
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
