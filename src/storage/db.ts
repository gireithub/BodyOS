import Dexie, { type Table } from 'dexie';
import { createDefaultPlans, createDefaultState, TEMPLATE_VERSION } from '../catalog/defaultPlans';
import { generateDeviceId, isSeedUnit, nextHlc, toMonthKey } from '../sync/clock';
import type {
  ActiveSessionDraft,
  CycleSettlement,
  DailyCheckInLog,
  LocalSettingRow,
  LogsMonthFileV3,
  PlansFileV3,
  QueueEvent,
  RehabLog,
  StateFileV3,
  SyncDirMeta,
  SyncFileMeta,
  Unit,
  WorkoutLog,
} from '../types/models';

export interface UnitRow {
  key: string;
  value: Unit & Record<string, unknown>;
}

export interface StoredWorkout extends WorkoutLog {
  month: string;
}

export interface StoredRehabLog extends RehabLog {
  month: string;
}

export interface StoredCheckIn extends DailyCheckInLog {
  month: string;
}

export interface StoredQueueEvent extends QueueEvent {
  month: string;
}

export interface StoredSettlement extends CycleSettlement {
  month: string;
}

export class BodyOSDB extends Dexie {
  workouts!: Table<StoredWorkout, string>;
  rehabLogs!: Table<StoredRehabLog, string>;
  checkIns!: Table<StoredCheckIn, string>;
  queueEvents!: Table<StoredQueueEvent, string>;
  settlements!: Table<StoredSettlement, string>;
  stateUnits!: Table<UnitRow, string>;
  planUnits!: Table<UnitRow, string>;
  syncFiles!: Table<SyncFileMeta, string>;
  syncDirs!: Table<SyncDirMeta, string>;
  localSettings!: Table<LocalSettingRow, string>;
  activeSessions!: Table<ActiveSessionDraft, string>;

  constructor(name = 'BodyOSDB') {
    super(name);
    this.version(1).stores({
      workouts: 'id, date, month, updatedAt',
      rehabLogs: 'id, date, month, updatedAt',
      checkIns: 'id, date, month, updatedAt',
      queueEvents: 'id, date, month, updatedAt',
      settlements: 'id, date, month, updatedAt',
      stateUnits: 'key',
      planUnits: 'key',
      syncFiles: 'path',
      syncDirs: 'path',
      localSettings: 'key',
      activeSessions: 'slot',
    });
  }
}

export const db = new BodyOSDB();

export function flattenStateToUnits(state: StateFileV3): UnitRow[] {
  const rows: UnitRow[] = [
    { key: 'profile', value: state.profile as unknown as Unit & Record<string, unknown> },
    { key: 'equipment', value: state.equipment as unknown as Unit & Record<string, unknown> },
    { key: 'syncedPrefs', value: state.syncedPrefs as unknown as Unit & Record<string, unknown> },
  ];
  for (const [id, val] of Object.entries(state.exerciseResistance)) {
    rows.push({
      key: `exerciseResistance:${id}`,
      value: val as unknown as Unit & Record<string, unknown>,
    });
  }
  for (const [id, val] of Object.entries(state.rehabStates)) {
    rows.push({
      key: `rehabStates:${id}`,
      value: val as unknown as Unit & Record<string, unknown>,
    });
  }
  for (const [id, val] of Object.entries(state.exerciseVideos ?? {})) {
    rows.push({
      key: `exerciseVideos:${id}`,
      value: val as unknown as Unit & Record<string, unknown>,
    });
  }
  return rows;
}

export function flattenPlansToUnits(plans: PlansFileV3): UnitRow[] {
  const rows: UnitRow[] = [
    { key: 'cycle', value: plans.cycle as unknown as Unit & Record<string, unknown> },
    { key: 'tierRules', value: plans.tierRules as unknown as Unit & Record<string, unknown> },
  ];
  for (const [id, val] of Object.entries(plans.sessions)) {
    rows.push({
      key: `sessions:${id}`,
      value: val as unknown as Unit & Record<string, unknown>,
    });
  }
  for (const [id, val] of Object.entries(plans.flows)) {
    rows.push({
      key: `flows:${id}`,
      value: val as unknown as Unit & Record<string, unknown>,
    });
  }
  for (const [id, val] of Object.entries(plans.rehabModules)) {
    rows.push({
      key: `rehabModules:${id}`,
      value: val as unknown as Unit & Record<string, unknown>,
    });
  }
  for (const [id, val] of Object.entries(plans.customExercises)) {
    rows.push({
      key: `customExercises:${id}`,
      value: val as unknown as Unit & Record<string, unknown>,
    });
  }
  return rows;
}

export async function getLocalSetting<T>(
  database: BodyOSDB,
  key: string,
): Promise<T | undefined> {
  const row = await database.localSettings.get(key);
  return row ? (row.value as T) : undefined;
}

export async function setLocalSetting<T>(
  database: BodyOSDB,
  key: string,
  value: T,
): Promise<void> {
  await database.localSettings.put({ key, value });
}

export async function getOrCreateDeviceId(database: BodyOSDB = db): Promise<string> {
  const existing = await getLocalSetting<string>(database, 'deviceId');
  if (existing) return existing;
  const created = generateDeviceId();
  await setLocalSetting(database, 'deviceId', created);
  return created;
}

/**
 * 首次初始化：写入零纪元种子单元（1970-01-01T00:00:00.000Z / seed），
 * 绝不推进 maxSeenClock，也绝不标记 syncFiles dirty，防止新设备绑定时覆盖云端数据。
 */
export async function ensureSeeded(database: BodyOSDB = db): Promise<void> {
  await getOrCreateDeviceId(database);
  const [stateCount, planCount] = await Promise.all([
    database.stateUnits.count(),
    database.planUnits.count(),
  ]);

  if (stateCount === 0) {
    const defaultState = createDefaultState();
    await database.stateUnits.bulkPut(flattenStateToUnits(defaultState));
  } else {
    const existingRows = await database.stateUnits.toArray();
    const existingMap = new Map(existingRows.map((row) => [row.key, row]));
    const defaultUnits = flattenStateToUnits(createDefaultState());
    const toRefresh = defaultUnits.filter((unit) => {
      const existing = existingMap.get(unit.key);
      return !existing || isSeedUnit(existing.value);
    });
    if (toRefresh.length > 0) {
      await database.stateUnits.bulkPut(toRefresh);
    }
  }

  if (planCount === 0) {
    const defaultPlans = createDefaultPlans();
    await database.planUnits.bulkPut(flattenPlansToUnits(defaultPlans));
    await setLocalSetting(database, 'templateVersion', TEMPLATE_VERSION);
  } else {
    const existingRows = await database.planUnits.toArray();
    const existingMap = new Map(existingRows.map((row) => [row.key, row]));
    const defaultPlans = createDefaultPlans();
    const defaultUnits = flattenPlansToUnits(defaultPlans);
    const toRefresh = defaultUnits.filter((unit) => {
      const existing = existingMap.get(unit.key);
      return !existing || isSeedUnit(existing.value);
    });
    if (toRefresh.length > 0) {
      await database.planUnits.bulkPut(toRefresh);
    }
    const storedVersion = await getLocalSetting<string>(database, 'templateVersion');
    if (!storedVersion || storedVersion < TEMPLATE_VERSION) {
      await setLocalSetting(database, 'templateVersion', TEMPLATE_VERSION);
    }
  }
}

export async function loadStateFile(database: BodyOSDB = db): Promise<StateFileV3> {
  const rows = await database.stateUnits.toArray();
  const base = createDefaultState();
  const exerciseResistance: StateFileV3['exerciseResistance'] = { ...base.exerciseResistance };
  const rehabStates: StateFileV3['rehabStates'] = { ...base.rehabStates };
  const exerciseVideos: NonNullable<StateFileV3['exerciseVideos']> = {
    ...(base.exerciseVideos ?? {}),
  };
  let profile = base.profile;
  let equipment = base.equipment;
  let syncedPrefs = base.syncedPrefs;

  for (const row of rows) {
    if (row.key === 'profile') {
      profile = row.value as unknown as StateFileV3['profile'];
    } else if (row.key === 'equipment') {
      equipment = row.value as unknown as StateFileV3['equipment'];
    } else if (row.key === 'syncedPrefs') {
      syncedPrefs = row.value as unknown as StateFileV3['syncedPrefs'];
    } else if (row.key.startsWith('exerciseResistance:')) {
      const id = row.key.slice('exerciseResistance:'.length);
      exerciseResistance[id] = row.value as unknown as StateFileV3['exerciseResistance'][string];
    } else if (row.key.startsWith('rehabStates:')) {
      const id = row.key.slice('rehabStates:'.length);
      rehabStates[id] = row.value as unknown as StateFileV3['rehabStates'][string];
    } else if (row.key.startsWith('exerciseVideos:')) {
      const id = row.key.slice('exerciseVideos:'.length);
      exerciseVideos[id] = row.value as unknown as NonNullable<
        StateFileV3['exerciseVideos']
      >[string];
    }
  }

  return {
    schemaVersion: 3,
    profile,
    equipment,
    exerciseResistance,
    rehabStates,
    syncedPrefs,
    exerciseVideos,
  };
}

export async function loadPlansFile(database: BodyOSDB = db): Promise<PlansFileV3> {
  const rows = await database.planUnits.toArray();
  const base = createDefaultPlans();
  const templateVersion =
    (await getLocalSetting<string>(database, 'templateVersion')) ?? base.templateVersion;

  const sessions: PlansFileV3['sessions'] = {};
  const flows: PlansFileV3['flows'] = {};
  const rehabModules: PlansFileV3['rehabModules'] = {};
  const customExercises: PlansFileV3['customExercises'] = {};
  let cycle = base.cycle;
  let tierRules = base.tierRules;

  for (const row of rows) {
    if (row.key === 'cycle') {
      cycle = row.value as unknown as PlansFileV3['cycle'];
    } else if (row.key === 'tierRules') {
      tierRules = row.value as unknown as PlansFileV3['tierRules'];
    } else if (row.key.startsWith('sessions:')) {
      const id = row.key.slice('sessions:'.length);
      sessions[id] = row.value as unknown as PlansFileV3['sessions'][string];
    } else if (row.key.startsWith('flows:')) {
      const id = row.key.slice('flows:'.length);
      flows[id] = row.value as unknown as PlansFileV3['flows'][string];
    } else if (row.key.startsWith('rehabModules:')) {
      const id = row.key.slice('rehabModules:'.length);
      rehabModules[id] = row.value as unknown as PlansFileV3['rehabModules'][string];
    } else if (row.key.startsWith('customExercises:')) {
      const id = row.key.slice('customExercises:'.length);
      customExercises[id] = row.value as unknown as PlansFileV3['customExercises'][string];
    }
  }

  return {
    schemaVersion: 3,
    templateVersion,
    cycle,
    sessions: Object.keys(sessions).length > 0 ? sessions : base.sessions,
    flows: Object.keys(flows).length > 0 ? flows : base.flows,
    rehabModules: Object.keys(rehabModules).length > 0 ? rehabModules : base.rehabModules,
    tierRules,
    customExercises,
  };
}

export async function stampNextClock(
  database: BodyOSDB = db,
  nowMs?: number,
): Promise<{ updatedAt: string; updatedBy: string }> {
  const [deviceId, maxSeen] = await Promise.all([
    getOrCreateDeviceId(database),
    getLocalSetting<string>(database, 'maxSeenClock'),
  ]);
  const updatedAt = nextHlc(nowMs, maxSeen);
  await setLocalSetting(database, 'maxSeenClock', updatedAt);
  return { updatedAt, updatedBy: deviceId };
}

export async function markSyncFileDirty(
  database: BodyOSDB,
  path: string,
): Promise<void> {
  const existing = await database.syncFiles.get(path);
  await database.syncFiles.put({
    ...existing,
    path,
    dirty: true,
  });
}

export async function putStateUnit<T extends object>(
  database: BodyOSDB,
  key: string,
  payload: T,
  nowMs?: number,
): Promise<T & Unit> {
  const { updatedAt, updatedBy } = await stampNextClock(database, nowMs);
  const unit: T & Unit = { ...payload, updatedAt, updatedBy };
  await database.transaction('rw', database.stateUnits, database.syncFiles, async () => {
    await database.stateUnits.put({
      key,
      value: unit as unknown as Unit & Record<string, unknown>,
    });
    await markSyncFileDirty(database, 'state.json');
  });
  return unit;
}

export async function tombstoneStateUnit<T extends object>(
  database: BodyOSDB,
  key: string,
  payload: T,
  nowMs?: number,
): Promise<T & Unit> {
  const { updatedAt, updatedBy } = await stampNextClock(database, nowMs);
  const unit: T & Unit = { ...payload, updatedAt, updatedBy, deletedAt: updatedAt };
  await database.transaction('rw', database.stateUnits, database.syncFiles, async () => {
    await database.stateUnits.put({
      key,
      value: unit as unknown as Unit & Record<string, unknown>,
    });
    await markSyncFileDirty(database, 'state.json');
  });
  return unit;
}

export async function putPlanUnit<T extends object>(
  database: BodyOSDB,
  key: string,
  payload: T,
  nowMs?: number,
): Promise<T & Unit> {
  const { updatedAt, updatedBy } = await stampNextClock(database, nowMs);
  const unit: T & Unit = { ...payload, updatedAt, updatedBy };
  await database.transaction('rw', database.planUnits, database.syncFiles, async () => {
    await database.planUnits.put({
      key,
      value: unit as unknown as Unit & Record<string, unknown>,
    });
    await markSyncFileDirty(database, 'plans.json');
  });
  return unit;
}

export async function saveWorkoutLog(
  database: BodyOSDB,
  log: Omit<WorkoutLog, 'updatedAt' | 'updatedBy'>,
  nowMs?: number,
): Promise<StoredWorkout> {
  const { updatedAt, updatedBy } = await stampNextClock(database, nowMs);
  const month = toMonthKey(log.date);
  const record: StoredWorkout = { ...log, month, updatedAt, updatedBy };
  await database.transaction('rw', database.workouts, database.syncFiles, async () => {
    await database.workouts.put(record);
    await markSyncFileDirty(database, `logs/${month}.json`);
  });
  return record;
}

export async function saveQueueEvent(
  database: BodyOSDB,
  event: Omit<QueueEvent, 'updatedAt' | 'updatedBy'>,
  nowMs?: number,
): Promise<StoredQueueEvent> {
  const { updatedAt, updatedBy } = await stampNextClock(database, nowMs);
  const month = toMonthKey(event.date);
  const record: StoredQueueEvent = { ...event, month, updatedAt, updatedBy };
  await database.transaction('rw', database.queueEvents, database.syncFiles, async () => {
    await database.queueEvents.put(record);
    await markSyncFileDirty(database, `logs/${month}.json`);
  });
  return record;
}

export async function saveCycleSettlement(
  database: BodyOSDB,
  settlement: Omit<CycleSettlement, 'id' | 'updatedAt' | 'updatedBy'>,
  nowMs?: number,
): Promise<StoredSettlement> {
  const { updatedAt, updatedBy } = await stampNextClock(database, nowMs);
  const month = toMonthKey(settlement.date);
  const id = `settlement-cycle-${settlement.cycle}`;
  const record: StoredSettlement = { ...settlement, id, month, updatedAt, updatedBy };
  await database.transaction('rw', database.settlements, database.syncFiles, async () => {
    await database.settlements.put(record);
    await markSyncFileDirty(database, `logs/${month}.json`);
  });
  return record;
}

export async function saveRehabLog(
  database: BodyOSDB,
  log: Omit<RehabLog, 'updatedAt' | 'updatedBy'>,
  nowMs?: number,
): Promise<StoredRehabLog> {
  const { updatedAt, updatedBy } = await stampNextClock(database, nowMs);
  const month = toMonthKey(log.date);
  const record: StoredRehabLog = { ...log, month, updatedAt, updatedBy };
  await database.transaction('rw', database.rehabLogs, database.syncFiles, async () => {
    await database.rehabLogs.put(record);
    await markSyncFileDirty(database, `logs/${month}.json`);
  });
  return record;
}

export async function saveDailyCheckInSegment(
  database: BodyOSDB,
  date: string,
  segment: 'morning' | 'evening',
  data:
    | Omit<NonNullable<DailyCheckInLog['morning']>, 'updatedAt' | 'updatedBy'>
    | Omit<NonNullable<DailyCheckInLog['evening']>, 'updatedAt' | 'updatedBy'>,
  nowMs?: number,
): Promise<StoredCheckIn> {
  const { updatedAt, updatedBy } = await stampNextClock(database, nowMs);
  const id = `checkin-${date}`;
  const month = toMonthKey(date);
  const existing = await database.checkIns.get(id);

  const nextRecord: StoredCheckIn = {
    id,
    date,
    month,
    updatedAt,
    updatedBy,
    ...(existing?.morning ? { morning: existing.morning } : {}),
    ...(existing?.evening ? { evening: existing.evening } : {}),
    ...(segment === 'morning'
      ? {
          morning: {
            ...(data as Omit<NonNullable<DailyCheckInLog['morning']>, 'updatedAt' | 'updatedBy'>),
            updatedAt,
            updatedBy,
          },
        }
      : {
          evening: {
            ...(data as Omit<NonNullable<DailyCheckInLog['evening']>, 'updatedAt' | 'updatedBy'>),
            updatedAt,
            updatedBy,
          },
        }),
  };

  await database.transaction('rw', database.checkIns, database.syncFiles, async () => {
    await database.checkIns.put(nextRecord);
    await markSyncFileDirty(database, `logs/${month}.json`);
  });
  return nextRecord;
}

export async function saveActiveSessionDraft(
  database: BodyOSDB,
  draft: ActiveSessionDraft,
): Promise<void> {
  await database.activeSessions.put(draft);
}

export async function deleteActiveSessionDraft(
  database: BodyOSDB,
  slot: string,
): Promise<void> {
  await database.activeSessions.delete(slot);
}

export async function pruneExpiredDrafts(
  database: BodyOSDB = db,
  nowMs: number = Date.now(),
): Promise<string[]> {
  const all = await database.activeSessions.toArray();
  const expiredSlots: string[] = [];
  for (const draft of all) {
    const exp = Date.parse(draft.expiresAt);
    if (!Number.isFinite(exp) || exp <= nowMs) {
      expiredSlots.push(draft.slot);
    }
  }
  if (expiredSlots.length > 0) {
    await database.activeSessions.bulkDelete(expiredSlots);
  }
  return expiredSlots;
}

export async function loadLogsMonthFile(
  database: BodyOSDB,
  month: string,
): Promise<LogsMonthFileV3> {
  const [workouts, rehab, checkIns, queueEvents, settlements] = await Promise.all([
    database.workouts.where('month').equals(month).toArray(),
    database.rehabLogs.where('month').equals(month).toArray(),
    database.checkIns.where('month').equals(month).toArray(),
    database.queueEvents.where('month').equals(month).toArray(),
    database.settlements.where('month').equals(month).toArray(),
  ]);

  const stripMonth = <T extends { month: string }>(arr: T[]): Omit<T, 'month'>[] =>
    arr.map(({ month: _m, ...rest }) => rest);

  return {
    schemaVersion: 3,
    month,
    workouts: stripMonth(workouts),
    rehab: stripMonth(rehab),
    checkIns: stripMonth(checkIns),
    queueEvents: stripMonth(queueEvents),
    settlements: stripMonth(settlements),
  };
}

export async function listLocalLogMonths(database: BodyOSDB): Promise<string[]> {
  const [w, r, c, q, s] = await Promise.all([
    database.workouts.toArray(),
    database.rehabLogs.toArray(),
    database.checkIns.toArray(),
    database.queueEvents.toArray(),
    database.settlements.toArray(),
  ]);
  const months = new Set<string>();
  for (const row of [...w, ...r, ...c, ...q, ...s]) {
    if (row.month) months.add(row.month);
  }
  return Array.from(months).sort();
}

export async function replaceStateFromMerged(
  database: BodyOSDB,
  state: StateFileV3,
): Promise<void> {
  const rows = flattenStateToUnits(state);
  await database.transaction('rw', database.stateUnits, async () => {
    await database.stateUnits.clear();
    await database.stateUnits.bulkPut(rows);
  });
}

export async function replacePlansFromMerged(
  database: BodyOSDB,
  plans: PlansFileV3,
): Promise<void> {
  const rows = flattenPlansToUnits(plans);
  await database.transaction('rw', database.planUnits, database.localSettings, async () => {
    await database.planUnits.clear();
    await database.planUnits.bulkPut(rows);
    await setLocalSetting(database, 'templateVersion', plans.templateVersion);
  });
}

export async function replaceLogsMonthFromMerged(
  database: BodyOSDB,
  file: LogsMonthFileV3,
): Promise<void> {
  const m = file.month;
  await database.transaction(
    'rw',
    [database.workouts, database.rehabLogs, database.checkIns, database.queueEvents, database.settlements],
    async () => {
      if (file.workouts.length > 0) {
        await database.workouts.bulkPut(file.workouts.map((x) => ({ ...x, month: m })));
      }
      if (file.rehab.length > 0) {
        await database.rehabLogs.bulkPut(file.rehab.map((x) => ({ ...x, month: m })));
      }
      if (file.checkIns.length > 0) {
        await database.checkIns.bulkPut(file.checkIns.map((x) => ({ ...x, month: m })));
      }
      if (file.queueEvents.length > 0) {
        await database.queueEvents.bulkPut(file.queueEvents.map((x) => ({ ...x, month: m })));
      }
      if (file.settlements.length > 0) {
        await database.settlements.bulkPut(file.settlements.map((x) => ({ ...x, month: m })));
      }
    },
  );
}

export async function requestStoragePersistence(): Promise<{
  supported: boolean;
  persisted: boolean;
}> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return { supported: false, persisted: false };
  }
  try {
    const already = await navigator.storage.persisted();
    if (already) return { supported: true, persisted: true };
    const granted = await navigator.storage.persist();
    return { supported: true, persisted: granted };
  } catch {
    return { supported: true, persisted: false };
  }
}

export async function getStorageEstimate(): Promise<{
  usageBytes?: number;
  quotaBytes?: number;
}> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) {
    return {};
  }
  try {
    const est = await navigator.storage.estimate();
    return { usageBytes: est.usage, quotaBytes: est.quota };
  } catch {
    return {};
  }
}

export const EXERCISE_IMAGE_CACHE_NAME = 'bodyos-exercise-images';

const EXERCISE_IMAGE_PATH_RE = /(?:^|\/)exercises\/.+\.(?:jpg|jpeg|png|webp)$/i;

export function isExerciseImageUrl(url: string): boolean {
  try {
    const parsed = new URL(url, 'http://localhost');
    return EXERCISE_IMAGE_PATH_RE.test(parsed.pathname);
  } catch {
    return EXERCISE_IMAGE_PATH_RE.test(url.split('?')[0] ?? url);
  }
}

export interface CacheBucketStat {
  bytes: number;
  entries: number;
}

export interface OfflineCacheBreakdown {
  supported: boolean;
  exerciseImages: CacheBucketStat;
  appShell: CacheBucketStat;
}

async function measureResponseBytes(response: Response): Promise<number> {
  const header = response.headers?.get('content-length');
  if (header !== null && header !== undefined && header.trim() !== '') {
    const parsed = Number.parseInt(header, 10);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return parsed;
    }
  }
  try {
    const blob = await response.clone().blob();
    return Number.isFinite(blob.size) && blob.size >= 0 ? blob.size : 0;
  } catch {
    return 0;
  }
}

function resolveCacheStorage(cacheStorage?: CacheStorage): CacheStorage | undefined {
  if (cacheStorage) return cacheStorage;
  if (typeof window !== 'undefined' && 'caches' in window) {
    return window.caches;
  }
  return undefined;
}

/**
 * 直接遍历 Cache Storage 精确统计「动作图库缓存」与「应用核心离线壳」占用，
 * 不依赖 navigator.storage.estimate()，避免 iOS WebKit SQLite WAL/配额对齐导致的统计漂移。
 */
export async function getOfflineCacheBreakdown(
  cacheStorage?: CacheStorage,
): Promise<OfflineCacheBreakdown> {
  const cachesApi = resolveCacheStorage(cacheStorage);
  if (!cachesApi) {
    return {
      supported: false,
      exerciseImages: { bytes: 0, entries: 0 },
      appShell: { bytes: 0, entries: 0 },
    };
  }
  const exerciseImages: CacheBucketStat = { bytes: 0, entries: 0 };
  const appShell: CacheBucketStat = { bytes: 0, entries: 0 };
  try {
    const names = await cachesApi.keys();
    for (const name of names) {
      const cache = await cachesApi.open(name);
      const requests = await cache.keys();
      for (const req of requests) {
        const resp = await cache.match(req);
        const bytes = resp ? await measureResponseBytes(resp) : 0;
        if (name === EXERCISE_IMAGE_CACHE_NAME || isExerciseImageUrl(req.url)) {
          exerciseImages.bytes += bytes;
          exerciseImages.entries += 1;
        } else {
          appShell.bytes += bytes;
          appShell.entries += 1;
        }
      }
    }
    return { supported: true, exerciseImages, appShell };
  } catch {
    return { supported: false, exerciseImages, appShell };
  }
}

/**
 * 仅清理动作图库缓存（包含按需缓存桶及旧版预缓存中残留的 /exercises/*.jpg），
 * 严禁触碰 IndexedDB 个人数据，也不注销 Service Worker 或重载页面。
 */
export async function clearExerciseImageCache(
  cacheStorage?: CacheStorage,
): Promise<{ deletedEntries: number }> {
  const cachesApi = resolveCacheStorage(cacheStorage);
  if (!cachesApi) return { deletedEntries: 0 };

  let deletedEntries = 0;
  try {
    const names = await cachesApi.keys();
    for (const name of names) {
      if (name === EXERCISE_IMAGE_CACHE_NAME) {
        const cache = await cachesApi.open(name);
        const keys = await cache.keys();
        deletedEntries += keys.length;
        await cachesApi.delete(name);
        continue;
      }
      const cache = await cachesApi.open(name);
      const keys = await cache.keys();
      for (const req of keys) {
        if (isExerciseImageUrl(req.url)) {
          const removed = await cache.delete(req);
          if (removed) deletedEntries += 1;
        }
      }
    }
  } catch {
    // ignore cache clear errors
  }
  return { deletedEntries };
}

export async function getOfflineCacheEntryCount(): Promise<number | undefined> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return undefined;
  }
  try {
    const names = await window.caches.keys();
    let total = 0;
    for (const name of names) {
      const cache = await window.caches.open(name);
      const keys = await cache.keys();
      total += keys.length;
    }
    return total;
  } catch {
    return undefined;
  }
}

/**
 * 清理 PWA 离线资源缓存（Cache Storage）并注销 Service Worker，
 * 严禁触碰 IndexedDB 中的训练/康复/同步配置数据。
 */
export async function clearOfflineResourceCaches(): Promise<number> {
  let deletedBuckets = 0;
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const names = await window.caches.keys();
      const results = await Promise.all(names.map((name) => window.caches.delete(name)));
      deletedBuckets = results.filter(Boolean).length;
    } catch {
      // ignore cache clear errors
    }
  }
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((reg) => reg.unregister()));
    } catch {
      // ignore sw unregister errors
    }
  }
  return deletedBuckets;
}
