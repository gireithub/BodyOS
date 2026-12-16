import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDefaultState } from '../../catalog/defaultPlans';
import { WORKOUT_DRAFT_SLOT } from '../../domain/workoutDraft';
import { db, ensureSeeded, putStateUnit, setLocalSetting } from '../../storage/db';
import type { RehabDraftPayload, WorkoutDraftPayload } from '../../types/models';
import { useAppStore } from '../useAppStore';

describe('resistance band defaults/linkage & same-day early check-in resume', () => {
  beforeEach(async () => {
    await db.stateUnits.clear();
    await db.planUnits.clear();
    await db.workouts.clear();
    await db.rehabLogs.clear();
    await db.activeSessions.clear();
    await db.localSettings.clear();
    await ensureSeeded(db);
    await useAppStore.getState().reloadData();
    useAppStore.setState({ activeRehabSlot: null });
  });

  it('defaults resistance band & ankle band enhancement to true and links updateEquipment toggles', async () => {
    const def = createDefaultState();
    expect(def.equipment.hasResistanceBand).toBe(true);
    expect(def.rehabStates['right-ankle'].useResistanceBand).toBe(true);

    const state0 = useAppStore.getState().state!;
    expect(state0.equipment.hasResistanceBand).toBe(true);
    expect(state0.rehabStates['right-ankle'].useResistanceBand).toBe(true);

    // 关闭器械弹力带 → 自动联动关闭脚踝弹力带增强
    await useAppStore.getState().updateEquipment({
      dumbbellStepsKg: state0.equipment.dumbbellStepsKg,
      hasPullupBar: state0.equipment.hasPullupBar,
      hasPushupBars: state0.equipment.hasPushupBars,
      hasResistanceBand: false,
    });
    expect(useAppStore.getState().state?.equipment.hasResistanceBand).toBe(false);
    expect(useAppStore.getState().state?.rehabStates['right-ankle'].useResistanceBand).toBe(false);

    // 重新开启器械弹力带 → 自动联动开启脚踝弹力带增强
    await useAppStore.getState().updateEquipment({
      dumbbellStepsKg: state0.equipment.dumbbellStepsKg,
      hasPullupBar: state0.equipment.hasPullupBar,
      hasPushupBars: state0.equipment.hasPushupBars,
      hasResistanceBand: true,
    });
    expect(useAppStore.getState().state?.equipment.hasResistanceBand).toBe(true);
    expect(useAppStore.getState().state?.rehabStates['right-ankle'].useResistanceBand).toBe(true);
  });

  it('runs one-time init migration to upgrade persisted false band settings once and respects later manual off', async () => {
    const s = useAppStore.getState().state!;
    // 模拟老设备曾把弹力带与弹力带增强保存为 false（非 seed）
    await putStateUnit(db, 'equipment', {
      dumbbellStepsKg: s.equipment.dumbbellStepsKg,
      hasPullupBar: true,
      hasPushupBars: true,
      hasResistanceBand: false,
    });
    await putStateUnit(db, 'rehabStates:right-ankle', {
      enabled: true,
      stage: 1,
      useResistanceBand: false,
      affectedSide: 'right',
    });
    await setLocalSetting(db, 'migration:bandDefaultOnV1', false);

    // 第一次 init：自动升级为 true
    await useAppStore.getState().init();
    expect(useAppStore.getState().state?.equipment.hasResistanceBand).toBe(true);
    expect(useAppStore.getState().state?.rehabStates['right-ankle'].useResistanceBand).toBe(true);

    // 之后用户手动关闭弹力带，再次 init 不应改回 true
    await useAppStore.getState().updateEquipment({
      dumbbellStepsKg: s.equipment.dumbbellStepsKg,
      hasPullupBar: true,
      hasPushupBars: true,
      hasResistanceBand: false,
    });
    await useAppStore.getState().init();
    expect(useAppStore.getState().state?.equipment.hasResistanceBand).toBe(false);
    expect(useAppStore.getState().state?.rehabStates['right-ankle'].useResistanceBand).toBe(false);
  });

  it('supports rehab office early check-in and home top-up merging into the same RehabLog', async () => {
    await useAppStore.getState().startRehab('right-ankle', 'daily');
    const slot = 'rehab:right-ankle';

    // 办公室完成除两个弹力带项外的其余 5 项
    await useAppStore.getState().updateRehabDraft(slot, (p) => ({
      ...p,
      steps: p.steps.map((st) =>
        st.itemId === 's1-band-eversion' || st.itemId === 's1-band-inversion'
          ? st
          : { ...st, completedSets: st.sets },
      ),
    }));

    await useAppStore.getState().finishRehab(slot, {
      assessment: { 'sls-30s-steady': true },
      note: '办公室先练完非弹力带项',
    });

    const logsAfterOffice = useAppStore.getState().rehabLogs.filter((r) => !r.deletedAt);
    expect(logsAfterOffice).toHaveLength(1);
    const firstLog = logsAfterOffice[0];
    expect(firstLog.completedItemIds).toHaveLength(6);
    expect(firstLog.itemSets?.['s1-band-eversion']).toBeUndefined();
    expect(firstLog.itemSets?.['s1-short-foot']).toBe(3);

    // 回家点击继续补练剩余
    await useAppStore.getState().continueRehabLog(firstLog.id);
    const resumedDraft = useAppStore
      .getState()
      .activeSessions.find((d) => d.slot === slot)?.payload as RehabDraftPayload;
    expect(resumedDraft.editingLogId).toBe(firstLog.id);
    // 自动定位到第一个未完成的弹力带动作
    expect(resumedDraft.steps[resumedDraft.activeStepIdx].itemId).toBe('s1-band-eversion');
    expect(resumedDraft.steps.filter((s) => s.completedSets >= s.sets)).toHaveLength(6);

    // 补齐两个弹力带动作并保存
    await useAppStore.getState().updateRehabDraft(slot, (p) => ({
      ...p,
      steps: p.steps.map((st) => ({ ...st, completedSets: st.sets })),
    }));
    await useAppStore.getState().finishRehab(slot, {
      note: '办公室+回家全部完成',
    });

    const logsAfterHome = useAppStore.getState().rehabLogs.filter((r) => !r.deletedAt);
    expect(logsAfterHome).toHaveLength(1);
    expect(logsAfterHome[0].id).toBe(firstLog.id);
    expect(logsAfterHome[0].completedItemIds).toHaveLength(8);
    expect(logsAfterHome[0].itemSets?.['s1-band-eversion']).toBe(3);
    expect(logsAfterHome[0].itemSets?.['s1-band-inversion']).toBe(3);
    expect(logsAfterHome[0].assessment).toEqual({ 'sls-30s-steady': true });
  });

  it('supports main workout early check-in (Scenario A & B) and in-place merge on resume', async () => {
    // 场景 A：办公室先练 1 个动作，先打卡不推队列 → 回家补完并推进队列
    await useAppStore.getState().startWorkout({ cycle: 1, week: 1, day: 'D1' }, false);
    await useAppStore.getState().updateWorkoutDraft((p) => ({
      ...p,
      mainExercises: p.mainExercises.map((ex, idx) =>
        idx === 0 ? { ...ex, sets: ex.sets.map((s) => ({ ...s, completed: true })) } : ex,
      ),
    }));
    await useAppStore.getState().finishWorkout({
      outcome: 'incomplete',
      advancesQueue: false,
      note: '办公室先做完俯卧撑',
    });

    const afterOfficeA = useAppStore.getState().workouts.filter((w) => !w.deletedAt);
    expect(afterOfficeA).toHaveLength(1);
    expect(afterOfficeA[0].advancesQueue).toBe(false);

    // 回家续练，补完第 2~3 个动作并算完成（推进队列，但仍剩第 4~5 个动作进入场景 B）
    await useAppStore.getState().continueWorkoutLog(afterOfficeA[0].id);
    const draftA = useAppStore
      .getState()
      .activeSessions.find((d) => d.slot === WORKOUT_DRAFT_SLOT)?.payload as WorkoutDraftPayload;
    expect(draftA.editingLogId).toBe(afterOfficeA[0].id);
    expect(draftA.activeExerciseIdx).toBe(1);

    await useAppStore.getState().updateWorkoutDraft((p) => ({
      ...p,
      mainExercises: p.mainExercises.map((ex, idx) =>
        idx <= 2 ? { ...ex, sets: ex.sets.map((s) => ({ ...s, completed: true })) } : ex,
      ),
    }));
    await useAppStore.getState().finishWorkout({
      outcome: 'completed',
      advancesQueue: true,
      note: '推进队列但还剩两项',
    });

    const afterMidB = useAppStore.getState().workouts.filter((w) => !w.deletedAt);
    expect(afterMidB).toHaveLength(1);
    expect(afterMidB[0].id).toBe(afterOfficeA[0].id);
    expect(afterMidB[0].advancesQueue).toBe(true);

    // 场景 B：再次补练剩余第 4~5 个动作，合并回同一条记录且保持 advancesQueue=true
    await useAppStore.getState().continueWorkoutLog(afterMidB[0].id);
    const draftB = useAppStore
      .getState()
      .activeSessions.find((d) => d.slot === WORKOUT_DRAFT_SLOT)?.payload as WorkoutDraftPayload;
    expect(draftB.originalAdvancesQueue).toBe(true);
    expect(draftB.activeExerciseIdx).toBe(3);

    await useAppStore.getState().updateWorkoutDraft((p) => ({
      ...p,
      mainExercises: p.mainExercises.map((ex) => ({
        ...ex,
        sets: ex.sets.map((s) => ({ ...s, completed: true })),
      })),
      stretchItems: p.stretchItems.map((st) => ({ ...st, completed: true })),
    }));
    await useAppStore.getState().finishWorkout({
      outcome: 'incomplete', // 即使误传 incomplete，因 originalAdvancesQueue=true 仍保持 completed + advancesQueue=true
      advancesQueue: false,
      note: '全部补完',
    });

    const finalWorkouts = useAppStore.getState().workouts.filter((w) => !w.deletedAt);
    expect(finalWorkouts).toHaveLength(1);
    expect(finalWorkouts[0].id).toBe(afterOfficeA[0].id);
    expect(finalWorkouts[0].outcome).toBe('completed');
    expect(finalWorkouts[0].advancesQueue).toBe(true);
    expect(finalWorkouts[0].stretchDone).toBe(true);
    expect(finalWorkouts[0].exercises.every((ex) => ex.sets.every((s) => s.completed))).toBe(true);
  });
});
