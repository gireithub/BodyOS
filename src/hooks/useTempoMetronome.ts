import { useEffect, useRef, useState } from 'react';
import { parseTempo } from '../domain/compose';
import type { MetronomePhase } from './useAudioCues';

interface UseTempoMetronomeOptions {
  enabled: boolean;
  tempo: string;
  tempoStart: 'eccentric' | 'concentric';
  playPrepBeat: (count: number) => void;
  playMetronomePhase: (phase: MetronomePhase) => void;
}

export interface MetronomeDisplay {
  active: boolean;
  label: string;
  phase: 'prep' | MetronomePhase | 'idle';
  visualPhase: 'idle' | 'start' | 'peak';
  secLeft: number;
}

const PHASE_LABEL: Record<MetronomePhase, string> = {
  eccentric: '下放',
  pause: '停顿',
  concentric: '发力',
};

/**
 * 绝对时间戳防漂移节拍器（不因 iOS 低电量或切后台降频产生累计误差）。
 */
export function useTempoMetronome({
  enabled,
  tempo,
  tempoStart,
  playPrepBeat,
  playMetronomePhase,
}: UseTempoMetronomeOptions): MetronomeDisplay {
  const [display, setDisplay] = useState<MetronomeDisplay>({
    active: false,
    label: '',
    phase: 'idle',
    visualPhase: 'idle',
    secLeft: 0,
  });

  const prepRef = useRef(playPrepBeat);
  const phaseRef = useRef(playMetronomePhase);
  prepRef.current = playPrepBeat;
  phaseRef.current = playMetronomePhase;

  useEffect(() => {
    if (!enabled) {
      setDisplay({ active: false, label: '', phase: 'idle', visualPhase: 'idle', secLeft: 0 });
      return;
    }

    const [ecc, pause, conc] = parseTempo(tempo);
    const segments: Array<{ phase: MetronomePhase; duration: number }> =
      tempoStart === 'eccentric'
        ? [
            ...(ecc > 0 ? [{ phase: 'eccentric' as const, duration: ecc }] : []),
            ...(pause > 0 ? [{ phase: 'pause' as const, duration: pause }] : []),
            ...(conc > 0 ? [{ phase: 'concentric' as const, duration: conc }] : []),
          ]
        : [
            ...(conc > 0 ? [{ phase: 'concentric' as const, duration: conc }] : []),
            ...(pause > 0 ? [{ phase: 'pause' as const, duration: pause }] : []),
            ...(ecc > 0 ? [{ phase: 'eccentric' as const, duration: ecc }] : []),
          ];

    if (segments.length === 0) return;

    const cycleSec = segments.reduce((sum, s) => sum + s.duration, 0);
    const startMs = Date.now();
    let lastBeatKey = '';

    const tick = () => {
      const elapsedSec = Math.floor((Date.now() - startMs) / 1000);
      if (elapsedSec < 3) {
        const prepLeft = 3 - elapsedSec;
        const key = `prep:${prepLeft}`;
        if (lastBeatKey !== key) {
          lastBeatKey = key;
          prepRef.current(prepLeft);
          setDisplay({
            active: true,
            label: `预备 ${prepLeft}`,
            phase: 'prep',
            visualPhase: 'start',
            secLeft: prepLeft,
          });
        }
        return;
      }

      const workSec = elapsedSec - 3;
      const repIdx = Math.floor(workSec / cycleSec);
      let inCycle = workSec % cycleSec;
      let segIdx = 0;
      while (segIdx < segments.length - 1 && inCycle >= segments[segIdx].duration) {
        inCycle -= segments[segIdx].duration;
        segIdx += 1;
      }

      const seg = segments[segIdx];
      const secLeft = seg.duration - inCycle;
      const segKey = `seg:${repIdx}:${segIdx}`;
      const tickKey = `${segKey}:${secLeft}`;

      if (lastBeatKey !== tickKey) {
        const enteredNewSeg = !lastBeatKey.startsWith(segKey);
        lastBeatKey = tickKey;
        if (enteredNewSeg) {
          phaseRef.current(seg.phase);
        }
        const visualPhase =
          seg.phase === 'pause' || (segIdx === 0 && inCycle >= Math.floor(seg.duration / 2))
            ? 'peak'
            : 'start';
        setDisplay({
          active: true,
          label: `${PHASE_LABEL[seg.phase]} ${secLeft}s`,
          phase: seg.phase,
          visualPhase,
          secLeft,
        });
      }
    };

    tick();
    const id = window.setInterval(tick, 120);
    return () => window.clearInterval(id);
  }, [enabled, tempo, tempoStart]);

  return display;
}
