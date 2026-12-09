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
  secLeft: number;
}

const PHASE_LABEL: Record<MetronomePhase, string> = {
  eccentric: '下放',
  pause: '停顿',
  concentric: '发力',
};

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
    secLeft: 0,
  });

  const prepRef = useRef(playPrepBeat);
  const phaseRef = useRef(playMetronomePhase);
  prepRef.current = playPrepBeat;
  phaseRef.current = playMetronomePhase;

  useEffect(() => {
    if (!enabled) {
      setDisplay({ active: false, label: '', phase: 'idle', secLeft: 0 });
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

    let prepRemaining = 3;
    let segIdx = 0;
    let segSecLeft = segments[0].duration;

    // 立即播第一下 3 秒预备音
    prepRef.current(3);
    setDisplay({ active: true, label: '预备 3', phase: 'prep', secLeft: 3 });

    const interval = window.setInterval(() => {
      if (prepRemaining > 1) {
        prepRemaining -= 1;
        prepRef.current(prepRemaining);
        setDisplay({
          active: true,
          label: `预备 ${prepRemaining}`,
          phase: 'prep',
          secLeft: prepRemaining,
        });
        return;
      }

      if (prepRemaining === 1) {
        prepRemaining = 0;
        const seg = segments[0];
        segIdx = 0;
        segSecLeft = seg.duration;
        phaseRef.current(seg.phase);
        setDisplay({
          active: true,
          label: `${PHASE_LABEL[seg.phase]} ${segSecLeft}s`,
          phase: seg.phase,
          secLeft: segSecLeft,
        });
        return;
      }

      if (segSecLeft > 1) {
        segSecLeft -= 1;
        const seg = segments[segIdx];
        setDisplay({
          active: true,
          label: `${PHASE_LABEL[seg.phase]} ${segSecLeft}s`,
          phase: seg.phase,
          secLeft: segSecLeft,
        });
      } else {
        segIdx = (segIdx + 1) % segments.length;
        const seg = segments[segIdx];
        segSecLeft = seg.duration;
        phaseRef.current(seg.phase);
        setDisplay({
          active: true,
          label: `${PHASE_LABEL[seg.phase]} ${segSecLeft}s`,
          phase: seg.phase,
          secLeft: segSecLeft,
        });
      }
    }, 1000);

    return () => {
      window.clearInterval(interval);
    };
  }, [enabled, tempo, tempoStart]);

  return display;
}
