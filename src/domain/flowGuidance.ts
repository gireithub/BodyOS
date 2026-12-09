import { parseTempo } from './compose';
import type { DraftFlowStep } from '../types/models';

export interface WarmupCadence {
  tempo: string;
  tempoStart: 'eccentric' | 'concentric';
  phaseLabels: {
    eccentric: string;
    pause: string;
    concentric: string;
  };
}

export interface BreathPhase {
  phase: 'inhale' | 'exhale';
  secLeft: number;
  /** 0..1 视觉缩放进度：吸气 0->1 扩张，呼气 1->0 沉降 */
  progress: number;
  label: string;
}

const DEFAULT_CADENCE: WarmupCadence = {
  tempo: '2-1-1',
  tempoStart: 'eccentric',
  phaseLabels: {
    eccentric: '慢放 / 展开',
    pause: '停顿感受',
    concentric: '发力 / 回位',
  },
};

const WARMUP_CADENCE_MAP: Record<string, WarmupCadence> = {
  'wu-open-book': {
    tempo: '2-1-2',
    tempoStart: 'eccentric',
    phaseLabels: { eccentric: '旋胸展开', pause: '停顿展胸', concentric: '缓慢合掌' },
  },
  'wu-wrist-scapula': {
    tempo: '2-1-2',
    tempoStart: 'concentric',
    phaseLabels: { eccentric: '下沉夹紧', pause: '顶峰停顿', concentric: '顶圆前伸' },
  },
  'wu-wall-slides-ext-rot': {
    tempo: '2-1-2',
    tempoStart: 'concentric',
    phaseLabels: { eccentric: '沿墙下滑', pause: '顶峰停顿', concentric: '沿墙上滑' },
  },
  'wu-pushup-control': {
    tempo: '3-0-1',
    tempoStart: 'eccentric',
    phaseLabels: { eccentric: '3s 慢放', pause: '底部停顿', concentric: '推起' },
  },
  'wu-kneeling-ohp-light': {
    tempo: '2-0-1',
    tempoStart: 'concentric',
    phaseLabels: { eccentric: '控制下放', pause: '底部停顿', concentric: '垂直推起' },
  },
  'wu-cat-cow-twist': {
    tempo: '2-1-2',
    tempoStart: 'eccentric',
    phaseLabels: { eccentric: '吸气展胸', pause: '轻柔停顿', concentric: '呼气拱背' },
  },
  'wu-deadhang-scap-pullup': {
    tempo: '2-1-2',
    tempoStart: 'concentric',
    phaseLabels: { eccentric: '慢放回挂', pause: '沉肩停顿', concentric: '沉肩上提' },
  },
  'wu-prone-wy': {
    tempo: '2-1-2',
    tempoStart: 'concentric',
    phaseLabels: { eccentric: '控制回落', pause: '夹背停顿', concentric: '展臂上抬' },
  },
  'wu-easy-pullup': {
    tempo: '2-0-1',
    tempoStart: 'concentric',
    phaseLabels: { eccentric: '平稳慢放', pause: '顶峰停顿', concentric: '沉肩拉起' },
  },
  'wu-one-arm-row-light': {
    tempo: '2-0-1',
    tempoStart: 'concentric',
    phaseLabels: { eccentric: '控制前伸', pause: '顶峰停顿', concentric: '拉向髋部' },
  },
  'wu-ankle-knee-to-wall': {
    tempo: '2-1-1',
    tempoStart: 'eccentric',
    phaseLabels: { eccentric: '膝前顶触墙', pause: '停顿感受', concentric: '平稳回位' },
  },
  'wu-ankle-shortfoot-raise': {
    tempo: '2-1-2',
    tempoStart: 'concentric',
    phaseLabels: { eccentric: '慢落回地', pause: '顶峰停顿', concentric: '缩弓提踵' },
  },
  'wu-hip-90-90': {
    tempo: '2-1-2',
    tempoStart: 'eccentric',
    phaseLabels: { eccentric: '翻转切换', pause: '停顿展髋', concentric: '回正控制' },
  },
  'wu-worlds-greatest': {
    tempo: '3-1-2',
    tempoStart: 'eccentric',
    phaseLabels: { eccentric: '沉肘旋胸', pause: '展胸停顿', concentric: '缓慢回位' },
  },
  'wu-bw-bulgarian-hinge': {
    tempo: '2-0-1',
    tempoStart: 'eccentric',
    phaseLabels: { eccentric: '控制下蹲', pause: '底部停顿', concentric: '蹬起回位' },
  },
  'wu-single-glute-lunge': {
    tempo: '2-1-1',
    tempoStart: 'concentric',
    phaseLabels: { eccentric: '控制下放', pause: '夹臀停顿', concentric: '顶髋发力' },
  },
  'wu-shoulder-circles': {
    tempo: '2-0-2',
    tempoStart: 'concentric',
    phaseLabels: { eccentric: '温和回落', pause: '停顿', concentric: '大圈绕肩' },
  },
};

export function getWarmupCadence(exerciseId: string): WarmupCadence {
  return WARMUP_CADENCE_MAP[exerciseId] ?? DEFAULT_CADENCE;
}

/**
 * 静态拉伸 4-6 呼吸引导相位计算（默认 4 秒鼻吸扩张 + 6 秒慢呼加深放松）。
 */
export function evaluateBreathPhase(
  elapsedSec: number,
  inhaleSec = 4,
  exhaleSec = 6,
): BreathPhase {
  const safeElapsed = Math.max(0, elapsedSec);
  const cycle = inhaleSec + exhaleSec;
  const mod = safeElapsed % cycle;

  if (mod < inhaleSec) {
    return {
      phase: 'inhale',
      secLeft: Math.max(1, Math.ceil(inhaleSec - mod)),
      progress: Math.min(1, mod / inhaleSec),
      label: '鼻吸扩张 · 保持姿态',
    };
  }

  const exhaleElapsed = mod - inhaleSec;
  return {
    phase: 'exhale',
    secLeft: Math.max(1, Math.ceil(exhaleSec - exhaleElapsed)),
    progress: Math.max(0, 1 - exhaleElapsed / exhaleSec),
    label: '口呼沉肩 · 加深放松',
  };
}

export function getFlowStepCompletedSets(step: DraftFlowStep): number {
  if (step.completedSets !== undefined) return step.completedSets;
  return step.completed ? step.sets : 0;
}

export function estimateFlowStepSec(
  step: Pick<DraftFlowStep, 'sets' | 'reps' | 'durationSec' | 'perSide' | 'exerciseId'>,
): number {
  const sideFactor = step.perSide ? 2 : 1;
  if (step.durationSec !== undefined) {
    return step.sets * step.durationSec * sideFactor + (step.perSide ? 5 * step.sets : 0);
  }
  const [ecc, pause, conc] = parseTempo(getWarmupCadence(step.exerciseId).tempo);
  const repSec = Math.max(2, ecc + pause + conc);
  const reps = step.reps ?? 10;
  return step.sets * reps * repSec * sideFactor + (step.perSide ? 4 * step.sets : 0);
}

export function estimateRemainingFlowSec(steps: DraftFlowStep[]): number {
  let total = 0;
  for (const step of steps) {
    const doneSets = getFlowStepCompletedSets(step);
    const remainSets = Math.max(0, step.sets - doneSets);
    if (remainSets === 0 || step.completed) continue;
    const perSetSec = estimateFlowStepSec({ ...step, sets: 1 });
    total += remainSets * perSetSec;
  }
  return total;
}
