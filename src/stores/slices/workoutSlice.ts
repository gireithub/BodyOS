import { EXERCISE_MAP } from '../../catalog/exercises';
import { deriveQueueState } from '../../domain/queue';
import {
  buildWorkoutDraft,
  buildWorkoutDraftFromLog,
  draftToWorkoutLog,
  WORKOUT_DRAFT_SLOT,
} from '../../domain/workoutDraft';
import { navigateTo } from '../../router';
import {
  commitCycleSettlementTransaction,
  db,
  deleteActiveSessionDraft,
  loadStateFile,
  putPlanUnit,
  putStateUnit,
  saveActiveSessionDraft,
  saveQueueEvent,
  saveWorkoutLog,
  softDeleteWorkoutLog,
  tombstoneStateUnit,
} from '../../storage/db';
import { toLocalDate } from '../../sync/clock';
import type {
  ActiveSessionDraft,
  ExerciseResistanceState,
  WorkoutDraftPayload,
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
  scheduleDebouncedDraftWrite,
  setDiscardUndoTimer,
} from '../storeRuntime';
import type { AppSliceCreator, DiscardedDraftUndo, WorkoutSlice } from '../storeTypes';

export const createWorkoutSlice: AppSliceCreator<WorkoutSlice> = (set, get) => ({
  startWorkout: async (sessionRef, isAdHoc = false) => {
    const { plans, state } = get();
    if (!plans || !state) return;
    clearDiscardUndoTimer();
    cancelPendingDebouncedDraft(WORKOUT_DRAFT_SLOT);
    const gen = nextDraftGen(WORKOUT_DRAFT_SLOT);
    const draft = buildWorkoutDraft(sessionRef, isAdHoc, plans, state, EXERCISE_MAP);
    await enqueueDraftWrite(
      WORKOUT_DRAFT_SLOT,
      gen,
      () => saveActiveSessionDraft(db, draft),
      (err) => get().reportStorageError(err, '创建训练草稿'),
    );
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
    cancelPendingDebouncedDraft(WORKOUT_DRAFT_SLOT);
    // 兼容旧日志：无 isAdHoc 字段且 advancesQueue===false 且与当前待练课次不同，推断为临时加练
    const qState = deriveQueueState(plans.cycle, workouts, queueEvents, settlements);
    const matchesCurrentQueue =
      qState.status === 'ready' &&
      qState.session.cycle === log.session.cycle &&
      qState.session.week === log.session.week &&
      qState.session.day === log.session.day;
    const inferredIsAdHoc = log.isAdHoc ?? (!log.advancesQueue && !matchesCurrentQueue);

    const gen = nextDraftGen(WORKOUT_DRAFT_SLOT);
    const draft = buildWorkoutDraftFromLog(
      log,
      plans,
      state,
      EXERCISE_MAP,
      Date.now(),
      inferredIsAdHoc,
    );
    await enqueueDraftWrite(
      WORKOUT_DRAFT_SLOT,
      gen,
      () => saveActiveSessionDraft(db, draft),
      (err) => get().reportStorageError(err, '恢复训练草稿'),
    );
    const activeSessions = await db.activeSessions.toArray();
    set({ activeSessions, discardedDraftUndo: null });
    navigateTo('runner/workout');
  },

  resumeWorkout: () => {
    navigateTo('runner/workout');
  },

  updateWorkoutDraft: async (updater, options) => {
    if (finishingSlots.has(WORKOUT_DRAFT_SLOT)) return;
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

    if (options?.debounce) {
      return scheduleDebouncedDraftWrite(
        WORKOUT_DRAFT_SLOT,
        gen,
        updatedDraft,
        (err) => get().reportStorageError(err, '保存训练草稿'),
        () => {
          if (get().storageError) set({ storageError: null });
        },
      );
    }

    cancelPendingDebouncedDraft(WORKOUT_DRAFT_SLOT);
    await enqueueDraftWrite(
      WORKOUT_DRAFT_SLOT,
      gen,
      () => saveActiveSessionDraft(db, updatedDraft),
      (err) => get().reportStorageError(err, '保存训练草稿'),
      () => {
        if (get().storageError) set({ storageError: null });
      },
    );
  },

  discardWorkoutDraft: async () => {
    if (finishingSlots.has(WORKOUT_DRAFT_SLOT)) return;
    finishingSlots.add(WORKOUT_DRAFT_SLOT);
    try {
      cancelPendingDebouncedDraft(WORKOUT_DRAFT_SLOT);
      const currentDraft = get().activeSessions.find((d) => d.slot === WORKOUT_DRAFT_SLOT);
      const gen = nextDraftGen(WORKOUT_DRAFT_SLOT);
      await enqueueDraftWrite(
        WORKOUT_DRAFT_SLOT,
        gen,
        () => deleteActiveSessionDraft(db, WORKOUT_DRAFT_SLOT),
        (err) => get().reportStorageError(err, '删除训练草稿'),
      );
      const activeSessions = await db.activeSessions.toArray();
      if (currentDraft) {
        const undoEntry: DiscardedDraftUndo = {
          draft: currentDraft,
          label: formatDraftUndoLabel(currentDraft),
          discardedAtMs: Date.now(),
        };
        set({ activeSessions, discardedDraftUndo: undoEntry });
        setDiscardUndoTimer(() => {
          set((s) =>
            s.discardedDraftUndo?.discardedAtMs === undoEntry.discardedAtMs
              ? { discardedDraftUndo: null }
              : s,
          );
        });
      } else {
        set({ activeSessions });
      }
      navigateTo('today');
    } finally {
      finishingSlots.delete(WORKOUT_DRAFT_SLOT);
    }
  },

  restoreDiscardedDraft: async () => {
    const undo = get().discardedDraftUndo;
    if (!undo) return;
    clearDiscardUndoTimer();
    cancelPendingDebouncedDraft(undo.draft.slot);
    const gen = nextDraftGen(undo.draft.slot);
    await enqueueDraftWrite(
      undo.draft.slot,
      gen,
      () => saveActiveSessionDraft(db, undo.draft),
      (err) => get().reportStorageError(err, '撤销放弃草稿'),
    );
    const activeSessions = await db.activeSessions.toArray();
    set({ activeSessions, discardedDraftUndo: null });
  },

  clearDiscardedDraftUndo: () => {
    clearDiscardUndoTimer();
    set({ discardedDraftUndo: null });
  },

  finishWorkout: async ({ outcome, advancesQueue, note }) => {
    if (finishingSlots.has(WORKOUT_DRAFT_SLOT)) return;
    cancelPendingDebouncedDraft(WORKOUT_DRAFT_SLOT);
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
      await enqueueDraftWrite(
        WORKOUT_DRAFT_SLOT,
        gen,
        () => deleteActiveSessionDraft(db, WORKOUT_DRAFT_SLOT),
        (err) => get().reportStorageError(err, '清理训练草稿'),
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
    } catch (err) {
      get().reportStorageError(err, '保存训练记录');
      throw err;
    } finally {
      finishingSlots.delete(WORKOUT_DRAFT_SLOT);
    }
  },

  updateWorkoutLog: async (log) => {
    try {
      const saved = await saveWorkoutLog(db, log);
      const syncFiles = await db.syncFiles.toArray();
      set((s) => ({
        workouts: [...s.workouts.filter((w) => w.id !== saved.id), saved],
        syncFiles,
      }));
      get().scheduleDebouncedSync();
    } catch (err) {
      get().reportStorageError(err, '更新训练日志');
      throw err;
    }
  },

  deleteWorkoutLog: async (id) => {
    try {
      const deleted = await softDeleteWorkoutLog(db, id);
      if (!deleted) return;
      const syncFiles = await db.syncFiles.toArray();
      set((s) => ({
        workouts: s.workouts.map((w) => (w.id === id ? deleted : w)),
        syncFiles,
      }));
      get().scheduleDebouncedSync();
    } catch (err) {
      get().reportStorageError(err, '删除训练日志');
      throw err;
    }
  },

  jumpToSession: async (target) => {
    try {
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
    } catch (err) {
      get().reportStorageError(err, '切换课次');
      throw err;
    }
  },

  updateExerciseResistance: async (exerciseId, patch) =>
    enqueueStateWrite(async () => {
      try {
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
      } catch (err) {
        get().reportStorageError(err, '更新动作负重');
        throw err;
      }
    }),

  setExerciseVideoOverride: async (videoKey, payload) => {
    const cleanUrl = payload.url?.trim() || undefined;
    const cleanNote = payload.note?.trim() || undefined;
    if (!cleanUrl && !cleanNote) return;
    try {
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
    } catch (err) {
      get().reportStorageError(err, '保存自定义示范链接');
      throw err;
    }
  },

  clearExerciseVideoOverride: async (videoKey) => {
    const existing = get().state?.exerciseVideos?.[videoKey];
    if (!existing || existing.deletedAt) return;
    try {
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
    } catch (err) {
      get().reportStorageError(err, '清除自定义示范链接');
      throw err;
    }
  },

  updateSessionTemplate: async (dayId, template) => {
    try {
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
    } catch (err) {
      get().reportStorageError(err, '更新训练日模板');
      throw err;
    }
  },

  submitCycleSettlement: async (cycleNum, decisions) =>
    enqueueStateWrite(async () => {
      try {
        const resistanceUpdates = decisions
          .filter(
            (d) =>
              d.from.tier !== d.to.tier ||
              d.from.weightKg !== d.to.weightKg ||
              d.from.repBonus !== d.to.repBonus,
          )
          .map((d) => ({
            exerciseId: d.exerciseId,
            payload: {
              tier: d.to.tier,
              repBonus: d.to.repBonus,
              ...(d.to.weightKg !== undefined ? { weightKg: d.to.weightKg } : {}),
            },
          }));
        const { record: saved } = await commitCycleSettlementTransaction(
          db,
          {
            date: toLocalDate(),
            cycle: cycleNum,
            decisions,
          },
          resistanceUpdates,
        );
        const [state, syncFiles] = await Promise.all([loadStateFile(db), db.syncFiles.toArray()]);
        set((s) => ({
          state,
          settlements: [...s.settlements.filter((x) => x.id !== saved.id), saved],
          syncFiles,
        }));
        navigateTo('today', { replace: true });
        void get().syncNow();
      } catch (err) {
        get().reportStorageError(err, '提交周期结算');
        throw err;
      }
    }),
});
