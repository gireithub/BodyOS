import {
  atomicMergeLogsMonth,
  atomicMergePlans,
  atomicMergeState,
  BodyOSDB,
  getLocalSetting,
  listLocalLogMonths,
  loadLogsMonthFile,
  loadPlansFile,
  loadStateFile,
  markSyncFileDirty,
  setLocalSetting,
} from '../storage/db';
import { observeHlc } from './clock';
import {
  mergeLogsMonthFiles,
  mergePlansFiles,
  mergeStateFiles,
} from './merge';
import { migrateLogsMonth, migratePlans, migrateState } from './schemas';
import { canonicalizeJson } from './serialize';
import {
  CURRENT_SCHEMA_VERSION,
  type LogsMonthFile,
  type PlansFile,
  type StateFile,
} from '../types/models';

export interface FullBackupBundle {
  schemaVersion: typeof CURRENT_SCHEMA_VERSION;
  exportedAt: string;
  state: StateFile;
  plans: PlansFile;
  logsByMonth: Record<string, LogsMonthFile>;
}

/**
 * 导出全量 JSON 备份（严格不含 PAT、githubConfig、deviceId 与 activeSessions）。
 */
export async function exportFullBackup(database: BodyOSDB): Promise<string> {
  const [state, plans, months] = await Promise.all([
    loadStateFile(database),
    loadPlansFile(database),
    listLocalLogMonths(database),
  ]);

  const logsByMonth: Record<string, LogsMonthFile> = {};
  for (const m of months) {
    logsByMonth[m] = await loadLogsMonthFile(database, m);
  }

  const bundle: FullBackupBundle = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    state,
    plans,
    logsByMonth,
  };
  return canonicalizeJson(bundle);
}

function advanceClockFromUnknown(obj: unknown, currentMax?: string): string | undefined {
  let max = currentMax;
  if (!obj || typeof obj !== 'object') return max;
  if (Array.isArray(obj)) {
    for (const item of obj) max = advanceClockFromUnknown(item, max);
    return max;
  }
  const rec = obj as Record<string, unknown>;
  if (typeof rec.updatedAt === 'string') max = observeHlc(rec.updatedAt, max);
  if (typeof rec.deletedAt === 'string') max = observeHlc(rec.deletedAt, max);
  for (const val of Object.values(rec)) {
    if (val && typeof val === 'object') max = advanceClockFromUnknown(val, max);
  }
  return max;
}

/**
 * 导入全量 JSON 备份：走 Zod 校验 + Dexie 原子事务 CRDT 合并（绝不直接覆盖本地），并标记受影响文件 dirty。
 */
export async function importBackupMerge(
  database: BodyOSDB,
  rawText: string,
): Promise<{ monthsMerged: number }> {
  const parsed = JSON.parse(rawText) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('备份文件不是有效的 JSON 对象');
  }
  const bundle = parsed as Partial<FullBackupBundle>;
  if (
    bundle.schemaVersion !== undefined &&
    (typeof bundle.schemaVersion !== 'number' || !Number.isInteger(bundle.schemaVersion))
  ) {
    throw new Error('备份文件 schemaVersion 字段无效');
  }

  // 1. 先全量校验所有分片，确保任意一处校验失败时绝不半写入库
  const validatedState = bundle.state !== undefined ? migrateState(bundle.state) : undefined;
  const validatedPlans = bundle.plans !== undefined ? migratePlans(bundle.plans) : undefined;
  const validatedMonths: LogsMonthFile[] = [];

  if (bundle.logsByMonth !== undefined) {
    if (!bundle.logsByMonth || typeof bundle.logsByMonth !== 'object' || Array.isArray(bundle.logsByMonth)) {
      throw new Error('备份文件 logsByMonth 格式无效');
    }
    for (const [monthKey, rawMonth] of Object.entries(bundle.logsByMonth)) {
      if (!/^\d{4}-\d{2}$/.test(monthKey)) {
        throw new Error(`备份文件包含非法月份键名: ${monthKey}`);
      }
      const incomingMonth = migrateLogsMonth(rawMonth);
      if (incomingMonth.month !== monthKey) {
        throw new Error(`备份文件月份键名 ${monthKey} 与内容 month (${incomingMonth.month}) 不一致`);
      }
      validatedMonths.push(incomingMonth);
    }
  }

  if (!validatedState && !validatedPlans && validatedMonths.length === 0) {
    throw new Error('备份文件不包含有效的 state、plans 或 logsByMonth 数据');
  }

  // 2. 收集本批导入观测到的最高时钟，稍后在事务内与最新 maxSeenClock 合并
  let importedMaxClock: string | undefined;
  if (validatedState) importedMaxClock = advanceClockFromUnknown(validatedState, importedMaxClock);
  if (validatedPlans) importedMaxClock = advanceClockFromUnknown(validatedPlans, importedMaxClock);
  for (const m of validatedMonths) {
    importedMaxClock = advanceClockFromUnknown(m, importedMaxClock);
  }

  // 3. 执行原子合并并标脏
  if (validatedState) {
    await atomicMergeState(database, validatedState, mergeStateFiles);
    await markSyncFileDirty(database, 'state.json');
  }

  if (validatedPlans) {
    await atomicMergePlans(database, validatedPlans, mergePlansFiles);
    await markSyncFileDirty(database, 'plans.json');
  }

  for (const incomingMonth of validatedMonths) {
    await atomicMergeLogsMonth(database, incomingMonth, mergeLogsMonthFiles);
    await markSyncFileDirty(database, `logs/${incomingMonth.month}.json`);
  }

  if (importedMaxClock) {
    await database.transaction('rw', database.localSettings, async () => {
      const currentMax = await getLocalSetting<string>(database, 'maxSeenClock');
      const nextMax = observeHlc(importedMaxClock, currentMax);
      if (nextMax && nextMax !== currentMax) {
        await setLocalSetting(database, 'maxSeenClock', nextMax);
      }
    });
  }

  return { monthsMerged: validatedMonths.length };
}
