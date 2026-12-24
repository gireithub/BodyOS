import { createDefaultPlans } from '../../catalog/defaultPlans';
import { moduleHasBandCondition } from '../../domain/rehab';
import {
  commitPlansTransaction,
  db,
  getOrCreateDeviceId,
  loadPlansFile,
  loadStateFile,
  putStateUnitsBatch,
  resetAllLocalData,
  setLocalSetting,
} from '../../storage/db';
import {
  clearDurableGitHubConfig,
  resolveInitialGitHubConfig,
  writeDurableGitHubConfig,
} from '../../storage/githubCredentials';
import type { PlansFile } from '../../types/models';
import {
  cancelAllPendingDrafts,
  clearActionUndoTimer,
  clearDebounceSyncTimer,
  clearDiscardUndoTimer,
  decSyncDepth,
  enqueueStateWrite,
  getSyncEngine,
  getSyncEngineIfLoading,
  incSyncDepth,
  persistRehabSlot,
  setDebounceSyncTimer,
} from '../storeRuntime';
import type { AppSliceCreator, SyncAndPlansSlice } from '../storeTypes';

export const createSyncAndPlansSlice: AppSliceCreator<SyncAndPlansSlice> = (set, get) => ({
  githubConfig: null,
  githubConfigSource: 'none',
  syncFiles: [],
  syncing: false,
  lastSyncAtMs: 0,
  syncStatus: 'idle',
  syncError: null,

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

  testGitHubConnection: async (config) => {
    const engine = await getSyncEngine();
    return engine.testConnection(config);
  },

  syncNow: async () => {
    clearDebounceSyncTimer();
    const cfg = get().githubConfig;
    if (!cfg || !cfg.enabled) {
      return { ok: true, status: 'disabled', pulledPaths: [], pushedPaths: [] };
    }
    incSyncDepth();
    set({ syncing: true, syncError: null });
    try {
      const engine = await getSyncEngine();
      const res = await engine.syncNow(cfg);
      await get().reloadPaths(res.pulledPaths, { preserveDrafts: true });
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
      if (decSyncDepth() === 0) set({ syncing: false });
    }
  },

  initRemoteRepo: async () => {
    clearDebounceSyncTimer();
    const cfg = get().githubConfig;
    if (!cfg) {
      return { ok: false, status: 'disabled', pulledPaths: [], pushedPaths: [], error: '未配置仓库' };
    }
    incSyncDepth();
    set({ syncing: true, syncError: null });
    try {
      const engine = await getSyncEngine();
      const res = await engine.initializeRemoteRepo(cfg);
      await get().reloadPaths(res.pulledPaths, { preserveDrafts: true });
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
      if (decSyncDepth() === 0) set({ syncing: false });
    }
  },

  forcePushRemote: async () => {
    clearDebounceSyncTimer();
    const cfg = get().githubConfig;
    if (!cfg) {
      return { ok: false, status: 'disabled', pulledPaths: [], pushedPaths: [], error: '未配置仓库' };
    }
    incSyncDepth();
    set({ syncing: true, syncError: null });
    try {
      const engine = await getSyncEngine();
      const res = await engine.forcePushAll(cfg);
      await get().reloadPaths(res.pulledPaths, { preserveDrafts: true });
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
      if (decSyncDepth() === 0) set({ syncing: false });
    }
  },

  forcePullRemote: async () => {
    clearDebounceSyncTimer();
    const cfg = get().githubConfig;
    if (!cfg) {
      return { ok: false, status: 'disabled', pulledPaths: [], pushedPaths: [], error: '未配置仓库' };
    }
    incSyncDepth();
    set({ syncing: true, syncError: null });
    try {
      const engine = await getSyncEngine();
      const res = await engine.forcePullAll(cfg);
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
      if (decSyncDepth() === 0) set({ syncing: false });
    }
  },

  scheduleDebouncedSync: () => {
    if (typeof window === 'undefined') return;
    setDebounceSyncTimer(() => {
      void get().syncNow();
    }, 3000);
  },

  commitPlansUpdate: async (updater) => {
    // 按需动态加载 zod 校验与 diff 合并引擎，彻底移出首屏包
    const [{ migratePlans }, { diffAndStampPlans }] = await Promise.all([
      import('../../sync/schemas'),
      import('../../sync/merge'),
    ]);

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
      const newRehabEntries: Array<{ key: string; payload: object }> = [];
      for (const mod of Object.values(stamped.rehabModules)) {
        if (mod.deletedAt) continue;
        if (!existingRehabStates[mod.id]) {
          newRehabEntries.push({
            key: `rehabStates:${mod.id}`,
            payload: {
              enabled: true,
              stage: mod.stages[0]?.stage ?? 1,
              useResistanceBand: false,
              ...(mod.sided ? { affectedSide: 'right' as const } : {}),
            },
          });
        }
      }
      if (newRehabEntries.length > 0) {
        await enqueueStateWrite(() => putStateUnitsBatch(db, newRehabEntries));
      }
      const [syncFiles, state] = await Promise.all([
        db.syncFiles.toArray(),
        newRehabEntries.length > 0 ? loadStateFile(db) : Promise.resolve(get().state),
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
    const { diffAndStampPlans } = await import('../../sync/merge');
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
      try {
        const [prevState, plans] = await Promise.all([loadStateFile(db), loadPlansFile(db)]);
        const prevHasBand = prevState.equipment.hasResistanceBand;
        const entries: Array<{ key: string; payload: object }> = [
          { key: 'equipment', payload: equipment },
        ];
        if (prevHasBand !== equipment.hasResistanceBand) {
          for (const mod of Object.values(plans.rehabModules)) {
            if (mod.deletedAt || !moduleHasBandCondition(mod)) continue;
            const rState = prevState.rehabStates[mod.id];
            if (rState && rState.useResistanceBand !== equipment.hasResistanceBand) {
              entries.push({
                key: `rehabStates:${mod.id}`,
                payload: {
                  enabled: rState.enabled,
                  stage: rState.stage,
                  useResistanceBand: equipment.hasResistanceBand,
                  ...(rState.affectedSide ? { affectedSide: rState.affectedSide } : {}),
                  ...(rState.snoozedUntil ? { snoozedUntil: rState.snoozedUntil } : {}),
                },
              });
            }
          }
        }
        await putStateUnitsBatch(db, entries);
        const [state, syncFiles] = await Promise.all([loadStateFile(db), db.syncFiles.toArray()]);
        set({ state, syncFiles });
        get().scheduleDebouncedSync();
      } catch (err) {
        get().reportStorageError(err, '保存器械设置');
        throw err;
      }
    }),

  resetLocalData: async (options) => {
    clearDebounceSyncTimer();
    clearDiscardUndoTimer();
    clearActionUndoTimer();
    cancelAllPendingDrafts(get().activeSessions.map((d) => d.slot));
    const runReset = async () => {
      if (options?.keepGithubConfig === false) {
        clearDurableGitHubConfig();
      }
      await resetAllLocalData(db, options);
      if (options?.keepGithubConfig === false) {
        await setLocalSetting(db, 'github:explicitlyCleared', true);
      }
      return { ok: true, status: 'synced' as const, pulledPaths: [], pushedPaths: [] };
    };

    const loadedEngine = await getSyncEngineIfLoading();
    if (loadedEngine) {
      await loadedEngine.runExclusive(runReset);
    } else {
      await runReset();
    }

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
      storageError: null,
      activeRehabSlot: null,
      discardedDraftUndo: null,
      actionUndo: null,
    });
  },
});
