import { EXERCISE_MAP } from '../../catalog/exercises';
import { getDefaultRehabRestSec } from '../../domain/flowGuidance';
import { resolveRehabModeItems } from '../../domain/rehab';
import { DRAFT_TTL_MS } from '../../domain/workoutDraft';
import { navigateTo } from '../../router';
import {
  db,
  deleteActiveSessionDraft,
  loadStateFile,
  putStateUnit,
  saveActiveSessionDraft,
  saveDailyCheckInSegment,
  saveRehabLog,
} from '../../storage/db';
import { addDays, toLocalDate } from '../../sync/clock';
import type {
  ActiveSessionDraft,
  RehabDraftPayload,
  RehabDraftStep,
  RehabState,
} from '../../types/models';
import {
  cancelPendingDebouncedDraft,
  clearDiscardUndoTimer,
  enqueueDraftWrite,
  enqueueStateWrite,
  finishingSlots,
  formatDraftUndoLabel,
  makeRecordId,
  nextDraftGen,
  persistRehabSlot,
  scheduleDebouncedDraftWrite,
  setDiscardUndoTimer,
} from '../storeRuntime';
import {
  ACUTE_DRAFT_SLOT,
  ACUTE_RELIEF_TITLE,
  resolveAcuteReliefFlow,
  type AppSliceCreator,
  type DiscardedDraftUndo,
  type RehabSlice,
} from '../storeTypes';

export const createRehabSlice: AppSliceCreator<RehabSlice> = (set, get) => ({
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
    cancelPendingDebouncedDraft(slot);
    const gen = nextDraftGen(slot);
    await enqueueDraftWrite(
      slot,
      gen,
      () =>
        saveActiveSessionDraft(db, {
          slot,
          kind: 'rehab',
          startedAt,
          updatedAt: startedAt,
          expiresAt,
          payload,
        }),
      (err) => get().reportStorageError(err, '创建康复草稿'),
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
    cancelPendingDebouncedDraft(slot);
    const gen = nextDraftGen(slot);
    await enqueueDraftWrite(
      slot,
      gen,
      () =>
        saveActiveSessionDraft(db, {
          slot,
          kind: 'rehab',
          startedAt,
          updatedAt: startedAt,
          expiresAt,
          payload,
        }),
      (err) => get().reportStorageError(err, '恢复康复草稿'),
    );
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

  updateRehabDraft: async (slot, updater, options) => {
    if (finishingSlots.has(slot)) return;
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

    if (options?.debounce) {
      return scheduleDebouncedDraftWrite(
        slot,
        gen,
        updated,
        (err) => get().reportStorageError(err, '保存康复草稿'),
        () => {
          if (get().storageError) set({ storageError: null });
        },
      );
    }

    cancelPendingDebouncedDraft(slot);
    await enqueueDraftWrite(
      slot,
      gen,
      () => saveActiveSessionDraft(db, updated),
      (err) => get().reportStorageError(err, '保存康复草稿'),
      () => {
        if (get().storageError) set({ storageError: null });
      },
    );
  },

  discardRehabDraft: async (slot) => {
    if (finishingSlots.has(slot)) return;
    finishingSlots.add(slot);
    try {
      cancelPendingDebouncedDraft(slot);
      const currentDraft = get().activeSessions.find((d) => d.slot === slot);
      const gen = nextDraftGen(slot);
      await enqueueDraftWrite(
        slot,
        gen,
        () => deleteActiveSessionDraft(db, slot),
        (err) => get().reportStorageError(err, '删除康复草稿'),
      );
      const activeSessions = await db.activeSessions.toArray();
      persistRehabSlot(null);
      if (currentDraft) {
        const undoEntry: DiscardedDraftUndo = {
          draft: currentDraft,
          label: formatDraftUndoLabel(currentDraft),
          discardedAtMs: Date.now(),
        };
        set({ activeSessions, activeRehabSlot: null, discardedDraftUndo: undoEntry });
        setDiscardUndoTimer(() => {
          set((s) =>
            s.discardedDraftUndo?.discardedAtMs === undoEntry.discardedAtMs
              ? { discardedDraftUndo: null }
              : s,
          );
        });
      } else {
        set({ activeSessions, activeRehabSlot: null });
      }
      navigateTo('today', { replace: slot === ACUTE_DRAFT_SLOT });
    } finally {
      finishingSlots.delete(slot);
    }
  },

  finishRehab: async (slot, { assessment, note }) => {
    if (finishingSlots.has(slot)) return;
    cancelPendingDebouncedDraft(slot);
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
      await enqueueDraftWrite(
        slot,
        gen,
        () => deleteActiveSessionDraft(db, slot),
        (err) => get().reportStorageError(err, '清理康复草稿'),
      );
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
    } catch (err) {
      get().reportStorageError(err, '保存康复记录');
      throw err;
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
      cancelPendingDebouncedDraft(ACUTE_DRAFT_SLOT);
      const gen = nextDraftGen(ACUTE_DRAFT_SLOT);
      await enqueueDraftWrite(
        ACUTE_DRAFT_SLOT,
        gen,
        () =>
          saveActiveSessionDraft(db, {
            slot: ACUTE_DRAFT_SLOT,
            kind: 'acute',
            startedAt,
            updatedAt: startedAt,
            expiresAt,
            payload,
          }),
        (err) => get().reportStorageError(err, '创建护腰急救草稿'),
      );
      const updated = await db.activeSessions.toArray();
      set({ activeSessions: updated });
    } else if (
      existing &&
      existingPayload &&
      existingPayload.steps.length > 0 &&
      existingPayload.moduleName !== ACUTE_RELIEF_TITLE
    ) {
      cancelPendingDebouncedDraft(ACUTE_DRAFT_SLOT);
      const gen = nextDraftGen(ACUTE_DRAFT_SLOT);
      await enqueueDraftWrite(
        ACUTE_DRAFT_SLOT,
        gen,
        () =>
          saveActiveSessionDraft(db, {
            ...existing,
            updatedAt: new Date().toISOString(),
            payload: {
              ...existingPayload,
              moduleName: ACUTE_RELIEF_TITLE,
            },
          }),
        (err) => get().reportStorageError(err, '更新护腰急救草稿'),
      );
      const updated = await db.activeSessions.toArray();
      set({ activeSessions: updated });
    }
    navigateTo('runner/acute');
  },

  finishAcuteDriving: async (completedItemIds, note) => {
    if (finishingSlots.has(ACUTE_DRAFT_SLOT)) return;
    cancelPendingDebouncedDraft(ACUTE_DRAFT_SLOT);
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
      await enqueueDraftWrite(
        ACUTE_DRAFT_SLOT,
        gen,
        () => deleteActiveSessionDraft(db, ACUTE_DRAFT_SLOT),
        (err) => get().reportStorageError(err, '清理护腰急救草稿'),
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
    } catch (err) {
      get().reportStorageError(err, '保存护腰急救记录');
      throw err;
    } finally {
      finishingSlots.delete(ACUTE_DRAFT_SLOT);
    }
  },

  saveMorningCheckIn: async (date, stiffness) => {
    try {
      const saved = await saveDailyCheckInSegment(db, date, 'morning', { stiffness });
      const syncFiles = await db.syncFiles.toArray();
      set((s) => ({
        checkIns: [...s.checkIns.filter((c) => c.id !== saved.id), saved],
        syncFiles,
      }));
      void get().syncNow();
    } catch (err) {
      get().reportStorageError(err, '保存晨起僵硬记录');
      throw err;
    }
  },

  saveEveningCheckIn: async (date, evening) => {
    try {
      const saved = await saveDailyCheckInSegment(db, date, 'evening', evening);
      const syncFiles = await db.syncFiles.toArray();
      set((s) => ({
        checkIns: [...s.checkIns.filter((c) => c.id !== saved.id), saved],
        syncFiles,
      }));
      void get().syncNow();
    } catch (err) {
      get().reportStorageError(err, '保存睡前感受记录');
      throw err;
    }
  },

  updateRehabState: async (moduleId, patch) =>
    enqueueStateWrite(async () => {
      try {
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
      } catch (err) {
        get().reportStorageError(err, '更新康复状态');
        throw err;
      }
    }),

  confirmRehabUpgrade: async (moduleId, nextStage) => {
    await get().updateRehabState(moduleId, { stage: nextStage, clearSnooze: true });
  },

  snoozeRehabUpgrade: async (moduleId, days = 7) => {
    const until = addDays(toLocalDate(), days);
    await get().updateRehabState(moduleId, { snoozedUntil: until });
  },
});
