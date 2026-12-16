export interface AnatomySpec {
  key: string;
  exerciseId: string;
  isL4?: boolean;
  batch: 1 | 2 | 3 | 4;
  zhName: string;
  enName: string;
  layout: 'two-panel' | 'single-closeup';
  thumbFocus: 'left' | 'right' | 'center';
  phaseLabels?: [string, string];
  unilateral?: boolean;
  camera: string;
  equipment: string;
  panel1?: string;
  panel2?: string;
  pose?: string;
  primaryMuscles: string;
  secondaryMuscles: string;
  arrow: string;
  /** 新图尚未入库时的兜底图片 key（对应 public/exercises/anatomy/<fallbackKey>.jpg） */
  fallbackKey?: string;
  fallbackLayout?: 'two-panel' | 'single-closeup';
  fallbackThumbFocus?: 'left' | 'right' | 'center';
  fallbackPhaseLabels?: [string, string];
}

export interface AnatomyReuseEntry {
  exerciseId: string;
  isL4?: boolean;
  targetKey: string;
  phaseLabels?: [string, string];
  reason: string;
}

export declare const STYLE_REFERENCE_ASSETS: string[];
export declare const STYLE_REFERENCE_PREFIX: string;
export declare const MASTER_STYLE_BLOCK: string;
export declare const UNILATERAL_HIGHLIGHT_RULE: string;
export declare const BATCH_META: Record<1 | 2 | 3 | 4, { title: string; count: number }>;
export declare const ANATOMY_REUSE_MAP: Record<string, AnatomyReuseEntry>;
export declare const ANATOMY_SPECS: AnatomySpec[];
export declare const ANATOMY_SPEC_MAP: Record<string, AnatomySpec>;
export declare function buildAnatomyPrompt(
  spec: AnatomySpec,
  options?: { withReference?: boolean },
): string;
