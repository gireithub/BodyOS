import { create } from 'zustand';
import { createDefaultPlans } from '../catalog/defaultPlans';
import { EXERCISE_MAP } from '../catalog/exercises';
import { getDefaultRehabRestSec } from '../domain/flowGuidance';
import { deriveQueueState } from '../domain/queue';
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
  commitPlansTransaction,
  db,
  deleteActiveSessionDraft,
  ensureSeeded,
  getLocalSetting,
  getOrCreateDeviceId,
  loadPlansFile,
  loadStateFile,
  pruneExpiredDrafts,
  putPlanUnit,
  putStateUnit,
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
let initInFlight: Promise<void> | null = null;
let syncDepth = 0;

// 按槽位串行化草稿写入 & 防止结束/放弃后迟到的异步保存复活草稿
const draftGenBySlot = new Map<string, number>();
const draftWriteChainBySlot = new Map<string, Promise<void>>();
const finishingSlots = new Set<string>();

// 串行化状态单元写入，防止连点设备开关/负重微调互相覆盖
let stateWriteChain: Promise<void> = Promise.resolve();

function enqueueStateWrite<T>(task: () => Promise<T>): Promise<T> {
  const next = stateWriteChain.then(task, task);
  stateWriteChain = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

function nextDraftGen(slot: string): number {
  const next = (draftGenBySlot.get(slot) ?? 0) + 1;
  draftGenBySlot.set(slot, next);
  return next;
}

function enqueueDraftWrite(slot: string, gen: number, task: () => Promise<void>): Promise<void> {
  const prev = draftWriteChainBySlot.get(slot) ?? Promise.resolve();
  const next = prev.then(async () => {
    if ((draftGenBySlot.get(slot) ?? 0) !== gen) return;
    await task();
  });
  draftWriteChainBySlot.set(
    slot,
    next.catch(() => undefined),
  );
  return next;
}

const ACTIVE_REHAB_SLOT_STORAGE_KEY = 'bodyos:activeRehabSlot';

function readPersistedRehabSlot(): string | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    return sessionStorage.getItem(ACTIVE_REHAB_SLOT_STORAGE_KEY);
  } catch {
    return null;
  }
}

function persistRehabSlot(slot: string | null): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (slot) sessionStorage.setItem(ACTIVE_REHAB_SLOT_STORAGE_KEY, slot);
    else sessionStorage.removeItem(ACTIVE_REHAB_SLOT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function clearDebounceSyncTimer(): void {
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
}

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
  plansEditorDirty: boolean;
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
  reloadData: (options?: { preserveDrafts?: boolean }) => Promise<void>;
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
  activeRehabSlot: readPersistedRehabSlot(),
  plansEditorDirty: false,
  discardedDraftUndo: null,
  actionUndo: null,
  githubConfig: null,
  githubConfigSource: 'none',
  syncFiles: [],
  syncing: false,
  lastSyncAtMs: 0,
  syncStatus: 'idle',
  syncError: null,

  setPlansEditorDirty: (dirty) => {
    set({ plansEditorDirty: dirty });
  },

  init: async () => {
    if (initInFlight) {
      return initInFlight;
    }
    const run = (async () => {
      set({ initError: null });
      try {
        await ensureSeeded(db);
        await pruneExpiredDrafts(db);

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
      } finally {
        initInFlight = null;
      }
    })();
    initInFlight = run;
    return run;
  },

  reloadData: async (options) => {
    const [
      plans,
      state,
      workouts,
      rehabLogs,
      checkIns,
      queueEvents,
      settlements,
      activeSessionsFromDb,
      syncFiles,
    ] = await Promise.all([
      loadPlansFile(db),
      loadStateFile(db),
      db.workouts.toArray(),
      db.rehabLogs.toArray(),
      db.checkIns.toArray(),
      db.queueEvents.toArray(),
      db.settlements.toArray(),
      options?.preserveDrafts ? Promise.resolve(null) : db.activeSessions.toArray(),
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
    set((s) => ({
      plans,
      state,
      workouts,
      rehabLogs,
      checkIns,
      queueEvents,
      settlements,
      activeSessions: options?.preserveDrafts ? s.activeSessions : (activeSessionsFromDb ?? []),
      syncFiles,
      lastSyncAtMs: Math.max(s.lastSyncAtMs, maxSyncedAtMs),
    }));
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
      get().scheduleDebouncedSync();
    }
    await setLocalSetting(db, 'onboardingDone', true);
    set({ onboardingDone: true });
  },

  startWorkout: async (sessionRef, isAdHoc = false) => {
    const { plans, state } = get();
    if (!plans || !state) return;
    clearDiscardUndoTimer();
    const gen = nextDraftGen(WORKOUT_DRAFT_SLOT);
    const draft = buildWorkoutDraft(sessionRef, isAdHoc, plans, state, EXERCISE_MAP);
    await enqueueDraftWrite(WORKOUT_DRAFT_SLOT, gen, () => saveActiveSessionDraft(db, draft));
    const activeSessions = await db.activeSessions.toArray();
    set({ activeSessions, discardedDraftUndo: null });
    navigateTo('runner/workout');
  },

  continueWorkoutLog: async (logId) => {
    const { plans, state, workouts, queueEvents, settlements } = get();
    if (!plans || !state) return;
    const log = workouts.find((w) => w.id === logId && !w.deletedAt);
    if (!log) return;
    clearDiscardUndoTimer();
    // 兼容旧日志：无 isAdHoc 字段且 advancesQueue===false 且与当前待练课次不同，推断为临时加练
    const qState = deriveQueueState(plans.cycle, workouts, queueEvents, settlements);
    const matchesCurrentQueue =
      qState.status === 'ready' &&
      qState.session.cycle === log.session.cycle &&
      qState.session.week === log.session.week &&
      qState.session.day === log.session.day;
    const inferredIsAdHoc =
      log.isAdHoc ?? (!log.advancesQueue && !matchesCurrentQueue);

    const gen = nextDraftGen(WORKOUT_DRAFT_SLOT);
    const draft = buildWorkoutDraftFromLog(
      log,
      plans,
      state,
      EXERCISE_MAP,
      Date.now(),
      inferredIsAdHoc,
    );
    await enqueueDraftWrite(WORKOUT_DRAFT_SLOT, gen, () => saveActiveSessionDraft(db, draft));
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
    const gen = nextDraftGen(WORKOUT_DRAFT_SLOT);
    set((s) => ({
      activeSessions: s.activeSessions.map((d) =>
        d.slot === WORKOUT_DRAFT_SLOT ? updatedDraft : d,
      ),
    }));
    await enqueueDraftWrite(WORKOUT_DRAFT_SLOT, gen, () => saveActiveSessionDraft(db, updatedDraft));
  },

  discardWorkoutDraft: async () => {
    const currentDraft = get().activeSessions.find((d) => d.slot === WORKOUT_DRAFT_SLOT);
    const gen = nextDraftGen(WORKOUT_DRAFT_SLOT);
    await enqueueDraftWrite(WORKOUT_DRAFT_SLOT, gen, () =>
      deleteActiveSessionDraft(db, WORKOUT_DRAFT_SLOT),
    );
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
    const gen = nextDraftGen(undo.draft.slot);
    await enqueueDraftWrite(undo.draft.slot, gen, () => saveActiveSessionDraft(db, undo.draft));
    const activeSessions = await db.activeSessions.toArray();
    set({ activeSessions, discardedDraftUndo: null });
  },

  clearDiscardedDraftUndo: () => {
    clearDiscardUndoTimer();
    set({ discardedDraftUndo: null });
  },

  finishWorkout: async ({ outcome, advancesQueue, note }) => {
    if (finishingSlots.has(WORKOUT_DRAFT_SLOT)) return;
    const currentDraft = get().activeSessions.find((d) => d.slot === WORKOUT_DRAFT_SLOT);
    if (!currentDraft) {
      navigateTo('today');
      return;
    }
    finishingSlots.add(WORKOUT_DRAFT_SLOT);
    try {
      const payload = currentDraft.payload as WorkoutDraftPayload;
      const endedAt = new Date().toISOString();
      const effectiveAdvancesQueue = payload.originalAdvancesQueue ? true : advancesQueue;
      const effectiveOutcome = payload.originalAdvancesQueue ? 'completed' : outcome;
      // 队列事件时间戳：已推进过的同日补练保留原 queueAt，避免结算后补练重开旧周期
      const queueAt = effectiveAdvancesQueue
        ? payload.originalAdvancesQueue
          ? payload.originalQueueAt ?? endedAt
          : endedAt
        : undefined;
      const log = draftToWorkoutLog(payload, {
        id: payload.editingLogId ?? makeRecordId('workout'),
        date: payload.editingLogDate ?? toLocalDate(),
        endedAt,
        outcome: effectiveOutcome,
        advancesQueue: effectiveAdvancesQueue,
        queueAt,
        note,
      });
      const saved = await saveWorkoutLog(db, log);
      const gen = nextDraftGen(WORKOUT_DRAFT_SLOT);
      await enqueueDraftWrite(WORKOUT_DRAFT_SLOT, gen, () =>
        deleteActiveSessionDraft(db, WORKOUT_DRAFT_SLOT),
      );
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
    } finally {
      finishingSlots.delete(WORKOUT_DRAFT_SLOT);
    }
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

  updateExerciseResistance: async (exerciseId, patch) =>
    enqueueStateWrite(async () => {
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
    }),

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
    navigateTo('today', { replace: true });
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
      .map((item): RehabDraftStep | null => {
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
          restSec: item.restSec ?? getDefaultRehabRestSec(ex.id),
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
    const gen = nextDraftGen(slot);
    await enqueueDraftWrite(slot, gen, () =>
      saveActiveSessionDraft(db, {
        slot,
        kind: 'rehab',
        startedAt,
        updatedAt: startedAt,
        expiresAt,
        payload,
      }),
    );
    const activeSessions = await db.activeSessions.toArray();
    persistRehabSlot(slot);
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
      .map((item): RehabDraftStep | null => {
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
          restSec: item.restSec ?? getDefaultRehabRestSec(ex.id),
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
    persistRehabSlot(slot);
    set({ activeSessions, activeRehabSlot: slot, discardedDraftUndo: null });
    navigateTo('runner/rehab');
  },

  resumeRehab: (moduleId) => {
    const slot = `rehab:${moduleId}`;
    persistRehabSlot(slot);
    set({ activeRehabSlot: slot });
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
    const gen = nextDraftGen(slot);
    set((s) => ({
      activeSessions: s.activeSessions.map((d) => (d.slot === slot ? updated : d)),
    }));
    await enqueueDraftWrite(slot, gen, () => saveActiveSessionDraft(db, updated));
  },

  discardRehabDraft: async (slot) => {
    const currentDraft = get().activeSessions.find((d) => d.slot === slot);
    const gen = nextDraftGen(slot);
    await enqueueDraftWrite(slot, gen, () => deleteActiveSessionDraft(db, slot));
    const activeSessions = await db.activeSessions.toArray();
    persistRehabSlot(null);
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
    navigateTo('today', { replace: slot === ACUTE_DRAFT_SLOT });
  },

  finishRehab: async (slot, { assessment, note }) => {
    if (finishingSlots.has(slot)) return;
    const current = get().activeSessions.find((d) => d.slot === slot);
    if (!current) {
      navigateTo('today');
      return;
    }
    finishingSlots.add(slot);
    try {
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
      // 仅当调用方未传 assessment（undefined）时保留原自评；显式传 {} 允许清空自评
      const mergedAssessment =
        assessment !== undefined
          ? Object.keys(assessment).length > 0
            ? assessment
            : undefined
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

      const gen = nextDraftGen(slot);
      await enqueueDraftWrite(slot, gen, () => deleteActiveSessionDraft(db, slot));
      if (get().discardedDraftUndo?.draft.slot === slot) {
        clearDiscardUndoTimer();
        set({ discardedDraftUndo: null });
      }
      const [activeSessions, syncFiles] = await Promise.all([
        db.activeSessions.toArray(),
        db.syncFiles.toArray(),
      ]);
      persistRehabSlot(null);
      set((s) => ({
        rehabLogs: [...s.rehabLogs.filter((r) => r.id !== saved.id), saved],
        activeSessions,
        activeRehabSlot: null,
        syncFiles,
      }));
      navigateTo('today');
      void get().syncNow();
    } finally {
      finishingSlots.delete(slot);
    }
  },

  startAcuteDriving: async () => {
    const { plans, activeSessions } = get();
    if (get().discardedDraftUndo?.draft.slot === ACUTE_DRAFT_SLOT) {
      clearDiscardUndoTimer();
      set({ discardedDraftUndo: null });
    }
    const existing = activeSessions.find((d) => d.slot === ACUTE_DRAFT_SLOT);
    const existingPayload = existing?.payload as RehabDraftPayload | undefined;
    if (plans && (!existing || !existingPayload || existingPayload.steps.length === 0)) {
      const flow = resolveAcuteReliefFlow(plans);
      const steps: RehabDraftStep[] = (flow?.items ?? [])
        .map((item, idx): RehabDraftStep | null => {
          const customEx = plans.customExercises[item.exerciseId];
          const ex =
            EXERCISE_MAP[item.exerciseId] ?? (customEx && !customEx.deletedAt ? customEx : undefined);
          if (!ex) return null;
          return {
            itemId: `acute-${idx}-${item.exerciseId}`,
            exerciseId: ex.id,
            name: ex.name,
            sets: item.sets ?? 1,
            ...(item.reps !== undefined ? { reps: item.reps } : {}),
            ...(item.durationSec !== undefined ? { durationSec: item.durationSec } : {}),
            ...(ex.holdSecPerRep !== undefined ? { holdSecPerRep: ex.holdSecPerRep } : {}),
            restSec: 0,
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
      const gen = nextDraftGen(ACUTE_DRAFT_SLOT);
      await enqueueDraftWrite(ACUTE_DRAFT_SLOT, gen, () =>
        saveActiveSessionDraft(db, {
          slot: ACUTE_DRAFT_SLOT,
          kind: 'acute',
          startedAt,
          updatedAt: startedAt,
          expiresAt,
          payload,
        }),
      );
      const updated = await db.activeSessions.toArray();
      set({ activeSessions: updated });
    } else if (
      existing &&
      existingPayload &&
      existingPayload.steps.length > 0 &&
      existingPayload.moduleName !== ACUTE_RELIEF_TITLE
    ) {
      const gen = nextDraftGen(ACUTE_DRAFT_SLOT);
      await enqueueDraftWrite(ACUTE_DRAFT_SLOT, gen, () =>
        saveActiveSessionDraft(db, {
          ...existing,
          updatedAt: new Date().toISOString(),
          payload: {
            ...existingPayload,
            moduleName: ACUTE_RELIEF_TITLE,
          },
        }),
      );
      const updated = await db.activeSessions.toArray();
      set({ activeSessions: updated });
    }
    navigateTo('runner/acute');
  },

  finishAcuteDriving: async (completedItemIds, note) => {
    if (finishingSlots.has(ACUTE_DRAFT_SLOT)) return;
    finishingSlots.add(ACUTE_DRAFT_SLOT);
    try {
      const trimmed = (note ?? '').trim();
      const saved = await saveRehabLog(db, {
        id: makeRecordId('acute'),
        date: toLocalDate(),
        moduleId: 'core-back',
        mode: 'acute_relief',
        completedItemIds,
        ...(trimmed ? { note: trimmed } : {}),
      });
      const gen = nextDraftGen(ACUTE_DRAFT_SLOT);
      await enqueueDraftWrite(ACUTE_DRAFT_SLOT, gen, () =>
        deleteActiveSessionDraft(db, ACUTE_DRAFT_SLOT),
      );
      if (get().discardedDraftUndo?.draft.slot === ACUTE_DRAFT_SLOT) {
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
        syncFiles,
      }));
      navigateTo('today', { replace: true });
      void get().syncNow();
    } finally {
      finishingSlots.delete(ACUTE_DRAFT_SLOT);
    }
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

  updateRehabState: async (moduleId, patch) =>
    enqueueStateWrite(async () => {
      const mod = get().plans?.rehabModules[moduleId];
      const latestState = await loadStateFile(db);
      const current: Omit<RehabState, 'updatedAt' | 'updatedBy'> = latestState.rehabStates[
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
    }),

  confirmRehabUpgrade: async (moduleId, nextStage) => {
    await get().updateRehabState(moduleId, { stage: nextStage, clearSnooze: true });
  },

  snoozeRehabUpgrade: async (moduleId, days = 7) => {
    const until = addDays(toLocalDate(), days);
    await get().updateRehabState(moduleId, { snoozedUntil: until });
  },

  saveGitHubConfig: async (config) => {
    const prev = get().githubConfig;
    const repoChanged =
      !prev ||
      prev.owner !== config.owner ||
      prev.repo !== config.repo ||
      (prev.branch || 'main') !== (config.branch || 'main');

    await setLocalSetting(db, 'githubConfig', config);
    await db.localSettings.delete('github:explicitlyCleared');
    writeDurableGitHubConfig(config);

    if (repoChanged) {
      await db.transaction('rw', db.syncDirs, db.syncFiles, async () => {
        await db.syncDirs.clear();
        const metas = await db.syncFiles.toArray();
        for (const m of metas) {
          await db.syncFiles.put({
            ...m,
            sha: undefined,
            lastError: undefined,
            dirty: true,
            localRevision: (m.localRevision ?? 0) + 1,
          });
        }
      });
    }

    const syncFiles = await db.syncFiles.toArray();
    set({
      githubConfig: config,
      githubConfigSource: 'db',
      syncFiles,
      syncError: null,
      syncStatus: 'idle',
    });
  },

  clearGitHubConfig: async () => {
    await db.localSettings.delete('githubConfig');
    await setLocalSetting(db, 'github:explicitlyCleared', true);
    clearDurableGitHubConfig();
    await db.transaction('rw', db.syncDirs, db.syncFiles, async () => {
      await db.syncDirs.clear();
      const metas = await db.syncFiles.toArray();
      for (const m of metas) {
        await db.syncFiles.put({
          ...m,
          sha: undefined,
          lastError: undefined,
        });
      }
    });
    const syncFiles = await db.syncFiles.toArray();
    set({
      githubConfig: null,
      githubConfigSource: 'none',
      syncFiles,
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
    syncDepth += 1;
    set({ syncing: true, syncError: null });
    try {
      const res = await syncEngine.syncNow(cfg);
      await get().reloadData({ preserveDrafts: true });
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
      syncDepth = Math.max(0, syncDepth - 1);
      if (syncDepth === 0) set({ syncing: false });
    }
  },

  initRemoteRepo: async () => {
    const cfg = get().githubConfig;
    if (!cfg) {
      return { ok: false, status: 'disabled', pulledPaths: [], pushedPaths: [], error: '未配置仓库' };
    }
    syncDepth += 1;
    set({ syncing: true, syncError: null });
    try {
      const res = await syncEngine.initializeRemoteRepo(cfg);
      await get().reloadData({ preserveDrafts: true });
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
      syncDepth = Math.max(0, syncDepth - 1);
      if (syncDepth === 0) set({ syncing: false });
    }
  },

  forcePushRemote: async () => {
    const cfg = get().githubConfig;
    if (!cfg) {
      return { ok: false, status: 'disabled', pulledPaths: [], pushedPaths: [], error: '未配置仓库' };
    }
    syncDepth += 1;
    set({ syncing: true, syncError: null });
    try {
      const res = await syncEngine.forcePushAll(cfg);
      await get().reloadData({ preserveDrafts: true });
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
      syncDepth = Math.max(0, syncDepth - 1);
      if (syncDepth === 0) set({ syncing: false });
    }
  },

  forcePullRemote: async () => {
    const cfg = get().githubConfig;
    if (!cfg) {
      return { ok: false, status: 'disabled', pulledPaths: [], pushedPaths: [], error: '未配置仓库' };
    }
    syncDepth += 1;
    set({ syncing: true, syncError: null });
    try {
      const res = await syncEngine.forcePullAll(cfg);
      await get().reloadData({ preserveDrafts: true });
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
      syncDepth = Math.max(0, syncDepth - 1);
      if (syncDepth === 0) set({ syncing: false });
    }
  },

  scheduleDebouncedSync: () => {
    if (typeof window === 'undefined') return;
    clearDebounceSyncTimer();
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      void get().syncNow();
    }, 3000);
  },

  commitPlansUpdate: async (updater) => {
    let changedCount = 0;
    const { plans: stamped } = await commitPlansTransaction(db, (current, clock) => {
      const candidate = updater(current);
      const validated = migratePlans(candidate);
      const { plans: nextPlans, changedKeys } = diffAndStampPlans(
        current,
        validated,
        clock.updatedAt,
        clock.updatedBy,
      );
      changedCount = changedKeys.length;
      return { nextPlans, changed: changedKeys.length > 0 };
    });

    if (changedCount > 0) {
      const latestState = await loadStateFile(db);
      const existingRehabStates = latestState.rehabStates;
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
    return { changedCount };
  },

  savePlansFromJson: async (rawJson) => {
    const parsed = JSON.parse(rawJson) as unknown;
    return get().commitPlansUpdate(() => parsed as PlansFile);
  },

  resetPlansToDefault: async () => {
    const { plans: stamped, changed } = await commitPlansTransaction(db, (current, clock) => {
      const defaults = createDefaultPlans();
      const { plans: nextPlans, changedKeys } = diffAndStampPlans(
        current,
        defaults,
        clock.updatedAt,
        clock.updatedBy,
      );
      return { nextPlans, changed: changedKeys.length > 0 };
    });
    if (changed) {
      const syncFiles = await db.syncFiles.toArray();
      set({ plans: stamped, syncFiles });
      get().scheduleDebouncedSync();
    }
  },

  updateEquipment: async (equipment) =>
    enqueueStateWrite(async () => {
      const [prevState, plans] = await Promise.all([loadStateFile(db), loadPlansFile(db)]);
      const prevHasBand = prevState.equipment.hasResistanceBand;
      await putStateUnit(db, 'equipment', equipment);
      if (prevHasBand !== equipment.hasResistanceBand) {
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
    }),

  retryStoragePersistence: async () => {
    const res = await requestStoragePersistence();
    set({
      storagePersisted: res.persisted,
      storageSupported: res.supported,
    });
    return res;
  },

  resetLocalData: async (options) => {
    clearDebounceSyncTimer();
    clearDiscardUndoTimer();
    clearActionUndoTimer();
    await syncEngine.runExclusive(async () => {
      if (options?.keepGithubConfig === false) {
        clearDurableGitHubConfig();
      }
      await resetAllLocalData(db, options);
      if (options?.keepGithubConfig === false) {
        await setLocalSetting(db, 'github:explicitlyCleared', true);
      }
      return { ok: true, status: 'synced', pulledPaths: [], pushedPaths: [] };
    });
    const [deviceId, resolvedGithub] = await Promise.all([
      getOrCreateDeviceId(db),
      resolveInitialGitHubConfig(db),
    ]);
    await get().reloadData();
    persistRehabSlot(null);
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
