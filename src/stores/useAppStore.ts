import { create } from 'zustand';
import { createPrefsSlice } from './slices/prefsSlice';
import { createRehabSlice } from './slices/rehabSlice';
import { createSyncAndPlansSlice } from './slices/syncAndPlansSlice';
import { createWorkoutSlice } from './slices/workoutSlice';
import type { AppStoreState } from './storeTypes';

export {
  ACUTE_DRAFT_SLOT,
  ACUTE_RELIEF_TITLE,
  DEFAULT_ACUTE_FLOW_ID,
  resolveAcuteReliefFlow,
  type ActionUndoEntry,
  type AppStoreState,
  type DiscardedDraftUndo,
  type ThemeMode,
} from './storeTypes';

/**
 * 单一导出门面，内部按领域拆分为 4 个高内聚 Slices：
 * - prefsSlice：初始化、增量重读、存储错误告警、偏好与撤销条
 * - workoutSlice：主训草稿、完成/放弃、周期结算与负重/视频覆盖
 * - rehabSlice：康复模块、护腰急救与晨晚两段式打卡
 * - syncAndPlansSlice：懒加载 GitHub 同步、计划原子提交与器械/重置
 */
export const useAppStore = create<AppStoreState>()((...args) => ({
  ...createPrefsSlice(...args),
  ...createWorkoutSlice(...args),
  ...createRehabSlice(...args),
  ...createSyncAndPlansSlice(...args),
}));
