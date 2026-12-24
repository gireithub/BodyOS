import {
  commitOnboardingTransaction,
  db,
  ensureSeeded,
  getLocalSetting,
  getOrCreateDeviceId,
  loadPlansFile,
  loadStateFile,
  pruneExpiredDrafts,
  pruneLegacyJpgExerciseCache,
  putStateUnit,
  requestStoragePersistence,
  setLocalSetting,
} from '../../storage/db';
import { resolveInitialGitHubConfig } from '../../storage/githubCredentials';
import {
  applyThemeToDom,
  clearActionUndoTimer,
  enqueueStateWrite,
  flushAllPendingDrafts,
  formatStorageError,
  getInitInFlight,
  readPersistedRehabSlot,
  setActionUndoTimer,
  setInitInFlight,
} from '../storeRuntime';
import type { ActionUndoEntry, AppSliceCreator, PrefsSlice, ThemeMode } from '../storeTypes';

export const createPrefsSlice: AppSliceCreator<PrefsSlice> = (set, get) => ({
  ready: false,
  initError: null,
  storageError: null,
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

  clearStorageError: () => {
    set({ storageError: null });
  },

  reportStorageError: (err, context) => {
    set({ storageError: formatStorageError(err, context) });
  },

  flushPendingDraftWrites: async () => {
    await flushAllPendingDrafts(
      (err) => get().reportStorageError(err, '保存训练草稿'),
      () => {
        if (get().storageError) set({ storageError: null });
      },
    );
  },

  setPlansEditorDirty: (dirty) => {
    set({ plansEditorDirty: dirty });
  },

  init: async () => {
    const existing = getInitInFlight();
    if (existing) return existing;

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
        void pruneLegacyJpgExerciseCache();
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
        setInitInFlight(null);
      }
    })();

    setInitInFlight(run);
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

  reloadPaths: async (pulledPaths, options) => {
    const needPlans = pulledPaths.includes('plans.json');
    const needState = pulledPaths.includes('state.json');
    const needLogs = pulledPaths.some((p) => p.startsWith('logs/'));

    const [plans, state, workouts, rehabLogs, checkIns, queueEvents, settlements, syncFiles] =
      await Promise.all([
        needPlans ? loadPlansFile(db) : Promise.resolve(null),
        needState ? loadStateFile(db) : Promise.resolve(null),
        needLogs ? db.workouts.toArray() : Promise.resolve(null),
        needLogs ? db.rehabLogs.toArray() : Promise.resolve(null),
        needLogs ? db.checkIns.toArray() : Promise.resolve(null),
        needLogs ? db.queueEvents.toArray() : Promise.resolve(null),
        needLogs ? db.settlements.toArray() : Promise.resolve(null),
        db.syncFiles.toArray(),
      ]);

    const activeSessionsFromDb = options?.preserveDrafts
      ? null
      : await db.activeSessions.toArray();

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
      ...(plans !== null ? { plans } : {}),
      ...(state !== null ? { state } : {}),
      ...(workouts !== null ? { workouts } : {}),
      ...(rehabLogs !== null ? { rehabLogs } : {}),
      ...(checkIns !== null ? { checkIns } : {}),
      ...(queueEvents !== null ? { queueEvents } : {}),
      ...(settlements !== null ? { settlements } : {}),
      ...(activeSessionsFromDb !== null ? { activeSessions: activeSessionsFromDb } : {}),
      syncFiles,
      lastSyncAtMs: Math.max(s.lastSyncAtMs, maxSyncedAtMs),
    }));
  },

  setTheme: async (theme) => {
    applyThemeToDom(theme);
    set({ theme });
    try {
      await setLocalSetting(db, 'theme', theme);
    } catch (err) {
      get().reportStorageError(err, '保存主题设置');
    }
  },

  setSoundEnabled: async (enabled) => {
    set({ soundEnabled: enabled });
    try {
      await setLocalSetting(db, 'soundEnabled', enabled);
    } catch (err) {
      get().reportStorageError(err, '保存声音设置');
    }
  },

  setVoiceCueEnabled: async (enabled) => {
    set({ voiceCueEnabled: enabled });
    try {
      await setLocalSetting(db, 'voiceCueEnabled', enabled);
    } catch (err) {
      get().reportStorageError(err, '保存语音设置');
    }
  },

  setVisualFlashEnabled: async (enabled) => {
    set({ visualFlashEnabled: enabled });
    try {
      await setLocalSetting(db, 'visualFlashEnabled', enabled);
    } catch (err) {
      get().reportStorageError(err, '保存视觉闪烁设置');
    }
  },

  setStretchBreathAudio: async (enabled) => {
    set({ stretchBreathAudio: enabled });
    try {
      await setLocalSetting(db, 'stretchBreathAudio', enabled);
    } catch (err) {
      get().reportStorageError(err, '保存呼吸提示设置');
    }
  },

  setMetronomeDefault: async (enabled) => {
    try {
      const current = get().state?.syncedPrefs;
      await putStateUnit(db, 'syncedPrefs', {
        metronomeDefault: enabled,
        weekStartsOn: current?.weekStartsOn ?? 1,
      });
      const [state, syncFiles] = await Promise.all([loadStateFile(db), db.syncFiles.toArray()]);
      set({ state, syncFiles });
      get().scheduleDebouncedSync();
    } catch (err) {
      get().reportStorageError(err, '保存节拍器设置');
      throw err;
    }
  },

  registerActionUndo: (label, undo) => {
    const entry: ActionUndoEntry = { id: Date.now(), label, undo };
    set({ actionUndo: entry });
    setActionUndoTimer(() => {
      set((s) => (s.actionUndo?.id === entry.id ? { actionUndo: null } : s));
    });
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
    try {
      if (options) {
        const currentState = get().state;
        const entries: Array<{ key: string; payload: object }> = [
          {
            key: 'equipment',
            payload: {
              dumbbellStepsKg: options.dumbbellStepsKg,
              hasPullupBar: options.hasPullupBar,
              hasPushupBars: options.hasPushupBars,
              hasResistanceBand: options.hasResistanceBand,
            },
          },
        ];
        const currentAnkle = currentState?.rehabStates['right-ankle'];
        if (currentAnkle) {
          entries.push({
            key: 'rehabStates:right-ankle',
            payload: {
              enabled: currentAnkle.enabled,
              stage: currentAnkle.stage,
              useResistanceBand: options.hasResistanceBand,
              affectedSide: options.affectedSide,
              ...(currentAnkle.snoozedUntil ? { snoozedUntil: currentAnkle.snoozedUntil } : {}),
            },
          });
        }
        await enqueueStateWrite(() => commitOnboardingTransaction(db, entries));
        const [state, syncFiles] = await Promise.all([loadStateFile(db), db.syncFiles.toArray()]);
        set({ state, syncFiles, onboardingDone: true });
        get().scheduleDebouncedSync();
        return;
      }
      await setLocalSetting(db, 'onboardingDone', true);
      set({ onboardingDone: true });
    } catch (err) {
      get().reportStorageError(err, '保存初始配置');
      throw err;
    }
  },

  retryStoragePersistence: async () => {
    const res = await requestStoragePersistence();
    set({
      storagePersisted: res.persisted,
      storageSupported: res.supported,
    });
    return res;
  },
});
