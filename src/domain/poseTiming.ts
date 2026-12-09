import { parseTempo } from './compose';
import type { TechniqueKind } from '../types/models';

export interface PoseTimingOptions {
  tempo?: string;
  tempoStart?: 'eccentric' | 'concentric';
  technique?: TechniqueKind;
  holdSecPerRep?: number;
  speed?: 0.5 | 1;
  freezeAt?: 'start' | 'end' | null;
  phaseLabels?: [string, string];
}

export interface PosePhaseResult {
  /** Normalized pose progress in [0, 1] (0 = start pose, 1 = end/peak/bottom pose) */
  t: number;
  /** Human-readable Chinese stage label */
  stageLabel: string;
  /** Full loop duration in ms at 1x speed */
  cycleMs: number;
}

function smoothstep(u: number): number {
  const clamped = Math.max(0, Math.min(1, u));
  return clamped * clamped * (3 - 2 * clamped);
}

/**
 * 根据主训节奏（如 3-1-1 / 3-2-1 / 1.5-rep）、康复保持时长（holdSecPerRep）
 * 或默认呼吸周期计算当前动画进度 t ∈ [0, 1] 与阶段文案。
 */
export function evaluatePosePhase(
  elapsedMs: number,
  options: PoseTimingOptions = {},
): PosePhaseResult {
  const {
    tempo,
    tempoStart = 'eccentric',
    technique,
    holdSecPerRep,
    speed = 1,
    freezeAt = null,
    phaseLabels,
  } = options;

  const startLabel = phaseLabels?.[0] ?? '起始位';
  const endLabel = phaseLabels?.[1] ?? '底部位 / 顶峰位';

  // 1. 静态定格优先
  if (freezeAt === 'start') {
    return { t: 0, stageLabel: startLabel, cycleMs: 2800 };
  }
  if (freezeAt === 'end') {
    return { t: 1, stageLabel: endLabel, cycleMs: 2800 };
  }

  const scaledMs = Math.max(0, elapsedMs) * speed;

  // 2. 主训节奏驱动（支持 1.5 次、底部停顿、顶峰停顿）
  if (tempo) {
    const [rawEcc, rawPause, rawCon] = parseTempo(tempo);
    const eccMs = Math.max(800, rawEcc * 1000);
    const conMs = Math.max(700, rawCon * 1000);
    const minPauseSec =
      technique === 'bottom-pause-2s' || technique === 'peak-hold-2s' ? 2 : 0;
    const pauseMs = Math.max(rawPause, minPauseSec) * 1000;
    const topRestMs = 600;

    if (technique === '1.5-rep') {
      // 0 -> 1 (全下) -> 0.5 (半起) -> 1 (再下到底) -> 0 (全起) -> 顶停
      const halfUpMs = Math.max(600, Math.round(conMs * 0.7));
      const halfDownMs = Math.max(700, Math.round(eccMs * 0.55));
      const cycleMs = eccMs + pauseMs + halfUpMs + halfDownMs + conMs + topRestMs;
      const m = scaledMs % cycleMs;

      if (m < eccMs) {
        return {
          t: smoothstep(m / eccMs),
          stageLabel: `${tempo} · 慢离心下放`,
          cycleMs,
        };
      }
      if (m < eccMs + pauseMs) {
        return {
          t: 1,
          stageLabel: `${tempo} · 底部停顿`,
          cycleMs,
        };
      }
      if (m < eccMs + pauseMs + halfUpMs) {
        const u = (m - eccMs - pauseMs) / halfUpMs;
        return {
          t: 1 - 0.5 * smoothstep(u),
          stageLabel: '1.5 次 · 半程起落',
          cycleMs,
        };
      }
      if (m < eccMs + pauseMs + halfUpMs + halfDownMs) {
        const u = (m - eccMs - pauseMs - halfUpMs) / halfDownMs;
        return {
          t: 0.5 + 0.5 * smoothstep(u),
          stageLabel: '1.5 次 · 再下到底',
          cycleMs,
        };
      }
      if (m < eccMs + pauseMs + halfUpMs + halfDownMs + conMs) {
        const u = (m - eccMs - pauseMs - halfUpMs - halfDownMs) / conMs;
        return {
          t: 1 - smoothstep(u),
          stageLabel: `${tempo} · 全程发力起身`,
          cycleMs,
        };
      }
      return {
        t: 0,
        stageLabel: startLabel,
        cycleMs,
      };
    }

    const forwardMs = tempoStart === 'concentric' ? conMs : eccMs;
    const backwardMs = tempoStart === 'concentric' ? eccMs : conMs;
    const forwardLabel =
      tempoStart === 'concentric' ? `${tempo} · 发力拉起/推起` : `${tempo} · 慢离心下放`;
    const holdLabel =
      technique === 'peak-hold-2s' || tempoStart === 'concentric'
        ? `${tempo} · 顶峰停顿`
        : `${tempo} · 底部停顿`;
    const backwardLabel =
      tempoStart === 'concentric' ? `${tempo} · 慢离心回放` : `${tempo} · 发力推起/起身`;

    const cycleMs = forwardMs + pauseMs + backwardMs + topRestMs;
    const m = scaledMs % cycleMs;

    if (m < forwardMs) {
      return { t: smoothstep(m / forwardMs), stageLabel: forwardLabel, cycleMs };
    }
    if (m < forwardMs + pauseMs) {
      return { t: 1, stageLabel: holdLabel, cycleMs };
    }
    if (m < forwardMs + pauseMs + backwardMs) {
      const u = (m - forwardMs - pauseMs) / backwardMs;
      return { t: 1 - smoothstep(u), stageLabel: backwardLabel, cycleMs };
    }
    return { t: 0, stageLabel: startLabel, cycleMs };
  }

  // 3. 康复/保持类节拍（holdSecPerRep）
  if (holdSecPerRep && holdSecPerRep > 0) {
    const enterMs = 800;
    const holdVisualMs = Math.min(holdSecPerRep, 4) * 1000;
    const relaxMs = 800;
    const restMs = 800;
    const cycleMs = enterMs + holdVisualMs + relaxMs + restMs;
    const m = scaledMs % cycleMs;

    if (m < enterMs) {
      return { t: smoothstep(m / enterMs), stageLabel: endLabel, cycleMs };
    }
    if (m < enterMs + holdVisualMs) {
      return { t: 1, stageLabel: `保持 ${holdSecPerRep}s`, cycleMs };
    }
    if (m < enterMs + holdVisualMs + relaxMs) {
      const u = (m - enterMs - holdVisualMs) / relaxMs;
      return { t: 1 - smoothstep(u), stageLabel: '缓慢放松回位', cycleMs };
    }
    return { t: 0, stageLabel: startLabel, cycleMs };
  }

  // 4. 默认平滑往返
  const cycleMs = 2800;
  const phase = (scaledMs % cycleMs) / cycleMs;
  const t = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
  const stageLabel = t < 0.45 ? startLabel : endLabel;
  return { t, stageLabel, cycleMs };
}
