// ───────── 基础类型 ─────────
export type ISO = string; // ISO 8601（毫秒精度，HLC-lite；种子为 '1970-01-01T00:00:00.000Z'）
export type LocalDate = string; // YYYY-MM-DD
export type ResistanceTier = 1 | 2 | 3 | 4;
export type Week = number; // 正整数 1..cycle.weeks
export type DayKey = string; // 如 'D1'..'D5'，支持自定义增删
export type LoadMode = 'pair' | 'single' | 'bodyweight';
export type RepUnit = 'total' | 'alternating' | 'per-side';

export interface SessionRef {
  cycle: number;
  week: Week;
  day: DayKey;
}

export interface Unit {
  updatedAt: ISO;
  updatedBy: string;
  deletedAt?: ISO;
}

export interface SyncRecord extends Unit {
  id: string;
  date: LocalDate;
}

// ───────── 动作库（公开代码仓，随版本更新）─────────
export type TechniqueKind = '1.5-rep' | 'peak-hold-2s' | 'bottom-pause-2s';

export interface ExerciseMedia {
  /** 相对于 public/ 的单张解剖分步图路径，如 'exercises/anatomy/decline-deficit-pushup.jpg' */
  src: string;
  /** 'two-panel': 16:9 左右双格（左=起始位，右=底部/顶峰位）；'single-closeup': 单格居中特写 */
  layout: 'two-panel' | 'single-closeup';
  source: 'anatomy-illustrated';
  phaseLabels?: [string, string];
  /** 缩略图裁切焦点，two-panel 默认 'right'（核心发力姿），single-closeup 默认 'center' */
  thumbFocus?: 'left' | 'right' | 'center';
}

export type VideoProvider = 'youtube' | 'bilibili' | 'xiaohongshu' | 'other';

export interface CuratedVideo {
  provider: 'youtube';
  videoId: string;
  startSec?: number;
  endSec?: number;
  channel?: string;
  title?: string;
}

export interface ExerciseVideoOverride extends Unit {
  url: string;
  startSec?: number;
  note?: string;
}

export interface TierOverride {
  name?: string;
  repUnit?: RepUnit;
  loadMode?: LoadMode;
  allowWeight?: boolean;
  technique?: TechniqueKind;
  cues?: [string, string, string];
  pose?: PoseDef;
  media?: ExerciseMedia;
  videoQuery?: string;
}

export type Joint =
  | 'hipX'
  | 'hipY'
  | 'head'
  | 'neck'
  | 'shoulderL'
  | 'shoulderR'
  | 'elbowL'
  | 'elbowR'
  | 'hipL'
  | 'hipR'
  | 'kneeL'
  | 'kneeR'
  | 'ankleL'
  | 'ankleR'
  | 'trunk';

export type BodyRegion =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'arms'
  | 'core'
  | 'glutes'
  | 'quads'
  | 'hamstrings'
  | 'calves'
  | 'ankle'
  | 'hips'
  | 'lower-back';

export type PoseProp =
  | 'wall'
  | 'wall-left'
  | 'step'
  | 'chair'
  | 'doorframe'
  | 'towel'
  | 'bar'
  | 'pushup-bars'
  | 'mat'
  | 'band';

export type HeldProp =
  | 'db-pair'
  | 'db-right'
  | 'db-left'
  | 'db-overhead-both'
  | 'db-hip'
  | 'db-feet';

export interface PoseArrow {
  from: [number, number];
  to: [number, number];
  curve?: [number, number];
  bidir?: boolean;
}

export type FullbodyBase =
  | 'standing'
  | 'supine'
  | 'prone'
  | 'quadruped'
  | 'kneeling'
  | 'seated'
  | 'hanging'
  | 'pushup'
  | 'side-lying'
  | 'half-kneeling';

export type FootCloseupKind =
  | 'short-foot'
  | 'toe-piano'
  | 'wall-eversion'
  | 'band-eversion'
  | 'band-inversion'
  | 'ankle-circle'
  | 'heel-raise'
  | 'eccentric-step'
  | 'heel-toe-walk'
  | 'sock-raise'
  | 'plantar-release';

export type PoseDef =
  | {
      mode: 'fullbody';
      view: 'side' | 'front';
      start: Partial<Record<Joint, number>>;
      mid?: Partial<Record<Joint, number>>;
      end: Partial<Record<Joint, number>>;
      highlight: BodyRegion[];
      base?: FullbodyBase;
      props?: PoseProp[];
      heldProps?: HeldProp[];
      arrows?: PoseArrow[];
      phaseLabels?: [string, string];
      facing?: 'right' | 'left';
    }
  | {
      mode: 'foot-closeup';
      closeupKind: FootCloseupKind;
      highlight: (
        | 'arch'
        | 'lateral-ankle'
        | 'medial-ankle'
        | 'achilles'
        | 'plantar'
        | 'toes'
      )[];
      phaseLabels?: [string, string];
    };

export interface ExerciseDef {
  id: string;
  name: string;
  enName?: string;
  videoQuery?: string;
  kind: 'dumbbell' | 'bodyweight' | 'mobility' | 'stretch' | 'rehab';
  loadMode: LoadMode;
  measure: 'reps' | 'time';
  repUnit?: RepUnit;
  perSide?: boolean;
  holdSecPerRep?: number;
  toFailure?: boolean;
  tempoStart?: 'eccentric' | 'concentric';
  maxTier?: ResistanceTier;
  tierOverrides?: Partial<Record<ResistanceTier, TierOverride>>;
  cues: [string, string, string];
  targetTags: string[];
  pose?: PoseDef;
  media?: ExerciseMedia;
}

// ───────── plans.json ─────────
export interface Prescription {
  sets: number;
  reps?: number;
  durationSec?: number;
  tempo?: string;
  restSec: number;
}

export interface SessionTemplate extends Unit {
  id: DayKey;
  name: string;
  focus: 'upper' | 'lower';
  warmupFlowId: string;
  stretchFlowId: string;
  countsTowardRehabIds?: string[];
  exercises: Array<{
    exerciseId: string;
    weeks: Record<number, Prescription>;
  }>;
}

export interface FlowItem {
  exerciseId: string;
  sets?: number;
  reps?: number;
  durationSec?: number;
  weightRatioOf?: { exerciseId: string; ratio: number };
}

export interface FlowTemplate extends Unit {
  id: string;
  kind: 'warmup' | 'stretch' | 'acute';
  items: FlowItem[];
  prependFlowIds?: string[];
  prependSkippableIfRehabDoneId?: string;
}

export interface RehabItem {
  id: string;
  exerciseId: string;
  sets: number;
  reps?: number;
  durationSec?: number;
  side?: 'affected' | 'other' | 'both';
  bandCondition?: 'always' | 'without-band' | 'with-band';
}

export interface RehabUpgradeRule {
  windowDays: number;
  requiredPassDays: number;
  minCheckInDays: number;
  maxPainNextDay: number;
}

export interface RehabCriterion {
  id: string;
  label: string;
  type: 'boolean' | 'number';
  threshold?: number;
}

export interface RehabStage {
  stage: number;
  title: string;
  summary: string;
  items: RehabItem[];
  protectiveItems?: string[];
  criteria: RehabCriterion[];
  upgradeRule?: RehabUpgradeRule;
}

export interface RehabModule extends Unit {
  id: string;
  name: string;
  sided?: boolean;
  schedule: { type: 'daily' } | { type: 'weekly'; target: number };
  quickItems?: RehabItem[];
  minimalItems?: RehabItem[];
  stages: RehabStage[];
}

export interface TierRules extends Unit {
  tempo: Record<ResistanceTier, string>;
  restCapSec: Partial<Record<ResistanceTier, number>>;
  passRate: number;
}

export interface CycleConfig extends Unit {
  weeks: number;
  days: DayKey[];
  peakWeeks: number[];
  deloadSessions: Array<{ week: Week; day: DayKey }>;
}

export interface PlansFileV3 {
  schemaVersion: 3;
  templateVersion: string;
  cycle: CycleConfig;
  sessions: Record<DayKey, SessionTemplate>;
  flows: Record<string, FlowTemplate>;
  rehabModules: Record<string, RehabModule>;
  tierRules: TierRules;
  customExercises: Record<string, ExerciseDef & Unit>;
}

// ───────── state.json ─────────
export interface ExerciseResistanceState extends Unit {
  weightKg?: number;
  tier: ResistanceTier;
  repBonus: number;
}

export interface RehabState extends Unit {
  enabled: boolean;
  stage: number;
  useResistanceBand: boolean;
  affectedSide?: 'right' | 'left';
  snoozedUntil?: LocalDate;
}

export interface ProfileState extends Unit {
  heightCm?: number;
  bodyWeightKg?: number;
}

export interface EquipmentState extends Unit {
  dumbbellStepsKg: number[];
  hasPullupBar: boolean;
  hasPushupBars: boolean;
  hasResistanceBand: boolean;
}

export interface SyncedPrefsState extends Unit {
  metronomeDefault: boolean;
  weekStartsOn: 1;
}

export interface StateFileV3 {
  schemaVersion: 3;
  profile: ProfileState;
  equipment: EquipmentState;
  exerciseResistance: Record<string, ExerciseResistanceState>;
  rehabStates: Record<string, RehabState>;
  syncedPrefs: SyncedPrefsState;
  exerciseVideos?: Record<string, ExerciseVideoOverride>;
}

// ───────── logs/YYYY-MM.json ─────────
export interface WorkoutSetLog {
  targetWeightKg?: number;
  actualWeightKg?: number;
  targetReps: number;
  actualReps: number;
  tempo: string;
  technique?: string;
  restSec: number;
  completed: boolean;
}

export interface WorkoutExerciseLog {
  exerciseId: string;
  tier: ResistanceTier;
  variantName?: string;
  loadMode: LoadMode;
  repUnit: RepUnit;
  deload: boolean;
  sets: WorkoutSetLog[];
}

export interface WorkoutLog extends SyncRecord {
  session: SessionRef;
  advancesQueue: boolean;
  outcome: 'completed' | 'incomplete';
  startedAt: ISO;
  endedAt: ISO;
  warmupDone: boolean;
  stretchDone: boolean;
  exercises: WorkoutExerciseLog[];
  note?: string;
}

export type RehabMode =
  | 'daily'
  | 'protective'
  | 'minimal'
  | 'core_strength'
  | 'core_quick'
  | 'acute_relief';

export interface RehabLog extends SyncRecord {
  moduleId: string;
  mode: RehabMode;
  stage?: number;
  usedResistanceBand?: boolean;
  completedItemIds: string[];
  assessment?: Record<string, boolean | number>;
  note?: string;
}

export interface MorningCheckIn extends Unit {
  stiffness: 'better' | 'same' | 'worse';
}

export interface EveningCheckIn extends Unit {
  anklePain: number;
  sharpPain: boolean;
  walkingLoad: 'low' | 'medium' | 'high' | 'long';
  backComfort?: 'good' | 'tight' | 'sore';
  drivingMinutes?: number;
  bodyWeightKg?: number;
  note?: string;
}

export interface DailyCheckInLog extends SyncRecord {
  morning?: MorningCheckIn;
  evening?: EveningCheckIn;
}

export interface QueueEvent extends SyncRecord {
  type: 'jump';
  target: SessionRef;
}

export interface SettlementDecision {
  exerciseId: string;
  passRate: number;
  peakOk: boolean;
  manuallyAdjusted?: boolean;
  from: { tier: ResistanceTier; weightKg?: number; repBonus: number };
  to: { tier: ResistanceTier; weightKg?: number; repBonus: number };
  overridden: boolean;
}

export interface CycleSettlement extends SyncRecord {
  cycle: number;
  decisions: SettlementDecision[];
}

export interface LogsMonthFileV3 {
  schemaVersion: 3;
  month: string;
  workouts: WorkoutLog[];
  rehab: RehabLog[];
  checkIns: DailyCheckInLog[];
  queueEvents: QueueEvent[];
  settlements: CycleSettlement[];
}

// ───────── 仅本机（永不同步）─────────
export interface DraftFlowStep {
  id: string;
  exerciseId: string;
  name: string;
  sets: number;
  completedSets?: number;
  reps?: number;
  durationSec?: number;
  perSide: boolean;
  warmupWeightKg?: number;
  isPrepended: boolean;
  cues: [string, string, string];
  completed: boolean;
}

export interface DraftSetState {
  targetWeightKg?: number;
  actualWeightKg?: number;
  targetReps: number;
  actualReps: number;
  tempo: string;
  technique?: TechniqueKind;
  restSec: number;
  completed: boolean;
}

export interface DraftMainExercise {
  exerciseId: string;
  displayName: string;
  tier: ResistanceTier;
  loadMode: LoadMode;
  repUnit: RepUnit;
  tempoStart: 'eccentric' | 'concentric';
  toFailure: boolean;
  deload: boolean;
  technique?: TechniqueKind;
  cues: [string, string, string];
  targetTags: string[];
  sets: DraftSetState[];
}

export interface RestTimerState {
  endTimestamp: number;
  totalSec: number;
  label: string;
}

export interface WorkoutDraftPayload {
  session: SessionRef;
  sessionName: string;
  isAdHoc: boolean;
  phase: 'warmup' | 'main' | 'stretch';
  startedAt: ISO;
  prependSkippableIfRehabDoneId?: string;
  anklePreSkipped: boolean;
  warmupItems: DraftFlowStep[];
  mainExercises: DraftMainExercise[];
  stretchItems: DraftFlowStep[];
  activeWarmupIdx?: number;
  activeExerciseIdx: number;
  activeStretchIdx: number;
  restTimer?: RestTimerState;
  note: string;
}

export interface RehabDraftStep {
  itemId: string;
  exerciseId: string;
  name: string;
  sets: number;
  reps?: number;
  durationSec?: number;
  holdSecPerRep?: number;
  perSide: boolean;
  sideLabel?: string;
  cues: [string, string, string];
  targetTags: string[];
  pose?: PoseDef;
  completedSets: number;
}

export interface RehabDraftPayload {
  moduleId: string;
  moduleName: string;
  mode: RehabMode;
  stage?: number;
  usedResistanceBand?: boolean;
  startedAt: ISO;
  steps: RehabDraftStep[];
  activeStepIdx: number;
  note: string;
}

export interface ActiveSessionDraft {
  slot: string; // 'workout' | 'rehab:<moduleId>'
  kind: 'workout' | 'rehab';
  startedAt: ISO;
  updatedAt: ISO;
  expiresAt: ISO;
  endTimestamp?: number;
  payload: unknown;
}

export interface SyncFileMeta {
  path: string;
  sha?: string;
  dirty: boolean;
  lastSyncedAt?: ISO;
  lastError?: string;
}

export interface SyncDirMeta {
  path: string;
  etag?: string;
}

export interface LocalSettingRow {
  key: string;
  value: unknown;
}
