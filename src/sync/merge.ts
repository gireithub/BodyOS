import { compareClock, isSeedUnit } from './clock';
import { canonicalizeJson } from './serialize';
import type {
  DailyCheckInLog,
  ISO,
  LogsMonthFile,
  PlansFile,
  StateFile,
  SyncRecord,
  Unit,
} from '../types/models';

export function mergeUnit<T extends Unit>(
  a: T | undefined,
  b: T | undefined,
): T | undefined {
  if (!a) return b;
  if (!b) return a;
  const cmp = compareClock(a, b);
  if (cmp > 0) return a;
  if (cmp < 0) return b;
  // 同时间同设备严格对称决胜：优先保留 deletedAt，其次按规范化字节字典序
  if (a.deletedAt && !b.deletedAt) return a;
  if (b.deletedAt && !a.deletedAt) return b;
  return canonicalizeJson(a) >= canonicalizeJson(b) ? a : b;
}

export function mergeUnitMap<T extends Unit>(
  a: Record<string, T>,
  b: Record<string, T>,
): Record<string, T> {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  const out: Record<string, T> = {};
  for (const key of Array.from(keys).sort()) {
    const merged = mergeUnit(a[key], b[key]);
    if (merged) out[key] = merged;
  }
  return out;
}

/**
 * 每日微日志字段组级 LWW 合并：
 * morning 与 evening 各自独立按 (updatedAt, updatedBy) 合并，互不覆盖。
 */
export function mergeDailyCheckIn(
  a: DailyCheckInLog,
  b: DailyCheckInLog,
): DailyCheckInLog {
  const morning = mergeUnit(a.morning, b.morning);
  const evening = mergeUnit(a.evening, b.evening);

  const clocks: Array<Pick<Unit, 'updatedAt' | 'updatedBy'>> = [a, b];
  if (morning) clocks.push(morning);
  if (evening) clocks.push(evening);
  clocks.sort(compareClock);
  const latestClock = clocks[clocks.length - 1];

  const baseWinner = mergeUnit(a, b)!;

  return {
    id: a.id,
    date: a.date,
    updatedAt: latestClock.updatedAt,
    updatedBy: latestClock.updatedBy,
    ...(baseWinner.deletedAt ? { deletedAt: baseWinner.deletedAt } : {}),
    ...(morning ? { morning } : {}),
    ...(evening ? { evening } : {}),
  };
}

export function mergeRecordsById<T extends SyncRecord>(
  a: T[],
  b: T[],
  customMerge?: (x: T, y: T) => T,
): T[] {
  const map = new Map<string, T>();
  for (const item of a) {
    const prev = map.get(item.id);
    map.set(item.id, prev ? (customMerge ? customMerge(prev, item) : mergeUnit(prev, item)!) : item);
  }
  for (const item of b) {
    const prev = map.get(item.id);
    map.set(item.id, prev ? (customMerge ? customMerge(prev, item) : mergeUnit(prev, item)!) : item);
  }
  return Array.from(map.values()).sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
}

export function compareTemplateVersion(a: string, b: string): number {
  const pa = a.split(/[^0-9]+/).filter(Boolean).map(Number);
  const pb = b.split(/[^0-9]+/).filter(Boolean).map(Number);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da !== db) return da > db ? 1 : -1;
  }
  return a === b ? 0 : a > b ? 1 : -1;
}

export function mergeStateFiles(a: StateFile, b: StateFile): StateFile {
  return {
    schemaVersion: 4,
    profile: mergeUnit(a.profile, b.profile)!,
    equipment: mergeUnit(a.equipment, b.equipment)!,
    exerciseResistance: mergeUnitMap(a.exerciseResistance, b.exerciseResistance),
    rehabStates: mergeUnitMap(a.rehabStates, b.rehabStates),
    syncedPrefs: mergeUnit(a.syncedPrefs, b.syncedPrefs)!,
    exerciseVideos: mergeUnitMap(a.exerciseVideos ?? {}, b.exerciseVideos ?? {}),
  };
}

function mergePlanUnit<T extends Unit>(
  a: T | undefined,
  b: T | undefined,
  aTemplateVersion: string,
  bTemplateVersion: string,
): T | undefined {
  if (!a) return b;
  if (!b) return a;
  if (isSeedUnit(a) && isSeedUnit(b) && aTemplateVersion !== bTemplateVersion) {
    return compareTemplateVersion(aTemplateVersion, bTemplateVersion) > 0 ? a : b;
  }
  return mergeUnit(a, b);
}

function mergePlanUnitMap<T extends Unit>(
  a: Record<string, T>,
  b: Record<string, T>,
  aTemplateVersion: string,
  bTemplateVersion: string,
): Record<string, T> {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  const out: Record<string, T> = {};
  for (const key of Array.from(keys).sort()) {
    const merged = mergePlanUnit(a[key], b[key], aTemplateVersion, bTemplateVersion);
    if (merged) out[key] = merged;
  }
  return out;
}

export function mergePlansFiles(a: PlansFile, b: PlansFile): PlansFile {
  const templateVersion =
    compareTemplateVersion(a.templateVersion, b.templateVersion) >= 0
      ? a.templateVersion
      : b.templateVersion;
  return {
    schemaVersion: 4,
    templateVersion,
    cycle: mergePlanUnit(a.cycle, b.cycle, a.templateVersion, b.templateVersion)!,
    sessions: mergePlanUnitMap(a.sessions, b.sessions, a.templateVersion, b.templateVersion),
    flows: mergePlanUnitMap(a.flows, b.flows, a.templateVersion, b.templateVersion),
    rehabModules: mergePlanUnitMap(
      a.rehabModules,
      b.rehabModules,
      a.templateVersion,
      b.templateVersion,
    ),
    tierRules: mergePlanUnit(a.tierRules, b.tierRules, a.templateVersion, b.templateVersion)!,
    customExercises: mergePlanUnitMap(
      a.customExercises,
      b.customExercises,
      a.templateVersion,
      b.templateVersion,
    ),
  };
}

export function mergeLogsMonthFiles(
  a: LogsMonthFile,
  b: LogsMonthFile,
): LogsMonthFile {
  return {
    schemaVersion: 4,
    month: a.month,
    workouts: mergeRecordsById(a.workouts, b.workouts),
    rehab: mergeRecordsById(a.rehab, b.rehab),
    checkIns: mergeRecordsById(a.checkIns, b.checkIns, mergeDailyCheckIn),
    queueEvents: mergeRecordsById(a.queueEvents, b.queueEvents),
    settlements: mergeRecordsById(a.settlements, b.settlements),
  };
}

function stripClockFields<T extends Unit>(u: T): Record<string, unknown> {
  const { updatedAt: _ua, updatedBy: _ub, ...rest } = u;
  return rest;
}

function unitContentEqual<T extends Unit>(a: T, b: T): boolean {
  return canonicalizeJson(stripClockFields(a)) === canonicalizeJson(stripClockFields(b));
}

function diffSingleUnit<T extends Unit>(
  prev: T,
  next: T,
  key: string,
  updatedAt: ISO,
  updatedBy: string,
  changedKeys: string[],
): T {
  if (unitContentEqual(prev, next)) {
    return prev;
  }
  changedKeys.push(key);
  return { ...next, updatedAt, updatedBy };
}

function diffUnitMap<T extends Unit>(
  prevMap: Record<string, T>,
  nextMap: Record<string, T>,
  prefix: string,
  updatedAt: ISO,
  updatedBy: string,
  changedKeys: string[],
): Record<string, T> {
  const out: Record<string, T> = {};
  const allKeys = new Set([...Object.keys(prevMap), ...Object.keys(nextMap)]);

  for (const id of Array.from(allKeys).sort()) {
    const prev = prevMap[id];
    const next = nextMap[id];

    if (prev && next) {
      if (unitContentEqual(prev, next)) {
        out[id] = prev;
      } else {
        changedKeys.push(`${prefix}:${id}`);
        if (next.deletedAt) {
          out[id] = { ...next, deletedAt: next.deletedAt, updatedAt, updatedBy };
        } else {
          const { deletedAt: _d, ...rest } = next;
          out[id] = { ...(rest as T), updatedAt, updatedBy };
        }
      }
    } else if (!prev && next) {
      changedKeys.push(`${prefix}:${id}`);
      if (next.deletedAt) {
        out[id] = { ...next, deletedAt: next.deletedAt, updatedAt, updatedBy };
      } else {
        const { deletedAt: _d, ...rest } = next;
        out[id] = { ...(rest as T), updatedAt, updatedBy };
      }
    } else if (prev && !next) {
      // 从 JSON 中删除的单元写入墓碑，避免下次同步被旧端复活
      if (prev.deletedAt) {
        out[id] = prev;
      } else {
        changedKeys.push(`${prefix}:${id}`);
        out[id] = { ...prev, deletedAt: updatedAt, updatedAt, updatedBy };
      }
    }
  }

  return out;
}

/**
 * 计划 JSON 编辑器保存时按单元深比较：
 * 仅给实际改动或新增的单元盖新时间戳，被删单元写墓碑，未动单元保留原时间戳。
 */
export function diffAndStampPlans(
  prev: PlansFile,
  nextRaw: PlansFile,
  updatedAt: ISO,
  updatedBy: string,
): { plans: PlansFile; changedKeys: string[] } {
  const changedKeys: string[] = [];

  const plans: PlansFile = {
    schemaVersion: 4,
    templateVersion: nextRaw.templateVersion || prev.templateVersion,
    cycle: diffSingleUnit(prev.cycle, nextRaw.cycle, 'cycle', updatedAt, updatedBy, changedKeys),
    tierRules: diffSingleUnit(
      prev.tierRules,
      nextRaw.tierRules,
      'tierRules',
      updatedAt,
      updatedBy,
      changedKeys,
    ),
    sessions: diffUnitMap(
      prev.sessions,
      nextRaw.sessions,
      'sessions',
      updatedAt,
      updatedBy,
      changedKeys,
    ),
    flows: diffUnitMap(prev.flows, nextRaw.flows, 'flows', updatedAt, updatedBy, changedKeys),
    rehabModules: diffUnitMap(
      prev.rehabModules,
      nextRaw.rehabModules,
      'rehabModules',
      updatedAt,
      updatedBy,
      changedKeys,
    ),
    customExercises: diffUnitMap(
      prev.customExercises,
      nextRaw.customExercises,
      'customExercises',
      updatedAt,
      updatedBy,
      changedKeys,
    ),
  };

  return { plans, changedKeys };
}
