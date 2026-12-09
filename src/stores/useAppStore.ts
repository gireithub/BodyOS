import { create } from 'zustand';
import { createDefaultPlans } from '../catalog/defaultPlans';
import { EXERCISE_MAP } from '../catalog/exercises';
import {
  buildWorkoutDraft,
  DRAFT_TTL_MS,
  draftToWorkoutLog,
  WORKOUT_DRAFT_SLOT,
} from '../domain/workoutDraft';
import { resolveRehabItems } from '../domain/rehab';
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
  saveActiveSessionDraft,
  saveCycleSettlement,
  saveDailyCheckInSegment,
  saveQueueEvent,
  saveRehabLog,
  saveWorkoutLog,
  setLocalSetting,
  stampNextClock,
  tombstoneStateUnit,
} from '../storage/db';
import { addDays, toLocalDate } from '../sync/clock';
import {
  GitHubSyncEngine,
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
  PlansFileV3,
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
  StateFileV3,
  SyncFileMeta,
  WorkoutDraftPayload,
  WorkoutLog,
} from '../types/models';

const syncEngine = new GitHubSyncEngine(db);
let debounceTimer: number | null = null;
const DISCARD_UNDO_MS = 5000;
let discardUndoTimer: ReturnType<typeof setTimeout> | null = null;

function clearDiscardUndoTimer(): void {
  if (discardUndoTimer !== null) {
    clearTimeout(discardUndoTimer);
    discardUndoTimer = null;
  }
}

export interface DiscardedDraftUndo {
  draft: ActiveSessionDraft;
  label: string;
  discardedAtMs: number;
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
  deviceId: string;
  theme: ThemeMode;
  soundEnabled: boolean;
  onboardingDone: boolean;
  storagePersisted: boolean;
  storageSupported: boolean;
  plans: PlansFileV3 | null;
  state: StateFileV3 | null;
  workouts: WorkoutLog[];
  rehabLogs: RehabLog[];
  checkIns: DailyCheckInLog[];
  queueEvents: QueueEvent[];
  settlements: CycleSettlement[];
  activeSessions: ActiveSessionDraft[];
  activeRehabSlot: string | null;
  discardedDraftUndo: DiscardedDraftUndo | null;

  // Phase 4: GitHub 同步状态
  githubConfig: GitHubSyncConfig | null;
  syncFiles: SyncFileMeta[];
  syncing: boolean;
  lastSyncAtMs: number;
  syncStatus: SyncRunResult['status'] | 'idle';
  syncError: string | null;

  init: () => Promise<void>;
  setTheme: (theme: ThemeMode) => Promise<void>;
  setSoundEnabled: (enabled: boolean) => Promise<void>;
  setMetronomeDefault: (enabled: boolean) => Promise<void>;
  completeOnboarding: (options?: {
    dumbbellStepsKg: number[];
    hasPullupBar: boolean;
    hasPushupBars: boolean;
    hasResistanceBand: boolean;
    affectedSide: 'right' | 'left';
  }) => Promise<void>;
  reloadData: () => Promise<void>;

  // Phase 2: 训练陪练、队列与计划/结算操作
  startWorkout: (sessionRef: SessionRef, isAdHoc?: boolean) => Promise<void>;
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
  jumpToSession: (target: SessionRef) => Promise<void>;
  updateExerciseResistance: (
    exerciseId: string,
    patch: { tier: ResistanceTier; weightKg?: number; repBonus: number },
  ) => Promise<void>;
  setExerciseVideoOverride: (
    videoKey: string,
    payload: { url: string; startSec?: number; note?: string },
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

  // Phase 3: 康复、开车急救与两段式微日志
  startRehab: (moduleId: string, mode: RehabMode) => Promise<void>;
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
  startAcuteDriving: () => void;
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

  // Phase 4: 同步、JSON 计划编辑器、模板更新与器械修改
  saveGitHubConfig: (config: GitHubSyncConfig) => Promise<void>;
  syncNow: () => Promise<SyncRunResult>;
  initRemoteRepo: () => Promise<SyncRunResult>;
  scheduleDebouncedSync: () => void;
  savePlansFromJson: (rawJson: string) => Promise<{ changedCount: number }>;
  commitPlansUpdate: (updater: (prev: PlansFileV3) => PlansFileV3) => Promise<{ changedCount: number }>;
  resetPlansToDefault: () => Promise<void>;
  updateEquipment: (
    equipment: Omit<EquipmentState, 'updatedAt' | 'updatedBy' | 'deletedAt'>,
  ) => Promise<void>;
  retryStoragePersistence: () => Promise<{ supported: boolean; persisted: boolean }>;
}

function applyThemeToDom(theme: ThemeMode): void {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'light' ? '#f4f4f5' : '#09090b');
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
  deviceId: '',
  theme: 'dark',
  soundEnabled: true,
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
  githubConfig: null,
  syncFiles: [],
  syncing: false,
  lastSyncAtMs: 0,
  syncStatus: 'idle',
  syncError: null,

  init: async () => {
    await ensureSeeded(db);
    await pruneExpiredDrafts(db);
    const [
      deviceId,
      savedTheme,
      savedSound,
      savedGithub,
      onboardingDone,
      persistResult,
    ] = await Promise.all([
      getOrCreateDeviceId(db),
      getLocalSetting<ThemeMode>(db, 'theme'),
      getLocalSetting<boolean>(db, 'soundEnabled'),
      getLocalSetting<GitHubSyncConfig>(db, 'githubConfig'),
      getLocalSetting<boolean>(db, 'onboardingDone'),
      requestStoragePersistence(),
    ]);

    const theme: ThemeMode = savedTheme === 'light' ? 'light' : 'dark';
    applyThemeToDom(theme);

    await get().reloadData();
    set({
      ready: true,
      deviceId,
      theme,
      soundEnabled: savedSound ?? true,
      githubConfig: savedGithub ?? null,
      onboardingDone: Boolean(onboardingDone),
      storagePersisted: persistResult.persisted,
      storageSupported: persistResult.supported,
    });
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

  setMetronomeDefault: async (enabled) => {
    const current = get().state?.syncedPrefs;
    await putStateUnit(db, 'syncedPrefs', {
      metronomeDefault: enabled,
      weekStartsOn: current?.weekStartsOn ?? 1,
    });
    await get().reloadData();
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
      await get().reloadData();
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
    const log = draftToWorkoutLog(payload, {
      id: makeRecordId('workout'),
      date: toLocalDate(),
      endedAt,
      outcome,
      advancesQueue,
      note,
    });
    await saveWorkoutLog(db, log);
    await deleteActiveSessionDraft(db, WORKOUT_DRAFT_SLOT);
    if (get().discardedDraftUndo?.draft.slot === WORKOUT_DRAFT_SLOT) {
      clearDiscardUndoTimer();
      set({ discardedDraftUndo: null });
    }
    await get().reloadData();
    navigateTo('today');
    void get().syncNow();
  },

  jumpToSession: async (target) => {
    await saveQueueEvent(db, {
      id: makeRecordId('jump'),
      date: toLocalDate(),
      type: 'jump',
      target,
    });
    await get().reloadData();
    get().scheduleDebouncedSync();
  },

  updateExerciseResistance: async (exerciseId, patch) => {
    const payload: Omit<ExerciseResistanceState, 'updatedAt' | 'updatedBy'> = {
      tier: patch.tier,
      repBonus: Math.max(0, patch.repBonus),
      ...(patch.weightKg !== undefined ? { weightKg: patch.weightKg } : {}),
    };
    await putStateUnit(db, `exerciseResistance:${exerciseId}`, payload);
    await get().reloadData();
    get().scheduleDebouncedSync();
  },

  setExerciseVideoOverride: async (videoKey, payload) => {
    const cleanUrl = payload.url.trim();
    if (!cleanUrl) return;
    const cleanNote = payload.note?.trim();
    const startSec =
      typeof payload.startSec === 'number' && Number.isFinite(payload.startSec) && payload.startSec >= 0
        ? Math.floor(payload.startSec)
        : undefined;
    await putStateUnit(db, `exerciseVideos:${videoKey}`, {
      url: cleanUrl,
      ...(startSec !== undefined ? { startSec } : {}),
      ...(cleanNote ? { note: cleanNote } : {}),
    });
    await get().reloadData();
    get().scheduleDebouncedSync();
  },

  clearExerciseVideoOverride: async (videoKey) => {
    const existing = get().state?.exerciseVideos?.[videoKey];
    if (!existing || existing.deletedAt) return;
    await tombstoneStateUnit(db, `exerciseVideos:${videoKey}`, {
      url: existing.url,
      ...(existing.startSec !== undefined ? { startSec: existing.startSec } : {}),
      ...(existing.note ? { note: existing.note } : {}),
    });
    await get().reloadData();
    get().scheduleDebouncedSync();
  },

  updateSessionTemplate: async (dayId, template) => {
    await putPlanUnit(db, `sessions:${dayId}`, template);
    await get().reloadData();
    get().scheduleDebouncedSync();
  },

  submitCycleSettlement: async (cycleNum, decisions) => {
    await saveCycleSettlement(db, {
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
    await get().reloadData();
    navigateTo('today');
    void get().syncNow();
  },

  startRehab: async (moduleId, mode) => {
    const { plans, state } = get();
    if (!plans || !state) return;
    const mod = plans.rehabModules[moduleId];
    const rState = state.rehabStates[moduleId];
    if (!mod || !rState) return;

    const stageDef = mod.stages.find((s) => s.stage === rState.stage) ?? mod.stages[0];
    let rawItems = stageDef?.items ?? [];
    if (mode === 'protective' && stageDef?.protectiveItems?.length) {
      const allowed = new Set(stageDef.protectiveItems);
      rawItems = stageDef.items.filter((i) => allowed.has(i.id));
    } else if (mode === 'minimal' && mod.minimalItems?.length) {
      rawItems = mod.minimalItems;
    } else if (mode === 'core_quick' && mod.quickItems?.length) {
      rawItems = mod.quickItems;
    }

    const resolved = resolveRehabItems(
      rawItems,
      rState.useResistanceBand,
      rState.affectedSide ?? 'right',
    );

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
          perSide: Boolean(ex.perSide),
          ...(item.sideLabel ? { sideLabel: item.sideLabel } : {}),
          cues: ex.cues,
          targetTags: ex.targetTags,
          ...(ex.pose ? { pose: ex.pose } : {}),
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
    const completedItemIds = payload.steps
      .filter((s) => s.completedSets > 0)
      .map((s) => s.itemId);
    const trimmed = (note ?? payload.note).trim();

    await saveRehabLog(db, {
      id: makeRecordId('rehab'),
      date: toLocalDate(),
      moduleId: payload.moduleId,
      mode: payload.mode,
      ...(payload.stage !== undefined ? { stage: payload.stage } : {}),
      ...(payload.usedResistanceBand !== undefined
        ? { usedResistanceBand: payload.usedResistanceBand }
        : {}),
      completedItemIds,
      ...(assessment && Object.keys(assessment).length > 0 ? { assessment } : {}),
      ...(trimmed ? { note: trimmed } : {}),
    });

    await deleteActiveSessionDraft(db, slot);
    if (get().discardedDraftUndo?.draft.slot === slot) {
      clearDiscardUndoTimer();
      set({ discardedDraftUndo: null });
    }
    await get().reloadData();
    set({ activeRehabSlot: null });
    navigateTo('today');
    void get().syncNow();
  },

  startAcuteDriving: () => {
    navigateTo('runner/acute');
  },

  finishAcuteDriving: async (completedItemIds, note) => {
    const trimmed = (note ?? '').trim();
    await saveRehabLog(db, {
      id: makeRecordId('acute'),
      date: toLocalDate(),
      moduleId: 'core-back',
      mode: 'acute_relief',
      completedItemIds,
      ...(trimmed ? { note: trimmed } : {}),
    });
    await get().reloadData();
    navigateTo('today');
    void get().syncNow();
  },

  saveMorningCheckIn: async (date, stiffness) => {
    await saveDailyCheckInSegment(db, date, 'morning', { stiffness });
    await get().reloadData();
    void get().syncNow();
  },

  saveEveningCheckIn: async (date, evening) => {
    await saveDailyCheckInSegment(db, date, 'evening', evening);
    await get().reloadData();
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
    await putStateUnit(db, `rehabStates:${moduleId}`, nextPayload);
    await get().reloadData();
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
    set({ githubConfig: config, syncError: null, syncStatus: 'idle' });
  },

  syncNow: async () => {
    const cfg = get().githubConfig;
    if (!cfg || !cfg.enabled) {
      return { ok: true, status: 'disabled', pulledPaths: [], pushedPaths: [] };
    }
    set({ syncing: true, syncError: null });
    const res = await syncEngine.syncNow(cfg);
    await get().reloadData();
    set({
      syncing: false,
      lastSyncAtMs: res.ok ? Date.now() : get().lastSyncAtMs,
      syncStatus: res.status,
      syncError: res.error ?? null,
    });
    return res;
  },

  initRemoteRepo: async () => {
    const cfg = get().githubConfig;
    if (!cfg) {
      return { ok: false, status: 'disabled', pulledPaths: [], pushedPaths: [], error: '未配置仓库' };
    }
    set({ syncing: true, syncError: null });
    const res = await syncEngine.initializeRemoteRepo(cfg);
    await get().reloadData();
    set({
      syncing: false,
      lastSyncAtMs: res.ok ? Date.now() : get().lastSyncAtMs,
      syncStatus: res.status,
      syncError: res.error ?? null,
    });
    return res;
  },

  scheduleDebouncedSync: () => {
    if (typeof window === 'undefined') return;
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
    }
    debounceTimer = window.setTimeout(() => {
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
    let stateCreated = false;
    if (changedKeys.length > 0) {
      await replacePlansFromMerged(db, stamped);
      await markSyncFileDirty(db, 'plans.json');
      const existingRehabStates = get().state?.rehabStates ?? {};
      for (const mod of Object.values(stamped.rehabModules)) {
        if (mod.deletedAt) continue;
        if (!existingRehabStates[mod.id]) {
          await putStateUnit(db, `rehabStates:${mod.id}`, {
            enabled: true,
            stage: mod.stages[0]?.stage ?? 1,
            useResistanceBand: false,
            ...(mod.sided ? { affectedSide: 'right' as const } : {}),
          });
          stateCreated = true;
        }
      }
      await get().reloadData();
      get().scheduleDebouncedSync();
    } else if (stateCreated) {
      await get().reloadData();
    }
    return { changedCount: changedKeys.length };
  },

  savePlansFromJson: async (rawJson) => {
    const parsed = JSON.parse(rawJson) as unknown;
    return get().commitPlansUpdate(() => parsed as PlansFileV3);
  },

  resetPlansToDefault: async () => {
    const prevPlans = get().plans;
    if (!prevPlans) return;
    const defaults = createDefaultPlans();
    const { updatedAt, updatedBy } = await stampNextClock(db);
    const { plans: stamped } = diffAndStampPlans(prevPlans, defaults, updatedAt, updatedBy);
    await replacePlansFromMerged(db, stamped);
    await markSyncFileDirty(db, 'plans.json');
    await get().reloadData();
    get().scheduleDebouncedSync();
  },

  updateEquipment: async (equipment) => {
    await putStateUnit(db, 'equipment', equipment);
    await get().reloadData();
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
}));
