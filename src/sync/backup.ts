import {
  BodyOSDB,
  getLocalSetting,
  listLocalLogMonths,
  loadLogsMonthFile,
  loadPlansFile,
  loadStateFile,
  markSyncFileDirty,
  replaceLogsMonthFromMerged,
  replacePlansFromMerged,
  replaceStateFromMerged,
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
import type { LogsMonthFileV3, PlansFileV3, StateFileV3 } from '../types/models';

export interface FullBackupBundle {
  schemaVersion: 3;
  exportedAt: string;
  state: StateFileV3;
  plans: PlansFileV3;
  logsByMonth: Record<string, LogsMonthFileV3>;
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

  const logsByMonth: Record<string, LogsMonthFileV3> = {};
  for (const m of months) {
    logsByMonth[m] = await loadLogsMonthFile(database, m);
  }

  const bundle: FullBackupBundle = {
    schemaVersion: 3,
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
 * 导入全量 JSON 备份：走 Zod 校验 + CRDT 合并（绝不直接覆盖本地），并标记受影响文件 dirty。
 */
export async function importBackupMerge(
  database: BodyOSDB,
  rawText: string,
): Promise<{ monthsMerged: number }> {
  const parsed = JSON.parse(rawText) as Partial<FullBackupBundle>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('备份文件不是有效的 JSON 对象');
  }

  let maxSeen = await getLocalSetting<string>(database, 'maxSeenClock');

  if (parsed.state) {
    const incomingState = migrateState(parsed.state);
    maxSeen = advanceClockFromUnknown(incomingState, maxSeen);
    const localState = await loadStateFile(database);
    const mergedState = mergeStateFiles(localState, incomingState);
    await replaceStateFromMerged(database, mergedState);
    await markSyncFileDirty(database, 'state.json');
  }

  if (parsed.plans) {
    const incomingPlans = migratePlans(parsed.plans);
    maxSeen = advanceClockFromUnknown(incomingPlans, maxSeen);
    const localPlans = await loadPlansFile(database);
    const mergedPlans = mergePlansFiles(localPlans, incomingPlans);
    await replacePlansFromMerged(database, mergedPlans);
    await markSyncFileDirty(database, 'plans.json');
  }

  let monthsMerged = 0;
  if (parsed.logsByMonth && typeof parsed.logsByMonth === 'object') {
    for (const [month, rawMonth] of Object.entries(parsed.logsByMonth)) {
      const incomingMonth = migrateLogsMonth(rawMonth);
      maxSeen = advanceClockFromUnknown(incomingMonth, maxSeen);
      const localMonth = await loadLogsMonthFile(database, month);
      const mergedMonth = mergeLogsMonthFiles(localMonth, incomingMonth);
      await replaceLogsMonthFromMerged(database, mergedMonth);
      await markSyncFileDirty(database, `logs/${month}.json`);
      monthsMerged += 1;
    }
  }

  if (maxSeen) {
    await setLocalSetting(database, 'maxSeenClock', maxSeen);
  }

  return { monthsMerged };
}
