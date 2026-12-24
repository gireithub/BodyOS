import type { StateCreator } from 'zustand';
import type { GitHubConfigSource } from '../storage/githubCredentials';
import type {
  ConnectionTestResult,
  GitHubSyncConfig,
  SyncRunResult,
} from '../sync/githubSync';
import type {
  ActiveSessionDraft,
  CycleSettlement,
  DailyCheckInLog,
  EquipmentState,
  EveningCheckIn,
  FlowTemplate,
  PlansFile,
  QueueEvent,
  RehabDraftPayload,
  RehabLog,
  RehabMode,
  RehabState,
  ResistanceTier,
  SessionRef,
  SessionTemplate,
  SettlementDecision,
  StateFile,
  SyncFileMeta,
  WorkoutDraftPayload,
  WorkoutLog,
} from '../types/models';

export const ACUTE_DRAFT_SLOT = 'acute';
export const ACUTE_RELIEF_TITLE = '久坐护腰急救';
export const DEFAULT_ACUTE_FLOW_ID = 'acute-driving';

export function resolveAcuteReliefFlow(plans: PlansFile): FlowTemplate | undefined {
  const primary = plans.flows[DEFAULT_ACUTE_FLOW_ID];
  if (primary && !primary.deletedAt && primary.items.length > 0) {
    return primary;
  }
  const legacy = plans.flows['acute-driving-back'];
  if (legacy && !legacy.deletedAt && legacy.items.length > 0) {
    return legacy;
  }
  return Object.values(plans.flows).find(
    (f) => !f.deletedAt && f.kind === 'acute' && f.items.length > 0,
  );
}

export type ThemeMode = 'dark' | 'light';

export interface DiscardedDraftUndo {
  draft: ActiveSessionDraft;
  label: string;
  discardedAtMs: number;
}

export interface ActionUndoEntry {
  id: number;
  label: string;
  undo: () => Promise<void>;
}

export interface PrefsSlice {
  ready: boolean;
  initError: string | null;
  storageError: string | null;
  deviceId: string;
  theme: ThemeMode;
  soundEnabled: boolean;
  voiceCueEnabled: boolean;
  visualFlashEnabled: boolean;
  stretchBreathAudio: boolean;
  onboardingDone: boolean;
  storagePersisted: boolean;
  storageSupported: boolean;
  plans: PlansFile | null;
  state: StateFile | null;
  workouts: WorkoutLog[];
  rehabLogs: RehabLog[];
  checkIns: DailyCheckInLog[];
  queueEvents: QueueEvent[];
  settlements: CycleSettlement[];
  activeSessions: ActiveSessionDraft[];
  activeRehabSlot: string | null;
  plansEditorDirty: boolean;
  discardedDraftUndo: DiscardedDraftUndo | null;
  actionUndo: ActionUndoEntry | null;

  init: () => Promise<void>;
  reloadData: (options?: { preserveDrafts?: boolean }) => Promise<void>;
  reloadPaths: (pulledPaths: string[], options?: { preserveDrafts?: boolean }) => Promise<void>;
  clearStorageError: () => void;
  reportStorageError: (err: unknown, context?: string) => void;
  flushPendingDraftWrites: () => Promise<void>;
  setPlansEditorDirty: (dirty: boolean) => void;
  setTheme: (theme: ThemeMode) => Promise<void>;
  setSoundEnabled: (enabled: boolean) => Promise<void>;
  setVoiceCueEnabled: (enabled: boolean) => Promise<void>;
  setVisualFlashEnabled: (enabled: boolean) => Promise<void>;
  setStretchBreathAudio: (enabled: boolean) => Promise<void>;
  setMetronomeDefault: (enabled: boolean) => Promise<void>;
  completeOnboarding: (options?: {
    dumbbellStepsKg: number[];
    hasPullupBar: boolean;
    hasPushupBars: boolean;
    hasResistanceBand: boolean;
    affectedSide: 'right' | 'left';
  }) => Promise<void>;
  registerActionUndo: (label: string, undo: () => Promise<void>) => void;
  performActionUndo: () => Promise<void>;
  clearActionUndo: () => void;
  retryStoragePersistence: () => Promise<{ supported: boolean; persisted: boolean }>;
}

export interface WorkoutSlice {
  startWorkout: (sessionRef: SessionRef, isAdHoc?: boolean) => Promise<void>;
  continueWorkoutLog: (logId: string) => Promise<void>;
  resumeWorkout: () => void;
  updateWorkoutDraft: (
    updater: (prev: WorkoutDraftPayload) => WorkoutDraftPayload,
    options?: { debounce?: boolean },
  ) => Promise<void>;
  discardWorkoutDraft: () => Promise<void>;
  restoreDiscardedDraft: () => Promise<void>;
  clearDiscardedDraftUndo: () => void;
  finishWorkout: (opts: {
    outcome: 'completed' | 'incomplete';
    advancesQueue: boolean;
    note?: string;
  }) => Promise<void>;
  updateWorkoutLog: (log: Omit<WorkoutLog, 'updatedAt' | 'updatedBy'>) => Promise<void>;
  deleteWorkoutLog: (id: string) => Promise<void>;
  jumpToSession: (target: SessionRef) => Promise<void>;
  updateExerciseResistance: (
    exerciseId: string,
    patch: { tier: ResistanceTier; weightKg?: number; repBonus: number },
  ) => Promise<void>;
  setExerciseVideoOverride: (
    videoKey: string,
    payload: { url?: string; startSec?: number; note?: string },
  ) => Promise<void>;
  clearExerciseVideoOverride: (videoKey: string) => Promise<void>;
  updateSessionTemplate: (
    dayId: string,
    template: Omit<SessionTemplate, 'updatedAt' | 'updatedBy' | 'deletedAt'>,
  ) => Promise<void>;
  submitCycleSettlement: (
    cycleNum: number,
    decisions: SettlementDecision[],
  ) => Promise<void>;
}

export interface RehabSlice {
  startRehab: (moduleId: string, mode: RehabMode) => Promise<void>;
  continueRehabLog: (logId: string) => Promise<void>;
  resumeRehab: (moduleId: string) => void;
  updateRehabDraft: (
    slot: string,
    updater: (prev: RehabDraftPayload) => RehabDraftPayload,
    options?: { debounce?: boolean },
  ) => Promise<void>;
  discardRehabDraft: (slot: string) => Promise<void>;
  finishRehab: (
    slot: string,
    opts: { assessment?: Record<string, boolean | number>; note?: string },
  ) => Promise<void>;
  startAcuteDriving: () => Promise<void>;
  finishAcuteDriving: (completedItemIds: string[], note?: string) => Promise<void>;
  saveMorningCheckIn: (date: string, stiffness: 'better' | 'same' | 'worse') => Promise<void>;
  saveEveningCheckIn: (
    date: string,
    evening: Omit<EveningCheckIn, 'updatedAt' | 'updatedBy' | 'deletedAt'>,
  ) => Promise<void>;
  updateRehabState: (
    moduleId: string,
    patch: Partial<Omit<RehabState, 'updatedAt' | 'updatedBy' | 'deletedAt'>> & {
      clearSnooze?: boolean;
    },
  ) => Promise<void>;
  confirmRehabUpgrade: (moduleId: string, nextStage: number) => Promise<void>;
  snoozeRehabUpgrade: (moduleId: string, days?: number) => Promise<void>;
}

export interface SyncAndPlansSlice {
  githubConfig: GitHubSyncConfig | null;
  githubConfigSource: GitHubConfigSource;
  syncFiles: SyncFileMeta[];
  syncing: boolean;
  lastSyncAtMs: number;
  syncStatus: SyncRunResult['status'] | 'idle';
  syncError: string | null;

  saveGitHubConfig: (config: GitHubSyncConfig) => Promise<void>;
  clearGitHubConfig: () => Promise<void>;
  testGitHubConnection: (config: GitHubSyncConfig) => Promise<ConnectionTestResult>;
  syncNow: () => Promise<SyncRunResult>;
  initRemoteRepo: () => Promise<SyncRunResult>;
  forcePushRemote: () => Promise<SyncRunResult>;
  forcePullRemote: () => Promise<SyncRunResult>;
  scheduleDebouncedSync: () => void;
  savePlansFromJson: (rawJson: string) => Promise<{ changedCount: number }>;
  commitPlansUpdate: (updater: (prev: PlansFile) => PlansFile) => Promise<{ changedCount: number }>;
  resetPlansToDefault: () => Promise<void>;
  updateEquipment: (
    equipment: Omit<EquipmentState, 'updatedAt' | 'updatedBy' | 'deletedAt'>,
  ) => Promise<void>;
  resetLocalData: (options?: { keepGithubConfig?: boolean }) => Promise<void>;
}

export type AppStoreState = PrefsSlice & WorkoutSlice & RehabSlice & SyncAndPlansSlice;

export type AppSliceCreator<T> = StateCreator<AppStoreState, [], [], T>;
