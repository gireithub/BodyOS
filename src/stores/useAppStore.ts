import { create } from 'zustand';
import { createDefaultPlans } from '../catalog/defaultPlans';
import { EXERCISE_MAP } from '../catalog/exercises';
import {
  buildWorkoutDraft,
  buildWorkoutDraftFromLog,
  DRAFT_TTL_MS,
  draftToWorkoutLog,
  WORKOUT_DRAFT_SLOT,
} from '../domain/workoutDraft';
import { moduleHasBandCondition, resolveRehabModeItems } from '../domain/rehab';
import { navigateTo } from '../router';
import {
  db,
  deleteActiveSessionDraft,
  ensureSeeded,
  getLocalSetting,
  getOrCreateDeviceId,
  loadPlansFile,
  loadStateFile,
  markSyncFileDirty,
  pruneExpiredDrafts,
  putPlanUnit,
  putStateUnit,
  replacePlansFromMerged,
  requestStoragePersistence,
  resetAllLocalData,
  saveActiveSessionDraft,
  saveCycleSettlement,
  saveDailyCheckInSegment,
  saveQueueEvent,
  saveRehabLog,
  saveWorkoutLog,
  setLocalSetting,
  softDeleteWorkoutLog,
  stampNextClock,
  tombstoneStateUnit,
} from '../storage/db';
import {
  clearDurableGitHubConfig,
  resolveInitialGitHubConfig,
  writeDurableGitHubConfig,
  type GitHubConfigSource,
} from '../storage/githubCredentials';
import { addDays, toLocalDate } from '../sync/clock';
import {
  GitHubSyncEngine,
  type ConnectionTestResult,
  type GitHubSyncConfig,
  type SyncRunResult,
} from '../sync/githubSync';
import { diffAndStampPlans } from '../sync/merge';
import { migratePlans } from '../sync/schemas';
import type {
  ActiveSessionDraft,
  CycleSettlement,
  DailyCheckInLog,
  EquipmentState,
  EveningCheckIn,
  ExerciseResistanceState,
  FlowTemplate,
  PlansFile,
  QueueEvent,
  RehabDraftPayload,
  RehabDraftStep,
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

const syncEngine = new GitHubSyncEngine(db);
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

const DISCARD_UNDO_MS = 5000;
let discardUndoTimer: ReturnType<typeof setTimeout> | null = null;

const ACTION_UNDO_MS = 6000;
let actionUndoTimer: ReturnType<typeof setTimeout> | null = null;

function clearDiscardUndoTimer(): void {
  if (discardUndoTimer !== null) {
    clearTimeout(discardUndoTimer);
    discardUndoTimer = null;
  }
}

function clearActionUndoTimer(): void {
  if (actionUndoTimer !== null) {
    clearTimeout(actionUndoTimer);
    actionUndoTimer = null;
  }
}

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

function formatDraftUndoLabel(draft: ActiveSessionDraft): string {
  if (draft.kind === 'workout') {
    const payload = draft.payload as WorkoutDraftPayload;
    return `W${payload.session.week}·${payload.session.day} ${payload.sessionName}`;
  }
  const payload = draft.payload as RehabDraftPayload;
  return payload.moduleName || '康复';
}

export type ThemeMode = 'dark' | 'light';

interface AppStoreState {
  ready: boolean;
  initError: string | null;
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
  discardedDraftUndo: DiscardedDraftUndo | null;
  actionUndo: ActionUndoEntry | null;

  // GitHub 同步状态
  githubConfig: GitHubSyncConfig | null;
  githubConfigSource: GitHubConfigSource;
  syncFiles: SyncFileMeta[];
  syncing: boolean;
  lastSyncAtMs: number;
  syncStatus: SyncRunResult['status'] | 'idle';
  syncError: string | null;

  init: () => Promise<void>;
  reloadData: () => Promise<void>;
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

  // 通用撤销条（混合自动保存）
  registerActionUndo: (label: string, undo: () => Promise<void>) => void;
  performActionUndo: () => Promise<void>;
  clearActionUndo: () => void;

  // 训练陪练、队列与计划/结算操作
  startWorkout: (sessionRef: SessionRef, isAdHoc?: boolean) => Promise<void>;
  continueWorkoutLog: (logId: string) => Promise<void>;
  resumeWorkout: () => void;
  updateWorkoutDraft: (updater: (prev: WorkoutDraftPayload) => WorkoutDraftPayload) => Promise<void>;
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

  // 康复、开车急救与两段式微日志
  startRehab: (moduleId: string, mode: RehabMode) => Promise<void>;
  continueRehabLog: (logId: string) => Promise<void>;
  resumeRehab: (moduleId: string) => void;
  updateRehabDraft: (
    slot: string,
    updater: (prev: RehabDraftPayload) => RehabDraftPayload,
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

  // 同步、计划编辑、器械与数据维护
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
  retryStoragePersistence: () => Promise<{ supported: boolean; persisted: boolean }>;
  resetLocalData: (options?: { keepGithubConfig?: boolean }) => Promise<void>;
}

function applyThemeToDom(theme: ThemeMode): void {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'light' ? '#f2f4f7' : '#050608');
    }
  }
}

function makeRecordId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rand}`;
}

export const useAppStore = create<AppStoreState>((set, get) => ({
  ready: false,
  initError: null,
  deviceId: '',
  theme: 'dark',
  soundEnabled: true,
  voiceCueEnabled: true,
  visualFlashEnabled: true,
  stretchBreathAudio: true,
  onboardingDone: true,
  storagePersisted: false,
  storageSupported: false,
  plans: null,
  state: null,
  workouts: [],
  rehabLogs: [],
  checkIns: [],
  queueEvents: [],
  settlements: [],
  activeSessions: [],
  activeRehabSlot: null,
  discardedDraftUndo: null,
  actionUndo: null,
  githubConfig: null,
  githubConfigSource: 'none',
  syncFiles: [],
  syncing: false,
  lastSyncAtMs: 0,
  syncStatus: 'idle',
  syncError: null,

  init: async () => {
    set({ initError: null });
    try {
      await ensureSeeded(db);
      await pruneExpiredDrafts(db);

      // 一次性迁移：将旧版默认关闭的弹力带与脚踝弹力带增强升级为开启（后续若用户手动关闭不再改回）
      const bandMigrated = await getLocalSetting<boolean>(db, 'migration:bandDefaultOnV1');
      if (!bandMigrated) {
        const [curPlans, curState] = await Promise.all([loadPlansFile(db), loadStateFile(db)]);
        if (!curState.equipment.hasResistanceBand) {
          await putStateUnit(db, 'equipment', {
            dumbbellStepsKg: curState.equipment.dumbbellStepsKg,
            hasPullupBar: curState.equipment.hasPullupBar,
            hasPushupBars: curState.equipment.hasPushupBars,
            hasResistanceBand: true,
          });
        }
        for (const mod of Object.values(curPlans.rehabModules)) {
          if (mod.deletedAt || !moduleHasBandCondition(mod)) continue;
          const rState = curState.rehabStates[mod.id];
          if (rState && !rState.useResistanceBand) {
            await putStateUnit(db, `rehabStates:${mod.id}`, {
              enabled: rState.enabled,
              stage: rState.stage,
              useResistanceBand: true,
              ...(rState.affectedSide ? { affectedSide: rState.affectedSide } : {}),
              ...(rState.snoozedUntil ? { snoozedUntil: rState.snoozedUntil } : {}),
            });
          }
        }
        await setLocalSetting(db, 'migration:bandDefaultOnV1', true);
      }
      const [
        deviceId,
        savedTheme,
        savedSound,
        savedVoiceCue,
        savedFlash,
        savedBreathAudio,
        resolvedGithub,
        onboardingDone,
        persistResult,
      ] = await Promise.all([
        getOrCreateDeviceId(db),
        getLocalSetting<ThemeMode>(db, 'theme'),
        getLocalSetting<boolean>(db, 'soundEnabled'),
        getLocalSetting<boolean>(db, 'voiceCueEnabled'),
        getLocalSetting<boolean>(db, 'visualFlashEnabled'),
        getLocalSetting<boolean>(db, 'stretchBreathAudio'),
        resolveInitialGitHubConfig(db),
        getLocalSetting<boolean>(db, 'onboardingDone'),
        requestStoragePersistence(),
      ]);

      const theme: ThemeMode = savedTheme === 'light' ? 'light' : 'dark';
      applyThemeToDom(theme);

      await get().reloadData();
      set({
        ready: true,
        initError: null,
        deviceId,
        theme,
        soundEnabled: savedSound ?? true,
        voiceCueEnabled: savedVoiceCue ?? true,
        visualFlashEnabled: savedFlash ?? true,
        stretchBreathAudio: savedBreathAudio ?? true,
        githubConfig: resolvedGithub.config,
        githubConfigSource: resolvedGithub.source,
        onboardingDone: Boolean(onboardingDone),
        storagePersisted: persistResult.persisted,
        storageSupported: persistResult.supported,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '初始化本地数据库失败';
      console.error('[BodyOS init failed]', err);
      set({ ready: false, initError: msg });
    }
  },

  reloadData: async () => {
    const [
      plans,
      state,
      workouts,
      rehabLogs,
      checkIns,
      queueEvents,
      settlements,
      activeSessions,
      syncFiles,
    ] = await Promise.all([
      loadPlansFile(db),
      loadStateFile(db),
      db.workouts.toArray(),
      db.rehabLogs.toArray(),
      db.checkIns.toArray(),
      db.queueEvents.toArray(),
      db.settlements.toArray(),
      db.activeSessions.toArray(),
      db.syncFiles.toArray(),
    ]);
    let maxSyncedAtMs = 0;
    for (const f of syncFiles) {
      if (f.lastSyncedAt) {
        const parsed = Date.parse(f.lastSyncedAt);
        if (Number.isFinite(parsed) && parsed > maxSyncedAtMs) {
          maxSyncedAtMs = parsed;
        }
      }
    }
    set({
      plans,
      state,
      workouts,
      rehabLogs,
      checkIns,
      queueEvents,
      settlements,
      activeSessions,
      syncFiles,
      lastSyncAtMs: Math.max(get().lastSyncAtMs, maxSyncedAtMs),
    });
  },

  setTheme: async (theme) => {
    applyThemeToDom(theme);
    await setLocalSetting(db, 'theme', theme);
    set({ theme });
  },

  setSoundEnabled: async (enabled) => {
    await setLocalSetting(db, 'soundEnabled', enabled);
    set({ soundEnabled: enabled });
  },

  setVoiceCueEnabled: async (enabled) => {
    await setLocalSetting(db, 'voiceCueEnabled', enabled);
    set({ voiceCueEnabled: enabled });
  },

  setVisualFlashEnabled: async (enabled) => {
    await setLocalSetting(db, 'visualFlashEnabled', enabled);
    set({ visualFlashEnabled: enabled });
  },

  setStretchBreathAudio: async (enabled) => {
    await setLocalSetting(db, 'stretchBreathAudio', enabled);
    set({ stretchBreathAudio: enabled });
  },

  setMetronomeDefault: async (enabled) => {
    const current = get().state?.syncedPrefs;
    await putStateUnit(db, 'syncedPrefs', {
      metronomeDefault: enabled,
      weekStartsOn: current?.weekStartsOn ?? 1,
    });
    const [state, syncFiles] = await Promise.all([loadStateFile(db), db.syncFiles.toArray()]);
    set({ state, syncFiles });
    get().scheduleDebouncedSync();
  },

  registerActionUndo: (label, undo) => {
    clearActionUndoTimer();
    const entry: ActionUndoEntry = { id: Date.now(), label, undo };
    set({ actionUndo: entry });
    actionUndoTimer = setTimeout(() => {
      actionUndoTimer = null;
      set((s) => (s.actionUndo?.id === entry.id ? { actionUndo: null } : s));
    }, ACTION_UNDO_MS);
  },

  performActionUndo: async () => {
    const entry = get().actionUndo;
    if (!entry) return;
    clearActionUndoTimer();
    set({ actionUndo: null });
    await entry.undo();
  },

  clearActionUndo: () => {
    clearActionUndoTimer();
    set({ actionUndo: null });
  },

  completeOnboarding: async (options) => {
    if (options) {
      const currentState = get().state;
      await putStateUnit(db, 'equipment', {
        dumbbellStepsKg: options.dumbbellStepsKg,
        hasPullupBar: options.hasPullupBar,
        hasPushupBars: options.hasPushupBars,
        hasResistanceBand: options.hasResistanceBand,
      });
      const currentAnkle = currentState?.rehabStates['right-ankle'];
      if (currentAnkle) {
        await putStateUnit(db, 'rehabStates:right-ankle', {
          enabled: currentAnkle.enabled,
          stage: currentAnkle.stage,
          useResistanceBand: options.hasResistanceBand,
          affectedSide: options.affectedSide,
          ...(currentAnkle.snoozedUntil ? { snoozedUntil: currentAnkle.snoozedUntil } : {}),
        });
      }
      const [state, syncFiles] = await Promise.all([loadStateFile(db), db.syncFiles.toArray()]);
      set({ state, syncFiles });
    }
    await setLocalSetting(db, 'onboardingDone', true);
    set({ onboardingDone: true });
  },

  startWorkout: async (sessionRef, isAdHoc = false) => {
    const { plans, state } = get();
    if (!plans || !state) return;
    clearDiscardUndoTimer();
    const draft = buildWorkoutDraft(sessionRef, isAdHoc, plans, state, EXERCISE_MAP);
    await saveActiveSessionDraft(db, draft);
    const activeSessions = await db.activeSessions.toArray();
    set({ activeSessions, discardedDraftUndo: null });
    navigateTo('runner/workout');
  },

  continueWorkoutLog: async (logId) => {
    const { plans, state, workouts } = get();
    if (!plans || !state) return;
    const log = workouts.find((w) => w.id === logId && !w.deletedAt);
    if (!log) return;
    clearDiscardUndoTimer();
    const draft = buildWorkoutDraftFromLog(log, plans, state, EXERCISE_MAP);
    await saveActiveSessionDraft(db, draft);
    const activeSessions = await db.activeSessions.toArray();
    set({ activeSessions, discardedDraftUndo: null });
    navigateTo('runner/workout');
  },

  resumeWorkout: () => {
    navigateTo('runner/workout');
  },

  updateWorkoutDraft: async (updater) => {
    const currentDraft = get().activeSessions.find((d) => d.slot === WORKOUT_DRAFT_SLOT);
    if (!currentDraft) return;
    const prevPayload = currentDraft.payload as WorkoutDraftPayload;
    const nextPayload = updater(prevPayload);
    const nowIso = new Date().toISOString();
    const updatedDraft: ActiveSessionDraft = {
      ...currentDraft,
      updatedAt: nowIso,
      endTimestamp: nextPayload.restTimer?.endTimestamp,
      payload: nextPayload,
    };
    set((s) => ({
      activeSessions: s.activeSessions.map((d) =>
        d.slot === WORKOUT_DRAFT_SLOT ? updatedDraft : d,
      ),
    }));
    await saveActiveSessionDraft(db, updatedDraft);
  },

  discardWorkoutDraft: async () => {
    const currentDraft = get().activeSessions.find((d) => d.slot === WORKOUT_DRAFT_SLOT);
    await deleteActiveSessionDraft(db, WORKOUT_DRAFT_SLOT);
    const activeSessions = await db.activeSessions.toArray();
    if (currentDraft) {
      clearDiscardUndoTimer();
      const undoEntry: DiscardedDraftUndo = {
        draft: currentDraft,
        label: formatDraftUndoLabel(currentDraft),
        discardedAtMs: Date.now(),
      };
      set({ activeSessions, discardedDraftUndo: undoEntry });
      discardUndoTimer = setTimeout(() => {
        discardUndoTimer = null;
        set((s) =>
          s.discardedDraftUndo?.discardedAtMs === undoEntry.discardedAtMs
            ? { discardedDraftUndo: null }
            : s,
        );
      }, DISCARD_UNDO_MS);
    } else {
      set({ activeSessions });
    }
    navigateTo('today');
  },

  restoreDiscardedDraft: async () => {
    const undo = get().discardedDraftUndo;
    if (!undo) return;
    clearDiscardUndoTimer();
    await saveActiveSessionDraft(db, undo.draft);
    const activeSessions = await db.activeSessions.toArray();
    set({ activeSessions, discardedDraftUndo: null });
  },

  clearDiscardedDraftUndo: () => {
    clearDiscardUndoTimer();
    set({ discardedDraftUndo: null });
  },

  finishWorkout: async ({ outcome, advancesQueue, note }) => {
    const currentDraft = get().activeSessions.find((d) => d.slot === WORKOUT_DRAFT_SLOT);
    if (!currentDraft) {
      navigateTo('today');
      return;
    }
    const payload = currentDraft.payload as WorkoutDraftPayload;
    const endedAt = new Date().toISOString();
    const effectiveAdvancesQueue = payload.originalAdvancesQueue ? true : advancesQueue;
    const effectiveOutcome = payload.originalAdvancesQueue ? 'completed' : outcome;
    const log = draftToWorkoutLog(payload, {
      id: payload.editingLogId ?? makeRecordId('workout'),
      date: payload.editingLogDate ?? toLocalDate(),
      endedAt,
      outcome: effectiveOutcome,
      advancesQueue: effectiveAdvancesQueue,
      note,
    });
    const saved = await saveWorkoutLog(db, log);
    await deleteActiveSessionDraft(db, WORKOUT_DRAFT_SLOT);
    if (get().discardedDraftUndo?.draft.slot === WORKOUT_DRAFT_SLOT) {
      clearDiscardUndoTimer();
      set({ discardedDraftUndo: null });
    }
    const [activeSessions, syncFiles] = await Promise.all([
      db.activeSessions.toArray(),
      db.syncFiles.toArray(),
    ]);
    set((s) => ({
      workouts: [...s.workouts.filter((w) => w.id !== saved.id), saved],
      activeSessions,
      syncFiles,
    }));
    navigateTo('today');
    void get().syncNow();
  },

  updateWorkoutLog: async (log) => {
    const saved = await saveWorkoutLog(db, log);
    const syncFiles = await db.syncFiles.toArray();
    set((s) => ({
      workouts: [...s.workouts.filter((w) => w.id !== saved.id), saved],
      syncFiles,
    }));
    get().scheduleDebouncedSync();
  },

  deleteWorkoutLog: async (id) => {
    const deleted = await softDeleteWorkoutLog(db, id);
    if (!deleted) return;
    const syncFiles = await db.syncFiles.toArray();
    set((s) => ({
      workouts: s.workouts.map((w) => (w.id === id ? deleted : w)),
      syncFiles,
    }));
    get().scheduleDebouncedSync();
  },

  jumpToSession: async (target) => {
    const saved = await saveQueueEvent(db, {
      id: makeRecordId('jump'),
      date: toLocalDate(),
      type: 'jump',
      target,
    });
    const syncFiles = await db.syncFiles.toArray();
    set((s) => ({
      queueEvents: [...s.queueEvents.filter((q) => q.id !== saved.id), saved],
      syncFiles,
    }));
    get().scheduleDebouncedSync();
  },

  updateExerciseResistance: async (exerciseId, patch) => {
    const payload: Omit<ExerciseResistanceState, 'updatedAt' | 'updatedBy'> = {
      tier: patch.tier,
      repBonus: Math.max(0, patch.repBonus),
      ...(patch.weightKg !== undefined ? { weightKg: patch.weightKg } : {}),
    };
    const unit = await putStateUnit(db, `exerciseResistance:${exerciseId}`, payload);
    const syncFiles = await db.syncFiles.toArray();
    set((s) => ({
      state: s.state
        ? {
            ...s.state,
            exerciseResistance: {
              ...s.state.exerciseResistance,
              [exerciseId]: unit,
            },
          }
        : s.state,
      syncFiles,
    }));
    get().scheduleDebouncedSync();
  },

  setExerciseVideoOverride: async (videoKey, payload) => {
    const cleanUrl = payload.url?.trim() || undefined;
    const cleanNote = payload.note?.trim() || undefined;
    if (!cleanUrl && !cleanNote) return;
    const startSec =
      cleanUrl &&
      typeof payload.startSec === 'number' &&
      Number.isFinite(payload.startSec) &&
      payload.startSec >= 0
        ? Math.floor(payload.startSec)
        : undefined;
    const unit = await putStateUnit(db, `exerciseVideos:${videoKey}`, {
      ...(cleanUrl ? { url: cleanUrl } : {}),
      ...(startSec !== undefined ? { startSec } : {}),
      ...(cleanNote ? { note: cleanNote } : {}),
    });
    const syncFiles = await db.syncFiles.toArray();
    set((s) => ({
      state: s.state
        ? {
            ...s.state,
            exerciseVideos: {
              ...(s.state.exerciseVideos ?? {}),
              [videoKey]: unit,
            },
          }
        : s.state,
      syncFiles,
    }));
    get().scheduleDebouncedSync();
  },

  clearExerciseVideoOverride: async (videoKey) => {
    const existing = get().state?.exerciseVideos?.[videoKey];
    if (!existing || existing.deletedAt) return;
    const unit = await tombstoneStateUnit(db, `exerciseVideos:${videoKey}`, {
      ...(existing.url ? { url: existing.url } : {}),
      ...(existing.startSec !== undefined ? { startSec: existing.startSec } : {}),
      ...(existing.note ? { note: existing.note } : {}),
    });
    const syncFiles = await db.syncFiles.toArray();
    set((s) => ({
      state: s.state
        ? {
            ...s.state,
            exerciseVideos: {
              ...(s.state.exerciseVideos ?? {}),
              [videoKey]: unit,
            },
          }
        : s.state,
      syncFiles,
    }));
    get().scheduleDebouncedSync();
  },

  updateSessionTemplate: async (dayId, template) => {
    const unit = await putPlanUnit(db, `sessions:${dayId}`, template);
    const syncFiles = await db.syncFiles.toArray();
    set((s) => ({
      plans: s.plans
        ? {
            ...s.plans,
            sessions: {
              ...s.plans.sessions,
              [dayId]: unit,
            },
          }
        : s.plans,
      syncFiles,
    }));
    get().scheduleDebouncedSync();
  },

  submitCycleSettlement: async (cycleNum, decisions) => {
    const saved = await saveCycleSettlement(db, {
      date: toLocalDate(),
      cycle: cycleNum,
      decisions,
    });
    for (const d of decisions) {
      const changed =
        d.from.tier !== d.to.tier ||
        d.from.weightKg !== d.to.weightKg ||
        d.from.repBonus !== d.to.repBonus;
      if (changed) {
        await putStateUnit(db, `exerciseResistance:${d.exerciseId}`, {
          tier: d.to.tier,
          repBonus: d.to.repBonus,
          ...(d.to.weightKg !== undefined ? { weightKg: d.to.weightKg } : {}),
        });
      }
    }
    const [state, syncFiles] = await Promise.all([loadStateFile(db), db.syncFiles.toArray()]);
    set((s) => ({
      state,
      settlements: [...s.settlements.filter((x) => x.id !== saved.id), saved],
      syncFiles,
    }));
    navigateTo('today');
    void get().syncNow();
  },

  startRehab: async (moduleId, mode) => {
    const { plans, state } = get();
    if (!plans || !state) return;
    const mod = plans.rehabModules[moduleId];
    const rState = state.rehabStates[moduleId];
    if (!mod || !rState) return;

    const resolved = resolveRehabModeItems(mod, rState, mode);

    const steps: RehabDraftStep[] = resolved
      .map((item) => {
        const ex = EXERCISE_MAP[item.exerciseId] ?? plans.customExercises[item.exerciseId];
        if (!ex) return null;
        return {
          itemId: item.id,
          exerciseId: ex.id,
          name: ex.name,
          sets: item.sets,
          ...(item.reps !== undefined ? { reps: item.reps } : {}),
          ...(item.durationSec !== undefined ? { durationSec: item.durationSec } : {}),
          ...(ex.holdSecPerRep !== undefined ? { holdSecPerRep: ex.holdSecPerRep } : {}),
          perSide: Boolean(ex.perSide || ex.repUnit === 'per-side'),
          ...(item.sideLabel ? { sideLabel: item.sideLabel } : {}),
          cues: ex.cues,
          targetTags: ex.targetTags,
          completedSets: 0,
        };
      })
      .filter((x): x is RehabDraftStep => x !== null);

    const nowMs = Date.now();
    const startedAt = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + DRAFT_TTL_MS).toISOString();
    const slot = `rehab:${moduleId}`;

    const payload: RehabDraftPayload = {
      moduleId,
      moduleName: mod.name,
      mode,
      stage: rState.stage,
      usedResistanceBand: rState.useResistanceBand,
      startedAt,
      steps,
      activeStepIdx: 0,
      note: '',
    };

    clearDiscardUndoTimer();
    await saveActiveSessionDraft(db, {
      slot,
      kind: 'rehab',
      startedAt,
      updatedAt: startedAt,
      expiresAt,
      payload,
    });
    const activeSessions = await db.activeSessions.toArray();
    set({ activeSessions, activeRehabSlot: slot, discardedDraftUndo: null });
    navigateTo('runner/rehab');
  },

  continueRehabLog: async (logId) => {
    const { plans, state, rehabLogs } = get();
    if (!plans || !state) return;
    const log = rehabLogs.find((r) => r.id === logId && !r.deletedAt);
    if (!log) return;
    const mod = plans.rehabModules[log.moduleId];
    const rState = state.rehabStates[log.moduleId];
    if (!mod || !rState) return;

    const targetStage = log.stage ?? rState.stage;
    const resolved = resolveRehabModeItems(
      mod,
      {
        stage: targetStage,
        useResistanceBand: rState.useResistanceBand,
        affectedSide: rState.affectedSide,
      },
      log.mode,
    );

    const steps: RehabDraftStep[] = resolved
      .map((item) => {
        const ex = EXERCISE_MAP[item.exerciseId] ?? plans.customExercises[item.exerciseId];
        if (!ex) return null;
        const completedSets = log.itemSets
          ? Math.min(item.sets, Math.max(0, log.itemSets[item.id] ?? 0))
          : log.completedItemIds.includes(item.id)
            ? item.sets
            : 0;
        return {
          itemId: item.id,
          exerciseId: ex.id,
          name: ex.name,
          sets: item.sets,
          ...(item.reps !== undefined ? { reps: item.reps } : {}),
          ...(item.durationSec !== undefined ? { durationSec: item.durationSec } : {}),
          ...(ex.holdSecPerRep !== undefined ? { holdSecPerRep: ex.holdSecPerRep } : {}),
          perSide: Boolean(ex.perSide || ex.repUnit === 'per-side'),
          ...(item.sideLabel ? { sideLabel: item.sideLabel } : {}),
          cues: ex.cues,
          targetTags: ex.targetTags,
          completedSets,
        };
      })
      .filter((x): x is RehabDraftStep => x !== null);

    const firstIncompleteIdx = steps.findIndex((s) => s.completedSets < s.sets);
    const nowMs = Date.now();
    const startedAt = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + DRAFT_TTL_MS).toISOString();
    const slot = `rehab:${log.moduleId}`;

    const payload: RehabDraftPayload = {
      moduleId: log.moduleId,
      moduleName: mod.name,
      mode: log.mode,
      stage: targetStage,
      usedResistanceBand: rState.useResistanceBand,
      startedAt,
      steps,
      activeStepIdx: firstIncompleteIdx >= 0 ? firstIncompleteIdx : 0,
      note: log.note ?? '',
      editingLogId: log.id,
      editingLogDate: log.date,
      ...(log.assessment ? { initialAssessment: log.assessment } : {}),
    };

    clearDiscardUndoTimer();
    await saveActiveSessionDraft(db, {
      slot,
      kind: 'rehab',
      startedAt,
      updatedAt: startedAt,
      expiresAt,
      payload,
    });
    const activeSessions = await db.activeSessions.toArray();
    set({ activeSessions, activeRehabSlot: slot, discardedDraftUndo: null });
    navigateTo('runner/rehab');
  },

  resumeRehab: (moduleId) => {
    set({ activeRehabSlot: `rehab:${moduleId}` });
    navigateTo('runner/rehab');
  },

  updateRehabDraft: async (slot, updater) => {
    const current = get().activeSessions.find((d) => d.slot === slot);
    if (!current) return;
    const nextPayload = updater(current.payload as RehabDraftPayload);
    const updated: ActiveSessionDraft = {
      ...current,
      updatedAt: new Date().toISOString(),
      payload: nextPayload,
    };
    set((s) => ({
      activeSessions: s.activeSessions.map((d) => (d.slot === slot ? updated : d)),
    }));
    await saveActiveSessionDraft(db, updated);
  },

  discardRehabDraft: async (slot) => {
    const currentDraft = get().activeSessions.find((d) => d.slot === slot);
    await deleteActiveSessionDraft(db, slot);
    const activeSessions = await db.activeSessions.toArray();
    if (currentDraft) {
      clearDiscardUndoTimer();
      const undoEntry: DiscardedDraftUndo = {
        draft: currentDraft,
        label: formatDraftUndoLabel(currentDraft),
        discardedAtMs: Date.now(),
      };
      set({ activeSessions, activeRehabSlot: null, discardedDraftUndo: undoEntry });
      discardUndoTimer = setTimeout(() => {
        discardUndoTimer = null;
        set((s) =>
          s.discardedDraftUndo?.discardedAtMs === undoEntry.discardedAtMs
            ? { discardedDraftUndo: null }
            : s,
        );
      }, DISCARD_UNDO_MS);
    } else {
      set({ activeSessions, activeRehabSlot: null });
    }
    navigateTo('today');
  },

  finishRehab: async (slot, { assessment, note }) => {
    const current = get().activeSessions.find((d) => d.slot === slot);
    if (!current) {
      navigateTo('today');
      return;
    }
    const payload = current.payload as RehabDraftPayload;
    const itemSets: Record<string, number> = {};
    for (const s of payload.steps) {
      if (s.completedSets > 0) {
        itemSets[s.itemId] = s.completedSets;
      }
    }
    const completedItemIds = payload.steps
      .filter((s) => s.completedSets >= s.sets)
      .map((s) => s.itemId);
    const trimmed = (note ?? payload.note).trim();
    const mergedAssessment =
      assessment && Object.keys(assessment).length > 0
        ? assessment
        : payload.initialAssessment && Object.keys(payload.initialAssessment).length > 0
          ? payload.initialAssessment
          : undefined;

    const saved = await saveRehabLog(db, {
      id: payload.editingLogId ?? makeRecordId('rehab'),
      date: payload.editingLogDate ?? toLocalDate(),
      moduleId: payload.moduleId,
      mode: payload.mode,
      ...(payload.stage !== undefined ? { stage: payload.stage } : {}),
      ...(payload.usedResistanceBand !== undefined
        ? { usedResistanceBand: payload.usedResistanceBand }
        : {}),
      completedItemIds,
      ...(Object.keys(itemSets).length > 0 ? { itemSets } : {}),
      ...(mergedAssessment ? { assessment: mergedAssessment } : {}),
      ...(trimmed ? { note: trimmed } : {}),
    });

    await deleteActiveSessionDraft(db, slot);
    if (get().discardedDraftUndo?.draft.slot === slot) {
      clearDiscardUndoTimer();
      set({ discardedDraftUndo: null });
    }
    const [activeSessions, syncFiles] = await Promise.all([
      db.activeSessions.toArray(),
      db.syncFiles.toArray(),
    ]);
    set((s) => ({
      rehabLogs: [...s.rehabLogs.filter((r) => r.id !== saved.id), saved],
      activeSessions,
      activeRehabSlot: null,
      syncFiles,
    }));
    navigateTo('today');
    void get().syncNow();
  },

  startAcuteDriving: async () => {
    const { plans, activeSessions } = get();
    const existing = activeSessions.find((d) => d.slot === ACUTE_DRAFT_SLOT);
    const existingPayload = existing?.payload as RehabDraftPayload | undefined;
    if (plans && (!existing || !existingPayload || existingPayload.steps.length === 0)) {
      const flow = resolveAcuteReliefFlow(plans);
      const steps: RehabDraftStep[] = (flow?.items ?? [])
        .map((item, idx) => {
          const ex = EXERCISE_MAP[item.exerciseId] ?? plans.customExercises[item.exerciseId];
          if (!ex) return null;
          return {
            itemId: `acute-${idx}-${item.exerciseId}`,
            exerciseId: ex.id,
            name: ex.name,
            sets: item.sets ?? 1,
            ...(item.reps !== undefined ? { reps: item.reps } : {}),
            ...(item.durationSec !== undefined ? { durationSec: item.durationSec } : {}),
            ...(ex.holdSecPerRep !== undefined ? { holdSecPerRep: ex.holdSecPerRep } : {}),
            perSide: Boolean(ex.perSide || ex.repUnit === 'per-side'),
            cues: ex.cues,
            targetTags: ex.targetTags,
            completedSets: 0,
          };
        })
        .filter((x): x is RehabDraftStep => x !== null);

      const nowMs = Date.now();
      const startedAt = new Date(nowMs).toISOString();
      const expiresAt = new Date(nowMs + 2 * 60 * 60 * 1000).toISOString();
      const payload: RehabDraftPayload = {
        moduleId: 'core-back',
        moduleName: ACUTE_RELIEF_TITLE,
        mode: 'acute_relief',
        startedAt,
        steps,
        activeStepIdx: 0,
        note: '',
      };
      await saveActiveSessionDraft(db, {
        slot: ACUTE_DRAFT_SLOT,
        kind: 'acute',
        startedAt,
        updatedAt: startedAt,
        expiresAt,
        payload,
      });
      const updated = await db.activeSessions.toArray();
      set({ activeSessions: updated });
    } else if (
      existing &&
      existingPayload &&
      existingPayload.steps.length > 0 &&
      existingPayload.moduleName !== ACUTE_RELIEF_TITLE
    ) {
      await saveActiveSessionDraft(db, {
        ...existing,
        updatedAt: new Date().toISOString(),
        payload: {
          ...existingPayload,
          moduleName: ACUTE_RELIEF_TITLE,
        },
      });
      const updated = await db.activeSessions.toArray();
      set({ activeSessions: updated });
    }
    navigateTo('runner/acute');
  },

  finishAcuteDriving: async (completedItemIds, note) => {
    const trimmed = (note ?? '').trim();
    const saved = await saveRehabLog(db, {
      id: makeRecordId('acute'),
      date: toLocalDate(),
      moduleId: 'core-back',
      mode: 'acute_relief',
      completedItemIds,
      ...(trimmed ? { note: trimmed } : {}),
    });
    await deleteActiveSessionDraft(db, ACUTE_DRAFT_SLOT);
    const [activeSessions, syncFiles] = await Promise.all([
      db.activeSessions.toArray(),
      db.syncFiles.toArray(),
    ]);
    set((s) => ({
      rehabLogs: [...s.rehabLogs.filter((r) => r.id !== saved.id), saved],
      activeSessions,
      syncFiles,
    }));
    navigateTo('today');
    void get().syncNow();
  },

  saveMorningCheckIn: async (date, stiffness) => {
    const saved = await saveDailyCheckInSegment(db, date, 'morning', { stiffness });
    const syncFiles = await db.syncFiles.toArray();
    set((s) => ({
      checkIns: [...s.checkIns.filter((c) => c.id !== saved.id), saved],
      syncFiles,
    }));
    void get().syncNow();
  },

  saveEveningCheckIn: async (date, evening) => {
    const saved = await saveDailyCheckInSegment(db, date, 'evening', evening);
    const syncFiles = await db.syncFiles.toArray();
    set((s) => ({
      checkIns: [...s.checkIns.filter((c) => c.id !== saved.id), saved],
      syncFiles,
    }));
    void get().syncNow();
  },

  updateRehabState: async (moduleId, patch) => {
    const mod = get().plans?.rehabModules[moduleId];
    const current: Omit<RehabState, 'updatedAt' | 'updatedBy'> = get().state?.rehabStates[
      moduleId
    ] ?? {
      enabled: true,
      stage: mod?.stages[0]?.stage ?? 1,
      useResistanceBand: false,
      ...(mod?.sided ? { affectedSide: 'right' as const } : {}),
    };
    const { clearSnooze, ...rest } = patch;
    const nextPayload: Omit<RehabState, 'updatedAt' | 'updatedBy'> = {
      enabled: rest.enabled ?? current.enabled,
      stage: rest.stage ?? current.stage,
      useResistanceBand: rest.useResistanceBand ?? current.useResistanceBand,
      ...(rest.affectedSide ?? current.affectedSide
        ? { affectedSide: rest.affectedSide ?? current.affectedSide }
        : {}),
      ...(!clearSnooze && (rest.snoozedUntil ?? current.snoozedUntil)
        ? { snoozedUntil: rest.snoozedUntil ?? current.snoozedUntil }
        : {}),
    };
    const unit = await putStateUnit(db, `rehabStates:${moduleId}`, nextPayload);
    const syncFiles = await db.syncFiles.toArray();
    set((s) => ({
      state: s.state
        ? {
            ...s.state,
            rehabStates: {
              ...s.state.rehabStates,
              [moduleId]: unit,
            },
          }
        : s.state,
      syncFiles,
    }));
    get().scheduleDebouncedSync();
  },

  confirmRehabUpgrade: async (moduleId, nextStage) => {
    await get().updateRehabState(moduleId, { stage: nextStage, clearSnooze: true });
  },

  snoozeRehabUpgrade: async (moduleId, days = 7) => {
    const until = addDays(toLocalDate(), days);
    await get().updateRehabState(moduleId, { snoozedUntil: until });
  },

  saveGitHubConfig: async (config) => {
    await setLocalSetting(db, 'githubConfig', config);
    writeDurableGitHubConfig(config);
    set({
      githubConfig: config,
      githubConfigSource: 'db',
      syncError: null,
      syncStatus: 'idle',
    });
  },

  clearGitHubConfig: async () => {
    await db.localSettings.delete('githubConfig');
    clearDurableGitHubConfig();
    set({
      githubConfig: null,
      githubConfigSource: 'none',
      syncError: null,
      syncStatus: 'idle',
    });
  },

  testGitHubConnection: async (config) => syncEngine.testConnection(config),

  syncNow: async () => {
    const cfg = get().githubConfig;
    if (!cfg || !cfg.enabled) {
      return { ok: true, status: 'disabled', pulledPaths: [], pushedPaths: [] };
    }
    set({ syncing: true, syncError: null });
    try {
      const res = await syncEngine.syncNow(cfg);
      await get().reloadData();
      set({
        lastSyncAtMs: res.ok ? Date.now() : get().lastSyncAtMs,
        syncStatus: res.status,
        syncError: res.error ?? null,
      });
      return res;
    } catch (err) {
      const error = err instanceof Error ? err.message : '同步过程中发生异常';
      set({ syncStatus: 'error', syncError: error });
      return { ok: false, status: 'error', pulledPaths: [], pushedPaths: [], error };
    } finally {
      set({ syncing: false });
    }
  },

  initRemoteRepo: async () => {
    const cfg = get().githubConfig;
    if (!cfg) {
      return { ok: false, status: 'disabled', pulledPaths: [], pushedPaths: [], error: '未配置仓库' };
    }
    set({ syncing: true, syncError: null });
    try {
      const res = await syncEngine.initializeRemoteRepo(cfg);
      await get().reloadData();
      set({
        lastSyncAtMs: res.ok ? Date.now() : get().lastSyncAtMs,
        syncStatus: res.status,
        syncError: res.error ?? null,
      });
      return res;
    } catch (err) {
      const error = err instanceof Error ? err.message : '初始化仓库异常';
      set({ syncStatus: 'error', syncError: error });
      return { ok: false, status: 'error', pulledPaths: [], pushedPaths: [], error };
    } finally {
      set({ syncing: false });
    }
  },

  forcePushRemote: async () => {
    const cfg = get().githubConfig;
    if (!cfg) {
      return { ok: false, status: 'disabled', pulledPaths: [], pushedPaths: [], error: '未配置仓库' };
    }
    set({ syncing: true, syncError: null });
    try {
      const res = await syncEngine.forcePushAll(cfg);
      await get().reloadData();
      set({
        lastSyncAtMs: res.ok ? Date.now() : get().lastSyncAtMs,
        syncStatus: res.status,
        syncError: res.error ?? null,
      });
      return res;
    } catch (err) {
      const error = err instanceof Error ? err.message : '强制推送异常';
      set({ syncStatus: 'error', syncError: error });
      return { ok: false, status: 'error', pulledPaths: [], pushedPaths: [], error };
    } finally {
      set({ syncing: false });
    }
  },

  forcePullRemote: async () => {
    const cfg = get().githubConfig;
    if (!cfg) {
      return { ok: false, status: 'disabled', pulledPaths: [], pushedPaths: [], error: '未配置仓库' };
    }
    set({ syncing: true, syncError: null });
    try {
      const res = await syncEngine.forcePullAll(cfg);
      await get().reloadData();
      set({
        lastSyncAtMs: res.ok ? Date.now() : get().lastSyncAtMs,
        syncStatus: res.status,
        syncError: res.error ?? null,
      });
      return res;
    } catch (err) {
      const error = err instanceof Error ? err.message : '强制拉取异常';
      set({ syncStatus: 'error', syncError: error });
      return { ok: false, status: 'error', pulledPaths: [], pushedPaths: [], error };
    } finally {
      set({ syncing: false });
    }
  },

  scheduleDebouncedSync: () => {
    if (typeof window === 'undefined') return;
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
    }
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      void get().syncNow();
    }, 3000);
  },

  commitPlansUpdate: async (updater) => {
    const prevPlans = get().plans;
    if (!prevPlans) throw new Error('计划尚未加载');
    const candidate = updater(prevPlans);
    const validated = migratePlans(candidate);
    const { updatedAt, updatedBy } = await stampNextClock(db);
    const { plans: stamped, changedKeys } = diffAndStampPlans(
      prevPlans,
      validated,
      updatedAt,
      updatedBy,
    );
    if (changedKeys.length > 0) {
      await replacePlansFromMerged(db, stamped);
      await markSyncFileDirty(db, 'plans.json');
      const existingRehabStates = get().state?.rehabStates ?? {};
      let createdState = false;
      for (const mod of Object.values(stamped.rehabModules)) {
        if (mod.deletedAt) continue;
        if (!existingRehabStates[mod.id]) {
          await putStateUnit(db, `rehabStates:${mod.id}`, {
            enabled: true,
            stage: mod.stages[0]?.stage ?? 1,
            useResistanceBand: false,
            ...(mod.sided ? { affectedSide: 'right' as const } : {}),
          });
          createdState = true;
        }
      }
      const [syncFiles, state] = await Promise.all([
        db.syncFiles.toArray(),
        createdState ? loadStateFile(db) : Promise.resolve(get().state),
      ]);
      set({ plans: stamped, state, syncFiles });
      get().scheduleDebouncedSync();
    }
    return { changedCount: changedKeys.length };
  },

  savePlansFromJson: async (rawJson) => {
    const parsed = JSON.parse(rawJson) as unknown;
    return get().commitPlansUpdate(() => parsed as PlansFile);
  },

  resetPlansToDefault: async () => {
    const prevPlans = get().plans;
    if (!prevPlans) return;
    const defaults = createDefaultPlans();
    const { updatedAt, updatedBy } = await stampNextClock(db);
    const { plans: stamped } = diffAndStampPlans(prevPlans, defaults, updatedAt, updatedBy);
    await replacePlansFromMerged(db, stamped);
    await markSyncFileDirty(db, 'plans.json');
    const syncFiles = await db.syncFiles.toArray();
    set({ plans: stamped, syncFiles });
    get().scheduleDebouncedSync();
  },

  updateEquipment: async (equipment) => {
    const prevState = get().state;
    const plans = get().plans;
    const prevHasBand = prevState?.equipment.hasResistanceBand;
    await putStateUnit(db, 'equipment', equipment);
    if (
      plans &&
      prevState &&
      prevHasBand !== undefined &&
      prevHasBand !== equipment.hasResistanceBand
    ) {
      for (const mod of Object.values(plans.rehabModules)) {
        if (mod.deletedAt || !moduleHasBandCondition(mod)) continue;
        const rState = prevState.rehabStates[mod.id];
        if (rState && rState.useResistanceBand !== equipment.hasResistanceBand) {
          await putStateUnit(db, `rehabStates:${mod.id}`, {
            enabled: rState.enabled,
            stage: rState.stage,
            useResistanceBand: equipment.hasResistanceBand,
            ...(rState.affectedSide ? { affectedSide: rState.affectedSide } : {}),
            ...(rState.snoozedUntil ? { snoozedUntil: rState.snoozedUntil } : {}),
          });
        }
      }
    }
    const [state, syncFiles] = await Promise.all([loadStateFile(db), db.syncFiles.toArray()]);
    set({ state, syncFiles });
    get().scheduleDebouncedSync();
  },

  retryStoragePersistence: async () => {
    const res = await requestStoragePersistence();
    set({
      storagePersisted: res.persisted,
      storageSupported: res.supported,
    });
    return res;
  },

  resetLocalData: async (options) => {
    if (options?.keepGithubConfig === false) {
      clearDurableGitHubConfig();
    }
    await resetAllLocalData(db, options);
    const [deviceId, resolvedGithub] = await Promise.all([
      getOrCreateDeviceId(db),
      resolveInitialGitHubConfig(db),
    ]);
    await get().reloadData();
    set({
      deviceId,
      githubConfig: resolvedGithub.config,
      githubConfigSource: resolvedGithub.source,
      lastSyncAtMs: 0,
      syncStatus: 'idle',
      syncError: null,
      activeRehabSlot: null,
      discardedDraftUndo: null,
      actionUndo: null,
    });
  },
}));
